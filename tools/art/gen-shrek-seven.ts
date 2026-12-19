/**
 * 史莱克七怪像素形象生成器（《斗罗大陆IV 终极斗罗》新一代史莱克七怪）。
 *
 * 沿用蓝轩宇精灵的规格：32×48 / 4 方向 × 4 帧 / 4 倍最近邻预览 / GIF / 头像。
 * 角色与魂技设定见 docs/characters.md，图鉴页见 public/art/shrek-seven.html。
 *
 * 输出（public/art/seven/）：
 *   <key>-walk.png       精灵表 128×192：行序 down / left / right / up，每帧 32×48
 *   <key>-walk@4x.png    4 倍最近邻 512×768
 *   <key>-walk.gif       四方向循环（128×192，4 倍，140ms/帧）
 *   <key>-portrait.png   正面头部头像
 * 另把优化后的蓝轩宇覆盖回 public/art/xuanyu-walk*.png / xuanyu-walk.gif / xuanyu-portrait.png。
 * 用法：node tools/art/gen-shrek-seven.ts
 */
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Image, ImageDraw, saveGif, type Color, type Draw, type Point } from '../lib/raster.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const ART = join(ROOT, 'public', 'art');
const OUT = join(ART, 'seven');

const W = 32, H = 48, SCALE = 4, FRAMES = 4;
const INK = [22, 18, 30, 255];
const SHADOW = [0, 0, 0, 52];
const BOB = [0, 1, 0, 1] as const;
const SWAY = [0, 1, 0, -1] as const;
const ARM_L = [-1, 0, 1, 0] as const;
const ARM_R = [1, 0, -1, 0] as const;

