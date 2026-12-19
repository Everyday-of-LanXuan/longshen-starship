/**
 * 生成《斗罗世界》史莱克城大图（像素风）。
 *
 * 布局（68×44 格，每格 16px，3 倍最近邻输出 3264×2112）：
 *   北：天空之城（云海浮岛）；城墙内自北向南：传灵塔、拍卖行、中央广场
 *   西北：史莱克学院（海神阁、教学楼、学院广场、宿舍）
 *   西南：海神湖（湖心岛、栈桥、石桥）
 *   东北：唐门（大殿、演武场、木人桩）
 *   东南：斗兽场（环形看台、沙地、双门）
 *   中南：商铺街（沿主干道两侧）
 * 用法：node tools/map/gen-shrek-city.ts
 * 输出：public/map/regions/shrek.png
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Image, ImageDraw, drawText, pickFont, type Color, type Draw } from '../lib/raster.ts';
import { Rng } from '../lib/rng.ts';
import { C, SPR } from './shrek-city-data.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT_PATH = join(ROOT, 'public', 'map', 'regions', 'shrek.png');

const TS = 16;
const PW = 68, PH = 44;
const W = PW * TS, H = PH * TS;
const SCALE = 3;

const rand = new Rng(20261218);

/** 画一个像素精灵（ASCI 映射到调色板），带 1px 描边与可选投影。 */
function drawSprite(spr: string[], x: number, y: number, pal: Record<string, Color>, shadow: boolean, tint: Record<string, Color> | null, d: Draw, img: Image): void {
  // 注意：tint 覆盖调色板颜色（即使调色板里没有该键，如 "F"/"I"，与配色表无关）
  const pts = new Map();
  for (let ry = 0; ry < spr.length; ry += 1) {
    const row = spr[ry];
    for (let rx = 0; rx < row.length; rx += 1) {
      const ch = row[rx];
      if (ch === '.') continue;
      let col = pal[ch] ?? C.ink;
      if (tint && ch in tint) col = tint[ch];
      pts.set(`${rx},${ry}`, col);
    }
  }
  if (pts.size === 0) return;
  if (shadow) {
    let maxX = 0;
    for (const k of pts.keys()) {
      const px = Number(k.split(',')[0]);
      if (px > maxX) maxX = px;
    }
    const w = maxX + 1;
    d.ellipse([x + 2, y + spr.length - 3, x + w - 2, y + spr.length + 1], { fill: [0, 0, 0] });
  }
  for (const k of pts.keys()) {
    const [px, py] = k.split(',').map(Number);
    for (let nx = px - 1; nx <= px + 1; nx += 1) {
      for (let ny = py - 1; ny <= py + 1; ny += 1) {
        if (!pts.has(`${nx},${ny}`)) {
          const xx = x + nx, yy = y + ny;
          if (xx >= 0 && xx < W && yy >= 0 && yy < H) img.putPixel(xx, yy, C.ink);
        }
      }
    }
  }
  for (const [k, col] of pts) {
    const [px, py] = k.split(',').map(Number);
    const xx = x + px, yy = y + py;
    if (xx >= 0 && xx < W && yy >= 0 && yy < H) img.putPixel(xx, yy, col);
  }
}

function makePal(): Record<string, Color> {
  return {
    R: C.roof, W: C.paper, D: C.wood_lo, S: C.stone, G: C.gold,
    T: C.wood_lo, L: C.wood, P: [244, 170, 206], F: C.roof_hi,
    Y: [255, 232, 150], A: C.awning_r, B: C.paper,
  };
}
const PAL = makePal();

class Scene {
  img: Image;
  d: Draw;
  blocked: boolean[][];

  constructor() {
    this.img = new Image(W, H, 'RGB', C.grass);
    this.d = ImageDraw(this.img);
    this.blocked = Array.from({ length: PH }, () => Array(PW).fill(false));
  }

  // --- 基础绘制
  rect(tx: number, ty: number, w: number, h: number, col: Color): void {
    this.d.rectangle([tx * TS, ty * TS, (tx + w) * TS - 1, (ty + h) * TS - 1], { fill: col });
  }

