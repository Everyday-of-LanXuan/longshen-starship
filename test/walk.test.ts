/**
 * 前端纯逻辑：走路朝向与可行走格判断（不依赖 DOM）。
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { isWalkableCell, stepFacing } from '../src/client/walk.ts';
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
