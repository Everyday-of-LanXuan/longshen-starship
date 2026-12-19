/**
 * 像素栅格与绘制工具（纯 Node）。
 * 供 tools/ 下的素材/地图生成脚本使用：RGBA/RGB/L 画布、矩形/线段/多边形/椭圆/弧、
 * 文字、最近邻/平滑缩放、裁剪、翻转、合成、最大值滤波、高斯模糊、PNG/WebP/GIF 读写。
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import sharp from 'sharp';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import gifenc from 'gifenc';

const { GIFEncoder, applyPalette, quantize } = gifenc;

export type Color = string | number | readonly number[];
export type Mode = 'RGBA' | 'RGB' | 'L';
export type Point = readonly number[];
export type Box = readonly number[];

export type DrawOptions = {
  fill?: Color | null;
  outline?: Color | null;
};

const FONT_CANDIDATES = [
  'Noto Serif CJK JP', 'Noto Sans CJK JP', 'WenQuanYi Micro Hei', 'Microsoft YaHei',
  'SimSun', 'Droid Sans Fallback', 'DejaVu Sans',
];

let cachedFont: string | null = null;
export function pickFont(): string {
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

export function parseColor(c: Color): [number, number, number, number] {
  if (typeof c === 'number') return [c, c, c, 255];
  if (typeof c === 'string') {
    const s = c.replace('#', '');
    if (s.length === 6) {
      return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16), 255];
    }
    return [0, 0, 0, 255];
  }
  if (c.length === 3) return [c[0] ?? 0, c[1] ?? 0, c[2] ?? 0, 255];
  return [c[0] ?? 0, c[1] ?? 0, c[2] ?? 0, c[3] ?? 255];
}

const shiftDiv255 = (a: number): number => ((a >> 8) + a) >> 8;
const div255 = (a: number): number => shiftDiv255(a + 128);

type Edge = { x0: number; y0: number; xmin: number; xmax: number; ymin: number; ymax: number; dx: number };

export class Image {
  readonly width: number;
  readonly height: number;
  readonly mode: Mode;
  data: Uint8ClampedArray;

  constructor(width: number, height: number, mode: Mode = 'RGBA', color: Color | null = [0, 0, 0, 0]) {
    this.width = width;
    this.height = height;
    this.mode = mode;
    this.data = new Uint8ClampedArray(width * height * 4);
    if (color !== null) this.fill(color);
  }

  static async open(path: string): Promise<Image> {
    const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const img = new Image(info.width, info.height, 'RGBA', null);
    img.data = new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength).slice();
    return img;
  }

  clone(): Image {
    const img = new Image(this.width, this.height, this.mode, null);
    img.data = this.data.slice();
    return img;
  }

  fill(color: Color): void {
    let r: number, g: number, b: number, a: number;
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

  getPixel(x: number, y: number): number[] | number {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    const i = (y * this.width + x) * 4;
    if (this.mode === 'L') return this.data[i] ?? 0;
    return [this.data[i] ?? 0, this.data[i + 1] ?? 0, this.data[i + 2] ?? 0, this.data[i + 3] ?? 0];
  }

  putPixel(x: number, y: number, color: Color): void {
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

  crop(box: Box): Image {
    const x0 = box[0] ?? 0;
    const y0 = box[1] ?? 0;
    const x1 = box[2] ?? this.width;
    const y1 = box[3] ?? this.height;
    const img = new Image(x1 - x0, y1 - y0, this.mode, null);
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const p = this.getPixel(x, y);
        if (typeof p === 'number') img.putPixel(x - x0, y - y0, p);
        else img.putPixel(x - x0, y - y0, p);
      }
    }
    return img;
  }

  getbbox(): Box | null {
    let x0 = this.width, y0 = this.height, x1 = -1, y1 = -1;
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const i = (y * this.width + x) * 4;
        const a = this.mode === 'L' ? (this.data[i] ?? 0) : (this.data[i + 3] ?? 0);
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

  /** 同步最近邻缩放（按目标像素中心取样，与 Pillow 一致）。 */
  resizeNearest(width: number, height: number): Image {
    const out = new Image(width, height, this.mode, null);
    for (let y = 0; y < height; y += 1) {
      const sy = Math.min(this.height - 1, Math.floor(((y + 0.5) * this.height) / height));
      for (let x = 0; x < width; x += 1) {
        const sx = Math.min(this.width - 1, Math.floor(((x + 0.5) * this.width) / width));
        const si = (sy * this.width + sx) * 4;
        const di = (y * width + x) * 4;
        out.data[di] = this.data[si] ?? 0;
        out.data[di + 1] = this.data[si + 1] ?? 0;
        out.data[di + 2] = this.data[si + 2] ?? 0;
        out.data[di + 3] = this.data[si + 3] ?? 0;
      }
    }
    return out;
  }

  /** 平滑缩放（lanczos3，异步）。 */
  async resizeSmooth(width: number, height: number): Promise<Image> {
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

  flipLeftRight(): Image {
    const out = new Image(this.width, this.height, this.mode, null);
    for (let y = 0; y < this.height; y += 1) {
      for (let x = 0; x < this.width; x += 1) {
        const si = (y * this.width + x) * 4;
        const di = (y * this.width + (this.width - 1 - x)) * 4;
        out.data[di] = this.data[si] ?? 0;
        out.data[di + 1] = this.data[si + 1] ?? 0;
        out.data[di + 2] = this.data[si + 2] ?? 0;
        out.data[di + 3] = this.data[si + 3] ?? 0;
      }
    }
    return out;
  }

  /** 覆盖式写入（不混合）。带 mask 时按 Pillow BLEND 公式混合。 */
  paste(src: Image, x: number, y: number, mask: Image | null = null): this {
    for (let sy = 0; sy < src.height; sy += 1) {
      for (let sx = 0; sx < src.width; sx += 1) {
        const dx = x + sx;
        const dy = y + sy;
        if (dx < 0 || dy < 0 || dx >= this.width || dy >= this.height) continue;
        const si = (sy * src.width + sx) * 4;
        const di = (dy * this.width + dx) * 4;
        if (mask) {
          const mv = mask.getPixel(sx, sy);
          const m = typeof mv === 'number' ? mv : (mv[0] ?? 0);
          for (let c = 0; c < 4; c += 1) {
            this.data[di + c] = div255((this.data[di + c] ?? 0) * (255 - m) + (src.data[si + c] ?? 0) * m);
          }
        } else {
          this.data[di] = src.data[si] ?? 0;
          this.data[di + 1] = src.data[si + 1] ?? 0;
          this.data[di + 2] = src.data[si + 2] ?? 0;
          this.data[di + 3] = src.data[si + 3] ?? 0;
        }
      }
    }
    return this;
  }

  /** src over dst 的 alpha 合成。 */
  alphaComposite(src: Image, x = 0, y = 0): this {
    for (let sy = 0; sy < src.height; sy += 1) {
      for (let sx = 0; sx < src.width; sx += 1) {
        const dx = x + sx;
        const dy = y + sy;
        if (dx < 0 || dy < 0 || dx >= this.width || dy >= this.height) continue;
        const si = (sy * src.width + sx) * 4;
        const di = (dy * this.width + dx) * 4;
        const sa = src.data[si + 3] ?? 0;
        if (sa === 0) continue;
        const da = this.data[di + 3] ?? 0;
        const blend = da * (255 - sa);
        const outa255 = sa * 255 + blend;
        const coef1 = Math.floor((sa * 255 * 255 * 128) / outa255);
        const coef2 = 255 * 128 - coef1;
        for (let c = 0; c < 3; c += 1) {
          const t = (src.data[si + c] ?? 0) * coef1 + (this.data[di + c] ?? 0) * coef2;
          this.data[di + c] = (shiftDiv255(t + (0x80 << 7))) >> 7;
        }
        this.data[di + 3] = shiftDiv255(outa255 + 0x80);
      }
    }
    return this;
  }

  convert(mode: Mode): Image {
    if (mode === this.mode) return this.clone();
    const out = new Image(this.width, this.height, mode, null);
    out.data.set(this.data);
    if (mode === 'RGB') {
      for (let i = 0; i < out.data.length; i += 4) out.data[i + 3] = 255;
    }
    return out;
  }

  /** 最大值滤波（方形窗口 size）。 */
  maxFilter(size: number): Image {
    const r = Math.floor(size / 2);
    const w = this.width, h = this.height;
    const src = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i += 1) src[i] = this.data[i * 4] ?? 0;
    const tmp = new Uint8ClampedArray(w * h);
    const out = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        let m = 0;
        for (let dx = -r; dx <= r; dx += 1) {
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          const v = src[y * w + xx] ?? 0;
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
          const v = tmp[yy * w + x] ?? 0;
          if (v > m) m = v;
        }
        out[y * w + x] = m;
      }
    }
    const res = new Image(w, h, 'L', null);
    for (let i = 0; i < w * h; i += 1) {
      const v = out[i] ?? 0;
      res.data[i * 4] = v;
      res.data[i * 4 + 1] = v;
      res.data[i * 4 + 2] = v;
      res.data[i * 4 + 3] = v;
    }
    return res;
  }

  /** 高斯模糊（可分离卷积）。 */
  gaussianBlur(radius: number): Image {
    const r = Math.max(1, Math.ceil(radius * 3));
    const kernel: number[] = [];
    let sum = 0;
    for (let i = -r; i <= r; i += 1) {
      const v = Math.exp(-(i * i) / (2 * radius * radius));
      kernel.push(v);
      sum += v;
    }
    for (let i = 0; i < kernel.length; i += 1) kernel[i] = (kernel[i] ?? 0) / sum;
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
            acc += (src[(y * w + xx) * 4 + c] ?? 0) * (kernel[k + r] ?? 0);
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
            acc += (tmp[(yy * w + x) * 4 + c] ?? 0) * (kernel[k + r] ?? 0);
          }
          out[(y * w + x) * 4 + c] = Math.round(acc);
        }
      }
    }
    const res = new Image(w, h, this.mode, null);
    res.data.set(out);
    return res;
  }

  rawBuffer(): { buf: Buffer; channels: 1 | 3 | 4 } {
    if (this.mode === 'RGB') {
      const buf = Buffer.alloc(this.width * this.height * 3);
      for (let i = 0, j = 0; i < this.data.length; i += 4, j += 3) {
        buf[j] = this.data[i] ?? 0;
        buf[j + 1] = this.data[i + 1] ?? 0;
        buf[j + 2] = this.data[i + 2] ?? 0;
      }
      return { buf, channels: 3 };
    }
    if (this.mode === 'L') {
      const buf = Buffer.alloc(this.width * this.height);
      for (let i = 0, j = 0; i < this.data.length; i += 4, j += 1) buf[j] = this.data[i] ?? 0;
      return { buf, channels: 1 };
    }
    return { buf: Buffer.from(this.data), channels: 4 };
  }

  async save(path: string): Promise<void> {
    await mkdir(dirname(path), { recursive: true });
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

/* ---------------------------------------------------------------- 矢量绘制 */

const ROUND_UP = (f: number): number => (f >= 0 ? Math.floor(f + 0.5) : -Math.floor(Math.abs(f) + 0.5));
const ROUND_DOWN = (f: number): number => (f >= 0 ? Math.ceil(f - 0.5) : -Math.ceil(Math.abs(f) - 0.5));

function addEdge(x0: number, y0: number, x1: number, y1: number): Edge {
  return {
    x0, y0,
    xmin: Math.min(x0, x1), xmax: Math.max(x0, x1),
    ymin: Math.min(y0, y1), ymax: Math.max(y0, y1),
    dx: y0 === y1 ? 0 : (x1 - x0) / (y1 - y0),
  };
}

export type LineOptions = { fill?: Color | null; width?: number };
export type EllipseOptions = { fill?: Color | null; outline?: Color | null; width?: number };

export class Draw {
  readonly image: Image;

  constructor(image: Image) {
    this.image = image;
  }

  private point(x: number, y: number, ink: Color): void {
    this.image.putPixel(x, y, ink);
  }

  private hline(x0: number, y: number, x1: number, ink: Color): void {
    if (y < 0 || y >= this.image.height) return;
    let a = x0;
    let b = x1;
    if (a >= this.image.width || b < 0) return;
    if (a < 0) a = 0;
    if (b >= this.image.width) b = this.image.width - 1;
    for (let x = a; x <= b; x += 1) this.image.putPixel(x, y, ink);
  }

  private line1(x0: number, y0: number, x1: number, y1: number, ink: Color): void {
    let dx = x1 - x0;
    let dy = y1 - y0;
    let ys: number;
    if (dy < 0) { dy = -dy; ys = -1; } else if (dy === 0) {
      if (x1 > x0) this.hline(x0, y0, x1 - 1, ink);
      else if (x0 > x1) this.hline(x1 + 1, y0, x0, ink);
      return;
    } else ys = 1;
    let xs: number;
    if (dx < 0) { dx = -dx; xs = -1; } else xs = 1;
    if (dx === 0) {
      for (let i = 0; i < dy; i += 1) { this.point(x0, y0, ink); y0 += ys; }
      return;
    }
    const n = dx > dy ? dx : dy;
    if (dx > dy) {
      dy += dy;
      let e = dy - dx;
      dx += dx;
      for (let i = 0; i < n; i += 1) {
        this.point(x0, y0, ink);
        if (e >= 0) { y0 += ys; e -= dx; }
        e += dy;
        x0 += xs;
      }
    } else {
      dx += dx;
      let e = dx - dy;
      dy += dy;
      for (let i = 0; i < n; i += 1) {
        this.point(x0, y0, ink);
        if (e >= 0) { x0 += xs; e -= dy; }
        e += dx;
        y0 += ys;
      }
    }
  }

  private wideLine(x0: number, y0: number, x1: number, y1: number, ink: Color, width: number): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    if (dx === 0 && dy === 0) { this.point(x0, y0, ink); return; }
    const big = Math.hypot(dx, dy);
    const small = (width - 1) / 2;
    const ratioMax = ROUND_UP(small) / big;
    const ratioMin = ROUND_DOWN(small) / big;
    const dxmin = ROUND_DOWN(ratioMin * dy);
    const dxmax = ROUND_DOWN(ratioMax * dy);
    const dymin = ROUND_DOWN(ratioMin * dx);
    const dymax = ROUND_DOWN(ratioMax * dx);
    this.polygonFill([
      [x0 - dxmin, y0 + dymax],
      [x1 - dxmin, y1 + dymax],
      [x1 + dxmax, y1 - dymin],
      [x0 + dxmax, y0 - dymin],
    ], ink);
  }

  private polygonFill(pts: readonly Point[], ink: Color): void {
    const clean = pts.map(([x, y]): Point => [Math.trunc(x ?? 0), Math.trunc(y ?? 0)]);
    const edges: Edge[] = [];
    for (let i = 0; i < clean.length; i += 1) {
      const a = clean[i];
      const b = clean[(i + 1) % clean.length];
      if (!a || !b) continue;
      edges.push(addEdge(a[0] ?? 0, a[1] ?? 0, b[0] ?? 0, b[1] ?? 0));
    }
    if (edges.length === 0) return;
    let ymin = this.image.height - 1;
    let ymax = 0;
    for (const e of edges) {
      if (e.ymin < ymin) ymin = e.ymin;
      if (e.ymax > ymax) ymax = e.ymax;
    }
    for (const e of edges) {
      if (e.ymin === e.ymax) this.hline(e.xmin, e.ymin, e.xmax, ink);
    }
    const active = edges.filter((e) => e.ymin !== e.ymax);
    if (ymin < 0) ymin = 0;
    if (ymax > this.image.height) ymax = this.image.height;
    for (let y = ymin; y <= ymax; y += 1) {
      const xs: number[] = [];
      for (const current of active) {
        if (y < current.ymin || y > current.ymax) continue;
        xs.push((y - current.y0) * current.dx + current.x0);
        const last = xs[xs.length - 1];
        if (y === current.ymax && y < ymax && last !== undefined) xs.push(last);
      }
      xs.sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i += 2) {
        const xa = xs[i - 1];
        const xb = xs[i];
        if (xa === undefined || xb === undefined) continue;
        this.hline(ROUND_UP(xa), y, ROUND_DOWN(xb), ink);
      }
    }
  }

  rectangle(xy: Box, opts: DrawOptions & { width?: number } = {}): void {
    const { fill = null, outline = null, width = 1 } = opts;
    const [x0, y1raw, x1, y1b] = xy.map((v) => Math.trunc(v)) as [number, number, number, number];
    let y0 = y1raw;
    let y1 = y1b;
    if (y0 > y1) { const t = y0; y0 = y1; y1 = t; }
    if (fill !== null) {
      for (let y = Math.max(0, y0); y <= Math.min(this.image.height - 1, y1); y += 1) {
        this.hline(x0, y, x1, fill);
      }
    }
    if (outline !== null && (fill === null || outline !== fill) && width !== 0) {
      const w = width === 0 ? 1 : width;
      for (let i = 0; i < w; i += 1) {
        this.hline(x0, y0 + i, x1, outline);
        this.hline(x0, y1 - i, x1, outline);
        this.line1(x1 - i, y0 + w, x1 - i, y1 - w + 1, outline);
        this.line1(x0 + i, y0 + w, x0 + i, y1 - w + 1, outline);
      }
    }
  }

  line(xy: readonly Point[] | Box, opts: LineOptions = {}): void {
    const { fill = null, width = 1 } = opts;
    const ink = fill;
    if (ink === null) return;
    const first: Point | number | undefined = xy[0];
    let pts: readonly Point[];
    if (Array.isArray(first)) {
      pts = xy as readonly Point[];
    } else {
      const flat = xy as Box;
      pts = [
        [flat[0] ?? 0, flat[1] ?? 0],
        [flat[2] ?? 0, flat[3] ?? 0],
      ];
    }
    let last: Point | null = null;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      if (!a || !b) continue;
      const x0 = Math.trunc(a[0] ?? 0), y0 = Math.trunc(a[1] ?? 0);
      const x1 = Math.trunc(b[0] ?? 0), y1 = Math.trunc(b[1] ?? 0);
      last = [x1, y1];
      if (width === 1) this.line1(x0, y0, x1, y1, ink);
      else this.wideLine(x0, y0, x1, y1, ink, width);
    }
    if (width === 1 && last) this.point(last[0] ?? 0, last[1] ?? 0, ink);
  }

  polygon(xy: readonly Point[], opts: DrawOptions = {}): void {
    const { fill = null, outline = null } = opts;
    if (fill !== null) this.polygonFill(xy, fill);
    if (outline !== null) {
      const pts = xy.map(([x, y]): Point => [Math.trunc(x ?? 0), Math.trunc(y ?? 0)]);
      for (let i = 0; i < pts.length; i += 1) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (!a || !b) continue;
        this.line1(a[0] ?? 0, a[1] ?? 0, b[0] ?? 0, b[1] ?? 0, outline);
      }
    }
  }

  ellipse(xy: Box, opts: EllipseOptions = {}): void {
    const { fill = null, outline = null, width = 1 } = opts;
    const [x0, y0, x1, y1] = xy.map((v) => Math.trunc(v)) as [number, number, number, number];
    if (fill !== null) this.ellipseNew(x0, y0, x1, y1, fill, 0);
    if (outline !== null && (fill === null || outline !== fill) && width !== 0) {
      this.ellipseNew(x0, y0, x1, y1, outline, width);
    }
  }

  private ellipseNew(x0: number, y0: number, x1: number, y1: number, ink: Color, outlineWidth: number): void {
    const a = x1 - x0;
    const b = y1 - y0;
    if (a < 0 || b < 0) return;
    const w = outlineWidth === 0 ? a + b : outlineWidth;
    const st = makeEllipseState(a, b, w);
    while (true) {
      const seg = ellipseNext(st);
      if (seg === null) break;
      const [X0, Y, X1] = seg;
      this.hline(x0 + Math.trunc((X0 + a) / 2), y0 + Math.trunc((Y + b) / 2), x0 + Math.trunc((X1 + a) / 2), ink);
    }
  }

  arc(xy: Box, start: number, end: number, opts: LineOptions = {}): void {
    const { fill = null, width = 1 } = opts;
    if (fill === null) return;
    const [x0, y0, x1, y1] = xy.map((v) => Math.trunc(v)) as [number, number, number, number];
    const a = x1 - x0;
    const b = y1 - y0;
    if (a < 0 || b < 0) return;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const rx = a / 2;
    const ry = b / 2;
    if (rx === 0 || ry === 0) return;
    const inRange = (px: number, py: number): boolean => {
      const ang = (Math.atan2(py - cy, px - cx) * 180) / Math.PI;
      const norm = ((ang % 360) + 360) % 360;
      const s = ((start % 360) + 360) % 360;
      const e = ((end % 360) + 360) % 360;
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
        if (inRange(px, yy)) this.hline(px, yy, px, fill);
      }
    }
  }
}

