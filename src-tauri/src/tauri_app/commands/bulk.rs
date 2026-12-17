use std::sync::Arc;

use crate::{
    availability::{get_domain_parameters, is_domain_available},
    export::{export_results, BulkResult, ExportOpts},
    perform_lookup_with_settings,
};
use futures::future::join_all;
use rayon::prelude::*;
use tauri::{Emitter, Runtime};
use tokio::sync::{Mutex, OwnedMutexGuard, Semaphore, SemaphorePermit};

use crate::tauri_app::{
    state::{AppState, BulkLookupState},
    support::{domain_status_to_string, BulkProgress},
};

async fn begin_bulk_run(
    gate: &Arc<Mutex<()>>,
    state: &Mutex<BulkLookupState>,
) -> Result<Arc<OwnedMutexGuard<()>>, &'static str> {
    let run = Arc::clone(gate)
        .try_lock_owned()
        .map_err(|_| "A bulk lookup is already running")?;
    let mut state = state.lock().await;
    state.paused = false;
    state.stopped = false;
    Ok(Arc::new(run))
}

// A task waiting for a slot must check the controls after it gets the slot.
async fn admit_lookup<'a>(
    semaphore: &'a Semaphore,
    state: &Mutex<BulkLookupState>,
) -> Result<SemaphorePermit<'a>, &'static str> {
    let permit = semaphore.acquire().await.map_err(|_| "Semaphore closed")?;
    loop {
        {
            let state = state.lock().await;
            if state.stopped {
                return Err("Stopped");
            }
            if !state.paused {
                return Ok(permit);
            }
        }
        tokio::time::sleep(tokio::time::Duration::from_millis(200)).await;
    }
}

#[tauri::command]
pub async fn bulk_whois_lookup<R: Runtime>(
    app_handle: tauri::AppHandle<R>,
    data: AppState<'_>,
    domains: Vec<String>,
    tlds: Option<Vec<String>>,
    concurrency: usize,
    timeout_ms: u64,
) -> Result<Vec<BulkResult>, String> {
    if concurrency == 0 || concurrency > Semaphore::MAX_PERMITS {
        return Err("Invalid bulk lookup concurrency".into());
    }
    let run = begin_bulk_run(&data.bulk_run, &data.bulk_state).await?;

    let expanded_domains = if let Some(ref tld_list) = tlds {
        if !tld_list.is_empty() {
            let mut expanded = Vec::new();
            for domain in &domains {
                let base = domain.split('.').next().unwrap_or(domain);
                for tld in tld_list {
                    let tld_clean = tld.trim_start_matches('.');
                    expanded.push(format!("{}.{}", base, tld_clean));
                }
            }
            expanded
        } else {
            domains
        }
    } else {
        domains
    };

    let lookup_settings = data.lookup_settings.lock().await.clone();
    let total = expanded_domains.len() as u32;
    let semaphore = Arc::new(Semaphore::new(concurrency));
    let mut tasks = Vec::new();
    let sent_counter = Arc::new(tokio::sync::Mutex::new(0u32));
    let per_domain_timeout = if timeout_ms > 0 {
        Some(tokio::time::Duration::from_millis(timeout_ms))
    } else {
        None
    };

    for domain in expanded_domains {
        let sem = Arc::clone(&semaphore);
        let app = app_handle.clone();
        let sent = Arc::clone(&sent_counter);
        let bulk_state = Arc::clone(&data.bulk_state);
        let settings = lookup_settings.clone();
        let domain_timeout = per_domain_timeout;

        let run = Arc::clone(&run);
        tasks.push(tokio::spawn(async move {
            // Keep the run exclusive even if the command is dropped before join_all.
            let _run = run;
            let _permit = match admit_lookup(&sem, &bulk_state).await {
                Ok(permit) => permit,
                Err(error) => {
                    return BulkResult {
                        domain,
                        data: None,
                        error: Some(error.into()),
                        status: "error".into(),
                        params: None,
                    };
                }
            };

            let lookup_future = perform_lookup_with_settings(&domain, &settings);
            let lookup_result = if let Some(timeout_dur) = domain_timeout {
                match tokio::time::timeout(timeout_dur, lookup_future).await {
                    Ok(res) => res,
                    Err(_) => Err(format!("Timeout after {}ms", timeout_dur.as_millis())),
                }
            } else {
                lookup_future.await
            };

            let (data_val, err, status, params) = match lookup_result {
                Ok(res) => {
                    let s = is_domain_available(&res);
                    let p =
                        get_domain_parameters(Some(domain.clone()), Some(s.clone()), res.clone());
                    let s_str = domain_status_to_string(&s);
                    (Some(res), None, s_str, Some(p))
                }
                Err(e) => (None, Some(e.to_string()), "error".to_string(), None),
            };

            let mut s = sent.lock().await;
            *s += 1;
            let pct = if total > 0 {
                ((*s as f64 / total as f64) * 1000.0).round() / 10.0
            } else {
                0.0
            };
            let _ = app.emit(
                "bulk:status",
                BulkProgress {
                    sent: *s,
                    total,
                    sent_percent: pct,
                },
            );

            BulkResult {
                domain,
                data: data_val,
                error: err,
                status,
                params,
            }
        }));
    }

    let results = join_all(tasks).await;
    Ok(results.into_iter().filter_map(|r| r.ok()).collect())
}