  box(x: number, y: number, w: number, h: number, col: Color): void {
    this.d.rectangle([x, y, x + w - 1, y + h - 1], { fill: col });
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, { fill = null, outline = null, width = 1 }: { fill?: Color | null; outline?: Color | null; width?: number } = {}): void {
    this.d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], { fill, outline, width });
  }

  px(x: number, y: number, col: Color): void {
    if (x >= 0 && x < W && y >= 0 && y < H) this.img.putPixel(x, y, col);
  }

  block(tx: number, ty: number, w = 1, h = 1): void {
    for (let y = ty; y < ty + h; y += 1) {
      for (let x = tx; x < tx + w; x += 1) {
        if (x >= 0 && x < PW && y >= 0 && y < PH) this.blocked[y][x] = true;
      }
    }
  }

  ground(base: Color, hi: Color, lo: Color): void {
    this.rect(0, 0, PW, PH, base);
    for (let ty = 0; ty < PH; ty += 1) {
      for (let tx = 0; tx < PW; tx += 1) {
        const x = tx * TS, y = ty * TS;
        if ((tx * 3 + ty * 5) % 4 === 0) this.box(x + 3, y + 5, 4, 1, hi);
        if ((tx * 5 + ty * 3) % 5 === 0) this.box(x + 9, y + 11, 3, 1, lo);
        if ((tx + ty) % 7 === 0) this.box(x + 12, y + 3, 2, 1, hi);
      }
    }
  }

  speckle(n: number, colors: readonly Color[], w = 2, h = 1): void {
    for (let i = 0; i < n; i += 1) {
      const x = rand.randrange(W);
      const y = rand.randrange(H);
      this.box(x, y, rand.choice([w, w, w + 1]), h, rand.choice(colors));
    }
  }

  // --- 铺装
  pave(tx: number, ty: number, w: number, h: number, base: Color | null = null, seam: Color | null = null, edge: Color | null = null): void {
    base = base || C.plaza;
    seam = seam || C.plaza_lo;
    edge = edge || C.stone_lo;
    const x0 = tx * TS, y0 = ty * TS, x1 = (tx + w) * TS - 1, y1 = (ty + h) * TS - 1;
    this.d.rectangle([x0, y0, x1, y1], { fill: base });
    for (let gx = tx; gx < tx + w; gx += 1) this.box(gx * TS, y0, 1, y1 - y0 + 1, seam);
    for (let gy = ty; gy < ty + h; gy += 1) this.box(x0, gy * TS, x1 - x0 + 1, 1, seam);
    if (edge !== null) this.d.rectangle([x0, y0, x1, y1], { outline: edge });
    this.block(tx, ty, w, h);
  }

  road(tx: number, ty: number, w: number, h: number): void {
    this.pave(tx, ty, w, h, C.plaza, C.plaza_lo, C.stone_lo);
    // 中线纹
    if (w >= 4) {
      const mid = tx * TS + Math.floor((w * TS) / 2);
      for (let yy = ty * TS + 6; yy < (ty + h) * TS - 4; yy += 14) this.box(mid - 1, yy, 3, 6, C.plaza_hi);
    }
    if (h >= 4) {
      const mid = ty * TS + Math.floor((h * TS) / 2);
      for (let xx = tx * TS + 6; xx < (tx + w) * TS - 4; xx += 14) this.box(xx, mid - 1, 6, 3, C.plaza_hi);
    }
  }

  // --- 水面
  water(cx: number, cy: number, rx: number, ry: number, deep: Color, mid: Color, { shore = null, foam = true }: { shore?: Color | null; foam?: boolean } = {}): void {
    for (let ty = 0; ty < PH; ty += 1) {
      for (let tx = 0; tx < PW; tx += 1) {
        const dx = (tx + 0.5 - cx / TS) / (rx / TS);
        const dy = (ty + 0.5 - cy / TS) / (ry / TS);
        const dist = dx * dx + dy * dy;
        if (dist < 0.72) {
          this.rect(tx, ty, 1, 1, deep);
          this.block(tx, ty);
        } else if (dist < 1.0) {
          this.rect(tx, ty, 1, 1, mid);
          this.block(tx, ty);
        } else if (dist < 1.1 && shore) {
          this.rect(tx, ty, 1, 1, shore);
        }
      }
    }
    if (foam) {
      for (let ty = 0; ty < PH; ty += 1) {
        for (let tx = 0; tx < PW; tx += 1) {
          if (this.blocked[ty][tx] && (tx + ty * 2) % 3 === 0) {
            this.box(tx * TS + 3, ty * TS + 6, 8, 1, C.foam);
            this.box(tx * TS + 7, ty * TS + 11, 6, 1, C.foam);
          }
        }
      }
    }
  }

  // --- 精灵
  sprite(name: string, tx: number, ty: number, { pal = null, dx = 0, dy = 0, shadow = true, tint = null }: { pal?: Record<string, Color> | null; dx?: number; dy?: number; shadow?: boolean; tint?: Record<string, Color> | null } = {}): void {
    const spr = (SPR as Record<string, string[]>)[name];
    if (!spr) return;
    drawSprite(spr, tx * TS + dx, ty * TS + dy, pal || PAL, shadow, tint, this.d, this.img);
  }

  tree(tx: number, ty: number, { dx = 0, dy = 0, big = true }: { dx?: number; dy?: number; big?: boolean } = {}): void {
    // 圆冠树：三层椭圆树冠 + 树干
    const x = tx * TS + dx, y = ty * TS + dy;
    const [w, h] = big ? [22, 24] : [16, 17];
    this.d.ellipse([x - Math.floor(w / 2) + 2, y + h - 10, x + Math.floor(w / 2) - 2, y + h - 4], { fill: [0, 0, 0] });
    this.box(x - 3, y + h - 14, 6, 11, C.trunk);
    this.box(x - 3, y + h - 14, 2, 11, [68, 48, 30]);
    // 描边圆冠
    for (const [rr, col] of [[[w + 6, h + 4], C.ink], [[w + 2, h], C.tree_lo], [[w - 2, h - 4], C.tree]]) {
      this.d.ellipse([x - Math.floor(rr[0] / 2), y - Math.floor(rr[1] / 2), x + Math.floor(rr[0] / 2), y + Math.floor(rr[1] / 2)], { fill: col });
    }
    this.d.ellipse([x - Math.floor(w / 4) - 2, y - Math.floor(h / 3), x + Math.floor(w / 4) - 2, y - Math.floor(h / 3) + 5], { fill: C.tree_hi });
    this.d.ellipse([x + 1, y - Math.floor(h / 4), x + Math.floor(w / 4), y + 2], { fill: C.tree_hi });
  }

  pine(tx: number, ty: number, { dx = 0, dy = 0 }: { dx?: number; dy?: number } = {}): void {
    const x = tx * TS + dx, y = ty * TS + dy;
    this.d.ellipse([x - 6, y + 16, x + 6, y + 20], { fill: [0, 0, 0] });
    this.box(x - 2, y + 8, 4, 9, C.trunk);
    for (const [i, [w, yy]] of [[16, 0], [20, 5], [24, 10]].entries()) {
      this.d.polygon([[x, y - 2 + yy], [x - Math.floor(w / 2), y + 10 + yy], [x + Math.floor(w / 2), y + 10 + yy]],
        { fill: i ? C.pine : C.pine_hi, outline: C.ink });
    }
  }

  label(text: string, x: number, y: number, size: number, fill: Color): void {
    for (const [ox, oy] of ([[1, 0], [-1, 0], [0, 1], [0, -1], [2, 2]] as const)) {
      drawText(this.img, x + ox, y + oy, text, size, C.ink, { font: pickFont() });
    }
    drawText(this.img, x, y, text, size, fill, { font: pickFont() });
  }
}

