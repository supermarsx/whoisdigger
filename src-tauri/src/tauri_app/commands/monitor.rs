use std::{future::Future, time::Duration};

use crate::{availability::is_domain_available, perform_lookup};
use tauri::{Emitter, Runtime};
use tokio::sync::oneshot;

use crate::tauri_app::{state::AppState, support::domain_status_to_string};

const MIN_INTERVAL_MS: u64 = 5_000;
const MAX_INTERVAL_MS: u64 = 3_600_000;
const MAX_DOMAINS: usize = 250;

fn normalize_domains(domains: Vec<String>) -> Result<Vec<String>, String> {
    if domains.is_empty() || domains.len() > MAX_DOMAINS {
        return Err(format!("Monitor requires between 1 and {MAX_DOMAINS} domains."));
    }
    let mut result = Vec::new();
    for domain in domains {
        let domain = domain.trim().trim_end_matches('.').to_ascii_lowercase();
        let valid = domain.len() <= 253
            && domain.contains('.')
            && domain.split('.').all(|label| {
                !label.is_empty()
                    && label.len() <= 63
                    && !label.starts_with('-')
                    && !label.ends_with('-')
                    && label.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
            })
            && domain
                .rsplit('.')
                .next()
                .is_some_and(|label| label.bytes().any(|b| b.is_ascii_alphabetic()));
        if !valid {
            return Err("Monitor accepts domain names only (use Punycode for international names).".into());
        }
        if !result.contains(&domain) {
            result.push(domain);
        }
    }
    Ok(result)
}

fn cancelled(rx: &mut oneshot::Receiver<()>) -> bool {
    !matches!(rx.try_recv(), Err(oneshot::error::TryRecvError::Empty))
}

async fn monitor_loop<Lookup, Pending, Emit>(
    domains: Vec<String>,
    interval: Duration,
    mut rx: oneshot::Receiver<()>,
    mut lookup: Lookup,
    mut emit: Emit,
) where
    Lookup: FnMut(String) -> Pending,
    Pending: Future<Output = String>,
    Emit: FnMut(String, String),
{
    loop {
        for domain in &domains {
            if cancelled(&mut rx) {
                return;
            }
            // Let the one bounded, blocking WHOIS lookup finish on Stop, so a
            // subsequent Start cannot overlap it. Discard its result on cancellation.
            let status = lookup(domain.clone()).await;
            if cancelled(&mut rx) {
                return;
            }
            emit(domain.clone(), status);
        }
        tokio::select! {
            _ = &mut rx => return,
            _ = tokio::time::sleep(interval) => {}
        }
    }
}

async fn lookup_status(domain: String) -> String {
    let runtime = tokio::runtime::Handle::current();
    tokio::task::spawn_blocking(move || {
        match runtime.block_on(perform_lookup(&domain, 10_000)) {
            Ok(ref res) => domain_status_to_string(&is_domain_available(res)),
            Err(_) => "error".to_string(),
        }
    })
    .await
    .unwrap_or_else(|_| "error".to_string())
}

#[tauri::command]
pub async fn monitor_start<R: Runtime>(
    app_handle: tauri::AppHandle<R>,
    data: AppState<'_>,
    domains: Vec<String>,
    interval_ms: u64,
) -> Result<(), String> {
    if !(MIN_INTERVAL_MS..=MAX_INTERVAL_MS).contains(&interval_ms) {
        return Err(format!("Monitor interval must be between {MIN_INTERVAL_MS} and {MAX_INTERVAL_MS} ms."));
    }
    let domains = normalize_domains(domains)?;
    let mut monitor = data.monitor.lock().await;
    if monitor.worker.is_some() {
        return Err("Monitoring is already running. Stop it before changing the list or interval.".into());
    }
    let (tx, rx) = oneshot::channel();
    monitor.cancel_token = Some(tx);
    monitor.worker = Some(tokio::spawn(monitor_loop(
        domains,
        Duration::from_millis(interval_ms),
        rx,
        lookup_status,
        move |domain, status| {
            let _ = app_handle.emit(
                "monitor:update",
                serde_json::json!({ "domain": domain, "status": status }),
            );
        },
    )));
    Ok(())
}

#[tauri::command]
pub async fn monitor_stop(data: AppState<'_>) -> Result<(), String> {
    let mut monitor = data.monitor.lock().await;
    if let Some(tx) = monitor.cancel_token.take() {
        let _ = tx.send(());
    }
    if let Some(worker) = monitor.worker.take() {
        let _ = worker.await;
    }
    Ok(())
}

#[tauri::command]
pub async fn monitor_lookup<R: Runtime>(
    app_handle: tauri::AppHandle<R>,
    domain: String,
) -> Result<(), String> {
    let domain = normalize_domains(vec![domain])?.remove(0);
    let status = lookup_status(domain.clone()).await;
    let _ = app_handle.emit(
        "monitor:update",
        serde_json::json!({ "domain": domain, "status": status }),
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    #[test]
    fn normalizes_deduplicates_and_rejects_non_domains() {
        assert_eq!(
            normalize_domains(vec![" EXAMPLE.com. ".into(), "example.com".into()]).unwrap(),
            ["example.com"]
        );
        assert!(normalize_domains(vec![]).is_err());
        assert!(normalize_domains(vec!["https://example.com".into()]).is_err());
        assert!(normalize_domains(vec!["127.0.0.1".into()]).is_err());
    }

    #[tokio::test]
    async fn finishes_current_lookup_without_emitting_after_stop_or_starting_next() {
        let (stop, rx) = oneshot::channel();
        let (entered, entered_rx) = oneshot::channel();
        let (release, release_rx) = oneshot::channel();
        let mut gate = Some((entered, release_rx));
        let emitted = Arc::new(Mutex::new(Vec::new()));
        let results = emitted.clone();
        let worker = tokio::spawn(monitor_loop(
            vec!["a.com".into(), "b.com".into()],
            Duration::from_secs(60),
            rx,
            move |domain| {
                assert_eq!(domain, "a.com");
                let (entered, release_rx) = gate.take().unwrap();
                async move {
                    entered.send(()).unwrap();
                    release_rx.await.unwrap();
                    "available".to_string()
                }
            },
            move |domain, status| results.lock().unwrap().push((domain, status)),
        ));
        entered_rx.await.unwrap();
        stop.send(()).unwrap();
        assert!(!worker.is_finished());
        release.send(()).unwrap();
        worker.await.unwrap();
        assert!(emitted.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn emits_the_sequential_batch_and_can_stop_during_interval() {
        let (stop, rx) = oneshot::channel();
        let (tx, mut updates) = tokio::sync::mpsc::unbounded_channel();
        let worker = tokio::spawn(monitor_loop(
            vec!["a.com".into(), "b.com".into()],
            Duration::from_secs(60),
            rx,
            |_| std::future::ready("unavailable".to_string()),
            move |domain, status| tx.send((domain, status)).unwrap(),
        ));
        assert_eq!(updates.recv().await.unwrap(), ("a.com".into(), "unavailable".into()));
        assert_eq!(updates.recv().await.unwrap(), ("b.com".into(), "unavailable".into()));
        stop.send(()).unwrap();
        worker.await.unwrap();
        assert!(updates.recv().await.is_none());
    }
}
