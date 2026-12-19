/**
 * 像素栅格与绘制工具（纯 Node，替代 Pillow）。
 * 绘制算法按 Pillow（13.0）语义移植：坐标为闭区间像素、直接覆盖写入、非混合。
 * 覆盖素材脚本用到的子集：RGBA/RGB/L 画布、矩形/线段/多边形/椭圆/弧、文字、
 * 最近邻/平滑缩放、裁剪、翻转、合成、最大值滤波、高斯模糊、PNG/WebP/GIF 读写。
 */
import { mkdir as mkdirP, writeFile as writeFileP } from 'node:fs/promises';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import sharp from 'sharp';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import gifenc from 'gifenc';
const { GIFEncoder, applyPalette, quantize } = gifenc;

const FONT_CANDIDATES = [
  'Noto Serif CJK JP', 'Noto Sans CJK JP', 'WenQuanYi Micro Hei', 'Microsoft YaHei',
  'SimSun', 'Droid Sans Fallback', 'DejaVu Sans',
];

let cachedFont = null;
export function pickFont() {
  if (cachedFont) return cachedFont;
  for (const name of FONT_CANDIDATES) {
    if (GlobalFonts.has(name)) {
      cachedFont = name;
      return name;
    }
  }
  cachedFont = 'sans-serif';
  return cachedFont;
}

export function parseColor(c) {
  if (typeof c === 'number') return [c, c, c, 255];
  if (typeof c === 'string') {
    const s = c.replace('#', '');
    if (s.length === 6) {
      return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), 255];
    }
    return [0, 0, 0, 255];
  }
  const arr = [...c];
  if (arr.length === 3) return [arr[0], arr[1], arr[2], 255];
  return arr;
}

const shiftDiv255 = (a) => ((a >> 8) + a) >> 8;
const div255 = (a) => shiftDiv255(a + 128);


