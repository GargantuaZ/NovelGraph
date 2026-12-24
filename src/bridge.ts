import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { FilePayload, RecentFile, SaveResult } from './types';

export function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function getStartupFile(): Promise<string | null> {
  if (!isTauriEnv()) return null;
  try {
    return await invoke<string | null>('get_startup_file');
  } catch {
    return null;
  }
}

export async function openFileDialog(): Promise<FilePayload | null> {
  if (!isTauriEnv()) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,.nrg';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        const content = await file.text();
        resolve({ path: '', name: file.name, content });
      };
      input.click();
    });
  }
  return invoke<FilePayload | null>('open_file_dialog');
}

export async function readFileByPath(path: string): Promise<FilePayload> {
  return invoke<FilePayload>('read_file_by_path', { path });
}

export async function saveFileToPath(path: string, content: string): Promise<SaveResult> {
  return invoke<SaveResult>('save_file_to_path', { path, content });
}

export async function saveFileDialog(
  defaultName: string,
  content: string
): Promise<SaveResult | null> {
  if (!isTauriEnv()) {
    const fname = defaultName.endsWith('.json') ? defaultName : `${defaultName}.json`;
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    a.click();
    URL.revokeObjectURL(url);
    return { path: '', name: fname };
  }
  return invoke<SaveResult | null>('save_file_dialog', {
    defaultName,
    content,
  });
}

export async function exportBinaryDialog(
  defaultName: string,
  filterName: string,
  extension: string,
  contentBase64: string
): Promise<string | null> {
  if (!isTauriEnv()) {
    const byteString = atob(contentBase64);
    const bytes = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) {
      bytes[i] = byteString.charCodeAt(i);
    }
    const mime = extension === 'svg' ? 'image/svg+xml' : 'image/png';
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultName;
    a.click();
    URL.revokeObjectURL(url);
    return defaultName;
  }
  return invoke<string | null>('export_file_dialog', {
    defaultName,
    filterName,
    extension,
    contentBase64,
  });
}

export async function getRecentFiles(): Promise<RecentFile[]> {
  if (!isTauriEnv()) return [];
  try {
    return await invoke<RecentFile[]>('get_recent_files');
  } catch {
    return [];
  }
}

export async function removeRecentFile(path: string): Promise<RecentFile[]> {
  if (!isTauriEnv()) return [];
  return invoke<RecentFile[]>('remove_recent_file', { path });
}

export async function loadAutosave(): Promise<string | null> {
  if (!isTauriEnv()) {
    return localStorage.getItem('novelgraph_autosave');
  }
  try {
    return await invoke<string | null>('load_autosave');
  } catch {
    return null;
  }
}

export async function saveAutosave(content: string): Promise<void> {
  if (!isTauriEnv()) {
    localStorage.setItem('novelgraph_autosave', content);
    return;
  }
  try {
    await invoke('save_autosave', { content });
  } catch {
    // ignore autosave write error
  }
}

export async function clearAutosave(): Promise<void> {
  if (!isTauriEnv()) {
    localStorage.removeItem('novelgraph_autosave');
    return;
  }
  try {
    await invoke('clear_autosave');
  } catch {
    // ignore
  }
}

export async function setWindowTitle(title: string): Promise<void> {
  document.title = title;
  if (!isTauriEnv()) return;
  try {
    await getCurrentWindow().setTitle(title);
  } catch {
    // ignore
  }
}

export async function subscribeFileDrop(onDropPath: (path: string) => void): Promise<() => void> {
  if (!isTauriEnv()) return () => {};
  try {
    const win = getCurrentWindow();
    const unlisten = await win.onDragDropEvent((event) => {
      if (event.payload.type === 'drop' && event.payload.paths.length > 0) {
        onDropPath(event.payload.paths[0]);
      }
    });
    return unlisten;
  } catch {
    return () => {};
  }
}

export async function subscribeCloseRequested(
  handler: () => Promise<boolean>
): Promise<() => void> {
  if (!isTauriEnv()) return () => {};
  try {
    const win = getCurrentWindow();
    const unlisten = await win.onCloseRequested(async (event) => {
      const allowClose = await handler();
      if (!allowClose) {
        event.preventDefault();
      }
    });
    return unlisten;
  } catch {
    return () => {};
  }
}

export async function forceDestroyWindow(): Promise<void> {
  if (!isTauriEnv()) return;
  try {
    await getCurrentWindow().destroy();
  } catch {
    // ignore
  }
}