// ---------------------------------------------------------------- 各区域绘制

function skyAndSkycity(c: Scene) {
  // 顶部云海 + 天空之城浮岛
  for (let ty = 0; ty < 6; ty += 1) {
    const col = ty < 3 ? C.sky : C.sky_hi;
    c.rect(0, ty, PW, 1, col);
  }
  for (let i = 0; i < 60; i += 1) {
    const x = rand.randrange(-20, W);
    const y = rand.randrange(0, 6 * TS - 12);
    const w = rand.randrange(26, 70);
    const h = rand.randrange(8, 18);
    c.d.ellipse([x, y, x + w, y + h], { fill: rand.random() < 0.7 ? C.cloud : C.cloud_lo });
  }
  const cx = 52 * TS, cy = 42;
  const rx = Math.trunc(8.6 * TS), ry = Math.trunc(1.9 * TS);
  // 云托
  c.d.ellipse([cx - rx - 12, cy - ry + 6, cx + rx + 12, cy + ry + 18], { fill: C.cloud });
  c.d.ellipse([cx - rx - 4, cy - ry + 2, cx + rx + 4, cy + ry + 12], { fill: C.cloud_lo });
  // 浮岛与岛底倒锥岩石
  c.d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], { fill: C.grass, outline: C.ink, width: 3 });
  c.d.ellipse([cx - rx + 8, cy - ry + 5, cx + rx - 8, cy + ry - 8], { fill: C.grass_hi });
  for (let k = 0; k < 5; k += 1) {
    const w = Math.trunc(rx * (1 - k * 0.19));
    c.box(cx - w, cy + ry - 2 + k * 5, w * 2, 5, k % 2 === 0 ? C.stone_lo : C.stone);
  }
  c.box(cx - rx + 10, cy + ry - 4, rx * 2 - 20, 3, C.stone);
  // 神殿、塔、树
  c.sprite('pavilion', 51, 0, { dy: 2, tint: { R: C.gold } });
  c.sprite('pavilion', 53, 0, { dy: 2 });
  c.sprite('tower', 47, 0, { dy: 2 });
  c.sprite('tower', 57, 0, { dy: 2 });
  for (const [tx, ty] of ([[43, 1], [45, 2], [59, 1], [60, 2], [49, 0]] as const)) {
    c.tree(tx, ty, { dx: rand.randrange(-3, 4), dy: rand.randrange(-2, 2), big: false });
  }
  // 光梯：浮岛 → 城内
  for (let yy = cy + ry + 4; yy < 6 * TS + 2; yy += 8) {
    c.box(cx - 5, yy, 10, 3, [214, 236, 250]);
    c.box(cx - 2, yy + 3, 4, 4, C.gold);
  }
  c.d.ellipse([cx - 14, 6 * TS - 6, cx + 14, 6 * TS + 8], { fill: C.gold, outline: C.ink });
  c.label('天空之城', 41 * TS, 24, 15, [236, 240, 255]);
}

// ---------------------------------------------------------------- 大型建筑（程序化像素楼）

