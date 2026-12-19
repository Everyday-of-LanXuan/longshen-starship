/**
 * 生成十区世界 Boss 的像素形象（每区一张 72×96×4 帧待机循环精灵表）。
 *
 * 输出：
 *   public/art/bosses/<region>.png   每张 288×96（4 帧 × 72×96）
 *   public/art/bosses.html           十区 Boss 一览（CSS 精灵动画 + 设定）
 *   （深渊圣君的明细预览仍是 public/art/boss.html；它的精灵表沿用 boss-shenyuan.png）
 * 用法：node tools/art/gen-region-bosses.ts
 */
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Image, ImageDraw, type Color, type Draw, type Point } from '../lib/raster.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT = join(ROOT, 'public', 'art', 'bosses');
const SRC_ART = join(ROOT, 'public', 'art');

const W = 72, H = 96, FRAMES = 4;
const BOB = [0, 1, 1, 0] as const;
const INK = [16, 10, 24, 255];
const WHITE = [248, 250, 253, 255];
const GOLD = [240, 202, 110, 255];
const GOLD_DK = [164, 122, 52, 255];

function r(d: Draw, x0: number, y0: number, x1: number, y1: number, c: Color): void {
  d.rectangle([x0, y0, x1, y1], { fill: c });
}

function e(d: Draw, cx: number, cy: number, rx: number, ry: number, c: Color, outline: Color | null = null, width = 1): void {
  d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], { fill: c, outline, width });
}

function p(d: Draw, pts: readonly Point[], c: Color, outline: Color | null = null): void {
  d.polygon(pts, { fill: c, outline });
}

function ln(d: Draw, pts: readonly Point[], c: Color, w = 1): void {
  d.line(pts, { fill: c, width: w });
}

// ============================================================ 1. 武魂平原 · 守擂斗罗·狂狮
function drawPlain(phase: number): Image {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(img);
  const b = (BOB[phase] ?? 0);
  const GOLD_L = [250, 210, 110, 255];
  const ORANGE = [226, 132, 44, 255];
  const ORANGE_DK = [150, 76, 28, 255];
  const TAN = [246, 206, 152, 255];
  const TAN_DK = [190, 132, 84, 255];
  const BROWN = [104, 62, 34, 255];
  const BROWN_DK = [66, 36, 20, 255];
  const RED = [224, 60, 56, 255];

  e(d, 36, 92, 26, 4, [0, 0, 0, 60]);
  // 腿与战靴
  for (const x0 of [25, 37]) {
    r(d, x0, 74 + b, x0 + 9, 88 + b, BROWN);
    r(d, x0, 80 + b, x0 + 9, 84 + b, GOLD_DK);
    r(d, x0 - 2, 86 + b, x0 + 12, 92 + b, GOLD_DK);
    r(d, x0 - 1, 86 + b, x0 + 10, 88 + b, GOLD);
  }
  // 躯干金甲
  r(d, 22, 46 + b, 50, 76 + b, GOLD_DK);
  r(d, 24, 48 + b, 48, 74 + b, GOLD);
  r(d, 24, 48 + b, 27, 74 + b, GOLD_L);
  r(d, 45, 50 + b, 48, 74 + b, GOLD_DK);
  r(d, 23, 60 + b, 49, 62 + b, ORANGE_DK);
  r(d, 33, 54 + b, 39, 62 + b, ORANGE);
  r(d, 35, 55 + b, 37, 61 + b, RED);
  r(d, 22, 68 + b, 50, 72 + b, BROWN_DK);
  r(d, 33, 68 + b, 39, 72 + b, GOLD_L);
  // 双臂 + 金拳
  for (const cx of [12, 60]) {
    e(d, cx, 58 + b, 9, 13, TAN_DK, INK);
    r(d, cx - 6, 50 + b, cx + 6, 54 + b, GOLD_DK);
    e(d, cx, 74 + b, 9, 8, GOLD, INK);
    e(d, cx - 2, 72 + b, 4, 3, GOLD_L);
  }
  // 鬃毛（放射尖刺）
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI * 2) / 16;
    const c1 = i % 2 === 0 ? ORANGE : GOLD_DK;
    p(d, [
      [36 + Math.cos(a - 0.22) * 19, 27 + b + Math.sin(a - 0.22) * 19],
      [36 + Math.cos(a) * 31, 27 + b + Math.sin(a) * 31],
      [36 + Math.cos(a + 0.22) * 19, 27 + b + Math.sin(a + 0.22) * 19],
    ], c1, INK);
  }
  e(d, 36, 27 + b, 22, 21, ORANGE, INK);
  e(d, 36, 27 + b, 18, 17, GOLD_L);
  // 耳
  e(d, 22, 14 + b, 5, 5, ORANGE, INK);
  e(d, 50, 14 + b, 5, 5, ORANGE, INK);
  // 脸
  e(d, 36, 28 + b, 14, 13, TAN, INK);
  e(d, 36, 34 + b, 9, 7, [252, 228, 190, 255]);
  // 眉眼（怒）
  ln(d, [[26, 22 + b], [33, 25 + b]], BROWN_DK, 2);
  ln(d, [[46, 22 + b], [39, 25 + b]], BROWN_DK, 2);
  r(d, 29, 26 + b, 33, 29 + b, WHITE);
  r(d, 39, 26 + b, 43, 29 + b, WHITE);
  r(d, 31, 26 + b, 32, 29 + b, RED);
  r(d, 41, 26 + b, 42, 29 + b, RED);
  r(d, 29, 26 + b, 33, 26 + b, BROWN_DK);
  r(d, 39, 26 + b, 43, 26 + b, BROWN_DK);
  // 鼻、嘴、獠牙
  p(d, [[33, 31 + b], [39, 31 + b], [36, 35 + b]], BROWN_DK);
  r(d, 31, 37 + b, 41, 38 + b, BROWN_DK);
  p(d, [[30, 38 + b], [32, 38 + b], [31, 42 + b]], WHITE);
  p(d, [[40, 38 + b], [42, 38 + b], [41, 42 + b]], WHITE);
  // 小王冠
  p(d, [[28, 13 + b], [30, 6 + b], [33, 11 + b], [36, 4 + b], [39, 11 + b], [42, 6 + b], [44, 13 + b]], GOLD, INK);
  r(d, 34, 10 + b, 38, 12 + b, RED);
  return img;
}

