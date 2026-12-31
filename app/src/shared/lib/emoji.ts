import AsyncStorage from '@react-native-async-storage/async-storage';

import { EMOJI_PACKS } from './emoji-data';
import type { EmojiItem, EmojiPack } from './emoji-data';

export { EMOJI_PACKS };
export type { EmojiItem, EmojiPack };

/** token 形如 [e:aru:001]；自定义表情 token 形如 [e:custom:cxxxx] */
export const EMOJI_TOKEN_RE = /\[e:([a-z0-9]+):([0-9a-z]+)\]/gi;

export const CUSTOM_PACK_KEY = 'custom';
const STORAGE_KEY = 'echox:custom_emojis:v1';

export type CustomEmoji = { id: string; path: string; url: string };

const MAP = new Map<string, EmojiItem>();
EMOJI_PACKS.forEach((pack) => {
  pack.items.forEach((item) => MAP.set(`${pack.key}:${item.id}`, item));
});

/* ------------------------------------------------------------ 自定义表情 */

let customList: CustomEmoji[] = [];
let customLoaded = false;
const customListeners = new Set<() => void>();

function syncCustomMap() {
  customList.forEach((item) => {
    MAP.set(`${CUSTOM_PACK_KEY}:${item.id}`, {
      id: item.id,
      label: '自定义表情',
      source: { uri: item.url } as unknown as number,
    });
  });
}

export async function loadCustomEmojis(force = false): Promise<CustomEmoji[]> {
  if (customLoaded && !force) return customList;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    customList = Array.isArray(parsed) ? parsed.filter((x) => x && x.id && x.url) : [];
  } catch {
    customList = [];
  }
  customLoaded = true;
  syncCustomMap();
  customListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
  return customList;
}

export function getCustomEmojis(): CustomEmoji[] {
  return customList;
}

export function subscribeCustomEmojis(fn: () => void): () => void {
  customListeners.add(fn);
  return () => {
    customListeners.delete(fn);
  };
}

async function persistCustom() {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(customList));
  customListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

export async function addCustomEmoji(path: string, url: string): Promise<CustomEmoji> {
  await loadCustomEmojis();
  const id = ('c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)).toLowerCase().replace(/[^a-z0-9]/g, '');
  const item: CustomEmoji = { id, path, url };
  customList = [...customList, item];
  syncCustomMap();
  await persistCustom();
  return item;
}

export async function removeCustomEmoji(id: string): Promise<void> {
  await loadCustomEmojis();
  customList = customList.filter((x) => x.id !== id);
  MAP.delete(`${CUSTOM_PACK_KEY}:${id}`);
  await persistCustom();
}

export async function clearCustomEmojis(): Promise<void> {
  await loadCustomEmojis();
  customList.forEach((x) => MAP.delete(`${CUSTOM_PACK_KEY}:${x.id}`));
  customList = [];
  await persistCustom();
}

/* --------------------------------------------------------------- 通用查询 */

export function emojiToken(pack: string, id: string): string {
  return `[e:${pack}:${id}]`;
}

export function getEmoji(pack: string, id: string): EmojiItem | undefined {
  const key = `${String(pack).toLowerCase()}:${String(id).toLowerCase()}`;
  const hit = MAP.get(key);
  if (hit) return hit;
  if (String(pack).toLowerCase() === CUSTOM_PACK_KEY) {
    const c = customList.find((x) => x.id === String(id).toLowerCase());
    if (c) {
      return { id: c.id, label: '自定义表情', source: { uri: c.url } as unknown as number };
    }
  }
  return undefined;
}

export function parseEmojiToken(token: string): { pack: string; id: string } | null {
  const m = /^\[e:([a-z0-9]+):([0-9a-z]+)\]$/i.exec(token.trim());
  return m ? { pack: m[1].toLowerCase(), id: m[2].toLowerCase() } : null;
}

/** 纯文本场景（预览/通知）把 token 换成 [表情] */
export function stripEmojiTokens(text: string, replacement = '[表情]'): string {
  return (text || '').replace(EMOJI_TOKEN_RE, replacement);
}

/** 整条消息只由表情 token 组成时用大图展示 */
export function isEmojiOnly(text: string): boolean {
  const raw = (text || '').trim();
  if (!raw || !/\[e:/i.test(raw)) return false;
  return raw.replace(EMOJI_TOKEN_RE, '').trim() === '';
}

export function emojiCount(text: string): number {
  const m = (text || '').match(EMOJI_TOKEN_RE);
  return m ? m.length : 0;
}