function hx(s: string): Color {
  const t = s.replace(/^#/, '');
  return [parseInt(t.slice(0, 2), 16), parseInt(t.slice(2, 4), 16), parseInt(t.slice(4, 6), 16), 255];
}

// ---------------------------------------------------------------- 调色板
const BASE: Look = {
  skin: hx('#fad8ba'), skin_sh: hx('#e2b090'), blush: hx('#f4a696'), mouth: hx('#b05c56'),
  hair: hx('#1e2130'), hair_hi: hx('#3e5269'), hair_acc: hx('#3e6a76'), hair_tip: null,
  eye_l: hx('#4aaef0'), eye_dk_l: hx('#1c588a'), eye_r: hx('#4aaef0'), eye_dk_r: hx('#1c588a'),
  eye_hi: hx('#eaf6ff'),
  top: hx('#f8fafd'), top_sh: hx('#ccd8e6'), top_mid: hx('#e4ecf4'),
  shoulder: hx('#42aa68'), shoulder_hi: hx('#84de9a'),
  trim: hx('#f4ce6c'), trim_dk: hx('#b88a36'), inner: hx('#28304a'),
  belt: hx('#f4ce6c'), belt_dk: hx('#b88a36'), buckle: hx('#ffeaa8'),
  legs: hx('#f8fafd'), legs_sh: hx('#ccd8e6'),
  boot_band: hx('#42aa68'), boot: hx('#349888'), boot_hi: hx('#6ed0bc'), boot_dk: hx('#1c625c'),
  sole: hx('#e4ecf4'),
  ribbon: hx('#42aa68'), ribbon_hi: hx('#84de9a'), ribbon_dk: hx('#267248'),
  cuff: hx('#42aa68'), cuff_dk: hx('#267248'),
  skirt: hx('#f8fafd'), skirt_sh: hx('#ccd8e6'), skirt_hem: hx('#42aa68'),
  ribbon_pink: hx('#fa96be'), ribbon_pink_hi: hx('#ffc6dc'), ribbon_pink_dk: hx('#ce608e'),
  accent: hx('#7fd8ff'), accent_dk: hx('#2e6ea8'),
  hair_style: 'xuanyu', eyes: 'big', body: 'normal',
  wear_skirt: false,
  extras: new Set(),
};

type Look = {
  name?: string; alias?: string; epithet?: string; role?: string;
  skin: Color; skin_sh: Color; blush: Color; mouth: Color;
  hair: Color; hair_hi: Color; hair_acc: Color; hair_tip: Color | null;
  eye_l: Color; eye_dk_l: Color; eye_r: Color; eye_dk_r: Color; eye_hi: Color;
  top: Color; top_sh: Color; top_mid: Color;
  shoulder: Color; shoulder_hi: Color;
  trim: Color; trim_dk: Color; inner: Color;
  belt: Color; belt_dk: Color; buckle: Color;
  legs: Color; legs_sh: Color;
  boot_band: Color; boot: Color; boot_hi: Color; boot_dk: Color; sole: Color;
  ribbon: Color; ribbon_hi: Color; ribbon_dk: Color;
  cuff: Color; cuff_dk: Color;
  skirt: Color; skirt_sh: Color; skirt_hem: Color;
  ribbon_pink: Color; ribbon_pink_hi: Color; ribbon_pink_dk: Color;
  accent: Color; accent_dk: Color;
  hair_style: string; eyes: string; body: string;
  wear_skirt: boolean;
  extras: Set<string>;
  hair_hi2?: Color;
};

type LookInput = Omit<Partial<Look>, 'extras'> & { extras?: string[] };
function look(kw: LookInput): Look {
  const { extras, ...rest } = kw;
  return { ...BASE, ...rest, extras: new Set(extras ?? []) } as Look;
}

const LOOKS: Record<string, Look> = {
  xuanyu: look({
    name: '蓝轩宇', alias: '唐轩宇', epithet: '龙神', role: '队长',
    hair_style: 'xuanyu', extras: ['ribbons', 'dragon_emblem'],
    hair: hx('#1c2030'), hair_hi: hx('#3e5269'), hair_acc: hx('#3e6a76'),
    hair_hi2: hx('#c8a45c'), // 金龙王血脉的淡金挑染
  }),
  baixiu: look({
    name: '白秀秀', alias: '冻千秋', epithet: '魔魂大白鲨公主', role: '控制 / 强攻',
    hair_style: 'long', extras: ['hair_bow', 'chest_bow'], wear_skirt: true,
    hair: hx('#16335c'), hair_hi: hx('#3a66a4'), hair_acc: hx('#6aa2dc'), hair_tip: hx('#4c86c8'),
    eye_l: hx('#3f92dc'), eye_dk_l: hx('#154476'), eye_r: hx('#3f92dc'), eye_dk_r: hx('#154476'),
    skin: hx('#fbe4d2'), skin_sh: hx('#e4bca6'), mouth: hx('#c06a78'),
    top: hx('#fbfcff'), top_sh: hx('#ccd6ea'), top_mid: hx('#e7edf7'),
    shoulder: hx('#2b3150'), shoulder_hi: hx('#4a5680'),
    trim: hx('#f4a6c4'), trim_dk: hx('#c8648f'), inner: hx('#22263e'),
    belt: hx('#22263e'), belt_dk: hx('#111424'), buckle: hx('#f8b0cc'),
    skirt: hx('#fbfcff'), skirt_sh: hx('#ccd6ea'), skirt_hem: hx('#2b3150'),
    legs: hx('#f6f9ff'), legs_sh: hx('#cfdaec'),
    boot_band: hx('#f4a6c4'), boot: hx('#e8f2ff'), boot_hi: hx('#ffffff'),
    boot_dk: hx('#8fb6e2'), sole: hx('#5a90c8'),
    ribbon: hx('#5a90c8'), ribbon_hi: hx('#9cc6f0'), ribbon_dk: hx('#2e5e96'),
    cuff: hx('#f4a6c4'), cuff_dk: hx('#c8648f'),
  }),
  lanmeng: look({
    name: '蓝梦琴', alias: '', epithet: '冰雪女神', role: '控制 / 辅助',
    hair_style: 'long', extras: ['snow_pin'], wear_skirt: true,
    hair: hx('#e9f0fb'), hair_hi: hx('#ffffff'), hair_acc: hx('#a8c8e8'), hair_tip: hx('#7cc8ff'),
    eye_l: hx('#78c8ff'), eye_dk_l: hx('#2a6ea6'), eye_r: hx('#78c8ff'), eye_dk_r: hx('#2a6ea6'),
    skin: hx('#fbe4d6'), skin_sh: hx('#e6c0ae'), mouth: hx('#c47688'),
    top: hx('#f7fbff'), top_sh: hx('#c8d8ea'), top_mid: hx('#e2edf9'),
    shoulder: hx('#9cd6ff'), shoulder_hi: hx('#d2f0ff'),
    trim: hx('#e8d08c'), trim_dk: hx('#b0944a'), inner: hx('#3a6c9a'),
    belt: hx('#7fd0ff'), belt_dk: hx('#3a84be'), buckle: hx('#f4e6b0'),
    skirt: hx('#bfe6ff'), skirt_sh: hx('#8cc4ec'), skirt_hem: hx('#f7fbff'),
    legs: hx('#f2f9ff'), legs_sh: hx('#c8daec'),
    boot_band: hx('#f7fbff'), boot: hx('#8cc8f4'), boot_hi: hx('#c6ecff'),
    boot_dk: hx('#3e78b0'), sole: hx('#e8f2fc'),
    ribbon: hx('#9cd4ff'), ribbon_hi: hx('#e0f4ff'), ribbon_dk: hx('#4a8cc4'),
    cuff: hx('#9cd6ff'), cuff_dk: hx('#3a84be'),
  }),
  qianlei: look({
    name: '钱磊', alias: '钱胖子', epithet: '召唤系', role: '召唤 / 控制',
    hair_style: 'short', body: 'chubby', extras: ['coin'],
    hair: hx('#4a3226'), hair_hi: hx('#7a5a42'), hair_acc: hx('#5c4030'),
    eye_l: hx('#b08a52'), eye_dk_l: hx('#5a3e22'), eye_r: hx('#b08a52'), eye_dk_r: hx('#5a3e22'),
    eye_hi: hx('#fff6e2'),
    skin: hx('#fbdcc0'), skin_sh: hx('#e6b896'), blush: hx('#f0a088'),
    top: hx('#f8efd8'), top_sh: hx('#d8c8a6'), top_mid: hx('#eee2c2'),
    shoulder: hx('#2f6a60'), shoulder_hi: hx('#4e9488'),
    trim: hx('#f4ce6c'), trim_dk: hx('#b88a36'), inner: hx('#3a2a20'),
    belt: hx('#8a5a34'), belt_dk: hx('#5e3a20'), buckle: hx('#f4ce6c'),
    legs: hx('#6a523c'), legs_sh: hx('#4e3a28'),
    boot_band: hx('#8a5a34'), boot: hx('#4e3626'), boot_hi: hx('#7c5a42'), boot_dk: hx('#2e1e14'),
    sole: hx('#d8c8a6'),
    ribbon: hx('#f4ce6c'), ribbon_hi: hx('#ffeaa8'), ribbon_dk: hx('#b88a36'),
    cuff: hx('#2f6a60'), cuff_dk: hx('#1c443e'),
    hair_hi2: hx('#d8b86a'),
  }),
  liufeng: look({
    name: '刘锋', alias: '疯子', epithet: '白龙王', role: '敏攻',
    hair_style: 'spiky', body: 'slim', eyes: 'narrow', extras: ['spear'],
    hair: hx('#242c3a'), hair_hi: hx('#5c7088'), hair_acc: hx('#c6d2e2'), // 银白发挑染
    eye_l: hx('#6cb8f0'), eye_dk_l: hx('#1e5080'), eye_r: hx('#6cb8f0'), eye_dk_r: hx('#1e5080'),
    skin: hx('#f6d5b8'), skin_sh: hx('#dcb090'), mouth: hx('#a05a58'),
    top: hx('#eef3fa'), top_sh: hx('#c2d0e2'), top_mid: hx('#dce6f2'),
    shoulder: hx('#6aaade'), shoulder_hi: hx('#b4e0ff'),
    trim: hx('#34527e'), trim_dk: hx('#1e3458'), inner: hx('#1e2c48'),
    belt: hx('#34527e'), belt_dk: hx('#1e3458'), buckle: hx('#c6e4ff'),
    legs: hx('#2a3a58'), legs_sh: hx('#1a2640'),
    boot_band: hx('#6aaade'), boot: hx('#22324e'), boot_hi: hx('#7ab4e4'), boot_dk: hx('#101b2e'),
    sole: hx('#dce6f2'),
    ribbon: hx('#7fc0f4'), ribbon_hi: hx('#c8ecff'), ribbon_dk: hx('#3a78ac'),
    cuff: hx('#6aaade'), cuff_dk: hx('#2e5e8e'),
  }),
  yuanen: look({
    name: '原恩辉辉', alias: '', epithet: '精灵王', role: '强攻 / 控制',
    hair_style: 'elf', extras: ['bow_weapon'],
    hair: hx('#f4ead8'), hair_hi: hx('#fffaf0'), hair_acc: hx('#d8c8b4'), hair_tip: hx('#f8b8d0'),
    eye_l: hx('#e0609c'), eye_dk_l: hx('#7a2450'), eye_r: hx('#9c7cff'), eye_dk_r: hx('#4a2c94'),
    skin: hx('#fce8dc'), skin_sh: hx('#e8c4b6'), blush: hx('#f6b0ac'), mouth: hx('#c47a8a'),
    top: hx('#f4fbf2'), top_sh: hx('#c4dec8'), top_mid: hx('#e0f2e2'),
    shoulder: hx('#4aaa78'), shoulder_hi: hx('#94e4b4'),
    trim: hx('#e8c878'), trim_dk: hx('#b0904a'), inner: hx('#2e6e54'),
    belt: hx('#4aaa78'), belt_dk: hx('#2a7050'), buckle: hx('#f4e6a8'),
    legs: hx('#f2f9f0'), legs_sh: hx('#c8dcc8'),
    boot_band: hx('#e8c878'), boot: hx('#6a5438'), boot_hi: hx('#b89464'), boot_dk: hx('#3e2e1c'),
    sole: hx('#e0d2b8'),
    ribbon: hx('#7c6ade'), ribbon_hi: hx('#b8acff'), ribbon_dk: hx('#4c3ea8'),
    cuff: hx('#4aaa78'), cuff_dk: hx('#2a7050'),
  }),
  tangyu: look({
    name: '唐雨格', alias: '', epithet: '天干麒麟', role: '强攻 / 控制',
    hair_style: 'updo', eyes: 'smile', extras: ['five_beads'], wear_skirt: true,
    hair: hx('#2e283c'), hair_hi: hx('#5a5070'), hair_acc: hx('#7c6e98'),
    eye_l: hx('#f0c060'), eye_dk_l: hx('#8a5a1a'), eye_r: hx('#f0c060'), eye_dk_r: hx('#8a5a1a'),
    eye_hi: hx('#fff8dc'),
    skin: hx('#fce0c8'), skin_sh: hx('#e6b89c'), blush: hx('#f4a898'), mouth: hx('#b45e62'),
    top: hx('#f7fbf4'), top_sh: hx('#c4d8cc'), top_mid: hx('#e2f0e4'),
    shoulder: hx('#2f8e78'), shoulder_hi: hx('#62c8ac'),
    trim: hx('#f0cc78'), trim_dk: hx('#b08a3c'), inner: hx('#1e4a44'),
    belt: hx('#f0cc78'), belt_dk: hx('#b08a3c'), buckle: hx('#fff0b8'),
    skirt: hx('#2a7a68'), skirt_sh: hx('#1e5c50'), skirt_hem: hx('#f0cc78'),
    legs: hx('#f6f3ea'), legs_sh: hx('#d4ccbc'),
    boot_band: hx('#f0cc78'), boot: hx('#2a6e62'), boot_hi: hx('#62c0ac'), boot_dk: hx('#123e36'),
    sole: hx('#f0e4c4'),
    ribbon: hx('#62c8ac'), ribbon_hi: hx('#a8f0dc'), ribbon_dk: hx('#2f8e78'),
    cuff: hx('#2f8e78'), cuff_dk: hx('#1e5c50'),
    hair_hi2: hx('#f0c060'),
  }),
};

const ORDER = ['xuanyu', 'baixiu', 'lanmeng', 'qianlei', 'liufeng', 'yuanen', 'tangyu'];

const FIVE_BEADS = [
  [96, 220, 206, 255], [244, 112, 112, 255], [248, 216, 110, 255],
  [240, 190, 96, 255], [104, 156, 240, 255],
] as const;

function newCanvas(): [Image, Draw] {
  const img = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  return [img, ImageDraw(img)];
}

function r(d: Draw, x0: number, y0: number, x1: number, y1: number, col: Color): void {
  d.rectangle([x0, y0, x1, y1], { fill: col });
}

function thickRibbon(d: Draw, pts: readonly Point[], col: Color, hi: Color, width = 3): void {
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    if (!p0 || !p1) continue;
    const x0 = p0[0] ?? 0, y0 = p0[1] ?? 0;
    const x1 = p1[0] ?? 0, y1 = p1[1] ?? 0;
    d.line([[x0, y0], [x1, y1]], { fill: col, width });
    d.line([[x0 - 1, y0 - 1], [x1 - 1, y1 - 1]], { fill: hi, width: 1 });
  }
  const last = pts[pts.length - 1];
  if (last) {
    const x = last[0] ?? 0, y = last[1] ?? 0;
    d.rectangle([x - 1, y - 1, x + 1, y + 1], { fill: col });
  }
}