// ============================================================ 2. 星斗大森林 · 泰坦巨猿
function drawForest(phase: number): Image {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(img);
  const b = (BOB[phase] ?? 0);
  const BROWN = [122, 82, 48, 255];
  const BROWN_DK = [72, 46, 26, 255];
  const BROWN_L = [176, 128, 82, 255];
  const MOSS = [70, 138, 76, 255];
  const RED = [240, 76, 64, 255];

  e(d, 36, 92, 30, 4, [0, 0, 0, 60]);
  // 腿
  for (const x0 of [22, 38]) {
    r(d, x0, 76 + b, x0 + 12, 90 + b, BROWN_DK);
    r(d, x0 - 2, 86 + b, x0 + 15, 92 + b, BROWN_DK);
    r(d, x0, 84 + b, x0 + 13, 86 + b, MOSS);
  }
  // 巨大躯干
  e(d, 36, 60 + b, 24, 25, BROWN, INK);
  e(d, 36, 58 + b, 15, 17, BROWN_L);
  // 胸肌线
  ln(d, [[36, 46 + b], [36, 64 + b]], BROWN_DK, 2);
  ln(d, [[25, 54 + b], [36, 58 + b], [47, 54 + b]], BROWN_DK, 2);
  // 大臂 + 拳
  for (const cx of [10, 62]) {
    e(d, cx, 60 + b, 12, 19, BROWN, INK);
    e(d, cx, 78 + b, 10, 9, BROWN_DK, INK);
    r(d, cx - 6, 75 + b, cx + 6, 77 + b, BROWN_L);
    r(d, cx - 8, 80 + b, cx + 8, 83 + b, BROWN_L);
  }
  // 肩上的苔藓
  p(d, [[12, 42 + b], [26, 36 + b], [30, 42 + b], [22, 48 + b], [10, 50 + b]], MOSS);
  p(d, [[60, 42 + b], [46, 36 + b], [42, 42 + b], [50, 48 + b], [62, 50 + b]], MOSS);
  // 头
  e(d, 36, 28 + b, 14, 12, BROWN, INK);
  e(d, 36, 31 + b, 10, 8, BROWN_L);
  // 眉骨
  r(d, 26, 24 + b, 46, 26 + b, BROWN_DK);
  // 眼
  r(d, 30, 27 + b, 34, 30 + b, WHITE);
  r(d, 38, 27 + b, 42, 30 + b, WHITE);
  r(d, 32, 27 + b, 33, 30 + b, RED);
  r(d, 40, 27 + b, 41, 30 + b, RED);
  // 鼻、嘴、牙
  r(d, 34, 32 + b, 38, 34 + b, BROWN_DK);
  r(d, 29, 36 + b, 43, 39 + b, [52, 28, 18, 255]);
  r(d, 31, 36 + b, 33, 40 + b, WHITE);
  r(d, 39, 36 + b, 41, 40 + b, WHITE);
  // 耳
  e(d, 22, 26 + b, 4, 5, BROWN_DK, INK);
  e(d, 50, 26 + b, 4, 5, BROWN_DK, INK);
  // 头顶毛
  r(d, 32, 16 + b, 40, 19 + b, BROWN_DK);
  // 小眼睛红光
  r(d, 31, 28 + b, 32, 29 + b, [255, 190, 170, 255]);
  r(d, 39, 28 + b, 40, 29 + b, [255, 190, 170, 255]);
  return img;
}