/* ---------------------------------------------------------------- 同步 PNG 编解码 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

export function decodePngSync(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  let palette = null;
  let trns = null;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      if (data[12] !== 0) throw new Error('interlaced PNG unsupported');
    } else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8) throw new Error(`unsupported bit depth ${bitDepth}`);
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`unsupported color type ${colorType}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const dst = y * stride;
    const prev = y > 0 ? (y - 1) * stride : -1;
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? out[dst + x - channels] : 0;
      const b = prev >= 0 ? out[prev + x] : 0;
      const c = x >= channels && prev >= 0 ? out[prev + x - channels] : 0;
      let v = row[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += Math.floor((a + b) / 2);
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[dst + x] = v & 0xff;
    }
  }
  const img = new Image(width, height, 'RGBA', null);
  const d = img.data;
  for (let i = 0; i < width * height; i += 1) {
    let r, g, b, a = 255;
    if (colorType === 6) { r = out[i * 4]; g = out[i * 4 + 1]; b = out[i * 4 + 2]; a = out[i * 4 + 3]; }
    else if (colorType === 2) { r = out[i * 3]; g = out[i * 3 + 1]; b = out[i * 3 + 2]; }
    else if (colorType === 0) { r = g = b = out[i]; }
    else if (colorType === 4) { r = g = b = out[i * 2]; a = out[i * 2 + 1]; }
    else { const idx = out[i]; r = palette[idx * 3]; g = palette[idx * 3 + 1]; b = palette[idx * 3 + 2]; if (trns && idx < trns.length) a = trns[idx]; }
    d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = a;
  }
  return img;
}

export function encodePngSync(img) {
  const { buf, channels } = img.rawBuffer();
  const w = img.width, h = img.height;
  const stride = w * channels;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y += 1) {
    raw[y * (stride + 1)] = 0;
    buf.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = { 1: 0, 3: 2, 4: 6 }[channels];
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0))]);
}

export class Image {
  constructor(width, height, mode = 'RGBA', color = [0, 0, 0, 0]) {
    this.width = width;
    this.height = height;
    this.mode = mode;
    this.data = new Uint8ClampedArray(width * height * 4);
    if (color !== null) this.fill(color);
  }

  static async open(path) {
    const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const img = new Image(info.width, info.height, 'RGBA', null);
    img.data = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength).slice();
    return img;
  }

  static openSync(path) {
    return decodePngSync(readFileSync(path));
  }

  saveSync(path) {
    mkdirSync(dirname(path), { recursive: true });
    if (path.endsWith('.webp')) {
      throw new Error('webp 保存请使用异步 save()（sharp）');
    }
    writeFileSync(path, encodePngSync(this));
  }

  clone() {
    const img = new Image(this.width, this.height, this.mode, null);
    img.data = this.data.slice();
    return img;
  }

  fill(color) {
    let r, g, b, a;
    if (typeof color === 'number') {
      r = color; g = color; b = color; a = 255;
    } else {
      [r, g, b, a] = parseColor(color);
    }
    for (let i = 0; i < this.width * this.height; i += 1) {
      this.data[i * 4] = r;
      this.data[i * 4 + 1] = g;
      this.data[i * 4 + 2] = b;
      this.data[i * 4 + 3] = a;
    }
  }

  getPixel(x, y) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    const i = (y * this.width + x) * 4;
    if (this.mode === 'L') return this.data[i];
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]];
  }

  putPixel(x, y, color) {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = (y * this.width + x) * 4;
    if (this.mode === 'L') {
      const v = typeof color === 'number' ? color : parseColor(color)[0];
      this.data[i] = v;
      this.data[i + 1] = v;
      this.data[i + 2] = v;
      this.data[i + 3] = 255;
      return;
    }
    if (typeof color === 'number') {
      this.data[i] = color;
      this.data[i + 1] = color;
      this.data[i + 2] = color;
      this.data[i + 3] = 255;
      return;
    }
    const [r, g, b, a] = parseColor(color);
    this.data[i] = r;
    this.data[i + 1] = g;
    this.data[i + 2] = b;
    this.data[i + 3] = a;
  }

  crop(box) {
    const [x0, y0, x1, y1] = box;
    const img = new Image(x1 - x0, y1 - y0, this.mode, null);
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        img.putPixel(x - x0, y - y0, this.getPixel(x, y));
      }
    }
    return img;
  }

  getbbox() {
    let x0 = this.width, y0 = this.height, x1 = -1, y1 = -1;
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const i = (y * this.width + x) * 4;
        const a = this.mode === 'L' ? this.data[i] : this.data[i + 3];
        if (a > 0) {
          if (x < x0) x0 = x;
          if (y < y0) y0 = y;
          if (x > x1) x1 = x;
          if (y > y1) y1 = y;
        }
      }
    }
    return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
  }

  /**
   * 同步最近邻缩放。
   * 缩放倍数（目标/源）为整数比时按块拷贝（每源像素铺满 block 个目标像素），
   * 这样 156→64 这类非整数倍也按 Pillow 的“最近邻（整数倍块映射）”规则取样。
   */
  resizeNearest(width, height) {
    const out = new Image(width, height, this.mode, null);
    for (let y = 0; y < height; y += 1) {
      const sy = Math.min(this.height - 1, Math.floor(((y + 0.5) * this.height) / height));
      for (let x = 0; x < width; x += 1) {
        const sx = Math.min(this.width - 1, Math.floor(((x + 0.5) * this.width) / width));
        const si = (sy * this.width + sx) * 4;
        const di = (y * width + x) * 4;
        out.data[di] = this.data[si];
        out.data[di + 1] = this.data[si + 1];
        out.data[di + 2] = this.data[si + 2];
        out.data[di + 3] = this.data[si + 3];
      }
    }
    return out;
  }

  /** 平滑缩放（lanczos3，异步）。 */
  async resizeSmooth(width, height) {
    const { buf, channels } = this.rawBuffer();
    const resized = await sharp(buf, { raw: { width: this.width, height: this.height, channels } })
      .resize(width, height, { kernel: 'lanczos3', fit: 'fill' })
      .ensureAlpha()
      .raw()
      .toBuffer();
    const out = new Image(width, height, 'RGBA', null);
    out.data = new Uint8ClampedArray(resized.buffer, resized.byteOffset, resized.byteLength).slice();
    return out;
  }

  flipLeftRight() {
    const out = new Image(this.width, this.height, this.mode, null);
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const si = (y * this.width + x) * 4;
        const di = (y * this.width + (this.width - 1 - x)) * 4;
        out.data[di] = this.data[si];
        out.data[di + 1] = this.data[si + 1];
        out.data[di + 2] = this.data[si + 2];
        out.data[di + 3] = this.data[si + 3];
      }
    }
    return out;
  }

  /** 覆盖式写入，对应 Pillow paste(src, (x, y))；带 mask 时按 Pillow BLEND 混合。 */
  paste(src, x, y, mask = null) {
    for (let sy = 0; sy < src.height; sy += 1) {
      for (let sx = 0; sx < src.width; sx += 1) {
        const dx = x + sx;
        const dy = y + sy;
        if (dx < 0 || dy < 0 || dx >= this.width || dy >= this.height) continue;
        const si = (sy * src.width + sx) * 4;
        const di = (dy * this.width + dx) * 4;
        if (mask) {
          const m = mask.getPixel(sx, sy);
          for (let c = 0; c < 4; c += 1) {
            this.data[di + c] = div255(this.data[di + c] * (255 - m) + src.data[si + c] * m);
          }
        } else {
          this.data[di] = src.data[si];
          this.data[di + 1] = src.data[si + 1];
          this.data[di + 2] = src.data[si + 2];
          this.data[di + 3] = src.data[si + 3];
        }
      }
    }
    return this;
  }

  /** Pillow alpha_composite（src over dst，整数定点公式）。 */
  alphaComposite(src, x = 0, y = 0) {
    for (let sy = 0; sy < src.height; sy += 1) {
      for (let sx = 0; sx < src.width; sx += 1) {
        const dx = x + sx;
        const dy = y + sy;
        if (dx < 0 || dy < 0 || dx >= this.width || dy >= this.height) continue;
        const si = (sy * src.width + sx) * 4;
        const di = (dy * this.width + dx) * 4;
        const sa = src.data[si + 3];
        if (sa === 0) continue;
        const da = this.data[di + 3];
        const blend = da * (255 - sa);
        const outa255 = sa * 255 + blend;
        const coef1 = Math.floor((sa * 255 * 255 * 128) / outa255);
        const coef2 = 255 * 128 - coef1;
        for (let c = 0; c < 3; c += 1) {
          const t = src.data[si + c] * coef1 + this.data[di + c] * coef2;
          this.data[di + c] = (shiftDiv255(t + (0x80 << 7))) >> 7;
        }
        this.data[di + 3] = shiftDiv255(outa255 + 0x80);
      }
    }
    return this;
  }

  convert(mode) {
    if (mode === this.mode) return this.clone();
    const out = new Image(this.width, this.height, mode, null);
    out.data.set(this.data);
    if (mode === 'RGB') {
      for (let i = 0; i < out.data.length; i += 4) out.data[i + 3] = 255;
    }
    return out;
  }

  /** 最大值滤波（方形窗口 size），对应 ImageFilter.MaxFilter(size)。 */
  maxFilter(size) {
    const r = Math.floor(size / 2);
    const w = this.width, h = this.height;
    const src = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i += 1) src[i] = this.data[i * 4];
    const tmp = new Uint8ClampedArray(w * h);
    const out = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let m = 0;
        for (let dx = -r; dx <= r; dx += 1) {
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          const v = src[y * w + xx];
          if (v > m) m = v;
        }
        tmp[y * w + x] = m;
      }
    }
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let m = 0;
        for (let dy = -r; dy <= r; dy += 1) {
          const yy = Math.min(h - 1, Math.max(0, y + dy));
          const v = tmp[yy * w + x];
          if (v > m) m = v;
        }
        out[y * w + x] = m;
      }
    }
    const res = new Image(w, h, 'L', null);
    for (let i = 0; i < w * h; i += 1) {
      res.data[i * 4] = out[i];
      res.data[i * 4 + 1] = out[i];
      res.data[i * 4 + 2] = out[i];
      res.data[i * 4 + 3] = out[i];
    }
    return res;
  }

  /** 高斯模糊（可分离卷积，近似 ImageFilter.GaussianBlur）。 */
  gaussianBlur(radius) {
    const r = Math.max(1, Math.ceil(radius * 3));
    const kernel = [];
    let sum = 0;
    for (let i = -r; i <= r; i += 1) {
      const v = Math.exp(-(i * i) / (2 * radius * radius));
      kernel.push(v);
      sum += v;
    }
    for (let i = 0; i < kernel.length; i += 1) kernel[i] /= sum;
    const w = this.width, h = this.height;
    const src = this.data;
    const tmp = new Float32Array(src.length);
    const out = new Uint8ClampedArray(src.length);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        for (let c = 0; c < 4; c += 1) {
          let acc = 0;
          for (let k = -r; k <= r; k += 1) {
            const xx = Math.min(w - 1, Math.max(0, x + k));
            acc += src[(y * w + xx) * 4 + c] * kernel[k + r];
          }
          tmp[(y * w + x) * 4 + c] = acc;
        }
      }
    }
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        for (let c = 0; c < 4; c += 1) {
          let acc = 0;
          for (let k = -r; k <= r; k += 1) {
            const yy = Math.min(h - 1, Math.max(0, y + k));
            acc += tmp[(yy * w + x) * 4 + c] * kernel[k + r];
          }
          out[(y * w + x) * 4 + c] = Math.round(acc);
        }
      }
    }
    const res = new Image(w, h, this.mode, null);
    res.data.set(out);
    return res;
  }

  rawBuffer() {
    if (this.mode === 'RGB') {
      const buf = Buffer.alloc(this.width * this.height * 3);
      for (let i = 0, j = 0; i < this.data.length; i += 4, j += 3) {
        buf[j] = this.data[i];
        buf[j + 1] = this.data[i + 1];
        buf[j + 2] = this.data[i + 2];
      }
      return { buf, channels: 3 };
    }
    if (this.mode === 'L') {
      const buf = Buffer.alloc(this.width * this.height);
      for (let i = 0, j = 0; i < this.data.length; i += 4, j += 1) buf[j] = this.data[i];
      return { buf, channels: 1 };
    }
    return { buf: Buffer.from(this.data), channels: 4 };
  }

  async save(path) {
    await mkdirP(dirname(path), { recursive: true });
    const { buf, channels } = this.rawBuffer();
    let pipeline = sharp(buf, { raw: { width: this.width, height: this.height, channels } });
    if (path.endsWith('.webp')) {
      pipeline = pipeline.webp({ lossless: true, quality: 100, effort: 6 });
    } else {
      pipeline = pipeline.png();
    }
    await pipeline.toFile(path);
  }
}