function drawBow(d: Draw, cx: number, cy: number, col: Color, hi: Color, dk: Color): void {
  // 小蝴蝶结（宽约 11px）
  d.polygon([[cx - 1, cy], [cx - 5, cy - 2], [cx - 6, cy + 2], [cx - 2, cy + 2]], { fill: col });
  d.polygon([[cx + 1, cy], [cx + 5, cy - 2], [cx + 6, cy + 2], [cx + 2, cy + 2]], { fill: col });
  r(d, cx - 3, cy - 2, cx - 2, cy - 1, hi);
  r(d, cx + 3, cy - 1, cx + 4, cy, hi);
  r(d, cx - 1, cy - 1, cx + 1, cy + 1, dk);
}

function drawSnowflake(d: Draw, cx: number, cy: number, col: Color, hi: Color): void {
  r(d, cx - 1, cy - 2, cx + 1, cy + 2, col);
  r(d, cx - 2, cy - 1, cx + 2, cy + 1, col);
  r(d, cx, cy, cx, cy, hi);
  r(d, cx - 2, cy - 2, cx - 2, cy - 2, col);
  r(d, cx + 2, cy + 2, cx + 2, cy + 2, col);
}

function drawCoin(d: Draw, cx: number, cy: number, L: Look): void {
  d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], { fill: L.trim, outline: L.trim_dk });
  r(d, cx - 1, cy - 1, cx + 1, cy + 1, L.trim_dk);
  r(d, cx, cy, cx, cy, L.buckle);
  r(d, cx - 2, cy - 2, cx - 2, cy - 2, L.buckle);
}

function drawSpear(d: Draw, phase: number = 0): void {
  // 刘锋的白龙王枪（右手侧竖持，四方向都可见）
  const ink = [30, 40, 58, 255];
  const shaft = [236, 242, 250, 255];
  const hi = [255, 255, 255, 255];
  const sh = [150, 172, 200, 255];
  const tip = [214, 234, 252, 255];
  const glow = [118, 200, 255, 255];
  const tassel = [92, 178, 240, 255];
  const x = 29;
  d.line([[x, 46], [x, 8]], { fill: ink, width: 4 });
  d.line([[x, 46], [x, 8]], { fill: shaft, width: 2 });
  d.line([[x - 1, 44], [x - 1, 12]], { fill: sh, width: 1 });
  // 枪头（白龙龙头状）
  d.polygon([[29, 0], [31, 4], [31, 8], [29, 11], [27, 8], [27, 4]], { fill: tip, outline: ink });
  r(d, 28, 3, 29, 5, glow);
  r(d, 28, 2, 28, 3, hi);
  // 枪缨
  thickRibbon(d, [[27, 10], [24, 13], [24, 17]], tassel, glow, 1);
  if (phase === 0 || phase === 2) {
    r(d, 30, 6, 30, 6, hi);
    r(d, 27, 1, 27, 1, hi);
  }
}

function drawBowWeapon(d: Draw, phase: number = 0): void {
  // 原恩辉辉的精灵王弓（背在身后，左侧竖弧）
  const green = [74, 170, 120, 255];
  const hi = [150, 240, 190, 255];
  const dk = [36, 104, 78, 255];
  const purple = [126, 102, 214, 255];
  const purpleHi = [190, 174, 255, 255];
  const string = [232, 240, 250, 200];
  thickRibbon(d, [[9, 8], [4, 14], [2, 23], [4, 32], [9, 39]], green, hi, 2);
  r(d, 8, 9, 8, 38, dk);
  d.line([[9, 9], [9, 38]], { fill: string, width: 1 });
  r(d, 1, 21, 2, 25, purple);
  r(d, 1, 22, 1, 23, purpleHi);
  r(d, 7, 7, 9, 9, hi);
  if (phase === 1 || phase === 3) {
    r(d, 0, 20, 0, 20, purpleHi);
    r(d, 9, 11, 9, 11, hi);
  }
}

// ---------------------------------------------------------------- 腿 / 裙

function drawLegs(d: Draw, L: Look, phase: number): void {
  const liftL = phase === 0;
  const liftR = phase === 2;
  const chubby = L.body === 'chubby';
  const spans: readonly (readonly [number, number])[] = chubby ? [[9, 15], [17, 23]] : [[10, 15], [17, 22]];
  for (const [side, lift] of [['L', liftL], ['R', liftR]] as const) {
    const span = side === 'L' ? spans[0] : spans[1];
    const x0 = span?.[0] ?? 0, x1 = span?.[1] ?? 0;
    const dy = lift ? -1 : 0;
    r(d, x0, 33, x1, 40, L.legs);
    r(d, x0, 33, x1, 33, L.legs_sh);
    if (side === 'L') r(d, x1 - 1, 34, x1, 40, L.legs_sh);
    else r(d, x0, 34, x0 + 1, 40, L.legs_sh);
    const by = 40 + dy;
    const bx0 = side === 'L' ? x0 - 1 : x0;
    const bx1 = side === 'L' ? x1 : x1 + 1;
    r(d, bx0, by, bx1, by + 1, L.boot_band);
    r(d, bx0, by + 2, bx1, by + 5, L.boot);
    r(d, bx0, by + 2, bx0 + 2, by + 5, L.boot_hi);
    r(d, bx0, by + 4, bx1, by + 5, L.boot_dk);
    r(d, x0, by + 5, x1, by + 6, L.sole);
    r(d, bx0, by + 6, bx1, by + 7, INK);
  }
}

function drawSkirt(d: Draw, L: Look, ty: number, sw: number): void {
  const top = ty + 10;
  const [sk, sh, hem] = [L.skirt, L.skirt_sh, L.skirt_hem];
  d.polygon([[10, top], [22, top], [25 + sw, top + 8], [7 + sw, top + 8]], { fill: sk });
  r(d, 10, top, 22, top + 1, sk);
  r(d, 7 + sw, top + 8, 25 + sw, top + 9, hem);
  r(d, 9 + sw, top + 7, 23 + sw, top + 7, sh);
  // 裙褶
  r(d, 13, top + 3, 13, top + 7, sh);
  r(d, 16, top + 2, 16, top + 7, sh);
  r(d, 19, top + 3, 19, top + 7, sh);
  const extra = sw > 0 ? 22 + sw : 22;
  r(d, extra, top + 3, extra, top + 7, sh);
}

// ---------------------------------------------------------------- 头（正面 / 背面公用）

function eyesFront(d: Draw, L: Look, hy: number, chubby: boolean = false): void {
  const exs = chubby ? [9, 19] : [10, 18];
  if (L.eyes === 'narrow') {
    for (let i = 0; i < exs.length; i += 1) {
      const ex = exs[i];
      const col = i === 0 ? L.eye_l : L.eye_r;
      const dk = i === 0 ? L.eye_dk_l : L.eye_dk_r;
      r(d, ex, hy + 10, ex + 4, hy + 13, INK);
      r(d, ex + 1, hy + 10, ex + 3, hy + 12, L.eye_hi);
      r(d, ex + 1, hy + 11, ex + 3, hy + 12, col);
      r(d, ex + 2, hy + 12, ex + 2, hy + 13, dk);
      r(d, ex + 1, hy + 10, ex + 1, hy + 11, col);
    }
    // 锋利的剑眉
    d.line([[9, hy + 8], [13, hy + 9]], { fill: L.hair, width: 1 });
    d.line([[23, hy + 8], [19, hy + 9]], { fill: L.hair, width: 1 });
    return;
  }
  for (let i = 0; i < exs.length; i += 1) {
    const ex = exs[i] ?? 0;
    const col = i === 0 ? L.eye_l : L.eye_r;
    const dk = i === 0 ? L.eye_dk_l : L.eye_dk_r;
    r(d, ex, hy + 10, ex + 4, hy + 14, INK);
    r(d, ex + 1, hy + 10, ex + 3, hy + 14, L.eye_hi);
    r(d, ex + 1, hy + 11, ex + 3, hy + 13, col);
    r(d, ex + 2, hy + 12, ex + 3, hy + 14, dk);
    r(d, ex + 1, hy + 10, ex + 1, hy + 11, L.eye_hi);
    r(d, ex + 3, hy + 13, ex + 3, hy + 13, L.eye_hi);
  }
  if (L.eyes === 'smile') {
    r(d, 9, hy + 14, 9, hy + 14, L.blush);
    r(d, 24, hy + 14, 24, hy + 14, L.blush);
    r(d, 15, hy + 16, 17, hy + 16, L.mouth);
    r(d, 14, hy + 15, 14, hy + 15, L.mouth);
    r(d, 18, hy + 15, 18, hy + 15, L.mouth);
  } else {
    r(d, 8, hy + 14, 9, hy + 14, L.blush);
    r(d, 23, hy + 14, 24, hy + 14, L.blush);
    r(d, 15, hy + 16, 17, hy + 16, L.mouth);
    r(d, 16, hy + 17, 16, hy + 17, L.mouth);
  }
}

function browsFront(d: Draw, L: Look, hy: number): void {
  if (L.eyes === 'narrow') return;
  const brow = L.hair;
  r(d, 10, hy + 9, 13, hy + 9, brow);
  r(d, 19, hy + 9, 22, hy + 9, brow);
}

