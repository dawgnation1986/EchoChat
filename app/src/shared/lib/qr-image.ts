import qrcode from 'qrcode-generator';
import { Platform } from 'react-native';

import { File, Paths } from 'expo-file-system';

import { request } from './api';
import { ensurePublicAccess } from './file-download';
import { nativeFs } from './native';

/**
 * 二维码图片生成（纯 JS，无原生 / 第三方图片库依赖）：
 * 把二维码矩阵编码成 1-bit 调色板 PNG（颜色可自定义），Web 与 APP 都能得到真正的 PNG 字节。
 * 用于「我的二维码」的保存图片 / 编辑图片 / 收藏等。
 */

const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: number[]): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: number[]): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function chunk(type: string, data: number[]): number[] {
  const typeBytes = [type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)];
  const body = typeBytes.concat(data);
  return u32(data.length).concat(body, u32(crc32(body)));
}

/** zlib 容器 + 非压缩 deflate 存储块（PNG 合法输入，体积小、纯 JS） */
function zlibStore(data: number[]): number[] {
  const out: number[] = [0x78, 0x01];
  const MAX = 65535;
  if (data.length === 0) {
    out.push(1, 0, 0, 0xff, 0xff);
  }
  for (let offset = 0; offset < data.length; offset += MAX) {
    const end = Math.min(offset + MAX, data.length);
    const len = end - offset;
    const last = end >= data.length ? 1 : 0;
    out.push(last, len & 0xff, (len >>> 8) & 0xff, ~len & 0xff, (~len >>> 8) & 0xff);
    for (let i = offset; i < end; i += 1) out.push(data[i]);
  }
  out.push(...u32(adler32(data)));
  return out;
}

export function hexToRgb(hex: string, fallback: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const raw = String(hex || '').trim().replace(/^#/, '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : -1;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : -1;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 < 0 ? 0 : b1 >> 4)];
    out += b1 < 0 ? '=' : B64_CHARS[((b1 & 15) << 2) | (b2 < 0 ? 0 : b2 >> 6)];
    out += b2 < 0 ? '=' : B64_CHARS[b2 & 63];
  }
  return out;
}

export type QrImageOptions = {
  scale?: number;
  margin?: number;
  dark?: string;
  light?: string;
  level?: 'L' | 'M' | 'Q' | 'H';
};

/** 生成二维码 PNG 字节（1-bit 调色板，颜色自定义） */
export function qrPngBytes(value: string, opts: QrImageOptions = {}): number[] {
  const level = opts.level || 'H';
  const scale = Math.max(2, Math.min(24, Math.floor(opts.scale ?? 10)));
  const margin = Math.max(0, Math.min(8, Math.floor(opts.margin ?? 2)));
  const dark = hexToRgb(opts.dark || '#000000', [0, 0, 0]);
  const light = hexToRgb(opts.light || '#FFFFFF', [255, 255, 255]);
  const qr = qrcode(0, level);
  qr.addData(String(value || ' '));
  qr.make();
  const n = qr.getModuleCount();
  const total = (n + margin * 2) * scale;
  const rowBytes = Math.ceil(total / 8);
  const raw: number[] = [];
  for (let y = 0; y < total; y += 1) {
    const my = Math.floor(y / scale) - margin;
    raw.push(0);
    for (let bx = 0; bx < rowBytes; bx += 1) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit += 1) {
        const x = bx * 8 + bit;
        if (x >= total) break;
        const mx = Math.floor(x / scale) - margin;
        const isDark = my >= 0 && my < n && mx >= 0 && mx < n && qr.isDark(my, mx);
        if (isDark) byte |= 1 << (7 - bit);
      }
      raw.push(byte);
    }
  }
  const ihdr = u32(total)
    .concat(u32(total), [1, 3, 0, 0, 0]); // bitDepth=1, colorType=3(palette)
  const plte = light.concat(dark); // 索引 0 = 浅色底，索引 1 = 深色码点
  const idat = zlibStore(raw);
  return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
    .concat(chunk('IHDR', ihdr), chunk('PLTE', plte), chunk('IDAT', idat), chunk('IEND', []));
}

export function qrPngBase64(value: string, opts: QrImageOptions = {}): string {
  return bytesToBase64(qrPngBytes(value, opts));
}

export function qrPngDataUri(value: string, opts: QrImageOptions = {}): string {
  return `data:image/png;base64,${qrPngBase64(value, opts)}`;
}

/**
 * 保存二维码 PNG 图片：
 * - Web：生成 PNG data URL 触发浏览器下载；
 * - Android：写入缓存 → 原生导入到公共目录 Download/EchoxDownload/图片/，系统相册可直接看到。
 */
export async function saveQrImage(
  value: string,
  opts: QrImageOptions = {},
  fileName = `echochat-qr-${Date.now()}.png`,
): Promise<{ ok: boolean; message: string }> {
  if (!value) return { ok: false, message: '二维码内容为空' };
  if (Platform.OS === 'web') {
    const g: any = globalThis as any;
    try {
      const href = qrPngDataUri(value, opts);
      const a = g.document.createElement('a');
      a.href = href;
      a.download = fileName;
      a.rel = 'noopener';
      a.style.display = 'none';
      g.document.body.appendChild(a);
      a.click();
      a.remove();
      return { ok: true, message: '图片已保存到浏览器下载目录' };
    } catch {
      return { ok: false, message: '保存失败，请换一个浏览器再试' };
    }
  }
  try {
    const bytes = qrPngBytes(value, opts);
    const tmp = new File(Paths.cache, fileName);
    try {
      if (!tmp.exists) tmp.create({ overwrite: true });
    } catch {
      // 已存在则直接覆盖写
    }
    tmp.write(new Uint8Array(bytes));
    if (nativeFs.available) {
      // 公共目录需要「所有文件访问」权限，没有时拉起授权并等待用户返回
      const granted = await ensurePublicAccess();
      if (granted) {
        try {
          await nativeFs.importFile(tmp.uri, `图片/${fileName}`);
          return { ok: true, message: `已保存到 下载/EchoxDownload/图片/${fileName}` };
        } catch {
          // 写入公共目录失败时退回应用目录
        }
      }
    }
    const doc = new File(Paths.document, fileName);
    try {
      if (!doc.exists) doc.create({ overwrite: true });
    } catch {
      // 忽略
    }
    doc.write(new Uint8Array(bytes));
    return { ok: true, message: `已保存到应用目录：${fileName}` };
  } catch (error: any) {
    return { ok: false, message: error?.message || '保存图片失败' };
  }
}

/**
 * 上传生成的二维码 PNG 图片到服务器（/api/upload/image），
 * 用于把二维码作为「图片消息」发给好友或文件传输助手（而不是发一串文字）。
 */
export async function uploadQrPng(
  value: string,
  opts: QrImageOptions = {},
  fileName = `echochat-qr-${Date.now()}.png`,
): Promise<{ path: string; url: string }> {
  const bytes = qrPngBytes(value, opts);
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = new (globalThis as any).Blob([new Uint8Array(bytes)], { type: 'image/png' });
    (form as any).append('image', blob, fileName);
  } else {
    const tmp = new File(Paths.cache, fileName);
    try {
      if (!tmp.exists) tmp.create({ overwrite: true });
    } catch {
      // 已存在则直接覆盖写
    }
    tmp.write(new Uint8Array(bytes));
    form.append('image', { uri: tmp.uri, name: fileName, type: 'image/png' } as any);
  }
  return request<{ path: string; url: string }>('/upload/image', { method: 'POST', form, timeout: 60000 });
}
