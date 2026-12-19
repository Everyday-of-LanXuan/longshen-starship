/**
 * 本命魂师的前端展示辅助：soul → 形象键 / 精灵表 / 头像路径。
 * 旧的 gold / silver / twin 存档统一按蓝轩宇的形象展示。
 */
import { HeroKeySchema, type HeroKey, type Soul } from '../contract.ts';

export function heroKeyOf(soul: Soul): HeroKey {
  const parsed = HeroKeySchema.safeParse(soul);
  return parsed.success ? parsed.data : 'xuanyu';
}

/** 地图小人用的精灵表路径（蓝轩宇沿用游戏内旧路径）。 */
export function heroSheet(hero: HeroKey): string {
  return hero === 'xuanyu' ? '/art/xuanyu-walk.png' : `/art/seven/${hero}-walk.png`;
}

export function heroPortrait(hero: HeroKey): string {
  return hero === 'xuanyu' ? '/art/xuanyu-portrait.png' : `/art/seven/${hero}-portrait.png`;
}