// ============================================================ 3. 极北冰原 · 冰碧帝皇蝎
function drawIce(phase: number): Image {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(img);
  const b = (BOB[phase] ?? 0);
  const ICE = [146, 232, 246, 255];
  const ICE_L = [224, 250, 255, 255];
  const BLUE = [52, 154, 198, 255];
  const BLUE_DK = [26, 84, 122, 255];
  const PURPLE = [170, 110, 240, 255];

  e(d, 36, 91, 28, 4, [0, 0, 0, 50]);
  // 冰晶地面
  for (const [cx, w, h] of ([[8, 8, 14], [18, 6, 10], [54, 6, 12], [64, 9, 16]] as const)) {
    p(d, [[cx, 92], [cx - w / 2, 92], [cx, 92 - h], [cx + w / 2, 92]], cx < 36 ? ICE : [170, 240, 252, 255], BLUE_DK);
  }
  // 蝎尾（从身后弯到右上）
  const tail = [[42, 74 + b], [56, 66 + b], [63, 52 + b], [63, 36 + b], [56, 22 + b], [48, 14 + b]];
  for (let i = 0; i < tail.length - 1; i += 1) {
    ln(d, [tail[i], tail[i + 1]], BLUE_DK, 7);
    ln(d, [tail[i], tail[i + 1]], BLUE, 5);
    ln(d, [[tail[i][0] - 1, tail[i][1] - 1], [tail[i + 1][0] - 1, tail[i + 1][1] - 1]], ICE_L, 1);
  }
  // 尾刺
  p(d, [[48, 15 + b], [42, 4 + b], [52, 10 + b]], PURPLE, INK);
  r(d, 44, 6 + b, 46, 8 + b, [255, 214, 255, 255]);
  // 步足
  for (const [sx, sy, tx, ty] of ([[28, 56, 10, 80], [28, 64, 6, 86], [28, 72, 12, 90],
    [44, 56, 62, 80], [44, 64, 66, 86], [44, 72, 60, 90]] as const)) {
    ln(d, [[sx, sy + b], [tx, ty]], BLUE_DK, 3);
    ln(d, [[sx, sy + b], [tx, ty]], BLUE, 2);
  }
  // 双螯
  for (const [sign, cx] of ([[-1, 12], [1, 60]] as const)) {
    ln(d, [[36 + sign * 14, 50 + b], [cx, 50 + b]], BLUE_DK, 5);
    e(d, cx, 48 + b, 9, 7, BLUE, INK);
    e(d, cx - sign * 2, 45 + b, 5, 3, ICE_L);
    // 钳口缺口
    p(d, [[cx + sign * 7, 44 + b], [cx + sign * 13, 40 + b], [cx + sign * 12, 50 + b], [cx + sign * 7, 52 + b]], ICE, BLUE_DK);
    e(d, cx + sign * 12, 46 + b, 3, 4, ICE_L, BLUE_DK);
  }
  // 身体分节
  for (const [i, [cy, rx, ry]] of [[78, 13, 7], [70, 15, 8], [61, 16, 8], [52, 15, 8], [44, 13, 8]].entries()) {
    e(d, 36, cy + b, rx, ry, i % 2 ? BLUE_DK : BLUE, INK);
    e(d, 36 - 3, cy - 2 + b, rx - 6, ry - 4, i % 2 ? ICE_L : ICE);
  }
  // 头
  e(d, 36, 34 + b, 11, 8, ICE, INK);
  e(d, 36, 32 + b, 8, 4, ICE_L);
  r(d, 28, 33 + b, 31, 36 + b, [40, 80, 120, 255]);
  r(d, 41, 33 + b, 44, 36 + b, [40, 80, 120, 255]);
  r(d, 29, 34 + b, 30, 35 + b, PURPLE);
  r(d, 42, 34 + b, 43, 35 + b, PURPLE);
  // 鳌牙
  p(d, [[31, 40 + b], [33, 40 + b], [32, 44 + b]], ICE_L, BLUE_DK);
  p(d, [[39, 40 + b], [41, 40 + b], [40, 44 + b]], ICE_L, BLUE_DK);
  // 冰晶闪光
  if (phase % 2 === 0) {
    r(d, 10, 30, 11, 31, ICE_L);
    r(d, 62, 28, 63, 29, ICE_L);
  }
  return img;
}

// ============================================================ 4. 永恒之城 · 风雷翼王
function drawSky(phase: number): Image {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(img);
  const b = (BOB[phase] ?? 0);
  const VIOLET = [106, 88, 214, 255];
  const VIOLET_DK = [56, 42, 132, 255];
  const VIOLET_L = [166, 150, 250, 255];
  const CYAN = [126, 224, 248, 255];
  const WHITE = [246, 250, 255, 255];
  const GOLD_B = [250, 196, 70, 255];
  const BOLT = [255, 232, 120, 255];

  e(d, 36, 92, 20, 4, [0, 0, 0, 50]);
  const flap = ([-2, 1, 0, -1][phase] ?? 0);
  // 翅膀
  const left = [[32, 42 + b], [22, 30 + b + flap], [6, 12 + b + flap], [10, 27 + b], [2, 26 + b + flap],
    [12, 38 + b], [6, 48 + b + flap], [18, 46 + b], [16, 56 + b], [26, 52 + b]];
  const right = left.map(([x, y]) => [72 - x, y]);
  p(d, left, VIOLET, VIOLET_DK);
  p(d, right, VIOLET, VIOLET_DK);
  // 翼羽高光
  for (const pts of [
    [[24, 32 + b], [9, 16 + b + flap]],
    [[22, 36 + b], [8, 28 + b + flap]],
    [[20, 42 + b], [10, 40 + b + flap]],
  ]) {
    ln(d, pts, CYAN, 1);
    ln(d, pts.map(([x, y]) => [72 - x, y]), CYAN, 1);
  }
  // 闪电
  if (phase % 2 === 0) {
    ln(d, [[8, 58], [13, 64], [9, 68], [15, 74]], BOLT, 2);
    ln(d, [[64, 58], [59, 64], [63, 68], [57, 74]], BOLT, 2);
  } else {
    ln(d, [[10, 60], [14, 66], [11, 70]], BOLT, 2);
    ln(d, [[62, 60], [58, 66], [61, 70]], BOLT, 2);
  }
  // 尾羽
  p(d, [[31, 68 + b], [41, 68 + b], [46, 90 + b], [37, 82 + b], [36, 92 + b], [33, 82 + b], [26, 90 + b]], VIOLET_DK, INK);
  ln(d, [[36, 72 + b], [36, 86 + b]], VIOLET_L, 1);
  // 身体
  e(d, 36, 56 + b, 13, 17, VIOLET, INK);
  e(d, 36, 58 + b, 8, 11, WHITE);
  e(d, 36, 62 + b, 6, 6, [206, 230, 246, 255]);
  // 头
  e(d, 36, 30 + b, 11, 10, WHITE, INK);
  // 冠羽
  for (const [dx, dy] of [[-7, -6], [0, -10], [7, -6]] as const) {
    void dy;
    p(d, [[36 + dx, 22 + b], [36 + dx * 1.5 - 2, 10 + b], [36 + dx * 0.6 + 2, 20 + b]], VIOLET_L, VIOLET_DK);
  }
  // 喙
  p(d, [[36, 34 + b], [29, 39 + b], [37, 42 + b], [40, 38 + b]], GOLD_B, INK);
  // 眼
  r(d, 30, 27 + b, 34, 30 + b, [24, 22, 44, 255]);
  r(d, 38, 27 + b, 42, 30 + b, [24, 22, 44, 255]);
  r(d, 32, 28 + b, 33, 29 + b, CYAN);
  r(d, 40, 28 + b, 41, 29 + b, CYAN);
  // 眉
  ln(d, [[27, 25 + b], [34, 27 + b]], VIOLET_DK, 2);
  ln(d, [[45, 25 + b], [38, 27 + b]], VIOLET_DK, 2);
  return img;
}