/* ---------------------------------------------------------------- Pillow 绘制算法移植 */

const ROUND_UP = (f) => (f >= 0 ? Math.floor(f + 0.5) : -Math.floor(Math.abs(f) + 0.5));
const ROUND_DOWN = (f) => (f >= 0 ? Math.ceil(f - 0.5) : -Math.ceil(Math.abs(f) - 0.5));

function addEdge(x0, y0, x1, y1) {
  const e = { x0, y0, xmin: Math.min(x0, x1), xmax: Math.max(x0, x1), ymin: Math.min(y0, y1), ymax: Math.max(y0, y1) };
  e.dx = y0 === y1 ? 0 : (x1 - x0) / (y1 - y0);
  return e;
}

class Draw {
  constructor(image) {
    this.image = image;
  }

  _point(x, y, ink) {
    this.image.putPixel(x, y, ink);
  }

  _hline(x0, y, x1, ink) {
    if (y < 0 || y >= this.image.height) return;
    let a = x0;
    let b = x1;
    if (a >= this.image.width || b < 0) return;
    if (a < 0) a = 0;
    if (b >= this.image.width) b = this.image.width - 1;
    for (let x = a; x <= b; x += 1) this.image.putPixel(x, y, ink);
  }

  _line(x0, y0, x1, y1, ink) {
    let dx = x1 - x0;
    let dy = y1 - y0;
    let ys;
    if (dy < 0) { dy = -dy; ys = -1; } else if (dy === 0) {
      if (x1 > x0) this._hline(x0, y0, x1 - 1, ink);
      else if (x0 > x1) this._hline(x1 + 1, y0, x0, ink);
      return;
    } else ys = 1;
    let xs;
    if (dx < 0) { dx = -dx; xs = -1; } else xs = 1;
    if (dx === 0) {
      for (let i = 0; i < dy; i += 1) { this._point(x0, y0, ink); y0 += ys; }
      return;
    }
    const n = dx > dy ? dx : dy;
    if (dx > dy) {
      dy += dy;
      let e = dy - dx;
      dx += dx;
      for (let i = 0; i < n; i += 1) {
        this._point(x0, y0, ink);
        if (e >= 0) { y0 += ys; e -= dx; }
        e += dy;
        x0 += xs;
      }
    } else {
      dx += dx;
      let e = dx - dy;
      dy += dy;
      for (let i = 0; i < n; i += 1) {
        this._point(x0, y0, ink);
        if (e >= 0) { x0 += xs; e -= dy; }
        e += dx;
        y0 += ys;
      }
    }
  }

