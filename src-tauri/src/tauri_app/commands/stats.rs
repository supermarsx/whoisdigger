use std::path::{Path, PathBuf};

use tauri::{Emitter, Runtime};

use crate::tauri_app::{
    state::AppState,
    support::{byte_to_human_file_size, epoch_ms_from_metadata, get_dir_size, AppStats},
};

pub async fn compute_stats_internal(config_path: String, data_path: String) -> AppStats {
    let config_p = Path::new(&config_path);
    let data_p = Path::new(&data_path);

    let mut mtime = None;
    let mut loaded = false;
    let mut config_size = 0;
    let mut read_write = false;

    if let Ok(metadata) = std::fs::metadata(config_p) {
        loaded = true;
        config_size = metadata.len();
        mtime = epoch_ms_from_metadata(&metadata);
        if std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(config_p)
            .is_ok()
        {
            read_write = true;
        }
    }

    let dp = PathBuf::from(data_p);
    let size = if dp.exists() {
        tokio::task::spawn_blocking(move || get_dir_size(&dp))
            .await
            .unwrap_or(0)
    } else {
        0
    };

    let config_size_human = byte_to_human_file_size(config_size, true);
    let data_size_human = byte_to_human_file_size(size, true);

    AppStats {
        mtime,
        loaded,
        size,
        config_path,
        config_size,
        read_write,
        data_path,
        config_size_human,
        data_size_human,
    }
}

#[tauri::command]
pub async fn stats_get(config_path: String, data_path: String) -> Result<AppStats, String> {
    Ok(compute_stats_internal(config_path, data_path).await)
}

#[tauri::command]
pub async fn stats_start<R: Runtime>(
    app_handle: tauri::AppHandle<R>,
    data: AppState<'_>,
    config_path: String,
    data_path: String,
) -> Result<u32, String> {
    let id = {
        let mut watchers = data.stats_watchers.lock().unwrap();
        let mut next_id = data.next_watcher_id.lock().unwrap();
        let id = *next_id;
        *next_id += 1;
        watchers.insert(
            id,
            crate::tauri_app::state::StatsWatcher {
                config_path: config_path.clone(),
                data_path: data_path.clone(),
            },
        );
        id
    };

    let stats = compute_stats_internal(config_path, data_path).await;
    let _ = app_handle.emit("stats:update", stats);
    Ok(id)
}

#[tauri::command]
pub async fn stats_refresh<R: Runtime>(
    app_handle: tauri::AppHandle<R>,
    data: AppState<'_>,
    id: u32,
) -> Result<(), String> {
    let watcher = {
        let watchers = data.stats_watchers.lock().unwrap();
        watchers
            .get(&id)
            .map(|w| (w.config_path.clone(), w.data_path.clone()))
    };

    if let Some((config_path, data_path)) = watcher {
        let stats = compute_stats_internal(config_path, data_path).await;
        let _ = app_handle.emit("stats:update", stats);
    }
    Ok(())
}

#[tauri::command]
pub async fn stats_stop(data: AppState<'_>, id: u32) -> Result<(), String> {
    data.stats_watchers.lock().unwrap().remove(&id);
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::fs;

    use super::compute_stats_internal;

    #[tokio::test]
    async fn test_compute_stats_internal() {
        let stats = compute_stats_internal("non_existent.json".into(), ".".into()).await;
        assert!(!stats.loaded);
        assert!(stats.size > 0);
    }

    struct Fixture(std::path::PathBuf);

    impl Fixture {
        fn new() -> Self {
            use std::sync::atomic::{AtomicUsize, Ordering};
            static NEXT_ID: AtomicUsize = AtomicUsize::new(0);
            let dir = std::env::temp_dir().join(format!(
                "whoisdigger-stats-{}-{}",
                std::process::id(),
                NEXT_ID.fetch_add(1, Ordering::Relaxed)
            ));
            fs::create_dir(&dir).unwrap();
            Self(dir)
        }
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[tokio::test]
    async fn test_compute_stats_refreshes_config_and_data_sizes() {
        let fixture = Fixture::new();
        let data = fixture.0.join("data");
        let config = fixture.0.join("config.json");
        fs::create_dir(&data).unwrap();
        fs::write(&config, b"initial").unwrap();

        let read = || {
            compute_stats_internal(
                config.to_string_lossy().into_owned(),
                data.to_string_lossy().into_owned(),
            )
        };
        let first = read().await;
        assert!(first.loaded && first.read_write);
        assert!(first.mtime.is_some());
        assert_eq!(first.config_path, config.to_string_lossy());
        assert_eq!(first.data_path, data.to_string_lossy());
        assert_eq!(first.config_size, 7);
        assert_eq!(first.size, 0);

        fs::write(data.join("entry"), b"hello").unwrap();
        fs::write(&config, b"updated config").unwrap();
        let refreshed = read().await;
        assert_eq!(refreshed.config_size, 14);
        assert_eq!(refreshed.size, 5);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn test_compute_stats_ignores_file_symlinks_and_directory_cycles() {
        let fixture = Fixture::new();
        let data = fixture.0.join("data");
        fs::create_dir(&data).unwrap();
        fs::write(data.join("entry"), b"hello").unwrap();
        std::os::unix::fs::symlink(data.join("entry"), data.join("file-link")).unwrap();
        std::os::unix::fs::symlink(&data, data.join("cycle")).unwrap();
        let stats = compute_stats_internal(
            fixture.0.join("config.json").to_string_lossy().into_owned(),
            data.to_string_lossy().into_owned(),
        )
        .await;
        assert_eq!(stats.size, 5);
    }
}
