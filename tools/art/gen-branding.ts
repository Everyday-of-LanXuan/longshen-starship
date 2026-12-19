/**
 * 生成站点品牌图：favicon、apple-touch-icon、OG 分享封面。
 *
 * 输出（public/）：
 *   favicon.png            64×64（由蓝轩宇像素头像缩放）
 *   apple-touch-icon.png   180×180
 *   art/og-cover.png       1200×630 分享封面（史莱克城地图 + 像素 Boss + 像素小人 + 标题）
 * 字体优先使用系统中的象形中文字体（Noto Serif/Sans CJK、微软雅黑、宋体等）。
 * 用法：node tools/art/gen-branding.ts
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Image, ImageDraw, drawText, pickFont, type Color, type Draw } from '../lib/raster.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const PUB = join(ROOT, 'public');
const ART = join(PUB, 'art');

const fontFamily = pickFont();

function text(d: Draw, x: number, y: number, str: string, size: number, fill: Color): void {
  drawText(d.image, x, y, str, size, fill, { font: fontFamily });
}

async function main() {
  // favicon：像素头像
  const portrait = (await Image.open(join(ART, 'xuanyu-portrait.png'))).convert('RGBA');
  await portrait.resizeNearest(64, 64).save(join(PUB, 'favicon.png'));
  await portrait.resizeNearest(180, 180).save(join(PUB, 'apple-touch-icon.png'));

  // OG 封面 1200×630
  const W = 1200, H = 630;
  let cover = new Image(W, H, 'RGB', [7, 11, 19]);
  // 背景：史莱克城地图（裁切中部）
  let shrek = (await Image.open(join(PUB, 'map', 'regions', 'shrek.png'))).convert('RGB');
  // 目标比例 1200/630
  const scale = Math.max(W / shrek.width, H / shrek.height) * 1.05;
  const sw = Math.trunc(shrek.width * scale);
  const sh = Math.trunc(shrek.height * scale);
  shrek = await shrek.resizeSmooth(sw, sh);
  const left = Math.trunc((sw - W) / 2);
  const top = Math.max(0, Math.trunc((sh - H) / 2 - 20));
  cover.paste(shrek.crop([left, top, left + W, top + H]), 0, 0);
  // 左侧暗色渐变遮罩（方便压字）
  const veil = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const vd = ImageDraw(veil);
  for (let x = 0; x < W; x += 1) {
    const alpha = Math.trunc(235 * Math.max(0, 1 - x / (W * 0.72)) ** 1.35);
    vd.line([[x, 0], [x, H]], { fill: [5, 8, 15, alpha], width: 1 });
  }
  cover = cover.convert('RGBA').alphaComposite(veil).convert('RGB');
  const d = ImageDraw(cover);

  const gold = [232, 200, 126];
  const cyan = [127, 216, 255];
  const dim = [166, 186, 214];
  // 左上小标
  d.rectangle([70, 74, 78, 116], { fill: gold });
  text(d, 96, 70, 'DOULUO WORLD · FAN PROJECT', 22, gold);
  // 主标题
  text(d, 70, 126, '龙神星舰', 100, [248, 236, 206]);
  text(d, 72, 258, '斗 罗 世 界', 54, gold);
  // 副标题
  text(d, 72, 352, '《终极斗罗》同人联机养成网页 Demo', 28, [228, 236, 250]);
  text(d, 72, 396, '十区大地图 · 万象传送阵', 25, cyan);
  text(d, 72, 432, '十位世界 Boss · 像素小人', 25, cyan);
  // 底部
  text(d, 72, 548, '非官方 · 非商业同人作品 · 仅供学习交流', 20, dim);

  // 右侧：深渊圣君（2x 精灵表第 1 帧）+ 蓝轩宇（4x 第一行第 1 帧）
  const boss = (await Image.open(join(ART, 'bosses', 'abyss.png'))).convert('RGBA').crop([0, 0, 72, 96]);
  const bossBig = boss.resizeNearest(288, 384);
  let glow = new Image(W, H, 'RGBA', [0, 0, 0, 0]);
  const gd = ImageDraw(glow);
  gd.ellipse([760, 180, 1140, 560], { fill: [160, 40, 70, 80] });
  glow = glow.gaussianBlur(60);
  const coverRgba = cover.convert('RGBA').alphaComposite(glow);
  coverRgba.alphaComposite(bossBig, 800, 168);
  const xuanyu = (await Image.open(join(ART, 'xuanyu-walk@4x.png'))).convert('RGBA').crop([0, 0, 128, 192]);
  coverRgba.alphaComposite(xuanyu.resizeNearest(192, 288), 630, 320);

  await coverRgba.convert('RGB').save(join(ART, 'og-cover.png'));
  console.log('saved favicon/apple-touch-icon/og-cover');
}

await main();
