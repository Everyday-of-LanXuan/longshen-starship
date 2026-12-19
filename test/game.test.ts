/**
 * 数值对账与结算回放单测。
 * 纯逻辑必须注入 now / rng，禁止用 sleep 推进状态。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  addSoulExp, createPlayer, doAction, hitBoss, makeBoss, move, settle, settleBoss, teleport, useSkill,
} from '../src/server/game.ts';
import {
  BOSSES, BOSS_FINISH_BONUS, MAX_OFFLINE_MS, REGIONS, SETTLE_STEP_MS, SKILLS, SOUL_PASSIVES,
  SPAWNS, TELEPORT, expNeed, heroOf, titleOf,
} from '../src/server/game-data.ts';
import { isWalkable } from '../src/server/map-walkable.ts';
import { heroKeyOf } from '../src/client/heroes.ts';
import { bossState, rosterEntry, selfState, skillViews } from '../src/server/view.ts';
import { HERO_KEYS, HERO_META, SkillIdSchema, WALK_COLS, WALK_ROWS } from '../src/contract.ts';

/** 固定种子 LCG：单测不允许使用 Math.random。 */
function lcg(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test('回放按整 2 秒步推进', () => {
  const base = createPlayer('蓝轩宇', 'twin', 1_000);
  const cultivating = { ...base, cultivating: true };
  const rng = lcg(1);
  const settled = settle(cultivating, 1_000 + SETTLE_STEP_MS * 2, rng);

  const perStep = 6 + 1 * 0.8;
  assert.equal(settled.exp, perStep * 2);
  assert.equal(settled.lastSettleAt, 1_000 + SETTLE_STEP_MS * 2);
});

test('不足一个步长不结算，锚点不前进', () => {
  const base = { ...createPlayer('蓝轩宇', 'twin', 1_000), cultivating: true };
  const settled = settle(base, 1_000 + SETTLE_STEP_MS - 1, lcg(2));
  assert.equal(settled.exp, 0);
  assert.equal(settled.lastSettleAt, 1_000);
});

test('离线回放封顶 24 小时，不会无限循环', () => {
  const base = { ...createPlayer('蓝轩宇', 'twin', 1_000), cultivating: true };
  const farLater = 1_000 + 30 * 24 * 60 * 60 * 1000;
  const capped = settle(base, farLater, lcg(9));
  const boundary = 1_000 + Math.floor((farLater - 1_000) / SETTLE_STEP_MS) * SETTLE_STEP_MS;
  assert.equal(capped.lastSettleAt, boundary);
  const oneDay = settle(base, 1_000 + MAX_OFFLINE_MS, lcg(9));
  assert.equal(capped.level, oneDay.level);
  assert.equal(capped.exp, oneDay.exp);
  assert.equal(capped.rings.length, oneDay.rings.length);
});

test('未修炼的离线回放只推进锚点，不改收益', () => {
  const base = createPlayer('蓝轩宇', 'twin', 1_000);
  const farLater = 1_000 + 30 * 24 * 60 * 60 * 1000;
  const settled = settle(base, farLater, lcg(10));
  assert.equal(settled.exp, 0);
  assert.equal(settled.level, 1);
  assert.equal(settled.lastSettleAt, 1_000 + Math.floor((farLater - 1_000) / SETTLE_STEP_MS) * SETTLE_STEP_MS);
});

test('升级时 exp 归零并丢弃溢出', () => {
  const base = createPlayer('蓝轩宇', 'twin', 0);
  const need = expNeed(1);
  const leveled = addSoulExp(base, need + 50, lcg(3));
  assert.equal(leveled.level, 2);
  assert.equal(leveled.exp, 0);
});

test('每 10 级凝聚魂环', () => {
  let record = createPlayer('蓝轩宇', 'twin', 0);
  const rng = lcg(4);
  for (let step = 0; step < 9; step += 1) {
    record = addSoulExp(record, expNeed(record.level), rng);
  }
  assert.equal(record.level, 10);
  assert.equal(record.rings.length, 1);
});

test('传送扣费与冷却', () => {
  const base = { ...createPlayer('蓝轩宇', 'twin', 0), level: 10 };
  const now = 10_000;
  const outcome = teleport(base, 'shrek', now);
  assert.equal(outcome.code, undefined);
  assert.equal(outcome.record.crystals, base.crystals - TELEPORT.cost);
  assert.equal(outcome.record.region, 'shrek');
  assert.equal(outcome.record.cooldowns['teleport'], now + TELEPORT.cooldownSec * 1000);
});

test('魂币不足时拒绝传送', () => {
  const base = { ...createPlayer('蓝轩宇', 'twin', 0), level: 10, crystals: 0 };
  const outcome = teleport(base, 'shrek', 10_000);
  assert.equal(outcome.code, 'NO_CRYSTALS');
  assert.equal(outcome.record.region, 'plain');
});

test('传送冷却拦截', () => {
  const base = { ...createPlayer('蓝轩宇', 'twin', 0), level: 10, cooldowns: { teleport: 20_000 } };
  const outcome = teleport(base, 'shrek', 10_000);
  assert.equal(outcome.code, 'COOLDOWN');
});

test('区域行动限制与冷却', () => {
  const base = createPlayer('蓝轩宇', 'twin', 0);
  const rng = lcg(5);

  const locked = doAction(base, 'cultivate', 0, rng);
  assert.equal(locked.code, 'REGION_LOCKED');

  const first = doAction(base, 'mission', 0, rng);
  assert.equal(first.code, undefined);
  assert.equal(first.record.crystals, base.crystals + 25);

  const again = doAction(first.record, 'mission', 1_000, rng);
  assert.equal(again.code, 'COOLDOWN');
});

test('史莱克城地标与行动齐全', () => {
  const shrek = REGIONS.find((region) => region.key === 'shrek');
  assert.ok(shrek);
  for (const spot of ['史莱克学院', '海神阁', '海神湖', '唐门', '传灵塔', '斗兽场', '商铺街', '拍卖行', '天空之城']) {
    assert.ok(shrek.spots.includes(spot), `缺少地标 ${spot}`);
  }
  for (const action of ['cultivate', 'mission', 'arena', 'shop'] as const) {
    assert.ok(shrek.actions.includes(action), `缺少行动 ${action}`);
  }
});

test('斗兽场试炼：仅史莱克城可用、有冷却并发奖励', () => {
  const base = { ...createPlayer('蓝轩宇', 'twin', 0), region: 'shrek' as const };
  const rng = lcg(7);
  const first = doAction(base, 'arena', 0, rng);
  assert.equal(first.code, undefined);
  assert.equal(first.record.exp, 76); // (60 + 10×1) × 双生 1.08 四舍五入
  assert.equal(first.record.crystals, base.crystals + 22); // 20 + 2×1 级
  assert.equal(first.record.cooldowns['arena'], 60_000);
  const again = doAction(first.record, 'arena', 1_000, rng);
  assert.equal(again.code, 'COOLDOWN');
  const elsewhere = doAction(createPlayer('蓝轩宇', 'twin', 0), 'arena', 0, rng);
  assert.equal(elsewhere.code, 'REGION_LOCKED');
});

test('商铺淬炼：花费魂币换魂力，魂币不足拒绝', () => {
  const base = { ...createPlayer('蓝轩宇', 'twin', 0), region: 'shrek' as const };
  const rng = lcg(8);
  const ok = doAction(base, 'shop', 0, rng);
  assert.equal(ok.code, undefined);
  assert.equal(ok.record.crystals, base.crystals - 30);
  assert.equal(ok.record.level, 2);
  assert.equal(ok.record.exp, 0);
  const poor = { ...base, crystals: 10 };
  const denied = doAction(poor, 'shop', 0, rng);
  assert.equal(denied.code, 'NO_CRYSTALS');
  assert.equal(denied.record.crystals, 10);
  assert.equal(denied.record.level, 1);
});

test('十区各有一个 Boss，深渊圣君数值未动', () => {
  assert.equal(Object.keys(BOSSES).length, 10);
  for (const region of REGIONS) {
    assert.ok(BOSSES[region.key], `缺少 ${region.key} 的 Boss`);
    assert.ok(region.actions.includes('boss'), `${region.key} 未开放 boss 行动`);
    assert.ok(BOSSES[region.key].name.length > 0);
  }
  assert.equal(BOSSES.abyss.name, '深渊圣君');
  assert.equal(BOSSES.abyss.maxHp, 100_000);
  assert.equal(BOSSES.abyss.respawnMs, 30_000);
  assert.equal(BOSSES.abyss.damageBase, 60);
  assert.equal(BOSSES.abyss.damagePerLevel, 12);
  assert.equal(BOSSES.abyss.damageSpread, 40);
  assert.equal(BOSSES.abyss.rewardExp, 300);
  assert.equal(BOSSES.abyss.rewardCrystals, 200);
});

test('命名：sky 区为「永恒之城」，史莱克城地标保留「天空之城」', () => {
  const sky = REGIONS.find((region) => region.key === 'sky');
  assert.equal(sky?.name, '永恒之城');
  assert.ok(sky?.spots.includes('永恒之城'));
  assert.equal(BOSSES.sky.title, '永恒之城 · 云海霸主');
  const shrek = REGIONS.find((region) => region.key === 'shrek');
  assert.ok(shrek?.spots.includes('天空之城'));
});

test('世界 Boss 惰性重生', () => {
  const boss = { ...makeBoss('abyss', 0), hp: 0, dead: true, respawnAt: 1_000 };
  assert.equal(settleBoss('abyss', boss, 999).dead, true);
  const revived = settleBoss('abyss', boss, 1_000);
  assert.equal(revived.dead, false);
  assert.equal(revived.hp, BOSSES.abyss.maxHp);
});

test('Boss 按所在区域结算伤害与冷却', () => {
  const base = { ...createPlayer('蓝轩宇', 'twin', 0), region: 'battle' as const };
  const rng = lcg(6);
  const outcome = hitBoss(base, makeBoss('battle', 0), 0, rng);
  assert.equal(outcome.code, undefined);
  assert.equal(outcome.boss.maxHp, BOSSES.battle.maxHp);
  const damage = BOSSES.battle.maxHp - outcome.boss.hp;
  assert.ok(damage >= BOSSES.battle.damageBase + BOSSES.battle.damagePerLevel);
  assert.ok(damage < BOSSES.battle.damageBase + BOSSES.battle.damagePerLevel + BOSSES.battle.damageSpread);
  assert.equal(outcome.record.cooldowns['boss'], BOSSES.battle.cooldownMs);
  const again = hitBoss(outcome.record, outcome.boss, 1, rng);
  assert.equal(again.code, 'COOLDOWN');
});

test('击退 Boss 发奖励（含最后一击奖励）并进入重生倒计时', () => {
  const base = { ...createPlayer('蓝轩宇', 'twin', 0), region: 'plain' as const };
  const rng = lcg(7);
  const outcome = hitBoss(base, { ...makeBoss('plain', 0), hp: 1 }, 0, rng);
  assert.equal(outcome.boss.dead, true);
  assert.equal(outcome.boss.respawnAt, BOSSES.plain.respawnMs);
  assert.equal(outcome.boss.killer, '蓝轩宇');
  assert.equal(outcome.boss.damage?.['蓝轩宇'], 1);
  // 击杀奖励 = 基础奖励 + 最后一击奖励（双生 1.08：exp 65+27=92；魂币 30+20=50）
  assert.equal(outcome.record.crystals, base.crystals + BOSSES.plain.rewardCrystals + BOSS_FINISH_BONUS.crystals);
  assert.equal(outcome.record.exp, Math.round(BOSSES.plain.rewardExp * 1.08) + Math.round(BOSS_FINISH_BONUS.exp * 1.08));
  assert.ok(outcome.notice?.text.includes(BOSSES.plain.name));
  assert.ok(outcome.notice?.text.includes('最后一击奖励'));
});

test('Boss 伤害榜、狂暴倍率与重生重置', () => {
  // 甲（20 级双生）与乙（1 级白秀秀·冰潮）：甲先打，伤害明显更高
  const a = { ...createPlayer('甲', 'twin', 0), level: 20, region: 'plain' as const };
  const b = { ...createPlayer('乙', 'baixiu', 0), region: 'plain' as const };
  const h1 = hitBoss(a, makeBoss('plain', 0), 0, lcg(11));
  const h2 = hitBoss(b, h1.boss, 1_000, lcg(12));
  const board = bossState('plain', h2.boss).damageBoard;
  assert.deepEqual(board.map((row) => row.name), ['甲', '乙']);
  assert.equal(board[0]?.damage, h1.damage);
  assert.equal(board[1]?.damage, h2.damage);
  assert.equal(bossState('plain', h2.boss).enraged, false);
  assert.equal(bossState('plain', h2.boss).killer, undefined);

  // 狂暴：生命 ≤ 50% → 玩家伤害 ×1.2；白秀秀被动额外 ×1.12
  const raw = 30 + 1 * 12 + Math.floor(0.5 * 20); // 52
  const normal = hitBoss(b, { ...makeBoss('plain', 0), hp: 700 }, 5_000, () => 0.5);
  assert.equal(normal.damage, Math.round(raw * 1.12));
  const enraged = hitBoss(b, { ...makeBoss('plain', 0), hp: 600 }, 5_000, () => 0.5);
  assert.equal(enraged.damage, Math.round(raw * 1.12 * 1.2));
  assert.equal(bossState('plain', enraged.boss).enraged, true);

  // 击杀后的伤害榜保留到重生，重生时清空
  const kill = hitBoss(b, { ...makeBoss('plain', 0), hp: 1 }, 9_000, lcg(13));
  const deadState = bossState('plain', kill.boss);
  assert.equal(deadState.killer, '乙');
  assert.ok(deadState.damageBoard.some((row) => row.name === '乙'));
  const revived = settleBoss('plain', { ...kill.boss, respawnAt: 9_500 }, 10_000);
  assert.equal(revived.dead, false);
  assert.equal(revived.damage, undefined);
  assert.equal(revived.killer, undefined);
  const fresh = bossState('plain', revived);
  assert.equal(fresh.enraged, false);
  assert.deepEqual(fresh.damageBoard, []);
  assert.equal(fresh.killer, undefined);
});

test('七怪本命魂师：7 位形象、被动与两套魂技齐全', () => {
  assert.equal(HERO_KEYS.length, 7);
  const seen = new Set<string>();
  for (const hero of HERO_KEYS) {
    assert.ok(SOUL_PASSIVES[hero].label.length > 0, `${hero} 缺少被动`);
    assert.equal(heroOf(hero), hero);
    assert.equal(heroKeyOf(hero), hero);
    assert.ok(HERO_META[hero].name.length > 0);
    assert.equal(SKILLS[hero].length, 2);
    const views = skillViews(hero);
    assert.equal(views.length, 2);
    assert.equal(views[0]?.unlockLevel, 1);
    assert.equal(views[1]?.unlockLevel, 10);
    for (const spec of SKILLS[hero]) seen.add(spec.id);
  }
  for (const id of SkillIdSchema.options) assert.ok(seen.has(id), `SKILLS 缺少 ${id}`);
  // 旧档武魂仍归到蓝轩宇形象
  for (const legacy of ['gold', 'silver', 'twin'] as const) {
    assert.equal(heroOf(legacy), 'xuanyu');
    assert.equal(heroKeyOf(legacy), 'xuanyu');
  }
  // 视图中带 hero
  const player = createPlayer('白秀秀', 'baixiu', 0);
  assert.equal(selfState(player, 0).hero, 'baixiu');
  assert.equal(rosterEntry(player, true).hero, 'baixiu');
  // 七怪被动行为抽查
  const yuanen = { ...createPlayer('原恩辉辉', 'yuanen', 1_000), cultivating: true };
  const settled = settle(yuanen, 1_000 + SETTLE_STEP_MS * 2, lcg(1));
  assert.ok(Math.abs(settled.exp - (6 + 1 * 0.8) * 1.14 * 2) < 1e-9);
  const qianlei = doAction(createPlayer('钱磊', 'qianlei', 0), 'mission', 0, lcg(5));
  assert.equal(qianlei.record.crystals, 120 + Math.round(25 * 1.18));
  const liufeng = doAction(createPlayer('刘锋', 'liufeng', 0), 'mission', 0, lcg(5));
  assert.equal(liufeng.record.exp, Math.round((40 + 8) * 1.12));
  const tangyu = doAction(createPlayer('唐雨格', 'tangyu', 0), 'mission', 0, lcg(5));
  assert.equal(tangyu.record.exp, Math.round((40 + 8) * 1.08));
  assert.equal(tangyu.record.crystals, 120 + Math.round(25 * 1.08));
  const xuanyu = doAction(createPlayer('蓝轩宇', 'xuanyu', 0), 'mission', 0, lcg(5));
  assert.equal(xuanyu.record.exp, Math.round((40 + 8) * 1.06));
});

test('魂技：解锁等级、魂力消耗、冷却、伤害与击杀奖励', () => {
  const base = { ...createPlayer('白秀秀', 'baixiu', 0), exp: 30 };
  const boss = makeBoss('plain', 0);

  // 10 级魂技未解锁
  const locked = useSkill(base, 'baixiu_dance', boss, 0, lcg(1));
  assert.equal(locked.code, 'SKILL_LOCKED');
  assert.match(locked.notice?.text ?? '', /10 级解锁/);
  // 不是自己的魂技
  const wrong = useSkill(createPlayer('钱磊', 'qianlei', 0), 'baixiu_tide', boss, 0, lcg(1));
  assert.equal(wrong.code, 'SKILL_LOCKED');
  // 魂力不足
  const poor = useSkill({ ...base, exp: 5 }, 'baixiu_tide', boss, 0, lcg(1));
  assert.equal(poor.code, 'NO_SOUL_POWER');
  assert.equal(poor.record.exp, 5);

  // 正常施放：冰潮消耗 12 魂力、冷却 8000ms，伤害吃「冰潮」被动 ×1.12
  const probe = lcg(2);
  const expectedRaw = 150 + 1 * 34 + Math.floor(probe() * 36);
  const first = useSkill(base, 'baixiu_tide', boss, 0, lcg(2));
  assert.equal(first.code, undefined);
  assert.equal(first.record.exp, 18);
  assert.equal(first.record.cooldowns['baixiu_tide'], 8_000);
  assert.equal(first.damage, Math.round(expectedRaw * 1.12));
  assert.equal(first.boss.hp, boss.hp - (first.damage ?? 0));
  assert.match(first.notice?.text ?? '', /冰潮/);
  // 冷却中
  const again = useSkill(first.record, 'baixiu_tide', first.boss, 1_000, lcg(3));
  assert.equal(again.code, 'COOLDOWN');
  // 冷却结束（8000）可再放
  const later = useSkill(first.record, 'baixiu_tide', first.boss, 8_000, lcg(4));
  assert.equal(later.code, undefined);

  // 10 级解锁第二魂技；蓝梦琴的「冰雪」冷却 ×0.88
  // （用荒古战场的高血量 Boss，避免 10 级大招直接把平原 Boss 秒了影响 exp 断言）
  const level10 = { ...base, level: 10, exp: 100, region: 'battle' as const };
  const dance = useSkill(level10, 'baixiu_dance', makeBoss('battle', 0), 0, lcg(5));
  assert.equal(dance.code, undefined);
  assert.equal(dance.record.exp, 70);
  assert.equal(dance.record.cooldowns['baixiu_dance'], 18_000);
  const lan = { ...createPlayer('蓝梦琴', 'lanmeng', 0), exp: 30 };
  const snow = useSkill(lan, 'lanmeng_snow', boss, 0, lcg(6));
  assert.equal(snow.code, undefined);
  assert.equal(snow.record.cooldowns['lanmeng_snow'], Math.round(9_000 * 0.88));

  // 魂技击杀：最后一击奖励与伤害榜
  const finish = useSkill(base, 'baixiu_tide', { ...boss, hp: 1 }, 0, lcg(7));
  assert.equal(finish.boss.dead, true);
  assert.equal(finish.boss.killer, '白秀秀');
  assert.equal(finish.boss.damage?.['白秀秀'], 1);
  // 120 + (30 基础 + 20 最后一击) - 0？白秀秀无 crystalMul → +50
  assert.equal(finish.record.crystals, base.crystals + BOSSES.plain.rewardCrystals + BOSS_FINISH_BONUS.crystals);
  assert.match(finish.notice?.text ?? '', /最后一击奖励/);
});

test('Boss 普攻吃新被动：冰潮伤害 ×1.12、冰雪冷却 ×0.88', () => {
  const baixiu = { ...createPlayer('白秀秀', 'baixiu', 0), region: 'plain' as const };
  const hit = hitBoss(baixiu, makeBoss('plain', 0), 0, () => 0.5);
  assert.equal(hit.damage, Math.round((30 + 1 * 12 + Math.floor(0.5 * 20)) * 1.12)); // 58
  const lanmeng = { ...createPlayer('蓝梦琴', 'lanmeng', 0), region: 'plain' as const };
  const cast = hitBoss(lanmeng, makeBoss('plain', 0), 0, () => 0.5);
  assert.equal(cast.record.cooldowns['boss'], 880);
  assert.equal(cast.damage, 30 + 12 + 10);
});

test('歇脚有冷却，不能无限刷魂币', () => {
  const base = createPlayer('蓝轩宇', 'twin', 0);
  const rng = lcg(9);
  const first = doAction(base, 'rest', 0, rng);
  assert.equal(first.code, undefined);
  assert.equal(first.record.crystals, base.crystals + 5);
  const spam = doAction(first.record, 'rest', 1_000, rng);
  assert.equal(spam.code, 'COOLDOWN');
  const later = doAction(first.record, 'rest', 30_000, rng);
  assert.equal(later.code, undefined);
  assert.equal(later.record.crystals, base.crystals + 10);
});

test('区域等级门槛：等级不足不能传送', () => {
  const base = createPlayer('蓝轩宇', 'twin', 0);
  const blocked = teleport(base, 'abyss', 0);
  assert.equal(blocked.code, 'NEED_LEVEL');
  assert.equal(blocked.record.region, 'plain');
  assert.equal(blocked.record.crystals, base.crystals);
  const high = { ...base, level: 12 };
  const ok = teleport(high, 'abyss', 0);
  assert.equal(ok.code, undefined);
  assert.equal(ok.record.region, 'abyss');
  assert.equal(REGIONS.find((region) => region.key === 'abyss')?.minLevel, 12);
});

test('可行走网格：水域与岩浆阻挡，出生点可走', () => {
  for (const region of REGIONS) {
    assert.equal(region.walkable.length, WALK_COLS * WALK_ROWS, `${region.key} 网格长度不对`);
    const spawn = SPAWNS[region.key];
    assert.equal(isWalkable(region.key, spawn.x, spawn.y), true, `${region.key} 出生点不可走`);
  }
  // 海神岛可走，海面不可走
  const sea = { ...createPlayer('蓝轩宇', 'twin', 0), region: 'sea' as const };
  assert.equal(move(sea, 0.5, 0.5).x, 0.5);
  assert.equal(move(sea, 0.2, 0.8).x, sea.x);
  // 落日火山：出生点岩地可走，中央岩浆不可走
  const volcano = { ...createPlayer('蓝轩宇', 'twin', 0), region: 'volcano' as const, ...SPAWNS.volcano };
  assert.equal(move(volcano, 0.22, 0.55).x, 0.22);
  assert.equal(move(volcano, 0.5, 0.55).x, 0.22);
  // 传送落点用 SPAWNS
  const high = { ...createPlayer('蓝轩宇', 'twin', 0), level: 20 };
  const landed = teleport(high, 'volcano', 0);
  assert.equal(landed.record.x, SPAWNS.volcano.x);
  assert.equal(landed.record.y, SPAWNS.volcano.y);
});

test('移动只能走到相邻格，不能一步瞬移', () => {
  const plain = createPlayer('蓝轩宇', 'twin', 0);
  const adjacent = move(plain, 0.5 + 1 / 32, 0.55);
  assert.equal(adjacent.x, 0.5 + 1 / 32);
  assert.equal(adjacent.y, 0.55);
  const nudge = move(plain, 0.51, 0.56);
  assert.equal(nudge.x, 0.51);
  const far = move(plain, 0.7, 0.3);
  assert.equal(far.x, plain.x);
  assert.equal(far.y, plain.y);
  const blocked = move(plain, Number.NaN, 0.5);
  assert.equal(blocked.x, plain.x);
});

test('武魂被动：金纹修炼、银纹魂币、双生行动魂力', () => {
  const gold = { ...createPlayer('蓝轩宇', 'gold', 1_000), cultivating: true };
  const settled = settle(gold, 1_000 + SETTLE_STEP_MS * 2, lcg(1));
  assert.ok(Math.abs(settled.exp - (6 + 1 * 0.8) * 1.1 * 2) < 1e-9);

  const silver = createPlayer('蓝轩宇', 'silver', 0);
  const silverMission = doAction(silver, 'mission', 0, lcg(5));
  assert.equal(silverMission.record.crystals, silver.crystals + 30); // 25 × 1.2

  const twin = createPlayer('蓝轩宇', 'twin', 0);
  const twinMission = doAction(twin, 'mission', 0, lcg(5));
  assert.equal(twinMission.record.exp, Math.round((40 + 1 * 8) * 1.08)); // 52
});

test('数值表快照', () => {
  assert.equal(expNeed(1), 110);
  assert.equal(titleOf(1), '魂士');
  assert.equal(titleOf(91), '封号斗罗');
  assert.equal(titleOf(100), '神级');
});

test('区域与传送阵图片资源存在（运行时 webp）', () => {
  const root = join(import.meta.dirname, '..', 'public');
  for (const region of REGIONS) {
    assert.ok(region.img.endsWith('.webp'), `${region.img} 应为 webp`);
    assert.equal(existsSync(join(root, region.img.replace(/^\//, ''))), true, `缺少 ${region.img}`);
  }
  assert.ok(TELEPORT.hubImage.endsWith('.webp'));
  assert.equal(existsSync(join(root, TELEPORT.hubImage.replace(/^\//, ''))), true, '缺少传送阵图');
});

test('史莱克七怪像素资源齐全（含蓝轩宇优化版）', () => {
  const root = join(import.meta.dirname, '..', 'public');
  const seven = ['xuanyu', 'baixiu', 'lanmeng', 'qianlei', 'liufeng', 'yuanen', 'tangyu'];
  for (const key of seven) {
    for (const suffix of ['walk.png', 'walk@4x.png', 'walk.gif', 'portrait.png']) {
      assert.equal(existsSync(join(root, 'art', 'seven', `${key}-${suffix}`)), true, `缺少 ${key}-${suffix}`);
    }
  }
  // 游戏内继续走旧路径（优化后的蓝轩宇已覆盖）
  for (const name of ['xuanyu-walk.png', 'xuanyu-walk@4x.png', 'xuanyu-walk.gif', 'xuanyu-portrait.png']) {
    assert.equal(existsSync(join(root, 'art', name)), true, `缺少 ${name}`);
  }
  assert.equal(existsSync(join(root, 'art', 'shrek-seven.html')), true, '缺少七怪图鉴页');
  assert.equal(existsSync(join(import.meta.dirname, '..', 'docs', 'characters.md')), true, '缺少设定考据');
});

test('src/server 中不允许出现定时器与 console', () => {
  const root = join(import.meta.dirname, '..', 'src', 'server');
  const files = readdirSync(root).filter((name) => name.endsWith('.ts'));
  const banned = [/setInterval\s*\(/, /setTimeout\s*\(/, /\balarm\s*\(/, /\bscheduled\s*\(/, /console\./];
  for (const file of files) {
    const source = readFileSync(join(root, file), 'utf8');
    for (const pattern of banned) {
      assert.equal(pattern.test(source), false, `${file} 命中禁用模式 ${String(pattern)}`);
    }
  }
});