function bigHall(c: Scene, tx: number, ty: number, tw: number, th: number, { roof = null, roofHi = null, accent = null }: { roof?: Color | null; roofHi?: Color | null; accent?: Color | null } = {}) {
  // 重檐大殿：台基、立柱、纸窗、门洞与双层屋顶
  roof = roof || C.roof;
  roofHi = roofHi || C.roof_hi;
  accent = accent || C.gold;
  const x0 = tx * TS, y0 = ty * TS, w = tw * TS, h = th * TS;
  c.d.ellipse([x0 - 6, y0 + h - 12, x0 + w + 6, y0 + h + 8], { fill: [0, 0, 0] });
  const ph = 14;
  const wallTop = y0 + Math.trunc(h * 0.42);
  const wallBot = y0 + h - ph;
  // 台基与台阶
  c.box(x0 - 4, wallBot, w + 8, ph, C.stone);
  c.box(x0 - 4, wallBot, w + 8, 3, C.stone_hi);
  c.box(x0 - 4, y0 + h - 3, w + 8, 3, C.stone_lo);
  c.box(x0 + Math.floor(w / 2) - 18, y0 + h - 4, 36, 9, C.stone_hi);
  c.box(x0 + Math.floor(w / 2) - 14, y0 + h - 4, 28, 2, C.stone_lo);
  // 墙身与立柱
  c.box(x0 + 10, wallTop, w - 20, wallBot - wallTop, C.paper);
  c.d.rectangle([x0 + 10, wallTop, x0 + w - 11, wallBot - 1], { outline: C.wood_lo });
  const n = Math.max(3, Math.floor(tw / 2));
  for (let i = 0; i <= n; i += 1) {
    const cx = x0 + 12 + Math.trunc((i * (w - 24)) / n);
    c.box(cx - 2, wallTop, 4, wallBot - wallTop, C.wood);
    c.box(cx - 2, wallTop, 4, 4, C.wood_lo);
  }
  // 门洞
  const dx = x0 + Math.floor(w / 2);
  c.box(dx - 13, wallBot - 26, 26, 26, C.wood_lo);
  c.box(dx - 9, wallBot - 22, 18, 22, [56, 38, 24]);
  c.box(dx - 1, wallBot - 22, 2, 22, C.wood);
  // 重檐屋顶
  c.d.polygon([[x0 - 8, wallTop + 4], [x0 + w + 8, wallTop + 4], [x0 + w - 12, wallTop - 14], [x0 + 12, wallTop - 14]],
    { fill: roofHi, outline: C.ink });
  c.d.polygon([[x0 + 16, wallTop - 14], [x0 + w - 16, wallTop - 14], [x0 + w - 34, wallTop - 30], [x0 + 34, wallTop - 30]],
    { fill: roof, outline: C.ink });
  c.box(x0 + 34, wallTop - 34, w - 68, 6, accent);
  c.box(x0 + 28, wallTop - 40, 8, 12, accent);
  c.box(x0 + w - 36, wallTop - 40, 8, 12, accent);
  c.box(x0 + 16, wallTop - 12, w - 32, 2, [255, 214, 170]);
  // 匾额
  c.box(dx - 13, wallTop + 4, 26, 11, accent);
  c.box(dx - 10, wallTop + 6, 20, 7, C.roof_lo);
}

function bigTower(c: Scene, tx: number, ty: number, tw: number, th: number, { roof = null, roofHi = null, accent = null }: { roof?: Color | null; roofHi?: Color | null; accent?: Color | null } = {}) {
  // 高塔：塔刹、多层飞檐与窗带
  roof = roof || C.roof;
  roofHi = roofHi || C.roof_hi;
  accent = accent || C.gold;
  const x0 = tx * TS, y0 = ty * TS, w = tw * TS, h = th * TS;
  c.d.ellipse([x0 - 4, y0 + h - 10, x0 + w + 4, y0 + h + 6], { fill: [0, 0, 0] });
  const bodyTop = y0 + 22;
  c.box(x0 + 4, bodyTop, w - 8, h - 28, C.stone_hi);
  c.box(x0 + 4, bodyTop, 3, h - 28, C.stone);
  c.box(x0 + w - 9, bodyTop, 5, h - 28, C.stone);
  c.box(x0 + 2, y0 + h - 8, w - 4, 8, C.stone_lo);
  c.box(x0 + 2, y0 + h - 8, w - 4, 2, C.stone);
  const tiers = Math.max(2, Math.trunc((h - 34) / 44));
  const span = Math.max(1, Math.floor((h - 40) / tiers));
  for (let i = 0; i < tiers; i += 1) {
    const yy = bodyTop + 10 + i * span;
    c.box(x0 + 11, yy + 14, w - 22, 13, [120, 196, 228]);
    c.box(x0 + 11, yy + 14, w - 22, 3, [196, 236, 250]);
    c.box(x0 + Math.floor(w / 2) - 3, yy + 14, 6, 13, C.stone);
    c.box(x0 - 4, yy, w + 8, 7, roof);
    c.box(x0 - 4, yy, w + 8, 2, roofHi);
    c.box(x0 + 6, yy - 5, w - 12, 5, roofHi);
    c.box(x0 - 4, yy + 7, w + 8, 1, C.ink);
  }
  // 塔刹
  const cx = x0 + Math.floor(w / 2);
  c.d.polygon([[cx, y0 + 4], [cx - 14, y0 + 24], [cx + 14, y0 + 24]], { fill: roofHi, outline: C.ink });
  c.box(cx - 2, y0 - 2, 4, 14, accent);
  c.d.ellipse([cx - 6, y0 - 10, cx + 6, y0 + 2], { fill: accent, outline: C.ink });
  c.box(x0 - 6, bodyTop - 2, w + 12, 8, roof);
  c.box(x0 - 6, bodyTop - 2, w + 12, 2, roofHi);
}

