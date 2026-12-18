import type { ChatEntry, SavedIdentity } from '../contract.ts';
import { parseSavedIdentity } from './guards.ts';

const SAVE_KEY = 'longshen-starship-save-v1';

export function loadSave(): SavedIdentity | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parseSavedIdentity(parsed);
  } catch {
    return null;
  }
}

export function saveGame(saved: SavedIdentity | null): void {
  if (!saved) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
  } catch {
    /* 隐私模式下不可写，忽略 */
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* 忽略 */
  }
}

export function toChatEntry(entry: ChatEntry): ChatEntry {
  return { ...entry };
}