type QuarterState = {
  a: number; b: number; cx: number; cy: number; ex: number; ey: number;
  a2: number; b2: number; a2b2: number; finished: boolean;
};

function quarterInit(a: number, b: number): QuarterState {
  const s: QuarterState = { a, b, cx: 0, cy: 0, ex: 0, ey: 0, a2: 0, b2: 0, a2b2: 0, finished: false };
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

function quarterDelta(s: QuarterState, x: number, y: number): number {
  return Math.abs(s.a2 * y * y + s.b2 * x * x - s.a2b2);
}

function quarterNext(s: QuarterState): { cx: number; cy: number } | null {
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

type EllipseState = {
  bufcnt: number; leftmost: number; finished: boolean;
  stO: QuarterState; stI: QuarterState | null;
  py: number; pr: number; pl: number; buf: [number, number, number][];
};

function makeEllipseState(a: number, b: number, w: number): EllipseState {
  const st: EllipseState = {
    bufcnt: 0, leftmost: a % 2, finished: false, stO: quarterInit(a, b), stI: null,
    py: 0, pr: 0, pl: 0, buf: [],
  };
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

function ellipseNext(st: EllipseState): [number, number, number] | null {
  if (st.bufcnt === 0) {
    if (st.finished) return null;
    const y = st.py;
    let l = st.pl;
    const r = st.pr;
    let cx = 0, cy = 0, nextRet: number;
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
    while (st.stI) {
      const p = quarterNext(st.stI);
      if (p === null) { nextRet = -1; break; }
      cx = p.cx; cy = p.cy;
      if (cy <= y) { l = cx; continue; }
      nextRet = 0;
      break;
    }
    st.pl = nextRet === -1 ? st.leftmost : cx;
    const leftVal = l;
    if ((leftVal > 0 || leftVal < r) && y > 0) st.buf.push([leftVal === 0 ? 2 : leftVal, y, r]);
    if (y > 0) st.buf.push([-r, y, -leftVal]);
    if (leftVal > 0 || leftVal < r) st.buf.push([leftVal === 0 ? 2 : leftVal, -y, r]);
    st.buf.push([-r, -y, -leftVal]);
    st.bufcnt = st.buf.length;
  }
  st.bufcnt -= 1;
  return st.buf.pop() ?? null;
}

export function ImageDraw(image: Image): Draw {
  return new Draw(image);
}

export type TextOptions = { font?: string; bold?: boolean; replace?: boolean };

/** 在画布上绘制文字（canvas 栅格化后写入像素）。 */
export function drawText(target: Image, x: number, y: number, text: string, size: number, color: Color, opts: TextOptions = {}): void {
  const font = opts.font ?? pickFont();
  const canvas = createCanvas(Math.max(1, target.width), Math.max(1, target.height));
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = `${opts.bold ? 'bold ' : ''}${size}px "${font}"`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, Math.trunc(x), Math.trunc(y));
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const [r, g, b, a = 255] = parseColor(color);
  for (let yy = 0; yy < target.height; yy += 1) {
    for (let xx = 0; xx < target.width; xx += 1) {
      const m = img.data[(yy * target.width + xx) * 4 + 3] ?? 0;
      if (m === 0) continue;
      if (target.mode === 'L') {
        const old = target.data[(yy * target.width + xx) * 4] ?? 0;
        const v = Math.round((r * m) / 255);
        const val = Math.max(old, v);
        target.putPixel(xx, yy, val);
      } else {
        const i = (yy * target.width + xx) * 4;
        const al = (m / 255) * (a / 255);
        if (opts.replace === false) {
          target.data[i] = Math.round(r * al + (target.data[i] ?? 0) * (1 - al));
          target.data[i + 1] = Math.round(g * al + (target.data[i + 1] ?? 0) * (1 - al));
          target.data[i + 2] = Math.round(b * al + (target.data[i + 2] ?? 0) * (1 - al));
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

/** 写出循环 GIF（量化到 255 色）。 */
export async function saveGif(path: string, frames: readonly Image[], delayMs: number): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const gif = GIFEncoder();
  for (const frame of frames) {
    const rgba = new Uint8Array(frame.data.buffer, frame.data.byteOffset, frame.data.byteLength);
    const palette = quantize(rgba, 255, { format: 'rgb565' });
    const index = applyPalette(rgba, palette, 'rgb565');
    gif.writeFrame(index, frame.width, frame.height, { palette, delay: delayMs, repeat: 0, dispose: 2 });
  }
  gif.finish();
  await writeFile(path, gif.bytes());
}