function hairFrontXuanyu(d: Draw, L: Look, hy: number): void {
  d.ellipse([5, hy, 27, hy + 16], { fill: L.hair });
  d.ellipse([8, hy + 6, 24, hy + 17], { fill: L.skin });
  r(d, 10, hy + 15, 22, hy + 16, L.skin_sh);
  r(d, 6, hy + 6, 8, hy + 17, L.hair);
  r(d, 24, hy + 6, 26, hy + 17, L.hair);
  r(d, 6, hy + 16, 8, hy + 19, L.hair);
  r(d, 24, hy + 16, 26, hy + 19, L.hair);
  r(d, 7, hy, 25, hy + 5, L.hair);
  for (const [x0, x1, y1] of ([[8, 10, hy + 9], [11, 13, hy + 8], [15, 16, hy + 7], [18, 20, hy + 8], [22, 24, hy + 9]] as const)) {
    d.polygon([[x0, hy + 4], [x1, hy + 4], [Math.floor((x0 + x1) / 2), y1]], { fill: L.hair });
  }
  d.polygon([[15, hy + 1], [17, hy], [18, hy + 3], [16, hy + 3]], { fill: L.hair });
  r(d, 16, hy - 2, 17, hy, L.hair);
  r(d, 9, hy + 2, 13, hy + 3, L.hair_hi);
  r(d, 18, hy + 1, 22, hy + 2, L.hair_acc);
  r(d, 7, hy + 5, 8, hy + 7, L.hair_hi);
  // 优化：金银双色挑染 + 发丝高光
  r(d, 10, hy + 3, 12, hy + 4, L.hair_hi2 ?? L.hair_hi);
  r(d, 11, hy + 5, 11, hy + 6, L.hair_hi2 ?? L.hair_hi);
  r(d, 20, hy + 1, 23, hy + 2, [206, 218, 232, 255]);
  r(d, 24, hy + 8, 25, hy + 11, L.hair_hi);
  r(d, 21, hy + 2, 22, hy + 2, L.hair_hi);
  r(d, 15, hy + 2, 15, hy + 3, L.hair_acc);
}

function hairFrontLong(d: Draw, L: Look, hy: number): void {
  const [h, hi, acc] = [L.hair, L.hair_hi, L.hair_acc];
  const tip = L.hair_tip ?? L.hair_acc;
  // 后发（长）
  d.ellipse([4, hy, 28, hy + 18], { fill: h });
  r(d, 4, hy + 12, 8, hy + 24, h);
  r(d, 24, hy + 12, 28, hy + 24, h);
  r(d, 4, hy + 22, 8, hy + 26, tip);
  r(d, 24, hy + 22, 28, hy + 26, tip);
  // 脸
  d.ellipse([8, hy + 6, 24, hy + 17], { fill: L.skin });
  r(d, 10, hy + 15, 22, hy + 16, L.skin_sh);
  // 侧发
  r(d, 5, hy + 7, 7, hy + 19, h);
  r(d, 25, hy + 7, 27, hy + 19, h);
  r(d, 5, hy + 19, 8, hy + 27, h);
  r(d, 24, hy + 19, 27, hy + 27, h);
  r(d, 8, hy + 26, 8, hy + 27, tip);
  r(d, 24, hy + 26, 24, hy + 27, tip);
  // 头顶
  r(d, 7, hy, 25, hy + 5, h);
  d.polygon([[8, hy + 4], [10, hy + 4], [9, hy + 9]], { fill: h });
  d.polygon([[12, hy + 4], [15, hy + 4], [13, hy + 8]], { fill: h });
  d.polygon([[18, hy + 4], [21, hy + 4], [20, hy + 8]], { fill: h });
  d.polygon([[23, hy + 4], [25, hy + 4], [25, hy + 9]], { fill: h });
  // 高光
  r(d, 9, hy + 2, 14, hy + 3, hi);
  r(d, 18, hy + 1, 23, hy + 2, acc);
  r(d, 6, hy + 8, 6, hy + 12, hi);
  r(d, 25, hy + 10, 25, hy + 14, hi);
  r(d, 7, hy + 13, 7, hy + 19, acc);
  r(d, 25, hy + 13, 25, hy + 19, acc);
  // 发梢渐变
  r(d, 6, hy + 20, 7, hy + 22, tip);
  r(d, 25, hy + 20, 26, hy + 22, tip);
}

function hairFrontUpdo(d: Draw, L: Look, hy: number): void {
  const [h, hi, acc] = [L.hair, L.hair_hi, L.hair_acc];
  // 发髻（头顶）
  d.ellipse([11, 0, 21, 8], { fill: h });
  d.ellipse([14, 0, 20, 5], { fill: hi });
  r(d, 12, 6, 20, 8, h);
  // 头
  d.ellipse([5, hy, 27, hy + 16], { fill: h });
  d.ellipse([8, hy + 6, 24, hy + 17], { fill: L.skin });
  r(d, 10, hy + 15, 22, hy + 16, L.skin_sh);
  r(d, 6, hy + 6, 8, hy + 15, h);
  r(d, 24, hy + 6, 26, hy + 15, h);
  r(d, 6, hy + 14, 7, hy + 18, h);
  r(d, 25, hy + 14, 26, hy + 18, h);
  r(d, 7, hy, 25, hy + 5, h);
  // 五色发丝：青、红、黄、金、蓝
  for (let i = 0; i < FIVE_BEADS.length; i += 1) {
    const col = (FIVE_BEADS[i] ?? FIVE_BEADS[0]);
    const x = 7 + i * 4;
    r(d, x, hy + 3, x + 1, hy + 6, col);
    r(d, x, hy + 5, x + 1, hy + 8, col);
  }
  r(d, 9, hy + 1, 13, hy + 2, hi);
  r(d, 18, hy + 1, 22, hy + 2, acc);
  // 发簪
  r(d, 10, 3, 22, 3, L.trim);
  r(d, 15, 2, 17, 4, L.trim_dk);
  r(d, 15, 2, 16, 3, L.buckle);
}

function hairFrontShort(d: Draw, L: Look, hy: number): void {
  const [h, hi, acc] = [L.hair, L.hair_hi, L.hair_acc];
  d.ellipse([4, hy, 28, hy + 17], { fill: h });
  if (L.body === 'chubby') {
    d.ellipse([6, hy + 6, 26, hy + 18], { fill: L.skin });
    r(d, 8, hy + 17, 24, hy + 18, L.skin_sh);
    r(d, 6, hy + 12, 7, hy + 15, L.skin_sh);
    r(d, 25, hy + 12, 26, hy + 15, L.skin_sh);
  } else {
    d.ellipse([8, hy + 6, 24, hy + 17], { fill: L.skin });
    r(d, 10, hy + 15, 22, hy + 16, L.skin_sh);
  }
  // 短发鬓角
  r(d, 5, hy + 6, 7, hy + 13, h);
  r(d, 25, hy + 6, 27, hy + 13, h);
  // 平刘海 + 小尖
  r(d, 7, hy, 25, hy + 5, h);
  for (const [x0, x1, y1] of ([[8, 11, hy + 8], [13, 15, hy + 7], [17, 19, hy + 8], [21, 24, hy + 8]] as const)) {
    d.polygon([[x0, hy + 4], [x1, hy + 4], [Math.floor((x0 + x1) / 2), y1]], { fill: h });
  }
  r(d, 10, hy + 2, 15, hy + 3, hi);
  r(d, 19, hy + 2, 23, hy + 3, acc);
  // 头顶小呆毛
  r(d, 16, hy - 1, 17, hy + 1, h);
  r(d, 18, hy, 19, hy + 1, h);
}

function hairFrontSpiky(d: Draw, L: Look, hy: number): void {
  const [h, hi, acc] = [L.hair, L.hair_hi, L.hair_acc];
  d.ellipse([5, hy + 1, 27, hy + 16], { fill: h });
  // 刺猬头：尖刺
  for (const x0 of [6, 10, 14, 18, 22]) {
    d.polygon([[x0, hy + 4], [x0 + 4, hy + 4], [x0 + 2, hy - 2]], { fill: h });
  }
  r(d, 7, hy + 2, 25, hy + 6, h);
  d.ellipse([8, hy + 6, 24, hy + 17], { fill: L.skin });
  r(d, 10, hy + 15, 22, hy + 16, L.skin_sh);
  r(d, 6, hy + 8, 8, hy + 14, h);
  r(d, 24, hy + 8, 26, hy + 14, h);
  // 刘海斜尖
  d.polygon([[9, hy + 4], [15, hy + 5], [12, hy + 10]], { fill: h });
  d.polygon([[16, hy + 5], [23, hy + 4], [20, hy + 10]], { fill: h });
  // 银白挑染
  r(d, 17, hy + 1, 19, hy + 2, acc);
  r(d, 20, hy + 4, 21, hy + 7, acc);
  r(d, 8, hy + 3, 12, hy + 4, hi);
  r(d, 12, hy + 2, 13, hy + 4, hi);
}

