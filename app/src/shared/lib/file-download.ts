import { File, Paths } from 'expo-file-system';
import { AppState, Platform } from 'react-native';

import { apiBase, alignApiScheme } from './api';
import { hasPublicStorageAccess, nativeFs, requestPublicStorageAccess } from './native';

/** 文件下载 / 保存到公共目录（Android：Download/EchoxDownload/文件/…，与微信一样落盘可被文件管理器看到） */

export function resolveMediaUrl(url: string): string {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return alignApiScheme(raw);
  if (raw.startsWith('/')) return `${apiBase()}${raw}`;
  return `${apiBase()}/${raw}`;
}

export function sanitizeFileName(name: string): string {
  const base = String(name || '').split(/[\\/]/).pop() || '';
  const cleaned = base.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '').trim();
  return cleaned || `file-${Date.now()}`;
}

let waitingAccess = false;

/**
 * 确保拿到「所有文件访问」权限：
 * 已授权直接返回 true；未授权时打开系统授权页并等待用户回来（最多 60 秒），期间检测到已授权立即继续。
 */
export async function ensurePublicAccess(timeoutMs = 60000): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  if (hasPublicStorageAccess()) return true;
  if (!nativeFs.available) return false;
  if (waitingAccess) return false;
  waitingAccess = true;
  try {
    await requestPublicStorageAccess().catch(() => false);
    if (hasPublicStorageAccess()) return true;
    return await new Promise<boolean>((resolve) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let poll: ReturnType<typeof setInterval> | null = null;
      let sub: { remove: () => void } | null = null;
      const finish = (value: boolean) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (poll) clearInterval(poll);
        try {
          sub?.remove();
        } catch {
          // 忽略
        }
        resolve(value);
      };
      sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          setTimeout(() => {
            if (hasPublicStorageAccess()) finish(true);
          }, 350);
        }
      });
      poll = setInterval(() => {
        if (hasPublicStorageAccess()) finish(true);
      }, 900);
      timer = setTimeout(() => finish(hasPublicStorageAccess()), timeoutMs);
    });
  } finally {
    waitingAccess = false;
  }
}

/**
 * 保存远程文件（聊天里的文件 / 文件传输助手 / 群文件）：
 * - Web：触发浏览器下载；
 * - Android：下载到缓存后导入公共目录 Download/EchoxDownload/<folder>/<原文件名>；
 * - 没有公共目录权限时自动拉起授权页并等待授权后继续。
 */
export async function saveRemoteFile(
  url: string,
  name: string,
  folder = '文件',
  openAfterSave = false,
): Promise<{ ok: boolean; message: string; fileName?: string; rel?: string }> {
  const rawUrl = String(url || '').trim();
  const safeName = sanitizeFileName(name);
  if (!rawUrl) return { ok: false, message: '文件地址无效' };

  if (Platform.OS === 'web') {
    const g: any = globalThis as any;
    try {
      const a = g.document.createElement('a');
      a.href = rawUrl;
      a.download = safeName;
      a.rel = 'noopener';
      a.style.display = 'none';
      g.document.body.appendChild(a);
      a.click();
      a.remove();
      return { ok: true, message: `已开始下载 ${safeName}`, fileName: safeName };
    } catch {
      try {
        g.open?.(rawUrl, '_blank', 'noopener');
        return { ok: true, message: '已在新窗口打开文件，可右键保存' };
      } catch {
        return { ok: false, message: '浏览器不支持直接下载，请复制链接后打开' };
      }
    }
  }

  const finalUrl = resolveMediaUrl(rawUrl);
  try {
    const granted = await ensurePublicAccess();
    if (!granted) {
      return { ok: false, message: '需要「所有文件访问」权限才能保存到公共目录，请授权后重试' };
    }
    const tmp = new File(Paths.cache, `dl-${Date.now()}-${safeName}`);
    await File.downloadFileAsync(finalUrl, tmp, { idempotent: true });
    if (nativeFs.available) {
      const rel = `${folder}/${safeName}`;
      try {
        await nativeFs.importFile(tmp.uri, rel);
        try {
          tmp.delete();
        } catch {
          // 忽略清理失败
        }
        let message = `已保存到 下载/EchoxDownload/${rel}`;
        if (openAfterSave && nativeFs.openPublicFile(rel)) {
          message = `${message}，正在打开…`;
        }
        return { ok: true, message, fileName: safeName, rel };
      } catch {
        // 公共目录写入失败时退回应用目录
      }
    }
    const doc = new File(Paths.document, safeName);
    try {
      if (doc.exists) doc.delete();
    } catch {
      // 忽略
    }
    tmp.move(doc);
    return { ok: true, message: `已保存到应用目录：${safeName}`, fileName: safeName };
  } catch (error: any) {
    const msg = String(error?.message || '');
    if (/ENOSPC|no space/i.test(msg)) return { ok: false, message: '手机存储空间不足' };
    return { ok: false, message: msg || '文件下载失败，请检查网络后重试' };
  }
}