function bigGate(c: Scene, tx: number, ty: number, tw = 5, th = 3, { roof = null }: { roof?: Color | null } = {}) {
  // 牌坊式门楼
  roof = roof || C.roof;
  const x0 = tx * TS, y0 = ty * TS, w = tw * TS, h = th * TS;
  c.d.ellipse([x0 - 4, y0 + h - 8, x0 + w + 4, y0 + h + 4], { fill: [0, 0, 0] });
  const pil = Math.floor(w / 5);
  for (const px of [x0, x0 + w - pil]) {
    c.box(px, y0 + 14, pil, h - 14, C.wood);
    c.box(px, y0 + 14, 3, h - 14, C.wood_lo);
    c.box(px - 2, y0 + h - 6, pil + 4, 6, C.stone);
    c.box(px - 2, y0 + h - 6, pil + 4, 2, C.stone_hi);
  }
  c.box(x0 - 2, y0 + 12, w + 4, 8, roof);
  c.box(x0 - 2, y0 + 12, w + 4, 2, C.roof_hi);
  c.box(x0, y0 + 2, w, 8, roof);
  c.box(x0 - 5, y0, w + 10, 5, C.roof_hi);
  c.box(x0 - 5, y0, w + 10, 1, C.ink);
  c.box(x0 + Math.floor(w / 2) - 14, y0 + 14, 28, 10, C.gold);
  c.box(x0 + Math.floor(w / 2) - 11, y0 + 16, 22, 6, C.roof_lo);
}

function bigShop(c: Scene, tx: number, ty: number, awning: Color | null = null) {
  // 沿街商铺：红瓦、条纹雨棚与招牌
  awning = awning || C.awning_r;
  const x0 = tx * TS, y0 = ty * TS;
  const w = 30, h = 30;
  c.d.ellipse([x0 - 2, y0 + h - 6, x0 + w + 2, y0 + h + 4], { fill: [0, 0, 0] });
  c.d.polygon([[x0 - 2, y0 + 12], [x0 + w + 2, y0 + 12], [x0 + w - 4, y0], [x0 + 4, y0]], { fill: C.roof_hi, outline: C.ink });
  c.box(x0 + 4, y0, w - 8, 2, C.roof);
  c.box(x0 + 2, y0 + 12, w - 4, h - 14, C.paper);
  c.d.rectangle([x0 + 2, y0 + 12, x0 + w - 3, y0 + h - 3], { outline: C.wood_lo });
  for (let i = 0; i < w - 4; i += 6) {
    const col = Math.floor(i / 6) % 2 === 0 ? awning : C.paper;
    c.box(x0 + 2 + i, y0 + 14, 4, 10, col);
  }
  c.box(x0 + 2, y0 + 13, w - 4, 1, C.ink);
  c.box(x0 + 2, y0 + 24, w - 4, 1, C.ink);
  c.box(x0 + Math.floor(w / 2) - 5, y0 + 21, 10, h - 23, C.wood_lo);
  c.box(x0 + Math.floor(w / 2) - 8, y0 + 3, 16, 6, C.gold);
  c.box(x0 + Math.floor(w / 2) - 6, y0 + 4, 12, 4, C.roof_lo);
}

function cityWall(c: Scene) {
  // 城墙：2..65 × 6..41，四门开口
  const x0 = 2, y0 = 6, x1 = 65, y1 = 41;
  const wallTile = (tx: number, ty: number): void => {
    const x = tx * TS, y = ty * TS;
    c.rect(tx, ty, 1, 1, C.stone_lo);
    c.box(x, y, TS, 5, C.stone);
    c.box(x, y, TS, 2, C.stone_hi);
    c.box(x + 2, y + 6, TS - 4, 6, C.stone);
    if (tx % 2 === 0) {
      c.box(x + 2, y - 2, 5, 5, C.stone_hi);
      c.box(x + 2, y - 2, 5, 1, C.ink);
    }
    c.box(x + TS - 1, y, 1, TS, C.stone_lo);
    c.box(x, y + TS - 1, TS, 1, C.ink);
  };
  for (let tx = x0; tx <= x1; tx += 1) {
    if (!(tx >= 32 && tx <= 35)) wallTile(tx, y0);
    if (!(tx >= 32 && tx <= 35)) wallTile(tx, y1);
  }
  for (let ty = y0; ty <= y1; ty += 1) {
    if (!(ty >= 21 && ty <= 24)) {
      wallTile(x0, ty);
      wallTile(x1, ty);
    }
  }
  c.block(x0, y0, x1 - x0 + 1, 1);
  c.block(x0, y1, x1 - x0 + 1, 1);
  c.block(x0, y0, 1, y1 - y0 + 1);
  c.block(x1, y0, 1, y1 - y0 + 1);
  // 四门：门楼 + 开口
  // 南门 / 北门
  for (const gx of [32]) {
    c.rect(gx, 41, 4, 1, C.plaza);
    c.sprite('gate', gx, 40, { dy: -2 });
    c.label('南门', gx * TS + 6, 42 * TS + 1, 12, [240, 230, 200]);
    c.rect(gx, 6, 4, 1, C.plaza);
    c.sprite('gate', gx, 5, { dy: -2 });
    c.label('北门', gx * TS + 6, 4 * TS, 12, [240, 230, 200]);
  }
  // 东西门
  for (const gy of [21]) {
    c.rect(2, gy, 1, 4, C.plaza);
    c.rect(65, gy, 1, 4, C.plaza);
    c.label('西门', 0, gy * TS + 20, 12, [240, 230, 200]);
    c.label('东门', 63 * TS - 2, gy * TS + 20, 12, [240, 230, 200]);
  }
}