function hairFrontElf(d: Draw, L: Look, hy: number): void {
  hairFrontLong(d, L, hy);
  // 尖耳（精灵，向外伸出的长耳）
  const ear = L.skin;
  const earIn = L.blush;
  d.polygon([[8, hy + 10], [1, hy + 6], [4, hy + 15], [8, hy + 14]], { fill: ear });
  d.polygon([[24, hy + 10], [31, hy + 6], [28, hy + 15], [24, hy + 14]], { fill: ear });
  // 耳廓描边 + 耳内粉
  d.line([[1, hy + 6], [4, hy + 15], [8, hy + 14]], { fill: L.skin_sh });
  d.line([[31, hy + 6], [28, hy + 15], [24, hy + 14]], { fill: L.skin_sh });
  r(d, 3, hy + 9, 5, hy + 12, earIn);
  r(d, 27, hy + 9, 29, hy + 12, earIn);
  r(d, 2, hy + 7, 2, hy + 8, L.skin_sh);
  r(d, 30, hy + 7, 30, hy + 8, L.skin_sh);
}

function hairBack(d: Draw, L: Look, phase: number, hy: number = 2): void {
  const [h, hi, acc] = [L.hair, L.hair_hi, L.hair_acc];
  const tip = L.hair_tip ?? acc;
  const sw = (SWAY[phase] ?? 0);
  const style = L.hair_style;
  if (style === 'long' || style === 'elf') {
    // 大片长发披在背后
    d.ellipse([4, hy, 28, hy + 18], { fill: h });
    r(d, 5, hy + 12, 27, hy + 30, h);
    r(d, 5, hy + 28, 27, hy + 32, h);
    r(d, 6 + sw, hy + 31, 12 + sw, hy + 34, h);
    r(d, 20 + sw, hy + 31, 26 + sw, hy + 34, tip);
    r(d, 8, hy + 32, 14, hy + 34, tip);
    // 发流高光
    r(d, 9, hy + 4, 15, hy + 5, hi);
    r(d, 18, hy + 2, 23, hy + 3, hi);
    r(d, 15, hy + 6, 16, hy + 26, acc);
    r(d, 8, hy + 10, 8, hy + 22, acc);
    r(d, 23, hy + 9, 23, hy + 22, acc);
    r(d, 11, hy + 20, 11, hy + 28, hi);
    r(d, 20, hy + 18, 20, hy + 28, hi);
    // 发梢分缕
    r(d, 7, hy + 27, 9, hy + 31, tip);
    r(d, 14, hy + 28, 15, hy + 31, tip);
    r(d, 22, hy + 27, 24, hy + 31, tip);
  } else if (style === 'updo') {
    // 发髻 + 收拢的头发
    d.ellipse([11, 0, 21, 8], { fill: h });
    d.ellipse([14, 0, 20, 5], { fill: hi });
    r(d, 12, 6, 20, 8, h);
    d.ellipse([5, hy, 27, hy + 18], { fill: h });
    r(d, 7, hy + 14, 25, hy + 22, h);
    r(d, 9, hy + 21, 23, hy + 23, h);
    r(d, 9, hy + 22, 14, hy + 24, tip);
    r(d, 19, hy + 22, 23, hy + 24, tip);
    // 五色发丝（发髻下）
    for (let i = 0; i < FIVE_BEADS.length; i += 1) {
      const x = 8 + i * 4;
      r(d, x, hy + 8, x + 1, hy + 15, (FIVE_BEADS[i] ?? FIVE_BEADS[0]));
    }
    r(d, 9, hy + 3, 14, hy + 4, hi);
    r(d, 18, hy + 3, 23, hy + 4, acc);
    r(d, 10, 3, 22, 3, L.trim);
    r(d, 15, 2, 17, 4, L.trim_dk);
  } else {
    d.ellipse([4, hy, 28, hy + 18], { fill: h });
    r(d, 7, hy + 14, 25, hy + 20, h);
    r(d, 10, hy + 19, 22, hy + 21, style === 'xuanyu' ? tip : h);
    r(d, 9, hy + 3, 15, hy + 4, hi);
    r(d, 18, hy + 2, 23, hy + 3, hi);
    r(d, 15, hy + 6, 16, hy + 16, acc);
    r(d, 8, hy + 8, 8, hy + 15, hi);
    r(d, 23, hy + 8, 23, hy + 15, hi);
    if (style === 'spiky') {
      for (const x0 of [6, 10, 14, 18, 22]) {
        d.polygon([[x0, hy + 5], [x0 + 4, hy + 5], [x0 + 2, hy - 1]], { fill: h });
      }
      r(d, 17, hy + 2, 19, hy + 3, acc);
    }
    if (style === 'short') {
      r(d, 16, hy - 1, 17, hy + 1, h);
    }
  }
}

// ---------------------------------------------------------------- 正面

