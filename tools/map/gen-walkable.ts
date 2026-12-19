/**
 * 从区域地图生成「可行走网格」（32×22），供服务端 move() 校验与前端点击过滤。
 *
 * 规则（只针对明显不可行走的地形）：
 *   plain / battle / swamp / abyss —— 全图可走；
 *   forest 水域（青蓝）、ice 冰湖（蓝）、sea 海水（深蓝）、volcano 岩浆（橙红）按颜色识别；
 *   sky 只保留浮空岛（绿/灰），云海不可走；
 *   shrek 只保留城墙内（去掉顶部天空带与四周外侧），海神湖等水面不可走。
 * 输出：src/server/map-walkable.ts
 * 用法：node tools/map/gen-walkable.ts [--preview <dir>]
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Image, ImageDraw } from '../lib/raster.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const MAPS = join(ROOT, 'public', 'map', 'regions');
const OUT_TS = join(ROOT, 'src', 'server', 'map-walkable.ts');

const COLS = 32;
const ROWS = 22;
const ORDER = ['plain', 'shrek', 'forest', 'ice', 'sky', 'battle', 'swamp', 'volcano', 'sea', 'abyss'];

// 与 game-data.ts 的 SPAWNS 保持一致（默认 0.5, 0.55；落日火山出生点避开岩浆）
const SPAWNS: Record<string, readonly [number, number]> = {
  plain: [0.5, 0.55],
  shrek: [0.5, 0.55],
  forest: [0.5, 0.55],
  ice: [0.5, 0.55],
  sky: [0.5, 0.55],
  battle: [0.5, 0.55],
  swamp: [0.5, 0.55],
  volcano: [0.22, 0.55],
  sea: [0.5, 0.55],
  abyss: [0.5, 0.55],
};

function isBlocked(region: string, x: number, y: number, r: number, g: number, b: number): boolean {
  if (region === 'forest') return b - r > 15 && b > 60;
  if (region === 'ice') return b - r > 30 && b > 140;
  if (region === 'sea') return b - r > 30 && b > 70;
  if (region === 'volcano') return r > 120 && r > g * 1.45 && r > b * 1.9;
  if (region === 'sky') {
    if (y > 0.86) return true;
    const green = g > r + 8 && g > b + 4;
    const gray = Math.max(r, g, b) - Math.min(r, g, b) < 28 && r >= 80 && r <= 215;
    return !(green || gray);
  }
  if (region === 'shrek') {
    if (y < 0.14) return true;
    if (x < 0.045 || x > 0.955 || y > 0.945) return true;
    return b - r > 25 && b > 90;
  }
  return false;
}

async function loadRgb(region: string): Promise<{ data: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(join(MAPS, `${region}.png`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

function build(region: string, img: { data: Buffer; width: number; height: number }): string[] {
  const { data, width: w, height: h } = img;
  const rows = [];
  for (let ry = 0; ry < ROWS; ry += 1) {
    const line = [];
    for (let rx = 0; rx < COLS; rx += 1) {
      let blocked = 0;
      let total = 0;
      const x0 = Math.trunc((w * rx) / COLS);
      const x1 = Math.trunc((w * (rx + 1)) / COLS);
      const y0 = Math.trunc((h * ry) / ROWS);
      const y1 = Math.trunc((h * (ry + 1)) / ROWS);
      const sx = Math.max(1, Math.trunc((x1 - x0) / 8));
      const sy = Math.max(1, Math.trunc((y1 - y0) / 8));
      for (let yy = y0; yy < y1; yy += sy) {
        for (let xx = x0; xx < x1; xx += sx) {
          const idx = (yy * w + xx) * 3;
          total += 1;
          if (isBlocked(region, xx / w, yy / h, data[idx] ?? 0, data[idx + 1] ?? 0, data[idx + 2] ?? 0)) blocked += 1;
        }
      }
      line.push(blocked / total > 0.35 ? '0' : '1');
    }
    rows.push(line);
  }
  // 出生点所在 3×3 强制可走
  const spawn = SPAWNS[region] ?? [0.5, 0.55];
  const spx = spawn[0], spy = spawn[1];
  const scx = Math.min(COLS - 1, Math.trunc(spx * COLS));
  const scy = Math.min(ROWS - 1, Math.trunc(spy * ROWS));
  for (let yy = Math.max(0, scy - 1); yy < Math.min(ROWS, scy + 2); yy += 1) {
    const row = rows[yy];
    if (!row) continue;
    for (let xx = Math.max(0, scx - 1); xx < Math.min(COLS, scx + 2); xx += 1) {
      row[xx] = '1';
    }
  }
  return rows.map((r) => r.join(''));
}

async function overlayPreview(region: string, rows: string[], previewDir: string): Promise<void> {
  const { data, info } = await sharp(join(MAPS, `${region}.png`))
    .removeAlpha().resize(768, 512, { kernel: 'lanczos3', fit: 'fill' }).raw()
    .toBuffer({ resolveWithObject: true });
  const base = new Image(info.width, info.height, 'RGBA', null);
  for (let i = 0; i < info.width * info.height; i += 1) {
    base.data[i * 4] = data[i * 3] ?? 0;
    base.data[i * 4 + 1] = data[i * 3 + 1] ?? 0;
    base.data[i * 4 + 2] = data[i * 3 + 2] ?? 0;
    base.data[i * 4 + 3] = 255;
  }
  const ov = new Image(info.width, info.height, 'RGBA', [0, 0, 0, 0]);
  const d = ImageDraw(ov);
  const cw = info.width / COLS;
  const ch = info.height / ROWS;
  for (let ry = 0; ry < ROWS; ry += 1) {
    for (let rx = 0; rx < COLS; rx += 1) {
      if (rows[ry]?.[rx] === '0') {
        d.rectangle([rx * cw, ry * ch, (rx + 1) * cw, (ry + 1) * ch], { fill: [255, 40, 80, 95] });
      }
    }
  }
  base.alphaComposite(ov);
  await base.convert('RGB').save(join(previewDir, `walkable-${region}.png`));
}

const args = process.argv.slice(2);
let previewDir = null;
const pIdx = args.indexOf('--preview');
if (pIdx !== -1) previewDir = args[pIdx + 1] ?? join(ROOT, '.walkable-preview');

const allRows: Record<string, string[]> = {};
for (const region of ORDER) {
  const img = await loadRgb(region);
  const rows = build(region, img);
  allRows[region] = rows;
  let walk = 0;
  for (const r of rows) for (const c of r) if (c === '1') walk += 1;
  console.log(region, `walkable ${walk}/${COLS * ROWS}`);
  if (previewDir) {
    await mkdir(previewDir, { recursive: true });
    await overlayPreview(region, rows, previewDir);
  }
}

const lines: string[] = [];
lines.push('/**');
lines.push(' * 可行走网格（由 tools/map/gen-walkable.ts 从地图生成，勿手改）。');
lines.push(" * 每区 32×22，按行拼接：'1' 可走，'0' 阻挡；索引 = y * 32 + x。");
lines.push(' */');
lines.push("import { WALK_COLS, WALK_ROWS, type RegionKey } from '../contract.ts';");
lines.push('');
lines.push('export const WALKABLE: Record<RegionKey, string> = {');
for (const region of ORDER) {
  lines.push(`  ${region}: [`);
  for (const row of allRows[region] ?? []) lines.push(`    '${row}',`);
  lines.push("  ].join(''),");
}
lines.push('};');
lines.push('');
lines.push('/** 归一化坐标 → 该格是否可行走。 */');
lines.push('export function isWalkable(region: RegionKey, x: number, y: number): boolean {');
lines.push('  const grid = WALKABLE[region];');
lines.push('  const cx = Math.min(WALK_COLS - 1, Math.max(0, Math.floor(x * WALK_COLS)));');
lines.push('  const cy = Math.min(WALK_ROWS - 1, Math.max(0, Math.floor(y * WALK_ROWS)));');
lines.push("  return grid[cy * WALK_COLS + cx] === '1';");
lines.push('}');
lines.push('');
await writeFile(OUT_TS, `${lines.join('\n')}`, 'utf8');
console.log('wrote', OUT_TS);