function avenuesAndPlaza(c: Scene) {
  // 主干道（南北）与横街（东西）
  c.road(32, 7, 4, 34);
  c.road(3, 21, 62, 4);
  // 中央广场
  const cx = 33.5 * TS, cy = 22.5 * TS;
  c.d.ellipse([cx - 7.4 * TS, cy - 6.4 * TS, cx + 7.4 * TS, cy + 6.4 * TS], { fill: C.stone_lo });
  c.d.ellipse([cx - 7.0 * TS, cy - 6.0 * TS, cx + 7.0 * TS, cy + 6.0 * TS], { fill: C.plaza_hi });
  c.d.ellipse([cx - 5.6 * TS, cy - 4.8 * TS, cx + 5.6 * TS, cy + 4.8 * TS], { fill: C.plaza, outline: C.plaza_lo });
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6;
    const x1 = cx + Math.cos(a) * 2.2 * TS, y1 = cy + Math.sin(a) * 1.9 * TS;
    const x2 = cx + Math.cos(a) * 4.6 * TS, y2 = cy + Math.sin(a) * 4.0 * TS;
    c.d.line([[x1, y1], [x2, y2]], { fill: C.plaza_lo, width: 2 });
  }
  // 喷泉 / 海神像
  c.d.ellipse([cx - 30, cy - 26, cx + 30, cy + 26], { fill: C.stone, outline: C.ink, width: 2 });
  c.d.ellipse([cx - 24, cy - 20, cx + 24, cy + 20], { fill: C.water_mid, outline: C.water_lo, width: 2 });
  c.sprite('statue', 33, 21, { dx: 1, dy: -10 });
  c.box(cx - 16, cy + 14, 32, 5, C.stone_hi);
  // 广场四角灯柱
  for (const ang of [45, 135, 225, 315]) {
    const a = (ang * Math.PI) / 180;
    c.sprite('lamp', Math.trunc(33.5 + Math.cos(a) * 6.0), Math.trunc(22.5 + Math.sin(a) * 5.0));
  }
  c.label('中央广场', 30 * TS + 6, 24 * TS + 6, 12, [250, 244, 220]);
}

function academy(c: Scene) {
  // 西北：史莱克学院（海神阁、教学楼、学院广场、校门）
  // 海神阁：主殿 + 双塔
  bigHall(c, 6, 8, 12, 6);
  bigTower(c, 4, 7, 3, 10);
  bigTower(c, 17, 7, 3, 10);
  c.label('海神阁', 8 * TS + 2, 14 * TS + 5, 13, C.gold);
  // 教学楼
  bigHall(c, 22, 9, 8, 5, { roof: C.roof, roofHi: C.roof_hi });
  c.label('教学楼', 23 * TS, 13 * TS + 8, 10, [250, 244, 220]);
  // 学院广场
  c.pave(5, 16, 24, 3, C.plaza_hi, C.plaza, C.stone_lo);
  c.sprite('flag', 7, 16, { tint: { F: C.awning_b } });
  c.sprite('flag', 26, 16, { tint: { F: C.awning_b } });
  c.tree(28, 16, { dx: 0, dy: -2, big: false });
  c.tree(29, 14, { dx: -4, dy: -4, big: false });
  c.tree(27, 11, { dx: 2, dy: -2, big: false });
  // 校门牌坊（朝南）
  bigGate(c, 19, 18, 5, 3);
  c.label('史莱克学院', 4 * TS + 2, 7 * TS - 4, 15, [236, 246, 224]);
}