function drawFront(L: Look, phase: number): Image {
  const [img, d] = newCanvas();
  const b = (BOB[phase] ?? 0);
  const sw = (SWAY[phase] ?? 0);
  const armL = (ARM_L[phase] ?? 0);
  const armR = (ARM_R[phase] ?? 0);
  const h = L.hair_style;
  const ex = L.extras;
  const slim = L.body === 'slim' || L.wear_skirt;

  d.ellipse([6, 43, 26, 47], { fill: SHADOW });

  // 身后：飘带 / 长发的后发尾部 / 武器
  if (ex.has('ribbons')) {
    thickRibbon(d, [[8, 30], [4 + sw, 35], [3 + sw, 41], [5 + sw, 45]], L.ribbon, L.ribbon_hi, 3);
    thickRibbon(d, [[10, 31], [8 + sw, 38], [8 + sw, 43]], L.ribbon_dk, L.ribbon, 2);
  }
  if (h === 'long' || h === 'elf') {
    const side = L.hair;
    const tip = L.hair_tip ?? L.hair_acc;
    r(d, 4, 17, 7, 28, side);
    r(d, 25, 17, 28, 28, side);
    r(d, 4, 26, 7, 29, tip);
    r(d, 25, 26, 28, 29, tip);
  }
  if (ex.has('spear')) drawSpear(d, phase);
  if (ex.has('bow_weapon')) drawBowWeapon(d, phase);

  drawLegs(d, L, phase);
  const ty = 20 + b;
  if (L.wear_skirt) drawSkirt(d, L, ty, sw);

  // ---- 躯干
  const chubby = L.body === 'chubby';
  const [lo, hi] = chubby ? [7, 25] : (slim ? [10, 22] : [9, 23]);
  const [top, tsh, tmid] = [L.top, L.top_sh, L.top_mid];
  r(d, lo, ty, hi, ty + 11, top);
  r(d, lo, ty + 2, lo + 1, ty + 10, tsh);
  r(d, hi - 1, ty, hi, ty + 10, tsh);
  r(d, lo, ty + 10, hi, ty + 11, tsh);
  // 肩部色块
  d.polygon([[lo, ty], [lo + 4, ty], [lo + 3, ty + 4], [lo - 1, ty + 5]], { fill: L.shoulder });
  d.polygon([[hi, ty], [hi - 4, ty], [hi - 3, ty + 4], [hi + 1, ty + 5]], { fill: L.shoulder });
  d.line([[lo, ty], [lo + 4, ty]], { fill: L.shoulder_hi, width: 1 });
  d.line([[hi, ty], [hi - 4, ty]], { fill: L.shoulder_hi, width: 1 });
  if (chubby) {
    r(d, lo + 1, ty + 7, lo + 2, ty + 10, tsh);
    r(d, hi - 2, ty + 7, hi - 1, ty + 10, tsh);
  }
  // 内衬 V 领 / 衣襟
  if (!ex.has('coin')) {
    const cx = 16;
    d.polygon([[cx - 2, ty], [cx + 2, ty], [cx + 1, ty + 6], [cx - 1, ty + 6]], { fill: L.inner });
    d.line([[cx - 3, ty], [cx - 1, ty + 6]], { fill: L.trim, width: 1 });
    d.line([[cx + 3, ty], [cx + 1, ty + 6]], { fill: L.trim, width: 1 });
    r(d, cx, ty + 7, cx, ty + 7, L.trim_dk);
    r(d, cx, ty + 9, cx, ty + 9, L.trim_dk);
  } else {
    r(d, 14, ty, 18, ty + 2, L.shoulder);
    r(d, 14, ty, 18, ty, L.shoulder_hi);
  }
  // 腰带
  r(d, lo - 1, ty + 11, hi + 1, ty + 13, L.belt);
  r(d, lo - 1, ty + 13, hi + 1, ty + 13, L.belt_dk);
  r(d, 14, ty + 12, 18, ty + 14, L.belt_dk);
  r(d, 15, ty + 12, 17, ty + 13, L.buckle);
  if (ex.has('ribbons')) {
    thickRibbon(d, [[lo - 1, ty + 13], [6 + sw, ty + 16], [6 + sw, ty + 20]], L.ribbon_dk, L.ribbon, 2);
  }

  // ---- 双臂
  let axL, axR;
  if (chubby) { axL = [2, 7]; axR = [25, 30]; } else if (slim) { axL = [5, 8]; axR = [24, 27]; } else { axL = [4, 8]; axR = [24, 28]; }
  for (const [side, ady] of [['L', armL], ['R', armR]] as const) {
    const [ax0, ax1] = side === 'L' ? axL : axR;
    const ay = 22 + b + ady;
    r(d, ax0, ay, ax1, ay + 7, top);
    r(d, ax0, ay, ax1, ay, tmid);
    if (side === 'L') r(d, ax0, ay, ax0, ay + 7, tsh);
    else r(d, ax1, ay, ax1, ay + 7, tsh);
    r(d, ax0, ay + 7, ax1, ay + 9, L.cuff);
    r(d, ax0, ay + 9, ax1, ay + 9, L.cuff_dk);
    r(d, ax0 + 1, ay + 10, ax1 - 1, ay + 12, L.skin);
    r(d, ax0 + 1, ay + 12, ax1 - 1, ay + 12, L.skin_sh);
  }

  // 脖子
  r(d, 14, 17, 18, 20, L.skin_sh);

  // ---- 头与脸
  const hy = 2;
  if (h === 'xuanyu') hairFrontXuanyu(d, L, hy);
  else if (h === 'long') hairFrontLong(d, L, hy);
  else if (h === 'updo') hairFrontUpdo(d, L, hy);
  else if (h === 'short') hairFrontShort(d, L, hy);
  else if (h === 'spiky') hairFrontSpiky(d, L, hy);
  else if (h === 'elf') hairFrontElf(d, L, hy);
  browsFront(d, L, hy);
  eyesFront(d, L, hy, chubby);

  // 头顶 / 发饰
  if (ex.has('hair_bow')) {
    drawBow(d, 16, 2, L.ribbon_pink, L.ribbon_pink_hi, L.ribbon_pink_dk);
    // 珊瑚色发饰
    r(d, 7, 2, 8, 4, [240, 150, 110, 255]);
    r(d, 8, 1, 9, 2, [255, 196, 160, 255]);
  }
  if (ex.has('snow_pin')) {
    drawSnowflake(d, 8, 5, [200, 234, 255, 255], [255, 255, 255, 255]);
    r(d, 10, 7, 11, 8, L.accent_dk);
  }
  if (ex.has('five_beads')) {
    // 发髻上的五色珠
    for (let i = 0; i < FIVE_BEADS.length; i += 1) {
      r(d, 11 + i * 2, 6, 12 + i * 2, 7, (FIVE_BEADS[i] ?? FIVE_BEADS[0]));
    }
  }

  // ---- 胸前饰物
  if (ex.has('chest_bow')) {
    drawBow(d, 16, ty + 2, L.ribbon_pink, L.ribbon_pink_hi, L.ribbon_pink_dk);
    thickRibbon(d, [[14, ty + 3], [12 + sw, ty + 7], [12 + sw, ty + 11]], L.ribbon_pink, L.ribbon_pink_hi, 1);
    thickRibbon(d, [[18, ty + 3], [20 + sw, ty + 7], [20 + sw, ty + 11]], L.ribbon_pink_dk, L.ribbon_pink, 1);
  }
  if (ex.has('coin')) {
    drawCoin(d, 16, ty + 5, L);
    drawCoin(d, lo + 1, ty + 11, L);
    // 钱袋
    r(d, lo - 2, ty + 12, lo + 1, ty + 15, L.belt);
    r(d, lo - 1, ty + 11, lo, ty + 12, L.trim);
  }
  if (ex.has('five_beads')) {
    for (let i = 0; i < FIVE_BEADS.length; i += 1) {
      r(d, 9 + i * 3, ty + 11, 10 + i * 3, ty + 12, (FIVE_BEADS[i] ?? FIVE_BEADS[0]));
    }
  }
  if (ex.has('dragon_emblem')) {
    // 胸口龙纹金徽
    r(d, 15, ty + 7, 17, ty + 9, L.trim);
    r(d, 14, ty + 8, 18, ty + 8, L.trim_dk);
    r(d, 16, ty + 7, 16, ty + 8, L.buckle);
    // 双肩龙鳞金点
    r(d, lo + 1, ty + 2, lo + 1, ty + 3, L.trim);
    r(d, lo + 3, ty + 1, lo + 3, ty + 2, L.trim);
    r(d, hi - 1, ty + 2, hi - 1, ty + 3, L.trim);
    r(d, hi - 3, ty + 1, hi - 3, ty + 2, L.trim);
  }

  return img;
}

// ---------------------------------------------------------------- 背面

function drawBack(L: Look, phase: number): Image {
  const [img, d] = newCanvas();
  const b = (BOB[phase] ?? 0);
  const sw = (SWAY[phase] ?? 0);
  const armL = (ARM_L[phase] ?? 0);
  const armR = (ARM_R[phase] ?? 0);
  const ex = L.extras;
  const slim = L.body === 'slim' || L.wear_skirt;

  d.ellipse([6, 43, 26, 47], { fill: SHADOW });

  if (ex.has('ribbons')) {
    thickRibbon(d, [[13, 21], [9 + sw, 28], [7 + sw, 35], [9 + sw, 40]], L.ribbon, L.ribbon_hi, 3);
    thickRibbon(d, [[19, 21], [22 + sw, 28], [24 + sw, 34], [22 + sw, 39]], L.ribbon_dk, L.ribbon, 3);
  }
  if (ex.has('spear')) drawSpear(d, phase);

  drawLegs(d, L, phase);
  const ty = 20 + b;
  if (L.wear_skirt) drawSkirt(d, L, ty, sw);

  // ---- 躯干背面
  const chubby = L.body === 'chubby';
  const [lo, hi] = chubby ? [7, 25] : (slim ? [10, 22] : [9, 23]);
  const [top, tsh] = [L.top, L.top_sh];
  r(d, lo, ty, hi, ty + 11, top);
  r(d, lo, ty + 2, lo + 1, ty + 10, tsh);
  r(d, hi, ty, hi, ty + 10, tsh);
  r(d, lo, ty + 10, hi, ty + 11, tsh);
  // 后领
  r(d, lo + 2, ty, hi - 2, ty + 2, L.shoulder);
  r(d, lo + 2, ty, hi - 2, ty, L.shoulder_hi);
  // 背部纹样（统一用肩色 + 金徽）
  const c = 16;
  if (ex.has('dragon_emblem')) {
    r(d, c - 1, ty + 3, c + 1, ty + 9, L.shoulder);
    r(d, c - 2, ty + 5, c + 2, ty + 7, L.shoulder);
    r(d, c - 1, ty + 4, c + 1, ty + 8, L.shoulder);
    r(d, c, ty + 5, c, ty + 6, L.trim);
    r(d, c - 1, ty + 5, c + 1, ty + 6, L.trim);
    r(d, c, ty + 6, c, ty + 7, L.trim_dk);
  } else if (ex.has('coin')) {
    drawCoin(d, c, ty + 6, L);
  } else if (!ex.has('ribbons')) {
    r(d, c, ty + 3, c, ty + 8, L.shoulder);
    r(d, c - 1, ty + 5, c + 1, ty + 6, L.shoulder);
    r(d, c, ty + 5, c, ty + 5, L.trim);
  }
  // 腰带
  r(d, lo - 1, ty + 11, hi + 1, ty + 13, L.belt);
  r(d, lo - 1, ty + 13, hi + 1, ty + 13, L.belt_dk);
  if (ex.has('five_beads')) {
    for (let i = 0; i < FIVE_BEADS.length; i += 1) {
      r(d, 9 + i * 3, ty + 11, 10 + i * 3, ty + 12, (FIVE_BEADS[i] ?? FIVE_BEADS[0]));
    }
  }

  // ---- 双臂背面
  let axL, axR;
  if (chubby) { axL = [2, 7]; axR = [25, 30]; } else if (slim) { axL = [5, 8]; axR = [24, 27]; } else { axL = [4, 8]; axR = [24, 28]; }
  for (const [side, ady] of [['L', armL], ['R', armR]] as const) {
    const [ax0, ax1] = side === 'L' ? axL : axR;
    const ay = 22 + b + ady;
    r(d, ax0, ay, ax1, ay + 7, top);
    r(d, ax0, ay, ax1, ay, L.top_mid);
    r(d, ax0, ay, ax0, ay + 7, tsh);
    r(d, ax0, ay + 7, ax1, ay + 9, L.cuff);
    r(d, ax0, ay + 9, ax1, ay + 9, L.cuff_dk);
    r(d, ax0 + 1, ay + 10, ax1 - 1, ay + 12, L.skin);
    r(d, ax0 + 1, ay + 12, ax1 - 1, ay + 12, L.skin_sh);
  }

  r(d, 14, 17, 18, 20, L.skin_sh);

  // ---- 后脑勺 / 后发
  hairBack(d, L, phase);

  // 背面饰物
  if (ex.has('hair_bow')) {
    drawBow(d, 16, 13, L.ribbon_pink, L.ribbon_pink_hi, L.ribbon_pink_dk);
    thickRibbon(d, [[13, 15], [12 + sw, 22], [12 + sw, 28]], L.ribbon_pink, L.ribbon_pink_hi, 2);
    thickRibbon(d, [[19, 15], [20 + sw, 22], [20 + sw, 28]], L.ribbon_pink_dk, L.ribbon_pink, 2);
  }
  if (ex.has('bow_weapon')) drawBowWeapon(d, phase);
  if (ex.has('snow_pin')) drawSnowflake(d, 8, 6, [200, 234, 255, 255], [255, 255, 255, 255]);

  return img;
}

