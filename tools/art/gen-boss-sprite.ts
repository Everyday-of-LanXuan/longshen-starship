/**
 * 生成世界 Boss「深渊圣君」的像素形象与待机循环。
 *
 * 设定（斗罗世界深渊裂隙）：紫黑重甲、赤红魔纹、骨白双角、苍白面容与赤瞳、
 * 破碎披风与深渊魔焰、金饰王冠、胸口赤红魂核、两侧悬浮魔珠。
 *
 * 输出（public/art/）：
 *   boss-shenyuan.png      精灵表：1 行 × 4 帧待机动画，每帧 72×96（288×96）
 *   boss-shenyuan@2x.png   2 倍最近邻放大（576×192）
 *   boss-shenyuan.gif      待机动画预览（144×192，4 帧循环，180ms/帧）
 * 用法：node tools/art/gen-boss-sprite.ts
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Image, ImageDraw, saveGif, type Color, type Draw } from '../lib/raster.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const OUT = join(ROOT, 'public', 'art');

const W = 72, H = 96, FRAMES = 4, SCALE = 2;

const INK = [16, 10, 24, 255];
const ARMOR = [46, 34, 78, 255];
const ARMOR_HI = [86, 64, 132, 255];
const ARMOR_LO = [24, 16, 42, 255];
const CRIM = [196, 48, 78, 255];
const CRIM_HI = [255, 112, 128, 255];
const CRIM_DK = [116, 24, 48, 255];
const GOLD = [236, 196, 112, 255];
const GOLD_DK = [148, 108, 52, 255];
const CAPE = [56, 30, 92, 255];
const CAPE_HI = [98, 56, 144, 255];
const CAPE_IN = [104, 28, 64, 255];
const FACE = [218, 204, 230, 255];
const FACE_SH = [160, 146, 186, 255];
const BONE = [230, 218, 238, 255];
const BONE_DK = [150, 128, 172, 255];
const ORB = [255, 120, 136, 255];
const ORB_CORE = [255, 236, 220, 255];
const AURA = [76, 40, 124, 255];
const AURA_HI = [128, 70, 184, 255];
const EYE_GLOW = [255, 132, 120, 255];

const BOB = [0, 1, 1, 0] as const;
const ORB_DY = [0, -2, -3, -1] as const;
const GLOW = [0, 1, 2, 1] as const;

function r(d: Draw, x0: number, y0: number, x1: number, y1: number, col: Color): void {
  d.rectangle([x0, y0, x1, y1], { fill: col });
}

function flame(d: Draw, cx: number, baseY: number, w: number, h: number, col: Color, flip = 1): void {
  // 一簇向上舔的魔焰
  const pts = [
    [cx - Math.floor(w / 2), baseY], [cx + Math.floor(w / 2), baseY],
    [cx + (w / 2) * 0.7, baseY - h * 0.45], [cx + w * 0.15 * flip, baseY - h * 0.7],
    [cx + w * 0.25 * flip, baseY - h], [cx - w * 0.2 * flip, baseY - h * 0.62],
    [cx - w * 0.5 * flip, baseY - h * 0.3],
  ];
  d.polygon(pts, { fill: col });
}

function drawBoss(phase: number): Image {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(img);
  const b = (BOB[phase] ?? 0);
  const g = (GLOW[phase] ?? 0);

  // ---- 深渊魔焰（脚下与身后）
  flame(d, 18, 94, 22, 26 + (phase % 2) * 3, AURA, -1);
  flame(d, 54, 94, 22, 24 + ((phase + 1) % 2) * 3, AURA, 1);
  flame(d, 36, 95, 30, 16 + (phase % 2) * 2, AURA_HI);
  flame(d, 12, 92, 10, 18, AURA_HI, -1);
  flame(d, 60, 92, 10, 18, AURA_HI, 1);
  // 余烬
  for (let i = 0; i < 6; i += 1) {
    const [ex, ey] = [[8, 60], [64, 56], [16, 46], [58, 42], [42, 36], [28, 40]][i];
    const dy = (phase + i) % 3;
    r(d, ex, ey - dy * 2, ex + 1, ey - dy * 2 + 1, i % 2 ? CRIM : ORB);
  }

  // ---- 披风（破碎、外翻）
  const cape = [
    [22, 30 + b], [10, 44 + b], [3, 66 + b], [5, 84 + b], [12, 78 + b], [16, 90 + b],
    [23, 84 + b], [28, 92 + b], [36, 84 + b], [44, 92 + b], [49, 84 + b],
    [56, 90 + b], [60, 78 + b], [67, 84 + b], [69, 66 + b], [62, 44 + b], [50, 30 + b],
  ];
  d.polygon(cape, { fill: CAPE, outline: INK });
  // 披风亮面 / 内衬破口
  d.polygon([[14, 46 + b], [6, 68 + b], [7, 82 + b], [12, 76 + b], [13, 66 + b]], { fill: CAPE_HI });
  d.polygon([[58, 46 + b], [66, 68 + b], [65, 82 + b], [60, 76 + b], [59, 66 + b]], { fill: CAPE_HI });
  d.polygon([[24, 62 + b], [20, 80 + b], [26, 86 + b], [30, 74 + b]], { fill: CAPE_IN });
  d.polygon([[48, 62 + b], [52, 80 + b], [46, 86 + b], [42, 74 + b]], { fill: CAPE_IN });

  // ---- 长白发（披散在肩后）
  for (const [x0, y0, x1, y1] of ([[18, 20 + b, 22, 52 + b], [50, 20 + b, 54, 52 + b]] as const)) {
    d.polygon([[x0, y0], [x0 + 5, y0], [x0 + 4, y1], [x0 - 1, y1 + 4], [x0 - 1, y1 - 10]], { fill: BONE, outline: BONE_DK });
    void x1;
  }
  r(d, 20, 30 + b, 21, 50 + b, BONE_DK);
  r(d, 51, 30 + b, 52, 50 + b, BONE_DK);

  // ---- 腿与战靴
  for (const sx of [26, 38]) {
    r(d, sx, 62 + b, sx + 8, 78 + b, ARMOR);
    r(d, sx, 62 + b, sx + 2, 78 + b, ARMOR_HI);
    r(d, sx + 7, 64 + b, sx + 8, 78 + b, ARMOR_LO);
    // 膝甲
    r(d, sx - 1, 68 + b, sx + 9, 73 + b, CRIM_DK);
    r(d, sx, 69 + b, sx + 2, 71 + b, CRIM_HI);
    r(d, sx + 6, 69 + b, sx + 8, 71 + b, CRIM);
    // 胫甲
    r(d, sx, 73 + b, sx + 8, 77 + b, ARMOR_LO);
    // 战靴
    r(d, sx - 2, 80 + b, sx + 10, 90 + b, ARMOR);
    r(d, sx - 2, 80 + b, sx + 10, 82 + b, CRIM_DK);
    r(d, sx - 2, 84 + b, sx + 10, 85 + b, GOLD_DK);
    r(d, sx - 3, 88 + b, sx + 11, 91 + b, INK);
    r(d, sx - 2, 88 + b, sx + 9, 89 + b, CRIM_DK);
  }
  // 腿间披风下摆
  d.polygon([[33, 72 + b], [39, 72 + b], [38, 92 + b], [36, 86 + b], [34, 92 + b]], { fill: CAPE });

  // ---- 躯干重甲
  r(d, 23, 34 + b, 49, 64 + b, ARMOR);
  r(d, 23, 34 + b, 26, 64 + b, ARMOR_HI);
  r(d, 46, 36 + b, 49, 64 + b, ARMOR_LO);
  // 胸甲分片
  d.line([[24, 40 + b], [48, 40 + b]], { fill: ARMOR_LO, width: 2 });
  d.line([[24, 54 + b], [48, 54 + b]], { fill: ARMOR_LO, width: 2 });
  // 金边
  d.line([[24, 44 + b], [48, 44 + b]], { fill: GOLD_DK, width: 1 });
  d.line([[24, 58 + b], [48, 58 + b]], { fill: GOLD_DK, width: 1 });
  // 胸口赤红魂核（菱形）
  d.polygon([[36, 42 + b], [43, 49 + b], [36, 57 + b], [29, 49 + b]], { fill: CRIM_DK, outline: INK });
  d.polygon([[36, 44 + b], [41, 49 + b], [36, 54 + b], [31, 49 + b]], { fill: CRIM });
  d.polygon([[36, 46 + b], [39, 49 + b], [36, 52 + b], [33, 49 + b]], { fill: g < 2 ? CRIM_HI : ORB });
  r(d, 35, 47 + b, 36, 49 + b, ORB_CORE);
  // 腹部纹章
  r(d, 34, 60 + b, 38, 62 + b, GOLD_DK);
  r(d, 35, 60 + b, 37, 61 + b, GOLD);

  // ---- 肩甲（巨大尖刺肩铠）
  const left = [[7, 36 + b], [15, 30 + b], [24, 32 + b], [28, 40 + b], [26, 48 + b], [14, 50 + b], [8, 46 + b]];
  const right = [[65, 36 + b], [57, 30 + b], [48, 32 + b], [44, 40 + b], [46, 48 + b], [58, 50 + b], [64, 46 + b]];
  d.polygon(left, { fill: ARMOR, outline: INK });
  d.polygon(right, { fill: ARMOR, outline: INK });
  d.polygon([[10, 34 + b], [18, 31 + b], [26, 35 + b], [20, 40 + b], [12, 42 + b]], { fill: ARMOR_HI });
  d.polygon([[62, 34 + b], [54, 31 + b], [46, 35 + b], [52, 40 + b], [60, 42 + b]], { fill: ARMOR_HI });
  // 肩刺
  d.polygon([[14, 33 + b], [18, 20 + b], [22, 33 + b]], { fill: BONE, outline: INK });
  d.polygon([[58, 33 + b], [54, 20 + b], [50, 33 + b]], { fill: BONE, outline: INK });
  r(d, 17, 27 + b, 19, 32 + b, BONE_DK);
  r(d, 53, 27 + b, 55, 32 + b, BONE_DK);
  // 肩甲金边与赤纹
  d.line([[8, 39 + b], [15, 33 + b], [23, 35 + b]], { fill: GOLD, width: 2 });
  d.line([[64, 39 + b], [57, 33 + b], [49, 35 + b]], { fill: GOLD, width: 2 });
  r(d, 12, 42 + b, 21, 45 + b, CRIM_DK);
  r(d, 51, 42 + b, 60, 45 + b, CRIM_DK);
  r(d, 14, 43 + b, 19, 44 + b, CRIM);
  r(d, 53, 43 + b, 58, 44 + b, CRIM);

  // ---- 双臂与利爪
  for (const sx of [9, 63]) {
    // 上臂
    r(d, sx - 2, 48 + b, sx + 6, 64 + b, ARMOR);
    r(d, sx - 2, 48 + b, sx, 64 + b, ARMOR_HI);
    // 臂甲
    r(d, sx - 3, 56 + b, sx + 7, 61 + b, CRIM_DK);
    r(d, sx - 2, 57 + b, sx + 4, 59 + b, CRIM);
    // 护手与爪
    r(d, sx - 4, 64 + b, sx + 7, 72 + b, ARMOR_LO);
    r(d, sx - 4, 64 + b, sx + 7, 66 + b, GOLD_DK);
    for (let k = 0; k < 3; k += 1) {
      const fx = sx - 4 + k * 4;
      d.polygon([[fx, 72 + b], [fx + 2, 72 + b], [fx + 1, 78 + b]], { fill: BONE, outline: INK });
      d.polygon([[fx, 77 + b], [fx + 2, 77 + b], [fx + 1, 82 + b]], { fill: CRIM });
    }
  }

  // ---- 头（颈 → 后发 → 脸 → 角 → 冠 → 眼）
  r(d, 32, 28 + b, 40, 36 + b, FACE_SH);
  // 脸
  d.ellipse([27, 12 + b, 45, 32 + b], { fill: FACE, outline: INK });
  // 下颌阴影
  r(d, 30, 28 + b, 42, 31 + b, FACE_SH);
  // 额前碎发（银白）
  d.polygon([[27, 14 + b], [33, 10 + b], [36, 17 + b], [31, 20 + b], [28, 19 + b]], { fill: BONE, outline: BONE_DK });
  d.polygon([[45, 14 + b], [39, 10 + b], [36, 17 + b], [41, 20 + b], [44, 19 + b]], { fill: BONE, outline: BONE_DK });
  r(d, 34, 12 + b, 37, 16 + b, BONE_DK);
  // 双角（骨白、向上弯）
  d.polygon([[28, 14 + b], [19, 2 + b], [17, 9 + b], [22, 20 + b]], { fill: BONE, outline: INK });
  d.polygon([[44, 14 + b], [53, 2 + b], [55, 9 + b], [50, 20 + b]], { fill: BONE, outline: INK });
  r(d, 19, 8 + b, 21, 14 + b, BONE_DK);
  r(d, 51, 8 + b, 53, 14 + b, BONE_DK);
  // 角根金环
  r(d, 25, 16 + b, 29, 18 + b, GOLD);
  r(d, 43, 16 + b, 47, 18 + b, GOLD);
  // 王冠 / 额饰
  r(d, 28, 14 + b, 44, 16 + b, GOLD);
  r(d, 30, 12 + b, 31, 14 + b, GOLD);
  r(d, 41, 12 + b, 42, 14 + b, GOLD);
  r(d, 34, 11 + b, 38, 15 + b, CRIM_DK);
  r(d, 35, 12 + b, 37, 14 + b, g < 2 ? CRIM_HI : ORB_CORE);
  // 赤瞳（发光的倒三角）
  for (const ex of [29, 39]) {
    r(d, ex, 21 + b, ex + 4, 23 + b, INK);
    r(d, ex + 1, 21 + b, ex + 3, 23 + b, CRIM);
    r(d, ex + 1, 21 + b, ex + 1, 21 + b, EYE_GLOW);
    r(d, ex + 2, 22 + b, ex + 2, 22 + b, ORB_CORE);
    if (g >= 1) r(d, ex - 1, 20 + b, ex + 4, 20 + b, g === 1 ? CRIM_DK : CRIM);
  }
  // 眉骨阴影
  d.line([[28, 19 + b], [33, 20 + b]], { fill: ARMOR_LO, width: 2 });
  d.line([[44, 19 + b], [39, 20 + b]], { fill: ARMOR_LO, width: 2 });
  // 鼻影与冷笑
  r(d, 36, 24 + b, 36, 26 + b, FACE_SH);
  r(d, 32, 28 + b, 40, 28 + b, [86, 34, 54, 255]);
  r(d, 38, 27 + b, 40, 27 + b, [86, 34, 54, 255]);
  r(d, 36, 29 + b, 37, 29 + b, [86, 34, 54, 255]);

  // ---- 两侧悬浮魔珠
  for (const cx of [7, 65]) {
    const cy = 40 + b + (ORB_DY[phase] ?? 0);
    d.ellipse([cx - 4, cy - 4, cx + 4, cy + 4], { fill: CRIM_DK, outline: INK });
    d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], { fill: CRIM });
    d.ellipse([cx - 1, cy - 2, cx + 1, cy], { fill: ORB_CORE });
    r(d, cx - 1, cy + 5, cx + 1, cy + 7, CRIM_DK);
  }

  return img;
}

async function main() {
  const frames = [0, 1, 2, 3].map(drawBoss);
  const sheet = new Image(W * FRAMES, H, 'RGBA', [0, 0, 0, 0]);
  for (let i = 0; i < frames.length; i += 1) sheet.alphaComposite(frames[i], i * W, 0);
  await sheet.save(join(OUT, 'boss-shenyuan.png'));
  await sheet.resizeNearest(sheet.width * SCALE, sheet.height * SCALE).save(join(OUT, 'boss-shenyuan@2x.png'));

  const gif = [];
  for (const f of frames) {
    const bg = new Image(W, H, 'RGBA', [12, 8, 20, 255]);
    bg.alphaComposite(f);
    gif.push(bg.resizeNearest(W * SCALE, H * SCALE));
  }
  await saveGif(join(OUT, 'boss-shenyuan.gif'), gif, 180);
  console.log('saved boss-shenyuan', [sheet.width, sheet.height], 'frames', frames.length);
}

await main();