// ============================================================ 5. 荒古战场 · 断剑战将
function drawBattle(phase: number): Image {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(img);
  const b = (BOB[phase] ?? 0);
  const STEEL = [132, 142, 164, 255];
  const STEEL_DK = [72, 80, 102, 255];
  const STEEL_L = [206, 214, 228, 255];
  const TEAL = [110, 232, 204, 255];
  const TEAL_DK = [40, 120, 110, 255];
  const RED_DK = [120, 34, 48, 255];
  const RED = [196, 60, 72, 255];
  const GOLD_B = [236, 196, 112, 255];

  // 残破披风
  p(d, [[24, 40 + b], [10, 60 + b], [4, 84 + b], [14, 78 + b], [18, 90 + b], [26, 82 + b],
    [34, 92 + b], [42, 84 + b], [50, 90 + b], [56, 78 + b], [68, 84 + b], [62, 60 + b], [48, 40 + b]],
  RED_DK, INK);
  ln(d, [[12, 62 + b], [8, 80 + b]], RED, 2);
  ln(d, [[60, 62 + b], [64, 80 + b]], RED, 2);
  // 幽灵下摆
  const w = ([0, 2, 1, 0][phase] ?? 0);
  p(d, [[26, 72 + b], [46, 72 + b], [44, 86 + w], [38, 80 + w], [36, 94 + w], [32, 84 + w], [26, 90 + w]], TEAL_DK, INK);
  p(d, [[30, 74 + b], [42, 74 + b], [38, 84 + w], [35, 86 + w], [31, 82 + w]], TEAL);
  // 躯干铠甲
  e(d, 36, 58 + b, 16, 18, STEEL_DK, INK);
  e(d, 36, 56 + b, 12, 14, STEEL);
  ln(d, [[36, 44 + b], [36, 62 + b]], STEEL_DK, 2);
  ln(d, [[26, 52 + b], [36, 56 + b], [46, 52 + b]], STEEL_L, 1);
  r(d, 24, 64 + b, 48, 68 + b, RED_DK);
  r(d, 34, 65 + b, 38, 68 + b, GOLD_B);
  // 肩甲
  e(d, 20, 46 + b, 9, 7, STEEL_DK, INK);
  e(d, 52, 46 + b, 9, 7, STEEL_DK, INK);
  p(d, [[12, 44 + b], [8, 32 + b], [18, 40 + b]], STEEL, INK);
  p(d, [[60, 44 + b], [64, 32 + b], [54, 40 + b]], STEEL, INK);
  // 左臂与护手
  r(d, 12, 50 + b, 20, 64 + b, STEEL);
  r(d, 10, 62 + b, 22, 68 + b, STEEL_DK);
  // 右手持断剑
  p(d, [[58, 50 + b], [66, 50 + b], [67, 22 + b], [65, 14 + b], [62, 24 + b], [60, 18 + b], [58, 28 + b]], STEEL, INK);
  ln(d, [[60, 48 + b], [62, 22 + b]], STEEL_L, 1);
  r(d, 56, 48 + b, 68, 52 + b, GOLD_B);
  r(d, 60, 42 + b, 64, 48 + b, GOLD_B);
  r(d, 52, 56 + b, 62, 64 + b, STEEL_DK);
  // 头盔
  e(d, 36, 26 + b, 11, 11, STEEL, INK);
  e(d, 36, 24 + b, 9, 7, STEEL_L);
  // 面甲缝与幽光眼
  r(d, 27, 26 + b, 45, 28 + b, [18, 20, 32, 255]);
  r(d, 30, 26 + b, 33, 28 + b, phase % 2 === 0 ? TEAL : WHITE);
  r(d, 39, 26 + b, 42, 28 + b, phase % 2 === 0 ? TEAL : WHITE);
  r(d, 33, 30 + b, 39, 33 + b, STEEL_DK);
  r(d, 35, 30 + b, 37, 33 + b, [44, 48, 64, 255]);
  // 红缨
  for (const i of [-8, -3, 3, 8]) {
    ln(d, [[36, 16 + b], [36 + i, 6 + b]], RED, 3);
  }
  // 断剑寒光
  if (phase % 2 === 0) r(d, 63, 18 + b, 64, 20 + b, WHITE);
  return img;
}

