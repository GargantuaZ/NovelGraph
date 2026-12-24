#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::Engine;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

#[derive(Debug, Serialize, Deserialize, Clone)]
struct FilePayload {
    path: String,
    name: String,
    content: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct SaveResult {
    path: String,
    name: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct RecentFile {
    path: String,
    name: String,
    exists: bool,
}

#[derive(Debug, Serialize, Deserialize, Default)]
struct StoredState {
    recent: Vec<String>,
    last_dir: Option<String>,
}

fn state_dir(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("NovelGraph"));
    let _ = fs::create_dir_all(&dir);
    dir
}

fn state_file_path(app: &AppHandle) -> PathBuf {
    state_dir(app).join("state.json")
}

fn autosave_file_path(app: &AppHandle) -> PathBuf {
    state_dir(app).join("autosave.json")
}

fn load_stored_state(app: &AppHandle) -> StoredState {
    let p = state_file_path(app);
    fs::read_to_string(p)
        .ok()
        .and_then(|s| serde_json::from_str::<StoredState>(&s).ok())
        .unwrap_or_default()
}

fn save_stored_state(app: &AppHandle, st: &StoredState) {
    let p = state_file_path(app);
    if let Ok(text) = serde_json::to_string_pretty(st) {
        let _ = fs::write(p, text);
    }
}

fn record_recent(app: &AppHandle, path_str: &str) {
    let mut st = load_stored_state(app);
    st.recent.retain(|x| !x.eq_ignore_ascii_case(path_str));
    st.recent.insert(0, path_str.to_string());
    st.recent.truncate(12);
    if let Some(parent) = Path::new(path_str).parent() {
        st.last_dir = Some(parent.to_string_lossy().to_string());
    }
    save_stored_state(app, &st);
}

fn file_display_name(path: &Path) -> String {
    path.file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "未命名.json".to_string())
}

fn write_text_file(path: &Path, content: &str) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let tmp = path.with_extension("novelgraph.tmp");
    match fs::write(&tmp, content.as_bytes()) {
        Ok(_) => {
            if fs::rename(&tmp, path).is_ok() {
                return Ok(());
            }
            let _ = fs::remove_file(&tmp);
            fs::write(path, content.as_bytes()).map_err(|e| format!("写入文件失败: {e}"))
        }
        Err(_) => fs::write(path, content.as_bytes()).map_err(|e| format!("写入文件失败: {e}")),
    }
}

#[tauri::command]
fn get_startup_file() -> Option<String> {
    std::env::args()
        .nth(1)
        .filter(|arg| !arg.starts_with('-') && Path::new(arg).is_file())
}

#[tauri::command]
async fn open_file_dialog(app: AppHandle) -> Result<Option<FilePayload>, String> {
    let st = load_stored_state(&app);
    let last_dir = st.last_dir.clone();

    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = rfd::FileDialog::new()
            .set_title("打开关系图谱")
            .add_filter("NovelGraph 图谱文件", &["json", "nrg"])
            .add_filter("所有文件", &["*"]);
        if let Some(dir) = last_dir {
            if Path::new(&dir).is_dir() {
                dialog = dialog.set_directory(dir);
            }
        }
        dialog.pick_file()
    })
    .await
    .map_err(|e| format!("对话框调用失败: {e}"))?;

    let Some(path) = picked else {
        return Ok(None);
    };

    let content = fs::read_to_string(&path).map_err(|e| format!("读取文件失败: {e}"))?;
    let path_str = path.to_string_lossy().to_string();
    let name = file_display_name(&path);
    record_recent(&app, &path_str);

    Ok(Some(FilePayload {
        path: path_str,
        name,
        content,
    }))
}

#[tauri::command]
fn read_file_by_path(app: AppHandle, path: String) -> Result<FilePayload, String> {
    let p = PathBuf::from(&path);
    if !p.is_file() {
        return Err(format!("文件不存在: {path}"));
    }
    let content = fs::read_to_string(&p).map_err(|e| format!("读取文件失败: {e}"))?;
    let name = file_display_name(&p);
    record_recent(&app, &path);
    Ok(FilePayload {
        path,
        name,
        content,
    })
}