  _wideLine(x0, y0, x1, y1, ink, width) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    if (dx === 0 && dy === 0) { this._point(x0, y0, ink); return; }
    const big = Math.hypot(dx, dy);
    const small = (width - 1) / 2;
    const ratioMax = ROUND_UP(small) / big;
    const ratioMin = ROUND_DOWN(small) / big;
    const dxmin = ROUND_DOWN(ratioMin * dy);
    const dxmax = ROUND_DOWN(ratioMax * dy);
    const dymin = ROUND_DOWN(ratioMin * dx);
    const dymax = ROUND_DOWN(ratioMax * dx);
    this._polygonFill([
      [x0 - dxmin, y0 + dymax],
      [x1 - dxmin, y1 + dymax],
      [x1 + dxmax, y1 - dymin],
      [x0 + dxmax, y0 - dymin],
    ], ink);
  }

  _polygonFill(pts, ink) {
    const clean = pts.map(([x, y]) => [Math.trunc(x), Math.trunc(y)]);
    const edges = [];
    for (let i = 0; i < clean.length; i += 1) {
      const a = clean[i];
      const b = clean[(i + 1) % clean.length];
      edges.push(addEdge(a[0], a[1], b[0], b[1]));
    }
    if (edges.length <= 0) return;
    let ymin = this.image.height - 1;
    let ymax = 0;
    for (const e of edges) {
      if (e.ymin < ymin) ymin = e.ymin;
      if (e.ymax > ymax) ymax = e.ymax;
    }
    for (const e of edges) {
      if (e.ymin === e.ymax) this._hline(e.xmin, e.ymin, e.xmax, ink);
    }
    const active = edges.filter((e) => e.ymin !== e.ymax);
    if (ymin < 0) ymin = 0;
    if (ymax > this.image.height) ymax = this.image.height;
    for (let y = ymin; y <= ymax; y += 1) {
      const xs = [];
      for (const current of active) {
        if (y < current.ymin || y > current.ymax) continue;
        xs.push((y - current.y0) * current.dx + current.x0);
        if (y === current.ymax && y < ymax) xs.push(xs[xs.length - 1]);
      }
      xs.sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i += 2) {
        this._hline(ROUND_UP(xs[i - 1]), y, ROUND_DOWN(xs[i]), ink);
      }
    }
  }

  rectangle(xy, { fill = null, outline = null, width = 1 } = {}) {
    let [x0, y0, x1, y1] = xy.map((v) => Math.trunc(v));
    if (y0 > y1) { const t = y0; y0 = y1; y1 = t; }
    if (fill !== null) {
      for (let y = Math.max(0, y0); y <= Math.min(this.image.height - 1, y1); y += 1) {
        this._hline(x0, y, x1, fill);
      }
    }
    if (outline !== null && (fill === null || outline !== fill) && width !== 0) {
      let w = width;
      if (w === 0) w = 1;
      for (let i = 0; i < w; i += 1) {
        this._hline(x0, y0 + i, x1, outline);
        this._hline(x0, y1 - i, x1, outline);
        this._line(x1 - i, y0 + w, x1 - i, y1 - w + 1, outline);
        this._line(x0 + i, y0 + w, x0 + i, y1 - w + 1, outline);
      }
    }
  }

  line(xy, { fill = null, width = 1 } = {}) {
    const pts = Array.isArray(xy[0]) ? xy : [xy];
    let last = null;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x0, y0] = pts[i].map((v) => Math.trunc(v));
      const [x1, y1] = pts[i + 1].map((v) => Math.trunc(v));
      last = [x1, y1];
      if (width === 1) this._line(x0, y0, x1, y1, fill);
      else this._wideLine(x0, y0, x1, y1, fill, width);
    }
    // Pillow _draw_lines 在 width==1 时额外绘制最后一点
    if (width === 1 && last) this._point(last[0], last[1], fill);
  }

  polygon(xy, { fill = null, outline = null } = {}) {
    if (fill !== null) this._polygonFill(xy, fill);
    if (outline !== null) {
      const pts = xy.map(([x, y]) => [Math.trunc(x), Math.trunc(y)]);
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        this._line(a[0], a[1], b[0], b[1], outline);
      }
    }
  }

  ellipse(xy, { fill = null, outline = null, width = 1 } = {}) {
    const [x0, y0, x1, y1] = xy.map((v) => Math.trunc(v));
    if (fill !== null) this._ellipseNew(x0, y0, x1, y1, fill, 0);
    if (outline !== null && (fill === null || outline !== fill) && width !== 0) {
      this._ellipseNew(x0, y0, x1, y1, outline, width);
    }
  }

  /** Pillow ellipseNew：按椭圆状态机生成水平段。 */
  _ellipseNew(x0, y0, x1, y1, ink, outlineWidth) {
    const a = x1 - x0;
    const b = y1 - y0;
    if (a < 0 || b < 0) return;
    const w = outlineWidth === 0 ? a + b : outlineWidth;
    const st = makeEllipseState(a, b, w);
    while (true) {
      const seg = ellipseNext(st);
      if (seg === null) break;
      const [X0, Y, X1] = seg;
      this._hline(x0 + Math.trunc((X0 + a) / 2), y0 + Math.trunc((Y + b) / 2), x0 + Math.trunc((X1 + a) / 2), ink);
    }
  }

  arc(xy, start, end, { fill, width = 1 } = {}) {
    const [x0, y0, x1, y1] = xy.map((v) => Math.trunc(v));
    const a = x1 - x0;
    const b = y1 - y0;
    if (a < 0 || b < 0) return;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const rx = a / 2;
    const ry = b / 2;
    if (rx === 0 || ry === 0) return;
    const inRange = (px, py) => {
      const ang = (Math.atan2(py - cy, px - cx) * 180) / Math.PI;
      const norm = ((ang % 360) + 360) % 360;
      const s = (((start % 360) + 360) % 360);
      const e = (((end % 360) + 360) % 360);
      if (s === e) return false;
      if (s < e) return norm >= s && norm <= e;
      return norm >= s || norm <= e;
    };
    for (let yy = y0; yy <= y1; yy += 1) {
      const dy = (yy - cy) / ry;
      if (Math.abs(dy) > 1) continue;
      const half = rx * Math.sqrt(1 - dy * dy);
      const xl = Math.round(cx - half);
      const xr = Math.round(cx + half);
      const innerHalf = Math.max(0, rx - width);
      const ix = Math.sqrt(Math.max(0, 1 - dy * dy));
      const il = Math.round(cx - innerHalf * ix);
      const ir = Math.round(cx + innerHalf * ix);
      for (let px = Math.max(0, xl); px <= Math.min(this.image.width - 1, xr); px += 1) {
        if (px >= il && px <= ir) continue;
        if (inRange(px, yy)) this._hline(px, yy, px, fill);
      }
    }
  }
}

