/**
 * 把地图源图 PNG 转成运行时用的无损 WebP（体积约省 65%）。
 * 源图（png）保留：gen-walkable.mjs / gen-branding.mjs / patch-sky-title.mjs 仍读 PNG；
 * 运行时的 RegionView.img 与 TeleportView.hubImage 指向 .webp。
 * 用法：node tools/map/gen-webp.mjs
 */
import { readdir, stat } from 'node:fs/promises';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const MAP = join(ROOT, 'public', 'map');

const regionDir = join(MAP, 'regions');
const files = (await readdir(regionDir))
  .filter((name) => name.endsWith('.png'))
  .sort()
  .map((name) => join(regionDir, name));
files.push(join(MAP, 'teleport-hub.png'));

let srcTotal = 0;
let dstTotal = 0;
for (const png of files) {
  const webp = `${png.slice(0, -4)}.webp`;
  await sharp(png).ensureAlpha().webp({ lossless: true, quality: 100, effort: 6 }).toFile(webp);
  const s = (await stat(png)).size;
  const d = (await stat(webp)).size;
  srcTotal += s;
  dstTotal += d;
  console.log(`${basename(png).padStart(18)} ${String(s).padStart(8)} → ${String(d).padStart(7)}  (${Math.round((d / s) * 100)}%)`);
}
console.log(`total ${srcTotal} → ${dstTotal} (${Math.round((dstTotal / srcTotal) * 100)}%)`);