// ============================================================ 6. 幽冥沼泽 · 碧磷蛇皇
function drawSwamp(phase: number): Image {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(img);
  const b = (BOB[phase] ?? 0);
  const GREEN = [74, 170, 86, 255];
  const GREEN_DK = [30, 94, 50, 255];
  const GREEN_L = [150, 222, 110, 255];
  const YELLOW = [250, 226, 110, 255];
  const PURPLE = [176, 110, 222, 255];
  const PURPLE_DK = [100, 52, 150, 255];
  const RED_T = [220, 70, 70, 255];

  // 沼泽气泡
  for (const [cx, cy, rr] of ([[8, 80, 3], [64, 74, 4], [60, 88, 2], [10, 90, 2]] as const)) {
    const cy2 = cy - ((phase * 2) % 6);
    e(d, cx, cy2, rr, rr, [60, 120, 90, 200], [120, 180, 140, 255]);
  }
  e(d, 36, 93, 28, 4, [0, 0, 0, 60]);
  // 盘身
  e(d, 36, 84 + b, 26, 9, GREEN_DK, INK);
  e(d, 36, 82 + b, 22, 6, GREEN);
  e(d, 34, 74 + b, 20, 8, GREEN_DK, INK);
  e(d, 34, 72 + b, 17, 5, GREEN);
  e(d, 40, 64 + b, 15, 7, GREEN_DK, INK);
  e(d, 40, 62 + b, 12, 4, GREEN_L);
  // 鳞纹
  for (const [cx, cy] of ([[26, 84], [36, 82], [46, 82], [28, 74], [40, 72], [32, 64], [45, 64]] as const)) {
    r(d, cx, cy + b, cx + 2, cy + 1 + b, (cx + cy) % 3 ? GREEN_L : YELLOW);
  }
  // 立起的颈
  p(d, [[29, 62 + b], [43, 62 + b], [42, 36 + b], [30, 36 + b]], GREEN, INK);
  for (let yy = 42; yy < 60; yy += 7) r(d, 33, yy + b, 39, yy + 2 + b, GREEN_L);
  // 颈侧
  r(d, 29, 38 + b, 32, 60 + b, GREEN_DK);
  // 展开的蛇兜
  const hood = [[36, 20 + b], [52, 24 + b], [64, 38 + b], [58, 56 + b], [46, 54 + b], [36, 50 + b],
    [26, 54 + b], [14, 56 + b], [8, 38 + b], [20, 24 + b]];
  p(d, hood, GREEN_DK, INK);
  const inner = [[36, 24 + b], [49, 28 + b], [58, 40 + b], [53, 52 + b], [43, 50 + b], [36, 46 + b],
    [29, 50 + b], [19, 52 + b], [14, 40 + b], [23, 28 + b]];
  p(d, inner, GREEN);
  // 蛇兜眼斑
  for (const cx of [21, 51]) {
    e(d, cx, 40 + b, 5, 5, YELLOW, GREEN_DK);
    r(d, cx - 1, 39 + b, cx + 1, 41 + b, [40, 40, 26, 255]);
    r(d, cx - 1, 39 + b, cx, 40 + b, [255, 250, 200, 255]);
  }
  // 头
  e(d, 36, 26 + b, 10, 8, GREEN_L, INK);
  r(d, 28, 23 + b, 31, 27 + b, YELLOW);
  r(d, 41, 23 + b, 44, 27 + b, YELLOW);
  r(d, 29, 24 + b, 30, 27 + b, [30, 30, 20, 255]);
  r(d, 42, 24 + b, 43, 27 + b, [30, 30, 20, 255]);
  // 信子（分叉摆动）
  const tx = ([0, 2, 0, -2][phase] ?? 0);
  ln(d, [[36, 32 + b], [36, 36 + b], [36 + tx, 39 + b]], RED_T, 2);
  ln(d, [[36 + tx, 39 + b], [35 + tx, 41 + b]], RED_T, 1);
  ln(d, [[36 + tx, 39 + b], [38 + tx, 41 + b]], RED_T, 1);
  // 毒液滴
  for (let i = 0; i < 2; i += 1) {
    const cx = [28, 44][i];
    const dy = (phase + i) % 3;
    e(d, cx, 46 + b + dy * 2, 2, 3, PURPLE, PURPLE_DK);
  }
  return img;
}

