/**
 * 把天空之城区域地图（public/map/regions/sky.png）上烘焙的大标题改为「永恒之城」。
 *
 * 原图其余像素保留：只擦除标题区域并按下方背景补齐，再用点阵字 ×3 最近邻放大 +
 * 深色描边重画 4 个字的标题，风格与原图（浅紫填充 + 深色描边）一致。可重复执行（幂等）。
 * 用法：node tools/map/patch-sky-title.ts
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Image, drawText } from '../lib/raster.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const SRC = join(ROOT, 'public', 'map', 'regions', 'sky.png');

// 原图标题墨迹 bbox（含描边）
const X0 = 444, X1 = 676, Y0 = 0, Y1 = 68;
const SKY = [206, 218, 236];
const CLOUD = [242, 247, 254];
const INK = [20, 16, 24];
const FILL = [226, 212, 255];

const im = (await Image.open(SRC)).convert('RGB');

// 1) 用标题下方一行的背景（云 / 天空）按列向上补齐，擦掉旧标题
for (let x = X0; x < X1; x += 1) {
  let isCloud = false;
  for (let yy = Y1; yy < Math.min(im.height, Y1 + 14); yy += 1) {
    const p = im.getPixel(x, yy);
    if (typeof p !== 'number' && p[0] === CLOUD[0] && p[1] === CLOUD[1] && p[2] === CLOUD[2]) { isCloud = true; break; }
  }
  const col = isCloud ? CLOUD : SKY;
  for (let y = Y0; y < Y1; y += 1) im.putPixel(x, y, col);
}

// 2) 点阵字（阈值去抗锯齿）×3 最近邻放大，加 3px 描边
const size = 20;
const tmp = new Image(size * 6, size * 2, 'L', 0);
drawText(tmp, 2, 0, '永恒之城', size, 255);
const bbox = tmp.getbbox();
if (!bbox) throw new Error('empty text mask');
const crop = tmp.crop(bbox);
const mask = new Image(crop.width, crop.height, 'L', 0);
for (let y = 0; y < crop.height; y += 1) {
  for (let x = 0; x < crop.width; x += 1) {
    const v = crop.getPixel(x, y);
    mask.putPixel(x, y, typeof v === 'number' && v > 110 ? 255 : 0);
  }
}
const big0 = mask.resizeNearest(mask.width * 3, mask.height * 3);
const pad = 4;
const big = new Image(big0.width + pad * 2, big0.height + pad * 2, 'L', 0);
big.paste(big0, pad, pad);
const outline = big.maxFilter(7);

const ox = X0 + Math.floor((X1 - X0 - big.width) / 2);
const oy = 0;
im.paste(new Image(big.width, big.height, 'RGB', INK), ox, oy, outline);
im.paste(new Image(big.width, big.height, 'RGB', FILL), ox, oy, big);
await im.save(SRC);
console.log('patched', SRC, 'title bbox', [X0, Y0, X1, Y1], 'new size', [big.width, big.height]);
