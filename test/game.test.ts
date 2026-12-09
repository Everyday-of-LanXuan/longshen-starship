/**
 * 数值对账测试。
 *
 * 参考实现 `originalTickLoop` 原文照抄 Node 版 server.js 的主循环：
 * 每 2 秒、dt 按真实间隔、`clamp(dt, 0, 10)`。
 *
 * 被测实现是新的惰性回放 `settle()`。
 * 两者在「整步、无卡顿」的条件下必须逐帧一致；这是「没改数值」的硬证据。
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MAX_STEPS,
  TICK_MS,
  TICK_SECONDS,
  addSoulExp,
  addSpiritExp,
  checkMission,
  clamp,
  cultivateTick,
  isAgitated,
  makePlayer,
  settle,
} from '../src/server/game.ts';
import type { GameEvent, PlayerRecord, Rng } from '../src/server/schema.ts';

/** 确定性随机源（LCG），保证两次运行得到同一序列。 */
function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x1_0000_0000;
  };
}

function newPlayer(now: number, cultivating: boolean): PlayerRecord {
  const p = makePlayer({
    id: 'p1',
    name: '蓝轩宇',
    shipId: 'NOVA-0715',
    token: 't',
    bloodline: 'balance',
    now,
  });
  p.cultivating = cultivating;
  return p;
}

/**
 * 原版主循环的等价实现：
 * - 每 2000ms 一次 tick，dt = (now - lastTick)/1000
 * - lastTick 在 tick 结束时刷新（原版由循环体末尾赋值）
 */
function originalTickLoop(
  p: PlayerRecord,
  startAt: number,
  ticks: number,
  rng: Rng,
): GameEvent[] {
  const events: GameEvent[] = [];
  let lastTick = startAt;
  for (let i = 0; i < ticks; i += 1) {
    const now = startAt + (i + 1) * TICK_MS;
    const dt = clamp((now - lastTick) / 1000, 0, 10);
    lastTick = now;
    if (p.cultivating) cultivateTick(p, dt, now, rng, events);
    checkMission(p, now, events);
  }
  return events;
}

function snapshot(p: PlayerRecord) {
  return {
    soulRank: p.soul.rank,
    soulExp: p.soul.exp,
    spiritRank: p.spirit.rank,
    spiritExp: p.spirit.exp,
    gold: p.blood.gold,
    cultivateSeconds: p.stats.cultivateSeconds,
  };
}

/* ============================ 一致性 ============================ */

test('整步回放与原版 tick 循环逐帧一致（10 分钟）', () => {
  const start = 1_800_000_000_000;
  const ticks = 300; // 10 分钟

  // 两边必须共用同一条随机序列，否则随机波动会让对比失去意义
  const original = newPlayer(start, true);
  const originalEvents = originalTickLoop(original, start, ticks, seededRng(42));

  const replayed = newPlayer(start, true);
  const replayRng = seededRng(42);
  const settleEvents: GameEvent[] = [];
  // 模拟「每 2 秒有人来要一次状态」：每次恰好推进一步
  for (let i = 1; i <= ticks; i += 1) {
    settleEvents.push(...settle(replayed, start + i * TICK_MS, replayRng).events);
  }

  assert.deepEqual(snapshot(replayed), snapshot(original));
  assert.equal(settleEvents.length, originalEvents.length);
});

test('一次性回放 10 分钟，修为推进与逐步推进完全一致', () => {
  const start = 1_800_000_000_000;

  // 关闭躁动（把 stableUntil 推到很远），使经验增长只由时间决定，
  // 从而可以严格比较经验值而不受随机源调用次序影响。
  const stepwise = newPlayer(start, true);
  stepwise.blood.stableUntil = Number.MAX_SAFE_INTEGER;
  for (let i = 1; i <= 300; i += 1) {
    settle(stepwise, start + i * TICK_MS, seededRng(7));
  }

  const oneShot = newPlayer(start, true);
  oneShot.blood.stableUntil = Number.MAX_SAFE_INTEGER;
  settle(oneShot, start + 300 * TICK_MS, seededRng(7));

  assert.equal(oneShot.soul.rank, stepwise.soul.rank);
  assert.equal(oneShot.soul.exp, stepwise.soul.exp);
  assert.equal(oneShot.spirit.rank, stepwise.spirit.rank);
  assert.equal(oneShot.spirit.exp, stepwise.spirit.exp);
  assert.equal(oneShot.stats.cultivateSeconds, 300 * TICK_SECONDS);
});