// ============================================================ 7. 落日火山 · 火龙王·赤王
function drawVolcano(phase: number): Image {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(img);
  const b = (BOB[phase] ?? 0);
  const RED = [206, 66, 44, 255];
  const RED_DK = [112, 30, 24, 255];
  const ORANGE = [242, 138, 44, 255];
  const ORANGE_L = [255, 208, 120, 255];
  const GOLD_B = [250, 214, 90, 255];
  const YELLOW = [255, 238, 130, 255];
  const DARK = [56, 20, 18, 255];

  e(d, 36, 92, 24, 4, [0, 0, 0, 60]);
  // 火焰气场
  for (const [cx, h] of ([[10, 16], [62, 16], [18, 10], [54, 10]] as const)) {
    const hh = h + (phase % 2) * 3;
    p(d, [[cx - 4, 92], [cx + 4, 92], [cx + 1, 92 - Math.floor(hh / 2)], [cx + 3, 92 - hh],
      [cx - 2, 92 - Math.floor((hh * 2) / 3)]], ORANGE);
  }
  // 双翼（膜翼）
  const flap = ([-2, 0, 2, 0][phase] ?? 0);
  const left = [[28, 44 + b], [8, 24 + b + flap], [2, 36 + b], [8, 40 + b], [4, 52 + b], [14, 48 + b], [18, 60 + b], [26, 54 + b]];
  const right = left.map(([x, y]) => [72 - x, y]);
  p(d, left, RED_DK, INK);
  p(d, right, RED_DK, INK);
  ln(d, [[24, 46 + b], [10, 30 + b + flap]], ORANGE, 1);
  ln(d, [[48, 46 + b], [62, 30 + b + flap]], ORANGE, 1);
  // 尾巴
  p(d, [[46, 72 + b], [60, 82 + b], [68, 74 + b], [64, 68 + b], [58, 74 + b], [48, 66 + b]], RED_DK, INK);
  // 身体
  e(d, 36, 62 + b, 15, 18, RED, INK);
  e(d, 36, 66 + b, 9, 12, GOLD_B);
  for (const yy of [60, 66, 72]) ln(d, [[29, yy + b], [43, yy + b]], GOLD_DK, 1);
  // 小爪
  for (const cx of [24, 48]) {
    r(d, cx - 3, 80 + b, cx + 3, 88 + b, RED_DK);
    p(d, [[cx - 4, 88 + b], [cx - 4, 92 + b], [cx, 88 + b]], GOLD_B);
    p(d, [[cx + 4, 88 + b], [cx + 4, 92 + b], [cx, 88 + b]], GOLD_B);
  }
  // 头
  e(d, 36, 32 + b, 14, 13, RED, INK);
  e(d, 36, 38 + b, 9, 7, ORANGE);
  e(d, 36, 41 + b, 6, 4, ORANGE_L);
  // 角
  p(d, [[26, 22 + b], [16, 6 + b], [22, 10 + b], [30, 20 + b]], GOLD_B, INK);
  p(d, [[46, 22 + b], [56, 6 + b], [50, 10 + b], [42, 20 + b]], GOLD_B, INK);
  // 头顶棘
  for (const dx of [-4, 0, 4]) {
    p(d, [[36 + dx - 2, 21 + b], [36 + dx, 12 + b], [36 + dx + 2, 21 + b]], ORANGE, INK);
  }
  // 眼（金瞳）
  r(d, 27, 29 + b, 32, 32 + b, YELLOW);
  r(d, 40, 29 + b, 45, 32 + b, YELLOW);
  r(d, 29, 30 + b, 30, 32 + b, DARK);
  r(d, 42, 30 + b, 43, 32 + b, DARK);
  ln(d, [[25, 27 + b], [32, 29 + b]], DARK, 2);
  ln(d, [[47, 27 + b], [40, 29 + b]], DARK, 2);
  // 鼻与口
  r(d, 32, 36 + b, 34, 37 + b, DARK);
  r(d, 38, 36 + b, 40, 37 + b, DARK);
  r(d, 29, 41 + b, 43, 42 + b, DARK);
  for (const tx of [30, 34, 38, 42]) {
    p(d, [[tx, 42 + b], [tx + 2, 42 + b], [tx + 1, 45 + b]], WHITE);
  }
  // 口内火星
  if (phase % 2 === 0) r(d, 35, 42 + b, 37, 44 + b, YELLOW);
  return img;
}

// ============================================================ 8. 海神海域 · 深海魔鲸王
function drawSea(phase: number): Image {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(img);
  const b = (BOB[phase] ?? 0);
  const BLUE = [46, 106, 168, 255];
  const BLUE_DK = [22, 56, 100, 255];
  const BLUE_L = [104, 172, 226, 255];
  const BELLY = [206, 232, 242, 255];
  const CYAN = [140, 228, 250, 255];

  e(d, 36, 92, 28, 4, [0, 0, 0, 60]);
  // 尾鳍（右侧）
  p(d, [[58, 50 + b], [70, 34 + b], [69, 48 + b], [62, 56 + b], [72, 64 + b], [66, 68 + b], [54, 62 + b]], BLUE_DK, INK);
  // 背鳍
  p(d, [[36, 34 + b], [46, 18 + b], [50, 36 + b]], BLUE_DK, INK);
  // 身体
  e(d, 36, 56 + b, 29, 21, BLUE, INK);
  // 背部亮面
  e(d, 34, 46 + b, 22, 9, BLUE_L);
  // 腹部与鲸须沟
  e(d, 34, 66 + b, 24, 11, BELLY);
  for (const yy of [64, 68, 72, 76]) ln(d, [[18, yy + b], [48, yy + b]], [150, 184, 204, 255], 1);
  // 胸鳍
  p(d, [[24, 68 + b], [12, 80 + b], [26, 80 + b], [34, 72 + b]], BLUE_DK, INK);
  // 眼睛
  e(d, 20, 52 + b, 4, 4, WHITE, INK);
  e(d, 21, 52 + b, 2, 2, [30, 46, 80, 255]);
  r(d, 20, 51 + b, 20, 51 + b, CYAN);
  // 嘴
  ln(d, [[10, 60 + b], [26, 64 + b]], [24, 50, 66, 255], 2);
  // 牙齿
  for (const tx of [14, 19, 24]) {
    p(d, [[tx, 61 + b], [tx + 3, 62 + b], [tx + 1, 67 + b]], WHITE);
  }
  // 藤壶 / 骨刺
  for (const [cx, cy] of ([[48, 40], [56, 48], [38, 38]] as const)) {
    p(d, [[cx, cy + b], [cx + 3, cy - 5 + b], [cx + 5, cy + 1 + b]], [150, 190, 210, 255], BLUE_DK);
  }
  // 喷泉
  const sp = ([6, 10, 8, 4][phase] ?? 0);
  for (const dx of [-8, 0, 8]) {
    ln(d, [[32, 34 + b], [32 + dx, 34 - sp + b], [32 + dx * 1.4, 32 - sp * 2 + b]], CYAN, 2);
  }
  for (const [dx, dy] of ([[-12, -sp * 2], [12, -sp * 2], [-2, -sp * 2 - 6], [6, -sp * 2 - 8]] as const)) {
    r(d, 32 + dx, 32 + dy + b, 33 + dx, 33 + dy + b, CYAN);
  }
  // 气泡
  for (const [i, [cx, cy]] of [[12, 42], [60, 84], [6, 70], [64, 30]].entries()) {
    const yy = cy - ((phase * 3 + i * 2) % 10) + b;
    e(d, cx, yy, 2, 2, [140, 210, 240, 180], [190, 230, 250, 255]);
  }
  return img;
}

