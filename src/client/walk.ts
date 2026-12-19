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

export type GridPoint = { x: number; y: number };
export type MoveBounds = { min: number; max: number };

const DIRS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * 在 32×22 可行走网格上做 BFS 寻路（四方向）。
 * 返回「起点格之外」的逐格中心点（最后一个点是目标格中心）；[] = 已在同一格；null = 不可达。
 * 终点会先夹到 MOVE_BOUNDS；起点即使落在阻挡格（旧存档）也允许出发，但每一步都必须可站立。
 */
export function findWalkPath(
  walkable: string,
  from: GridPoint,
  to: GridPoint,
  bounds: MoveBounds,
): GridPoint[] | null {
  const cellOf = (x: number, y: number): { cx: number; cy: number } => ({
    cx: Math.min(WALK_COLS - 1, Math.max(0, Math.floor(x * WALK_COLS))),
    cy: Math.min(WALK_ROWS - 1, Math.max(0, Math.floor(y * WALK_ROWS))),
  });
  const centerOf = (cx: number, cy: number): GridPoint => ({
    x: (cx + 0.5) / WALK_COLS,
    y: (cy + 0.5) / WALK_ROWS,
  });
  const standable = (cx: number, cy: number): boolean => {
    if (cx < 0 || cy < 0 || cx >= WALK_COLS || cy >= WALK_ROWS) return false;
    if (walkable[cy * WALK_COLS + cx] !== '1') return false;
    const center = centerOf(cx, cy);
    return center.x >= bounds.min && center.x <= bounds.max
      && center.y >= bounds.min && center.y <= bounds.max;
  };

  const tx = Math.min(bounds.max, Math.max(bounds.min, to.x));
  const ty = Math.min(bounds.max, Math.max(bounds.min, to.y));
  const start = cellOf(from.x, from.y);
  const goal = cellOf(tx, ty);
  if (!standable(goal.cx, goal.cy)) return null;
  if (start.cx === goal.cx && start.cy === goal.cy) return [];

  const startIndex = start.cy * WALK_COLS + start.cx;
  const goalIndex = goal.cy * WALK_COLS + goal.cx;
  const prev = new Int32Array(WALK_COLS * WALK_ROWS).fill(-1);
  prev[startIndex] = startIndex;
  const queue: number[] = [startIndex];
  let found = false;
  for (let head = 0; head < queue.length && !found; head += 1) {
    const index = queue[head];
    if (index === undefined) break;
    const cx = index % WALK_COLS;
    const cy = Math.floor(index / WALK_COLS);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!standable(nx, ny)) continue;
      const nextIndex = ny * WALK_COLS + nx;
      if (prev[nextIndex] !== -1) continue;
      prev[nextIndex] = index;
      if (nextIndex === goalIndex) {
        found = true;
        break;
      }
      queue.push(nextIndex);
    }
  }
  if (!found) return null;

  const cells: GridPoint[] = [];
  let cursor = goalIndex;
  while (cursor !== startIndex) {
    const cx = cursor % WALK_COLS;
    const cy = Math.floor(cursor / WALK_COLS);
    cells.push(centerOf(cx, cy));
    const parent = prev[cursor];
    if (parent === undefined || parent < 0) return null;
    cursor = parent;
  }
  cells.reverse();
  return cells;
}
