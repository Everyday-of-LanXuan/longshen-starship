/**
 * 走路方向 / 可行走格判断的前端纯逻辑：不碰 DOM，便于单测（test/walk.test.ts）。
 */
import { WALK_COLS, WALK_ROWS } from '../contract.ts';

export type Facing = 'down' | 'left' | 'right' | 'up';

export type StepFacing = { facing: Facing; moving: boolean };

/**
 * 按坐标差判断朝向：位移超过阈值才算走动；
 * 水平分量明显大于垂直（>0.8 倍）则左右，否则上下。
 */
export function stepFacing(dx: number, dy: number, fallback: Facing): StepFacing {
  if (Math.abs(dx) + Math.abs(dy) <= 0.003) return { facing: fallback, moving: false };
  const facing: Facing = Math.abs(dx) > Math.abs(dy) * 0.8
    ? (dx < 0 ? 'left' : 'right')
    : (dy < 0 ? 'up' : 'down');
  return { facing, moving: true };
}

/** 归一化坐标 → 可行走网格的该格是否可走（与 server 的 isWalkable 同规则）。 */
export function isWalkableCell(walkable: string, x: number, y: number): boolean {
  const cx = Math.min(WALK_COLS - 1, Math.max(0, Math.floor(x * WALK_COLS)));
  const cy = Math.min(WALK_ROWS - 1, Math.max(0, Math.floor(y * WALK_ROWS)));
  return walkable[cy * WALK_COLS + cx] === '1';
}