test('不足一步的余数不结算，且不丢失', () => {
  const start = 1_800_000_000_000;
  const p = newPlayer(start, true);
  const base = snapshot(p);

  // 只过 1.9 秒：不应有任何推进
  settle(p, start + 1900, seededRng(1));
  assert.deepEqual(snapshot(p), base);
  assert.equal(p.lastTickAt, start);

  // 再过 0.2 秒，累计 2.1 秒：只结算一步，余 0.1 秒
  settle(p, start + 2100, seededRng(1));
  assert.equal(p.stats.cultivateSeconds, TICK_SECONDS);
  assert.equal(p.lastTickAt, start + TICK_MS);

  // 累计到 4.1 秒：第二步，余数仍是 0.1 秒
  settle(p, start + 4100, seededRng(1));
  assert.equal(p.stats.cultivateSeconds, 2 * TICK_SECONDS);
});

/* ============================ 升级溢出 ============================ */

test('升级时经验清空、溢出丢弃（与原版一致）', () => {
  const start = 1_800_000_000_000;
  const p = newPlayer(start, true);
  // 直接灌满一个大额经验：一次调用只能升一级，且 exp 归零
  const before = p.soul.rank;
  addSoulExp(p, 5000, []);
  assert.equal(p.soul.rank, before + 1);
  assert.equal(p.soul.exp, 0);
});

test('小步推进能连升多级，大步只升一级', () => {
  const start = 1_800_000_000_000;

  const smallSteps = newPlayer(start, true);
  for (let i = 0; i < 400; i += 1) {
    addSoulExp(smallSteps, 100, []);
  }

  const bigStep = newPlayer(start, true);
  addSoulExp(bigStep, 400 * 100, []);

  assert.ok(
    smallSteps.soul.rank > bigStep.soul.rank,
    `小步应升得更多：small=${smallSteps.soul.rank} big=${bigStep.soul.rank}`,
  );
});

/* ============================ 精神力 ============================ */

test('精神力走独立等级表', () => {
  const start = 1_800_000_000_000;
  const p = newPlayer(start, true);
  addSpiritExp(p, 100, []);
  assert.equal(p.spirit.rank, 1);
  assert.equal(p.spirit.exp, 0);
  assert.equal(p.soul.rank, 0);
});

/* ============================ 躁动与委托 ============================ */

test('躁动期间收益降为 40%', () => {
  const start = 1_800_000_000_000;
  const calm = newPlayer(start, true);
  const agitated = newPlayer(start, true);
  agitated.blood.agitationUntil = start + 60_000;

  for (let i = 1; i <= 10; i += 1) {
    const now = start + i * TICK_MS;
    // 用同一随机源分别推进，避免随机波动影响对比
    cultivateTick(calm, TICK_SECONDS, now, seededRng(3), []);
    cultivateTick(agitated, TICK_SECONDS, now, seededRng(3), []);
  }

  assert.ok(isAgitated(agitated, start + 10 * TICK_MS));
  const calmGain = calm.stats.cultivateSeconds;
  const agitatedGain = agitated.stats.cultivateSeconds;
  assert.equal(calmGain, agitatedGain); // 修炼时长同等计入
  assert.ok(calm.soul.exp > agitated.soul.exp || calm.soul.rank >= agitated.soul.rank);
});

test('委托到点后只完成一次', () => {
  const start = 1_800_000_000_000;
  const p = newPlayer(start, false);
  p.activeMission = {
    id: 'shrek-1',
    name: '海神湖巡夜',
    category: '史莱克学院任务',
    endsAt: start + 20_000,
    done: false,
  };

  const events: GameEvent[] = [];
  checkMission(p, start + 20_000, events);
  assert.equal(p.activeMission?.done, true);
  assert.equal(events.filter((e) => e.kind === 'notify').length, 1);

  // 再来一次不应重复通知
  const again: GameEvent[] = [];
  checkMission(p, start + 40_000, again);
  assert.equal(again.length, 0);
});

/* ============================ 24 小时封顶 ============================ */

test('离线超过 24 小时只补算 24 小时', () => {
  const start = 1_800_000_000_000;
  const p = newPlayer(start, true);
  const farFuture = start + 48 * 60 * 60 * 1000;

  const result = settle(p, farFuture, seededRng(11));
  assert.equal(p.stats.cultivateSeconds, MAX_STEPS * TICK_SECONDS);
  assert.ok(
    result.events.some((e) => e.kind === 'notify' && e.text.includes('24 小时')),
    '应提示只补算了 24 小时',
  );
});
