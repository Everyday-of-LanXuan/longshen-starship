import type { ChatEntry, SavedIdentity } from './state.ts';
import type { BloodlineKey } from '../server/protocol.ts';

const SAVE_KEY = 'longshen-starship-save-v1';

export function loadSave(): SavedIdentity | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    const d = data as Record<string, unknown>;
    if (typeof d.name !== 'string' || typeof d.shipId !== 'string') return null;
    const bloodline: BloodlineKey =
      d.bloodline === 'gold' || d.bloodline === 'silver' || d.bloodline === 'balance'
        ? d.bloodline
        : 'balance';
    return {
      name: d.name.slice(0, 12),
      shipId: d.shipId.slice(0, 12),
      bloodline,
      token: typeof d.token === 'string' ? d.token : '',
    };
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