// ============================================================ 9. 史莱克城 · 海神湖海神投影
function drawShrek(phase: number): Image {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(img);
  const b = (BOB[phase] ?? 0);
  const CYAN = [112, 224, 244, 255];
  const CYAN_DK = [38, 128, 176, 255];
  const CYAN_L = [206, 248, 255, 255];
  const BLUE = [42, 110, 196, 255];
  const GOLD_G = [244, 210, 124, 255];
  const GOLD_DK2 = [168, 128, 60, 255];
  const WHITE2 = [250, 254, 255, 255];

  // 水波底座
  e(d, 36, 88 + b, 28, 7, CYAN_DK, INK);
  e(d, 36, 88 + b, 22, 5, CYAN);
  for (let i = 0; i < 3; i += 1) {
    ln(d, [[12 + i * 4, 86 + b], [20 + i * 4, 84 + b], [28 + i * 4, 86 + b]], CYAN_L, 1);
    ln(d, [[42 + i * 4, 86 + b], [50 + i * 4, 84 + b], [58 + i * 4, 86 + b]], CYAN_L, 1);
  }
  // 水袍
  p(d, [[26, 36 + b], [46, 36 + b], [52, 70 + b], [46, 78 + b], [42, 72 + b], [38, 82 + b],
    [36, 74 + b], [34, 82 + b], [30, 72 + b], [26, 78 + b], [20, 70 + b]], BLUE, INK);
  p(d, [[29, 40 + b], [43, 40 + b], [47, 68 + b], [40, 72 + b], [36, 64 + b], [32, 72 + b], [25, 68 + b]], CYAN_DK);
  ln(d, [[36, 42 + b], [36, 70 + b]], CYAN_L, 2);
  r(d, 34, 50 + b, 38, 56 + b, GOLD_G);
  r(d, 35, 52 + b, 37, 54 + b, CYAN_L);
  // 左臂
  p(d, [[26, 42 + b], [16, 50 + b], [18, 58 + b], [26, 56 + b]], BLUE, INK);
  e(d, 16, 58 + b, 4, 4, CYAN_L, CYAN_DK);
  // 右臂举三叉戟
  p(d, [[46, 42 + b], [56, 36 + b], [60, 42 + b], [52, 50 + b]], BLUE, INK);
  e(d, 58, 40 + b, 4, 4, CYAN_L, CYAN_DK);
  // 三叉戟
  const qx = 60;
  ln(d, [[qx, 14 + b], [qx, 82 + b]], GOLD_DK2, 4);
  ln(d, [[qx, 16 + b], [qx, 80 + b]], GOLD_G, 2);
  for (const [dx, top] of ([[-8, 8], [0, 2], [8, 8]] as const)) {
    ln(d, [[qx + dx, 22 + b], [qx + dx, top + 2 + b]], GOLD_DK2, 3);
    ln(d, [[qx + dx, 22 + b], [qx + dx, top + 2 + b]], GOLD_G, 1);
  }
  ln(d, [[qx - 8, 24 + b], [qx + 8, 24 + b]], GOLD_G, 3);
  p(d, [[qx, 2 + b], [qx + 3, 8 + b], [qx, 10 + b], [qx - 3, 8 + b]], CYAN_L, CYAN_DK);
  if (phase % 2 === 0) r(d, qx + 2, 7 + b, qx + 3, 8 + b, WHITE2);
  // 头部（水元素）
  e(d, 36, 26 + b, 11, 10, CYAN, INK);
  e(d, 36, 24 + b, 8, 6, CYAN_L);
  // 水波长发
  for (const sx of [-1, 1]) {
    for (const dy of [0, 8, 16]) {
      const w = ([0, 2, 0, -2][phase] ?? 0);
      ln(d, [[36 + sx * 10, 22 + b + dy], [36 + sx * (16 + w), 28 + b + dy], [36 + sx * (14 + w), 36 + b + dy]], CYAN_DK, 3);
      ln(d, [[36 + sx * 10, 22 + b + dy], [36 + sx * (16 + w), 28 + b + dy]], CYAN_L, 1);
    }
  }
  // 金冠
  p(d, [[27, 16 + b], [29, 10 + b], [33, 14 + b], [36, 8 + b], [39, 14 + b], [43, 10 + b], [45, 16 + b]], GOLD_G, INK);
  r(d, 34, 13 + b, 38, 15 + b, CYAN_L);
  // 眼（发光）
  r(d, 30, 24 + b, 34, 27 + b, WHITE2);
  r(d, 38, 24 + b, 42, 27 + b, WHITE2);
  r(d, 31, 25 + b, 32, 27 + b, CYAN_DK);
  r(d, 39, 25 + b, 40, 27 + b, CYAN_DK);
  // 眉、口
  ln(d, [[28, 22 + b], [34, 24 + b]], CYAN_DK, 2);
  ln(d, [[44, 22 + b], [38, 24 + b]], CYAN_DK, 2);
  r(d, 34, 31 + b, 38, 32 + b, CYAN_DK);
  // 水滴
  for (const [i, [cx, cy]] of [[8, 70], [66, 72], [12, 44], [64, 56]].entries()) {
    const yy = cy - ((phase * 2 + i) % 6) + b;
    p(d, [[cx, yy + 3], [cx - 2, yy], [cx + 2, yy]], CYAN_L, CYAN_DK);
  }
  return img;
}

const DRAW: Record<string, (phase: number) => Image> = {
  plain: drawPlain,
  shrek: drawShrek,
  forest: drawForest,
  ice: drawIce,
  sky: drawSky,
  battle: drawBattle,
  swamp: drawSwamp,
  volcano: drawVolcano,
  sea: drawSea,
};