function quarterInit(a, b) {
  const s = { a, b, cx: 0, cy: 0, ex: 0, ey: 0, a2: 0, b2: 0, a2b2: 0, finished: false };
  if (a < 0 || b < 0) { s.finished = true; return s; }
  s.cx = a;
  s.cy = b % 2;
  s.ex = a % 2;
  s.ey = b;
  s.a2 = a * a;
  s.b2 = b * b;
  s.a2b2 = s.a2 * s.b2;
  return s;
}

function quarterDelta(s, x, y) {
  return Math.abs(s.a2 * y * y + s.b2 * x * x - s.a2b2);
}

function quarterNext(s) {
  if (s.finished) return null;
  const rx = s.cx;
  const ry = s.cy;
  if (s.cx === s.ex && s.cy === s.ey) {
    s.finished = true;
  } else {
    let nx = s.cx;
    let ny = s.cy + 2;
    let ndelta = quarterDelta(s, nx, ny);
    if (nx > 1) {
      let nd = quarterDelta(s, s.cx - 2, s.cy + 2);
      if (ndelta > nd) { nx = s.cx - 2; ny = s.cy + 2; ndelta = nd; }
      nd = quarterDelta(s, s.cx - 2, s.cy);
      if (ndelta > nd) { nx = s.cx - 2; ny = s.cy; }
    }
    s.cx = nx;
    s.cy = ny;
  }
  return { cx: rx, cy: ry };
}