#[tauri::command]
pub async fn bulk_whois_pause(data: AppState<'_>) -> Result<(), String> {
    data.bulk_state.lock().await.paused = true;
    Ok(())
}

#[tauri::command]
pub async fn bulk_whois_continue(data: AppState<'_>) -> Result<(), String> {
    data.bulk_state.lock().await.paused = false;
    Ok(())
}

#[tauri::command]
pub async fn bulk_whois_stop(data: AppState<'_>) -> Result<(), String> {
    let mut state = data.bulk_state.lock().await;
    state.stopped = true;
    state.paused = false;
    Ok(())
}

#[tauri::command]
pub async fn bulk_whois_lookup_from_file<R: Runtime>(
    app_handle: tauri::AppHandle<R>,
    data: AppState<'_>,
    path: String,
    tlds: Option<Vec<String>>,
    concurrency: usize,
    timeout_ms: u64,
) -> Result<Vec<BulkResult>, String> {
    let raw = tokio::fs::read_to_string(&path)
        .await
        .map_err(|e| format!("Failed to read {}: {}", path, e))?;
    let domains: Vec<String> = tokio::task::spawn_blocking(move || {
        raw.par_lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect()
    })
    .await
    .map_err(|e| e.to_string())?;

    bulk_whois_lookup(app_handle, data, domains, tlds, concurrency, timeout_ms).await
}

#[tauri::command]
pub async fn bulk_whois_lookup_from_content<R: Runtime>(
    app_handle: tauri::AppHandle<R>,
    data: AppState<'_>,
    content: String,
    tlds: Option<Vec<String>>,
    concurrency: usize,
    timeout_ms: u64,
) -> Result<Vec<BulkResult>, String> {
    let domains: Vec<String> = tokio::task::spawn_blocking(move || {
        content
            .par_lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .collect()
    })
    .await
    .map_err(|e| e.to_string())?;

    bulk_whois_lookup(app_handle, data, domains, tlds, concurrency, timeout_ms).await
}

#[tauri::command]
pub async fn bulk_whois_export(
    results: Vec<BulkResult>,
    options: ExportOpts,
    path: String,
) -> Result<(), String> {
    export_results(&results, &options, &path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{future::poll_fn, task::Poll};
    use tokio::time::{timeout, Duration};

    #[tokio::test]
    async fn overlapping_start_cannot_reset_an_existing_stop() {
        let gate = Arc::new(Mutex::new(()));
        let state = Mutex::new(BulkLookupState {
            paused: false,
            stopped: false,
        });
        let owner = begin_bulk_run(&gate, &state).await.unwrap();
        let child = Arc::clone(&owner);
        state.lock().await.stopped = true;
        drop(owner);

        assert!(matches!(
            begin_bulk_run(&gate, &state).await,
            Err("A bulk lookup is already running")
        ));
        assert!(state.lock().await.stopped);

        drop(child);
        let _next = begin_bulk_run(&gate, &state).await.unwrap();
        assert!(!state.lock().await.stopped);
    }

    #[tokio::test]
    async fn queued_lookup_rechecks_stop_after_slot_becomes_available() {
        let semaphore = Semaphore::new(1);
        let occupied = semaphore.acquire().await.unwrap();
        let state = Mutex::new(BulkLookupState {
            paused: false,
            stopped: false,
        });
        let mut waiting = std::pin::pin!(admit_lookup(&semaphore, &state));
        poll_fn(|cx| {
            assert!(std::future::Future::poll(waiting.as_mut(), cx).is_pending());
            Poll::Ready(())
        })
        .await;
        state.lock().await.stopped = true;
        drop(occupied);
        assert!(matches!(waiting.await, Err("Stopped")));
        assert_eq!(semaphore.available_permits(), 1);
    }

    #[tokio::test]
    async fn paused_lookup_does_not_start_until_resumed() {
        let semaphore = Semaphore::new(1);
        let state = Mutex::new(BulkLookupState {
            paused: true,
            stopped: false,
        });
        let mut waiting = std::pin::pin!(admit_lookup(&semaphore, &state));
        assert!(timeout(Duration::from_millis(10), &mut waiting)
            .await
            .is_err());
        state.lock().await.paused = false;
        assert!(timeout(Duration::from_secs(2), waiting)
            .await
            .unwrap()
            .is_ok());
    }
}
