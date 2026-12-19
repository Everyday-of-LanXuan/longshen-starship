/**
 * 前端纯逻辑：走路朝向与可行走格判断（不依赖 DOM）。
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { findWalkPath, isWalkableCell, stepFacing } from '../src/client/walk.ts';
import { WALKABLE } from '../src/server/map-walkable.ts';
import { WALK_COLS, WALK_ROWS } from '../src/contract.ts';

test('走路朝向：位移阈值与轴向判断', () => {
  assert.deepEqual(stepFacing(0, 0, 'left'), { facing: 'left', moving: false });
  assert.deepEqual(stepFacing(0.002, 0.001, 'up'), { facing: 'up', moving: false });
  assert.deepEqual(stepFacing(0.1, 0, 'down'), { facing: 'right', moving: true });
  assert.deepEqual(stepFacing(-0.1, 0.02, 'down'), { facing: 'left', moving: true });
  assert.deepEqual(stepFacing(0.02, 0.1, 'down'), { facing: 'down', moving: true });
  assert.deepEqual(stepFacing(-0.01, -0.1, 'down'), { facing: 'up', moving: true });
  assert.deepEqual(stepFacing(0.03, 0.06, 'left'), { facing: 'down', moving: true });
});

test('可行走格：归一化坐标取格、边界与水域阻挡', () => {
  assert.equal(isWalkableCell(WALKABLE.sea, 0.5, 0.5), true); // 海神岛
  assert.equal(isWalkableCell(WALKABLE.sea, 0.2, 0.8), false); // 海面
  assert.equal(isWalkableCell(WALKABLE.sea, 0, 0), false); // 左上角海面
  assert.equal(isWalkableCell(WALKABLE.plain, 0.999, 0.999), true); // 不越界
  assert.equal(isWalkableCell(WALKABLE.plain, 1, 0.5), true); // x=1 夹到最后一格
  assert.equal(isWalkableCell(WALKABLE.volcano, 0.5, 0.55), false); // 岩浆
  assert.equal(isWalkableCell(WALKABLE.volcano, 0.22, 0.55), true); // 出生点
  for (const grid of Object.values(WALKABLE)) assert.equal(grid.length, WALK_COLS * WALK_ROWS);
});

const BOUNDS = { min: 0.04, max: 0.96 };
const center = (cx: number, cy: number) => ({ x: (cx + 0.5) / WALK_COLS, y: (cy + 0.5) / WALK_ROWS });

test('寻路：直线逐格、同格返回空数组、目标先夹到边界', () => {
  const from = center(3, 5);
  const to = center(8, 5);
  const path = findWalkPath(WALKABLE.plain, from, to, BOUNDS);
  assert.ok(path);
  assert.equal(path.length, 5);
  assert.deepEqual(path.at(-1), to);
  let prev = from;
  for (const point of path) {
    const distance = Math.abs((point.x - prev.x) * WALK_COLS) + Math.abs((point.y - prev.y) * WALK_ROWS);
    assert.ok(Math.abs(distance - 1) < 1e-9, '应逐格前进');
    assert.equal(isWalkableCell(WALKABLE.plain, point.x, point.y), true);
    prev = point;
  }
  assert.deepEqual(findWalkPath(WALKABLE.plain, from, from, BOUNDS), []);

  // 点在边界外时先夹到 bounds，再以最近的可行走格为中心
  const edge = findWalkPath(WALKABLE.plain, from, { x: 0.001, y: 5 / WALK_ROWS + 0.01 }, BOUNDS);
  assert.ok(edge && edge.length > 0);
  assert.deepEqual(edge.at(-1), center(1, Math.floor((5 / WALK_ROWS + 0.01) * WALK_ROWS)));
});

test('寻路：水域/岩浆不可达返回 null，绕开阻挡格', () => {
  // 海神岛 → 海面不可达
  assert.equal(findWalkPath(WALKABLE.sea, { x: 0.5, y: 0.5 }, { x: 0.2, y: 0.8 }, BOUNDS), null);
  // 海神岛内部一格可达
  const inside = findWalkPath(WALKABLE.sea, center(16, 11), center(17, 11), BOUNDS);
  assert.ok(inside && inside.length === 1);

  // 在平原上竖一堵墙（第 10 列，第 4~8 行），路径应绕行且不踩阻挡格
  const chars = Array.from(WALKABLE.plain);
  for (let y = 4; y <= 8; y += 1) chars[y * WALK_COLS + 10] = '0';
  const grid = chars.join('');
  const path = findWalkPath(grid, center(4, 6), center(14, 6), BOUNDS);
  assert.ok(path);
  assert.ok(path.length > 10, '应绕过墙而不是穿墙');
  for (const point of path) assert.equal(isWalkableCell(grid, point.x, point.y), true);
});