function makeEllipseState(a, b, w) {
  const st = { bufcnt: 0, leftmost: a % 2, finished: false, stO: null, stI: null, py: 0, pr: 0, pl: 0, buf: [] };
  st.stO = quarterInit(a, b);
  const first = quarterNext(st.stO);
  if (w < 1 || first === null) {
    st.finished = true;
    return st;
  }
  st.pr = first.cx;
  st.py = first.cy;
  st.stI = quarterInit(a - 2 * (w - 1), b - 2 * (w - 1));
  st.pl = st.leftmost;
  return st;
}

function ellipseNext(st) {
  if (st.bufcnt === 0) {
    if (st.finished) return null;
    const y = st.py;
    let l = st.pl;
    const r = st.pr;
    let cx = 0, cy = 0, nextRet;
    while (true) {
      const p = quarterNext(st.stO);
      if (p === null) { nextRet = -1; break; }
      cx = p.cx; cy = p.cy;
      if (cy <= y) continue;
      nextRet = 0;
      break;
    }
    if (nextRet === -1) st.finished = true;
    else { st.pr = cx; st.py = cy; }
    while (true) {
      const p = quarterNext(st.stI);
      if (p === null) { nextRet = -1; break; }
      cx = p.cx; cy = p.cy;
      if (cy <= y) { l = cx; continue; }
      nextRet = 0;
      break;
    }
    st.pl = nextRet === -1 ? st.leftmost : cx;
    const leftVal = l;
    const push = (x0, yy, x1) => {
      st.buf.push([x0, yy, x1]);
    };
    if ((leftVal > 0 || leftVal < r) && y > 0) push(leftVal === 0 ? 2 : leftVal, y, r);
    if (y > 0) push(-r, y, -leftVal);
    if (leftVal > 0 || leftVal < r) push(leftVal === 0 ? 2 : leftVal, -y, r);
    push(-r, -y, -leftVal);
    st.bufcnt = st.buf.length;
  }
  st.bufcnt -= 1;
  const seg = st.buf.pop();
  return seg;
}