#[tauri::command]
fn save_file_to_path(app: AppHandle, path: String, content: String) -> Result<SaveResult, String> {
    let p = PathBuf::from(&path);
    write_text_file(&p, &content)?;
    record_recent(&app, &path);
    Ok(SaveResult {
        name: file_display_name(&p),
        path,
    })
}

#[tauri::command]
async fn save_file_dialog(
    app: AppHandle,
    default_name: String,
    content: String,
) -> Result<Option<SaveResult>, String> {
    let st = load_stored_state(&app);
    let last_dir = st.last_dir.clone();
    let fname = if default_name.trim().is_empty() {
        "未命名图谱.json".to_string()
    } else if default_name.ends_with(".json") || default_name.ends_with(".nrg") {
        default_name
    } else {
        format!("{default_name}.json")
    };

    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = rfd::FileDialog::new()
            .set_title("保存关系图谱")
            .set_file_name(&fname)
            .add_filter("NovelGraph JSON 文件", &["json"])
            .add_filter("NovelGraph 图谱文件", &["nrg"]);
        if let Some(dir) = last_dir {
            if Path::new(&dir).is_dir() {
                dialog = dialog.set_directory(dir);
            }
        }
        dialog.save_file()
    })
    .await
    .map_err(|e| format!("对话框调用失败: {e}"))?;

    let Some(path) = picked else {
        return Ok(None);
    };

    write_text_file(&path, &content)?;
    let path_str = path.to_string_lossy().to_string();
    let name = file_display_name(&path);
    record_recent(&app, &path_str);

    Ok(Some(SaveResult {
        path: path_str,
        name,
    }))
}

#[tauri::command]
async fn export_file_dialog(
    app: AppHandle,
    default_name: String,
    filter_name: String,
    extension: String,
    content_base64: String,
) -> Result<Option<String>, String> {
    let st = load_stored_state(&app);
    let last_dir = st.last_dir.clone();
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(content_base64.as_bytes())
        .map_err(|e| format!("导出数据解码失败: {e}"))?;

    let ext = extension.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = rfd::FileDialog::new()
            .set_title("导出图谱图片")
            .set_file_name(&default_name)
            .add_filter(&filter_name, &[ext.as_str()]);
        if let Some(dir) = last_dir {
            if Path::new(&dir).is_dir() {
                dialog = dialog.set_directory(dir);
            }
        }
        dialog.save_file()
    })
    .await
    .map_err(|e| format!("对话框调用失败: {e}"))?;

    let Some(path) = picked else {
        return Ok(None);
    };

    fs::write(&path, bytes).map_err(|e| format!("导出写入失败: {e}"))?;
    Ok(Some(path.to_string_lossy().to_string()))
}

#[tauri::command]
fn get_recent_files(app: AppHandle) -> Vec<RecentFile> {
    let st = load_stored_state(&app);
    st.recent
        .into_iter()
        .map(|p| {
            let pb = PathBuf::from(&p);
            let exists = pb.is_file();
            let name = file_display_name(&pb);
            RecentFile {
                path: p,
                name,
                exists,
            }
        })
        .collect()
}

#[tauri::command]
fn remove_recent_file(app: AppHandle, path: String) -> Vec<RecentFile> {
    let mut st = load_stored_state(&app);
    st.recent.retain(|x| !x.eq_ignore_ascii_case(&path));
    save_stored_state(&app, &st);
    get_recent_files(app)
}

#[tauri::command]
fn load_autosave(app: AppHandle) -> Option<String> {
    fs::read_to_string(autosave_file_path(&app)).ok()
}

#[tauri::command]
fn save_autosave(app: AppHandle, content: String) -> Result<(), String> {
    fs::write(autosave_file_path(&app), content.as_bytes())
        .map_err(|e| format!("自动暂存失败: {e}"))
}

#[tauri::command]
fn clear_autosave(app: AppHandle) -> Result<(), String> {
    let p = autosave_file_path(&app);
    if p.exists() {
        fs::remove_file(p).map_err(|e| format!("清理暂存失败: {e}"))?;
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_startup_file,
            open_file_dialog,
            read_file_by_path,
            save_file_to_path,
            save_file_dialog,
            export_file_dialog,
            get_recent_files,
            remove_recent_file,
            load_autosave,
            save_autosave,
            clear_autosave,
        ])
        .run(tauri::generate_context!())
        .expect("error while running NovelGraph");
}