// ---------------------------------------------------------------- 侧面（朝右）

function drawSide(L: Look, phase: number): Image {
  const [img, d] = newCanvas();
  const b = (BOB[phase] ?? 0);
  const sw = (SWAY[phase] ?? 0);
  const offFront = ([4, 1, -3, -1][phase] ?? 0);
  const offBack = ([-3, -1, 4, 1][phase] ?? 0);
  const armDx = ([-2, 0, 2, 0][phase] ?? 0);
  const h = L.hair_style;
  const ex = L.extras;
  const chubby = L.body === 'chubby';

  d.ellipse([5, 43, 27, 47], { fill: SHADOW });

  if (ex.has('ribbons')) {
    thickRibbon(d, [[11, 30], [6 + sw, 34], [3 + sw, 40], [4 + sw, 44]], L.ribbon, L.ribbon_hi, 3);
    thickRibbon(d, [[10, 28], [5 + sw, 31], [2 + sw, 35]], L.ribbon_dk, L.ribbon, 2);
  }
  if (ex.has('spear')) drawSpear(d, phase);
  if (ex.has('bow_weapon')) drawBowWeapon(d, phase);

  // ---- 腿
  let legw, bx, fx;
  if (chubby) {
    legw = 7;
    bx = 10 + offBack;
    fx = 12 + offFront;
  } else {
    legw = 5;
    bx = 12 + offBack;
    fx = 12 + offFront;
  }
  // 后腿
  r(d, bx, 33, bx + legw, 40, L.legs_sh);
  r(d, bx, 33, bx + legw, 33, L.top_sh);
  r(d, bx - 1, 40, bx + legw + 1, 41, L.boot_band);
  r(d, bx - 1, 42, bx + legw + 1, 45, L.boot_dk);
  r(d, bx - 2, 43, bx + legw + 2, 46, L.boot);
  r(d, bx - 2, 44, bx + legw + 2, 45, L.boot_hi);
  r(d, bx - 1, 45, bx + legw + 2, 46, INK);
  r(d, bx + legw, 43, bx + legw + 2, 46, L.sole);
  // 前腿
  r(d, fx, 33, fx + legw, 40, L.legs);
  r(d, fx, 33, fx + legw, 33, L.legs_sh);
  r(d, fx + legw - 1, 34, fx + legw, 40, L.legs_sh);
  r(d, fx - 1, 40, fx + legw + 1, 41, L.boot_band);
  r(d, fx - 1, 42, fx + legw + 1, 45, L.boot);
  r(d, fx - 2, 43, fx + legw + 2, 46, L.boot);
  r(d, fx - 2, 43, fx + legw + 2, 44, L.boot_hi);
  r(d, fx + 2, 44, fx + legw + 3, 46, L.sole);
  r(d, fx - 1, 45, fx + legw + 3, 46, INK);

  const ty = 20 + b;
  if (L.wear_skirt) {
    const [sk, sh, hem] = [L.skirt, L.skirt_sh, L.skirt_hem];
    d.polygon([[10, ty + 10], [21, ty + 10], [23 + sw, ty + 19], [6 + sw, ty + 19]], { fill: sk });
    r(d, 6 + sw, ty + 18, 23 + sw, ty + 19, hem);
    r(d, 6 + sw, ty + 17, 23 + sw, ty + 17, sh);
    r(d, 15, ty + 13, 15, ty + 17, sh);
  }

  // ---- 躯干
  const [lo, hi] = chubby ? [7, 23] : [11, 21];
  r(d, lo, ty, hi, ty + 11, L.top);
  r(d, lo, ty + 2, lo + 1, ty + 10, L.top_sh);
  r(d, hi - 1, ty, hi, ty + 10, L.top_mid);
  r(d, lo, ty + 10, hi, ty + 11, L.top_sh);
  // 肩
  d.polygon([[lo, ty], [lo + 5, ty], [lo + 4, ty + 4], [lo, ty + 5]], { fill: L.shoulder });
  r(d, lo, ty, lo + 5, ty, L.shoulder_hi);
  // 前襟
  r(d, hi - 2, ty, hi - 1, ty + 8, L.trim);
  // 腰带
  r(d, lo - 1, ty + 11, hi + 1, ty + 13, L.belt);
  r(d, lo - 1, ty + 13, hi + 1, ty + 13, L.belt_dk);
  r(d, hi - 3, ty + 12, hi - 1, ty + 14, L.belt_dk);

  // 可见手臂
  let ax, aw;
  if (chubby) { ax = 12 + armDx; aw = 5; } else { ax = 14 + armDx; aw = 4; }
  r(d, ax, ty + 2, ax + aw, ty + 8, L.top);
  r(d, ax, ty + 2, ax + 1, ty + 8, L.top_sh);
  r(d, ax, ty + 8, ax + aw, ty + 10, L.cuff);
  r(d, ax, ty + 9, ax + aw, ty + 10, L.cuff_dk);
  r(d, ax + 1, ty + 10, ax + aw, ty + 12, L.skin);
  r(d, ax + 1, ty + 12, ax + aw, ty + 12, L.skin_sh);

  // 脖子
  r(d, 14, 17, 17, 20, L.skin_sh);

  // ---- 头（朝右）
  const hy = 2;
  const hair = L.hair;
  if (h === 'xuanyu') {
    d.ellipse([5, hy, 27, hy + 18], { fill: hair });
    d.ellipse([11, hy + 7, 24, hy + 19], { fill: L.skin });
    r(d, 6, hy + 8, 10, hy + 17, hair);
    r(d, 6, hy + 15, 9, hy + 19, hair);
    r(d, 8, hy + 16, 12, hy + 19, hair);
    r(d, 12, hy + 2, 24, hy + 5, hair);
    for (const [x0, x1, y1] of ([[18, 20, hy + 10], [21, 23, hy + 9], [24, 25, hy + 8]] as const)) {
      d.polygon([[x0, hy + 5], [x1, hy + 5], [Math.min(x1 + 1, 26), y1]], { fill: hair });
    }
    r(d, 16, hy, 17, hy + 2, hair);
    r(d, 18, hy, 19, hy + 1, hair);
    r(d, 9, hy + 4, 14, hy + 5, L.hair_hi);
    r(d, 17, hy + 3, 22, hy + 4, L.hair_acc);
    r(d, 8, hy + 8, 9, hy + 12, L.hair_hi);
    r(d, 19, hy + 4, 20, hy + 4, L.hair_hi2 ?? L.hair_hi);
  } else if (h === 'long' || h === 'elf') {
    const tip = L.hair_tip ?? L.hair_acc;
    d.ellipse([4, hy, 28, hy + 18], { fill: hair });
    // 向后垂的长发
    r(d, 3, hy + 10, 8, hy + 27, hair);
    r(d, 3 + sw, hy + 25, 9 + sw, hy + 30, hair);
    r(d, 4 + sw, hy + 29, 10 + sw, hy + 31, tip);
    r(d, 5, hy + 13, 5, hy + 24, L.hair_hi);
    r(d, 7, hy + 20, 7, hy + 27, tip);
    d.ellipse([11, hy + 7, 24, hy + 19], { fill: L.skin });
    r(d, 8, hy + 8, 10, hy + 17, hair);
    r(d, 12, hy + 2, 24, hy + 5, hair);
    for (const [x0, x1, y1] of ([[19, 21, hy + 10], [22, 24, hy + 9], [25, 26, hy + 8]] as const)) {
      d.polygon([[x0, hy + 5], [x1, hy + 5], [Math.min(x1 + 1, 26), y1]], { fill: hair });
    }
    r(d, 9, hy + 4, 14, hy + 5, L.hair_hi);
    r(d, 17, hy + 3, 22, hy + 4, L.hair_acc);
    r(d, 7, hy + 9, 8, hy + 13, L.hair_hi);
    if (h === 'elf') {
      d.polygon([[12, hy + 10], [3, hy + 4], [7, hy + 16], [12, hy + 15]], { fill: L.skin });
      d.line([[3, hy + 4], [7, hy + 16]], { fill: L.skin_sh });
      r(d, 6, hy + 9, 9, hy + 12, L.blush);
    }
  } else if (h === 'updo') {
    // 发髻
    d.ellipse([12, 0, 22, 8], { fill: hair });
    d.ellipse([15, 0, 21, 5], { fill: L.hair_hi });
    r(d, 13, 6, 21, 8, hair);
    d.ellipse([5, hy, 27, hy + 18], { fill: hair });
    d.ellipse([11, hy + 7, 24, hy + 19], { fill: L.skin });
    r(d, 6, hy + 8, 10, hy + 15, hair);
    r(d, 6, hy + 14, 9, hy + 18, hair);
    r(d, 12, hy + 2, 24, hy + 5, hair);
    for (const [x0, x1, y1] of ([[19, 21, hy + 10], [22, 24, hy + 9], [25, 26, hy + 8]] as const)) {
      d.polygon([[x0, hy + 5], [x1, hy + 5], [Math.min(x1 + 1, 26), y1]], { fill: hair });
    }
    for (let i = 0; i < FIVE_BEADS.length; i += 1) {
      const x = 8 + i * 3;
      r(d, x, hy + 6, x + 1, hy + 11, (FIVE_BEADS[i] ?? FIVE_BEADS[0]));
    }
    r(d, 9, hy + 4, 14, hy + 5, L.hair_hi);
    r(d, 12, 3, 22, 3, L.trim);
    r(d, 16, 2, 18, 4, L.trim_dk);
  } else if (h === 'short') {
    d.ellipse([4, hy, 28, hy + 17], { fill: hair });
    if (chubby) {
      d.ellipse([8, hy + 7, 25, hy + 19], { fill: L.skin });
      r(d, 8, hy + 17, 23, hy + 18, L.skin_sh);
    } else {
      d.ellipse([11, hy + 7, 24, hy + 19], { fill: L.skin });
    }
    r(d, 6, hy + 8, 10, hy + 15, hair);
    r(d, 12, hy + 2, 24, hy + 5, hair);
    for (const [x0, x1, y1] of ([[19, 21, hy + 9], [22, 24, hy + 9]] as const)) {
      d.polygon([[x0, hy + 5], [x1, hy + 5], [Math.min(x1 + 1, 26), y1]], { fill: hair });
    }
    r(d, 9, hy + 4, 14, hy + 5, L.hair_hi);
    r(d, 17, hy + 3, 22, hy + 4, L.hair_acc);
  } else if (h === 'spiky') {
    d.ellipse([5, hy + 1, 27, hy + 17], { fill: hair });
    for (const x0 of [9, 13, 17, 21, 24]) {
      d.polygon([[x0, hy + 5], [x0 + 3, hy + 5], [x0 + 1, hy - 2]], { fill: hair });
    }
    d.ellipse([11, hy + 7, 24, hy + 19], { fill: L.skin });
    r(d, 7, hy + 8, 10, hy + 15, hair);
    r(d, 12, hy + 3, 24, hy + 6, hair);
    d.polygon([[19, hy + 5], [25, hy + 5], [22, hy + 11]], { fill: hair });
    d.polygon([[24, hy + 4], [29, hy + 6], [25, hy + 11]], { fill: hair });
    r(d, 9, hy + 4, 13, hy + 5, L.hair_hi);
    r(d, 18, hy + 3, 21, hy + 4, L.hair_acc);
  }

  // ---- 侧脸五官
  const eyeCol = h === 'elf' ? L.eye_r : L.eye_l;
  const eyeDk = h === 'elf' ? L.eye_dk_r : L.eye_dk_l;
  if (L.eyes === 'narrow') {
    r(d, 19, hy + 9, 22, hy + 9, L.hair);
    r(d, 19, hy + 10, 23, hy + 13, INK);
    r(d, 20, hy + 10, 22, hy + 12, L.eye_hi);
    r(d, 20, hy + 11, 22, hy + 12, eyeCol);
    r(d, 21, hy + 12, 22, hy + 13, eyeDk);
  } else {
    r(d, 19, hy + 9, 22, hy + 9, L.hair);
    r(d, 19, hy + 10, 23, hy + 14, INK);
    r(d, 20, hy + 10, 22, hy + 14, L.eye_hi);
    r(d, 20, hy + 11, 22, hy + 13, eyeCol);
    r(d, 21, hy + 12, 22, hy + 14, eyeDk);
    r(d, 20, hy + 10, 20, hy + 11, L.eye_hi);
  }
  // 腮红、鼻、嘴
  r(d, 23, hy + 14, 24, hy + 14, L.blush);
  r(d, 24, hy + 14, 24, hy + 15, L.skin_sh);
  if (L.eyes === 'smile') {
    r(d, 22, hy + 16, 24, hy + 16, L.mouth);
    r(d, 25, hy + 15, 25, hy + 15, L.mouth);
  } else {
    r(d, 23, hy + 16, 24, hy + 16, L.mouth);
    r(d, 24, hy + 17, 24, hy + 17, L.mouth);
  }

  // ---- 侧面饰物
  if (ex.has('hair_bow')) {
    drawBow(d, 8, 6, L.ribbon_pink, L.ribbon_pink_hi, L.ribbon_pink_dk);
    thickRibbon(d, [[6, 8], [4 + sw, 15], [4 + sw, 22]], L.ribbon_pink, L.ribbon_pink_hi, 1);
  }
  if (ex.has('snow_pin')) drawSnowflake(d, 18, 4, [200, 234, 255, 255], [255, 255, 255, 255]);
  if (ex.has('five_beads')) {
    for (let i = 0; i < FIVE_BEADS.length; i += 1) {
      r(d, 14 + i * 2, 5, 15 + i * 2, 6, (FIVE_BEADS[i] ?? FIVE_BEADS[0]));
    }
  }
  if (ex.has('chest_bow')) {
    drawBow(d, 20, ty + 2, L.ribbon_pink, L.ribbon_pink_hi, L.ribbon_pink_dk);
  }
  if (ex.has('coin')) drawCoin(d, 20, ty + 6, L);
  if (ex.has('dragon_emblem')) r(d, 19, ty + 6, 20, ty + 8, L.trim);

  return img;
}