function seaGodLake(c: Scene) {
  // 西南：海神湖（湖心岛、栈桥、石桥）
  const cx = 15.5 * TS, cy = 32.5 * TS;
  const rx = 11.2 * TS, ry = 6.3 * TS;
  c.d.ellipse([cx - rx - 10, cy - ry - 10, cx + rx + 10, cy + ry + 10], { fill: C.sand_lo, outline: C.ink, width: 2 });
  c.water(cx, cy, rx, ry, C.water_deep, C.water_mid, { shore: C.sand, foam: true });
  for (let i = 0; i < 26; i += 1) {
    const a = rand.uniform(0, 2 * Math.PI);
    const rr = rand.uniform(0.25, 0.9);
    const x = Math.trunc(cx + Math.cos(a) * rx * rr);
    const y = Math.trunc(cy + Math.sin(a) * ry * rr);
    c.box(x, y, rand.choice([6, 9, 12]), 1, C.foam);
  }
  // 湖心岛（海神岛）
  c.d.ellipse([cx - 62, cy - 40, cx + 62, cy + 40], { fill: C.sand, outline: C.ink, width: 2 });
  c.d.ellipse([cx - 54, cy - 33, cx + 54, cy + 33], { fill: C.grass, outline: C.tree_lo, width: 2 });
  c.sprite('pavilion', 14, 31, { dy: -8, tint: { R: C.roof_hi } });
  c.tree(13, 33, { dx: 0, dy: -4, big: false });
  c.tree(18, 32, { dx: 2, dy: -2, big: false });
  c.label('海神岛', 14 * TS, 30 * TS - 2, 9, [255, 246, 220]);
  // 北岸栈桥 → 湖心岛
  for (let i = 0; i < 8; i += 1) {
    const yy = 24 * TS + 10 + i * 8;
    c.box(cx - 13, yy, 26, 6, i % 2 === 0 ? C.wood : C.wood_lo);
    c.box(cx - 13, yy, 26, 1, C.ink);
  }
  // 东岸石桥
  c.box(26 * TS - 4, cy - 12, 3 * TS + 6, 24, C.stone);
  c.box(26 * TS - 4, cy - 12, 3 * TS + 6, 3, C.stone_hi);
  c.box(26 * TS - 4, cy - 12, 3, 24, C.stone_lo);
  for (let i = 0; i < 6; i += 1) c.box(26 * TS - 4 + i * 10, cy - 10, 3, 20, C.stone_lo);
  // 荷花与芦苇
  for (const [tx, ty] of ([[7, 30], [10, 36], [20, 36], [23, 30], [9, 33], [22, 34], [17, 38]] as const)) c.sprite('lotus', tx, ty);
  for (const [tx, ty] of ([[5, 27], [6, 34], [24, 37], [25, 28], [19, 26]] as const)) c.sprite('reeds', tx, ty);
  c.label('海神湖', 6 * TS, 37 * TS + 2, 14, [200, 236, 255]);
}

function spiritTower(c: Scene) {
  // 北侧偏东：传灵塔与环形广场
  const cx = 41.5 * TS, cy = 13.0 * TS;
  c.d.ellipse([cx - 4.0 * TS, cy - 3.4 * TS, cx + 4.0 * TS, cy + 3.4 * TS], { fill: C.stone_lo, outline: C.ink, width: 2 });
  c.d.ellipse([cx - 3.5 * TS, cy - 2.9 * TS, cx + 3.5 * TS, cy + 2.9 * TS], { fill: C.plaza, outline: C.plaza_lo });
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    c.d.line([[cx + Math.cos(a) * 2.0 * TS, cy + Math.sin(a) * 1.6 * TS],
      [cx + Math.cos(a) * 3.2 * TS, cy + Math.sin(a) * 2.6 * TS]], { fill: C.plaza_lo, width: 2 });
  }
  bigTower(c, 40, 7, 3, 11);
  c.label('传灵塔', 37 * TS - 6, 7 * TS + 2, 13, [240, 232, 255]);
}

function auctionHouse(c: Scene) {
  // 拍卖行（传灵塔与唐门之间）
  bigHall(c, 45, 10, 5, 5, { roof: C.roof_hi, roofHi: C.roof });
  c.label('拍卖行', 45 * TS + 4, 8 * TS, 11, [250, 236, 196]);
}

function tangSect(c: Scene) {
  // 东北：唐门（大殿、演武场、木人桩、牌坊）
  bigHall(c, 51, 8, 12, 6, { roof: C.roof, roofHi: C.roof_hi });
  c.label('唐门', 52 * TS, 7 * TS - 2, 15, [255, 224, 210]);
  // 演武场
  c.pave(48, 15, 15, 4, C.plaza, C.plaza_lo, C.stone_lo);
  c.sprite('flag', 49, 15, { tint: { F: C.roof_hi } });
  c.sprite('flag', 61, 15, { tint: { F: C.roof_hi } });
  for (const [tx, ty] of ([[49, 16], [51, 17], [58, 16], [60, 17], [62, 16]] as const)) c.sprite('dummy', tx, ty);
  // 牌坊
  bigGate(c, 53, 19, 5, 3);
}

