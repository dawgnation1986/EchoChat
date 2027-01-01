import { Api, ApiError, FavoriteType } from './api';
import { utf8Bytes } from './base64';

/** 收藏相关的公共工具：容量格式化 + 各类消息转收藏草稿 + 收藏内容解析 */

export function fmtBytes(value: number): string {
  const n = Math.max(0, Number(value) || 0);
  if (n < 1024) return `${n} B`;
  const kb = n / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
}

export function byteLength(text: string): number {
  return utf8Bytes(String(text || '')).length;
}

export type FavoriteDraft = {
  type: FavoriteType;
  title: string;
  content: string;
  size_bytes: number;
};

export function favoriteTextDraft(content: string, title = '文字消息'): FavoriteDraft {
  const text = String(content || '').trim();
  return { type: 'text', title, content: text, size_bytes: byteLength(text) };
}

export function favoriteImageDraft(images: string[], title = '图片'): FavoriteDraft {
  const list = (images || []).filter(Boolean);
  const content = JSON.stringify(list);
  return { type: 'image', title, content, size_bytes: byteLength(content) };
}

export function favoriteVoiceDraft(
  voice: { path?: string; url?: string; duration?: number },
  title = '语音',
): FavoriteDraft {
  const content = JSON.stringify({
    path: voice.path || '',
    url: voice.url || '',
    duration: Number(voice.duration || 0),
  });
  return { type: 'voice', title, content, size_bytes: byteLength(content) };
}

export function favoriteFileDraft(
  file: { name: string; size?: number; path?: string; url?: string },
  title?: string,
): FavoriteDraft {
  const content = JSON.stringify({
    name: file.name || '文件',
    size: Number(file.size || 0),
    path: file.path || '',
    url: file.url || '',
  });
  return {
    type: 'file',
    title: title || file.name || '文件',
    content,
    size_bytes: Math.max(byteLength(content), Number(file.size || 0)),
  };
}

export function favoriteQrDraft(content: string, title = '我的二维码'): FavoriteDraft {
  const text = String(content || '');
  return { type: 'qr', title, content: text, size_bytes: byteLength(text) };
}

/** 提交收藏：统一把后端错误（如超出数量 / 空间上限）转成可提示的文案 */
export async function addFavorite(draft: FavoriteDraft): Promise<{ ok: boolean; message: string }> {
  try {
    await Api.addFavorite(draft);
    return { ok: true, message: '已收藏' };
  } catch (error) {
    return { ok: false, message: error instanceof ApiError ? error.message : '收藏失败，请稍后再试' };
  }
}

export function parseFavoriteImages(content: string): string[] {
  const raw = String(content || '').trim();
  if (!raw) return [];
  if (raw.startsWith('[')) {
    try {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) return list.filter((v) => typeof v === 'string' && v);
    } catch {
      // 按单图处理
    }
  }
  return [raw];
}

export function parseFavoriteJson<T>(content: string): Partial<T> {
  try {
    const data = JSON.parse(String(content || ''));
    return data && typeof data === 'object' ? (data as Partial<T>) : {};
  } catch {
    return {};
  }
}

export const FAVORITE_TYPE_META: Record<
  string,
  { label: string; icon: 'document-text-outline' | 'image-outline' | 'document-attach-outline' | 'qr-code-outline' | 'mic-outline' | 'link-outline'; color: string; bg: string }
> = {
  text: { label: '文字', icon: 'document-text-outline', color: '#576B95', bg: '#EEF3FF' },
  image: { label: '图片', icon: 'image-outline', color: '#07C160', bg: '#E9F9EF' },
  file: { label: '文件', icon: 'document-attach-outline', color: '#F59E0B', bg: '#FEF3E2' },
  qr: { label: '二维码', icon: 'qr-code-outline', color: '#2782D7', bg: '#EEF6FF' },
  voice: { label: '语音', icon: 'mic-outline', color: '#8B5CF6', bg: '#F3EEFF' },
  link: { label: '链接', icon: 'link-outline', color: '#0891B2', bg: '#E6F7FB' },
};