const META: Record<string, readonly [string, string, string]> = {
  plain: ['守擂斗罗·狂狮', '武魂广场 · 擂台守关', '金鬃狮王与铁拳擂台'],
  shrek: ['海神投影', '海神湖 · 学院试炼', '海神湖上的碧波神影，手持三叉戟'],
  forest: ['泰坦巨猿', '星斗大森林 · 万兽之王', '肩覆青苔的森林巨猿'],
  ice: ['冰碧帝皇蝎', '极北冰原 · 冰帝', '冰晶尾刺与双螯的极北帝皇'],
  sky: ['风雷翼王', '永恒之城 · 云海霸主', '垂天双翼与紫电雷光'],
  battle: ['断剑战将', '荒古战场 · 万年战魂', '断剑残甲的幽影战魂'],
  swamp: ['碧磷蛇皇', '幽冥沼泽 · 毒沼之主', '展兜吐信的碧磷毒皇'],
  volcano: ['火龙王·赤王', '落日火山 · 地火之王', '赤鳞金瞳的火龙之王'],
  sea: ['深海魔鲸王', '海神海域 · 深海霸主', '喷涌水柱的深海巨鲸'],
  abyss: ['深渊圣君', '深渊裂隙 · 世界 Boss', '紫黑重甲的深渊之主（沿用原图）'],
};

const ORDER: readonly string[] = ['plain', 'shrek', 'forest', 'ice', 'sky', 'battle', 'swamp', 'volcano', 'sea', 'abyss'];

function buildHtml() {
  const cards = [];
  for (const key of ORDER) {
    const [name, title, desc] = META[key];
    cards.push(
      `<div class="card"><div class="stage"><div class="boss boss-${key}"></div></div>`
      + `<div class="nm">${name}</div><div class="ti">${title}</div><div class="ds">${desc}</div></div>`,
    );
  }
  const css = ORDER.map((key) => `.boss-${key} { background-image: url("bosses/${key}.png"); }`).join('\n');
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>十区世界 Boss · 像素图鉴</title>
<style>
  :root { --gold:#e8c87e; --ink:#070b13; --line:rgba(232,200,126,.22); }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 28px 18px 50px; color: #d5e2f2; font-family: "STSong", "SimSun", "Microsoft YaHei", serif;
    background: radial-gradient(1100px 500px at 50% 0%, rgba(90, 26, 60, .26), transparent 70%), var(--ink); }
  header { max-width: 1180px; margin: 0 auto 18px; }
  h1 { margin: 0 0 6px; font-size: 26px; letter-spacing: 4px; color: #ffb4bf; font-weight: 500; }
  .sub { font-size: 12px; color: #b98a9a; letter-spacing: 1px; }
  .grid { max-width: 1180px; margin: 0 auto; display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }
  .card { border: 1px solid var(--line); background: #0d1524; padding: 10px 8px 10px; text-align: center; }
  .stage { height: 196px; display: flex; justify-content: center; align-items: flex-end; margin-top: 6px; }
  .boss { width: 144px; height: 192px; image-rendering: pixelated; background-size: 576px 192px; background-repeat: no-repeat;
    animation: boss-idle 0.72s steps(4) infinite; filter: drop-shadow(0 0 10px rgba(255, 100, 130, .35)); }
  @keyframes boss-idle { from { background-position-x: 0; } to { background-position-x: -576px; } }
  .nm { font-size: 14px; color: #ffd0d8; letter-spacing: 1px; margin-top: 6px; }
  .ti { font-size: 10.5px; color: #b98a9a; margin-top: 2px; }
  .ds { font-size: 11px; color: #8fa6c8; margin-top: 4px; line-height: 1.6; }
  .links { max-width: 1180px; margin: 18px auto 0; font-size: 12px; color: #8fa6c8; }
  .links a { color: #7fd8ff; }
  @media (max-width: 980px) { .grid { grid-template-columns: repeat(3, 1fr); } }
  @media (max-width: 600px) { .grid { grid-template-columns: repeat(2, 1fr); } }
</style>
</head>
<body>
<header>
  <h1>十区世界 Boss · 像素图鉴</h1>
  <div class="sub">每区一位 Boss · 72×96 像素 · 4 帧待机循环 · 地图落点与数值见 src/server/game-data.ts（BOSSES）与 src/client/main.ts（BOSS_SPOTS）</div>
</header>
<div class="grid">
${cards.join('')}
</div>
<div class="links">另见：<a href="boss.html">深渊圣君图鉴</a> · <a href="xuanyu.html">蓝轩宇像素小人预览</a> · <a href="bosses/abyss.png">深渊圣君精灵表</a></div>
<style>${css}</style>
</body>
</html>`;
}

async function main() {
  await mkdir(OUT, { recursive: true });
  for (const key of ORDER) {
    if (key === 'abyss') {
      await copyFile(join(SRC_ART, 'boss-shenyuan.png'), join(OUT, 'abyss.png'));
      console.log('bosses/abyss.png ← boss-shenyuan.png');
      continue;
    }
    const frames = [0, 1, 2, 3].map(DRAW[key]);
    const sheet = new Image(W * FRAMES, H, 'RGBA', [0, 0, 0, 0]);
    for (let i = 0; i < frames.length; i += 1) sheet.alphaComposite(frames[i], i * W, 0);
    await sheet.save(join(OUT, `${key}.png`));
    console.log(`bosses/${key}.png`);
  }
  await writeFile(join(SRC_ART, 'bosses.html'), buildHtml(), 'utf8');
  console.log('bosses.html');
}

await main();