function colosseum(c: Scene) {
  // 东南：斗兽场（中心 52,31，外径 9.6×5.9 格）
  const cx = 52 * TS, cy = 31 * TS;
  const rx = Math.trunc(9.6 * TS), ry = Math.trunc(5.9 * TS);
  c.d.ellipse([cx - rx - 8, cy - ry - 4, cx + rx + 8, cy + ry + 12], { fill: [0, 0, 0] });
  c.d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], { fill: C.stone, outline: C.ink, width: 3 });
  c.d.ellipse([cx - rx + 8, cy - ry + 8, cx + rx - 8, cy + ry - 8], { fill: C.seat_hi, outline: C.ink, width: 2 });
  c.d.ellipse([cx - rx + 20, cy - ry + 18, cx + rx - 20, cy + ry - 18], { fill: C.seat, outline: C.ink, width: 2 });
  c.d.ellipse([cx - rx + 30, cy - ry + 26, cx + rx - 30, cy + ry - 26], { fill: C.seat_lo });
  for (let i = 0; i < 24; i += 1) {
    const a = (i * 2 * Math.PI) / 24;
    const x1 = cx + Math.cos(a) * (rx - 30), y1 = cy + Math.sin(a) * (ry - 26);
    const x2 = cx + Math.cos(a) * (rx - 8), y2 = cy + Math.sin(a) * (ry - 8);
    c.d.line([[x1, y1], [x2, y2]], { fill: C.seat_lo, width: 2 });
  }
  c.d.ellipse([cx - rx + 46, cy - ry + 34, cx + rx - 46, cy + ry - 34], { fill: C.sand_arena, outline: C.ink, width: 3 });
  c.d.ellipse([cx - rx + 62, cy - ry + 46, cx + rx - 62, cy + ry - 46], { fill: [236, 210, 150] });
  c.d.ellipse([cx - 14, cy - 9, cx + 14, cy + 9], { fill: C.sand_arena_lo, outline: C.roof_lo });
  c.box(cx - 2, cy - 8, 4, 16, C.gold);
  c.d.arc([cx - rx + 8, cy - ry + 8, cx + rx - 8, cy + ry - 8], 180, 360, { fill: C.stone_hi, width: 2 });
  for (const yy of [cy - ry - 6, cy + ry - 8]) {
    c.box(cx - 30, yy, 60, 12, C.stone_lo);
    c.box(cx - 30, yy, 60, 3, C.stone_hi);
    c.box(cx - 20, yy + 3, 40, 12, C.ink);
    c.d.arc([cx - 20, yy - 6, cx + 20, yy + 14], 180, 360, { fill: C.gold, width: 3 });
  }
  for (const ang of [30, 90, 150, 210, 270, 330]) {
    const a = (ang * Math.PI) / 180;
    const tx = Math.trunc(cx / TS + Math.cos(a) * 9.2);
    const ty = Math.trunc(cy / TS + Math.sin(a) * 5.7);
    c.sprite('flag', tx, ty, { tint: { F: C.awning_r } });
  }
  c.label('斗兽场', 48 * TS, 37 * TS - 2, 15, [255, 224, 196]);
}

function shops(c: Scene) {
  // 中轴两侧：商铺街（整齐的铺面与小摊）
  const cols = ['awning_r', 'awning_b', 'awning_g', 'awning_y'] as const;
  const rows = [26, 29, 32, 35];
  for (let i = 0; i < rows.length; i += 1) {
    const ty = rows[i];
    bigShop(c, 29, ty, C[cols[i]]);
    bigShop(c, 38, ty, C[cols[(i + 2) % 4]]);
    c.sprite('stall', 27, ty + 1, { tint: { A: C[cols[(i + 1) % 4]] } });
    c.sprite('stall', 40, ty + 1, { tint: { A: C[cols[(i + 3) % 4]] } });
  }
  c.sprite('crate', 31, 38);
  c.sprite('crate', 37, 38);
  c.label('商铺街', 36 * TS, 25 * TS + 2, 12, [255, 236, 190]);
}

function greenery(c: Scene) {
  // 城外树木（西、东、南边缘）
  for (const [tx, ty] of ([[0, 8], [0, 14], [0, 30], [0, 36], [1, 12], [1, 32], [1, 39],
    [66, 9], [66, 15], [66, 30], [66, 36], [67, 12], [67, 33], [67, 39]] as const)) {
    c.tree(tx, ty, { dx: rand.randrange(-4, 5), dy: rand.randrange(-6, 3), big: rand.random() < 0.6 });
  }
  for (const [tx, ty] of ([[3, 42], [8, 42], [14, 42], [22, 42], [26, 42], [40, 42], [46, 42], [54, 42], [61, 42], [64, 42]] as const)) {
    c.tree(tx, ty, { dx: rand.randrange(-4, 5), dy: rand.randrange(-2, 2), big: rand.random() < 0.5 });
  }
  // 灯柱
  for (const ty of [8, 12, 16, 20, 26, 30, 34, 38]) {
    c.sprite('lamp', 32, ty, { dx: -8, dy: -2 });
    c.sprite('lamp', 35, ty, { dx: 2, dy: -2 });
  }
  for (const tx of [6, 12, 18, 24, 42, 48, 54, 60]) c.sprite('lamp', tx, 21, { dx: 0, dy: -4 });
  // 草地小花
  c.speckle(60, [[210, 200, 120], [236, 170, 180]], 1, 1);
}

async function build(): Promise<void> {
  const c = new Scene();
  c.ground(C.grass, C.grass_hi, C.grass_lo);
  c.speckle(420, [C.grass_hi, C.grass_lo, [96, 160, 82]], 2, 1);

  skyAndSkycity(c);
  avenuesAndPlaza(c);
  academy(c);
  seaGodLake(c);
  spiritTower(c);
  auctionHouse(c);
  tangSect(c);
  colosseum(c);
  shops(c);
  cityWall(c);
  greenery(c);

  const big = c.img.resizeNearest(W * SCALE, H * SCALE);
  await big.save(OUT_PATH);
  console.log('saved', OUT_PATH, [W * SCALE, H * SCALE]);
}

await build();