export function ImageDraw(image) {
  return new Draw(image);
}

/** 在画布上绘制文字（canvas 栅格化后覆盖写入像素）。 */
export function drawText(target, x, y, text, size, color, opts = {}) {
  const font = opts.font ?? pickFont();
  const canvas = createCanvas(Math.max(1, target.width), Math.max(1, target.height));
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = `${opts.bold ? 'bold ' : ''}${size}px "${font}"`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = opts.fillStyle ?? '#fff';
  ctx.fillText(text, Math.trunc(x), Math.trunc(y));
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const [r, g, b, a = 255] = parseColor(color);
  for (let yy = 0; yy < target.height; yy += 1) {
    for (let xx = 0; xx < target.width; xx += 1) {
      const m = img.data[(yy * target.width + xx) * 4 + 3];
      if (m === 0) continue;
      if (target.mode === 'L') {
        const old = target.data[(yy * target.width + xx) * 4];
        const v = Math.round((r * m) / 255);
        const val = Math.max(old, v);
        target.putPixel(xx, yy, val);
      } else {
        const i = (yy * target.width + xx) * 4;
        const al = (m / 255) * (a / 255);
        if (opts.replace === false) {
          target.data[i] = Math.round(r * al + target.data[i] * (1 - al));
          target.data[i + 1] = Math.round(g * al + target.data[i + 1] * (1 - al));
          target.data[i + 2] = Math.round(b * al + target.data[i + 2] * (1 - al));
        } else {
          target.data[i] = r;
          target.data[i + 1] = g;
          target.data[i + 2] = b;
          target.data[i + 3] = 255;
        }
      }
    }
  }
}

/** 用文字生成 L 画布（供点阵标题处理）。 */
export function textMask(text, fontPx, width, height, startX = 0, startY = 0) {
  const img = new Image(width, height, 'L', 0);
  drawText(img, startX, startY, text, fontPx, 255);
  return img;
}

/** 写出循环 GIF（量化到 255 色）。 */
export async function saveGif(path, frames, delayMs) {
  await mkdirP(dirname(path), { recursive: true });
  const gif = GIFEncoder();
  for (const frame of frames) {
    const rgba = new Uint8Array(frame.data.buffer, frame.data.byteOffset, frame.data.byteLength);
    const palette = quantize(rgba, 255, { format: 'rgb565' });
    const index = applyPalette(rgba, palette, 'rgb565');
    gif.writeFrame(index, frame.width, frame.height, { palette, delay: delayMs, repeat: 0, dispose: 2 });
  }
  gif.finish();
  await writeFileP(path, gif.bytes());
}