function flip(img: Image): Image {
  return img.flipLeftRight();
}

// ---------------------------------------------------------------- 输出

async function renderCharacter(key: string): Promise<Image> {
  const L = LOOKS[key];
  const rows: Record<string, Image[]> = {
    down: [0, 1, 2, 3].map((p) => drawFront(L, p)),
    right: [0, 1, 2, 3].map((p) => drawSide(L, p)),
    up: [0, 1, 2, 3].map((p) => drawBack(L, p)),
    left: [0, 1, 2, 3].map((p) => flip(drawSide(L, p))),
  };
  const order = ['down', 'left', 'right', 'up'];
  const sheet = new Image(W * FRAMES, H * order.length, 'RGBA', [0, 0, 0, 0]);
  for (let ri = 0; ri < order.length; ri += 1) {
    for (let ci = 0; ci < FRAMES; ci += 1) {
      sheet.alphaComposite(rows[order[ri]][ci], ci * W, ri * H);
    }
  }
  await sheet.save(join(OUT, `${key}-walk.png`));
  await sheet.resizeNearest(sheet.width * SCALE, sheet.height * SCALE).save(join(OUT, `${key}-walk@4x.png`));

  const gifFrames = [];
  for (const name of ['down', 'left', 'right', 'up']) {
    for (const frame of rows[name]) {
      const big = new Image(W, H, 'RGBA', [236, 240, 228, 255]);
      big.alphaComposite(frame);
      gifFrames.push(big.resizeNearest(W * SCALE, H * SCALE));
    }
  }
  await saveGif(join(OUT, `${key}-walk.gif`), gifFrames, 140);

  let crop;
  if (key === 'xuanyu') crop = [3, 0, 29, 26];
  else if (L.hair_style === 'elf') crop = [1, 0, 31, 26];
  else crop = [2, 0, 30, 26];
  const mult = 6;
  const head = rows.down[0].crop(crop);
  await head.resizeNearest(head.width * mult, head.height * mult).save(join(OUT, `${key}-portrait.png`));
  return sheet;
}

async function main() {
  await mkdir(OUT, { recursive: true });
  for (const key of ORDER) {
    const sheet = await renderCharacter(key);
    console.log('saved', key, [sheet.width, sheet.height]);
  }
  // 蓝轩宇资源覆盖回旧路径，游戏里直接生效
  for (const name of ['xuanyu-walk.png', 'xuanyu-walk@4x.png', 'xuanyu-walk.gif', 'xuanyu-portrait.png']) {
    await copyFile(join(OUT, name), join(ART, name));
  }
  console.log('xuanyu assets updated ->', ART);
}

await main();
