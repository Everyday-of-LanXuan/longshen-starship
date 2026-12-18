import { $ } from './dom.ts';
import type { LogKind, ToastKind } from './state.ts';
import { state } from './app.ts';

/** 顶部提示条。 */
export function toast(text: string, kind?: ToastKind): void {
  const box = $('#toasts');
  if (!box) return;
  while (box.children.length >= 3) {
    const first = box.firstChild;
    if (!first) break;
    box.removeChild(first);
  }
  const el = document.createElement('div');
  el.className = `toast${kind ? ` ${kind}` : ''}`;
  el.textContent = text;
  box.appendChild(el);
  setTimeout(() => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 320);
  }, 3600);
}

/** 修炼手记。 */
export function pushLog(text: string, kind: LogKind): void {
  state.log.unshift({ text, kind, ts: Date.now() });
  if (state.log.length > 40) state.log.length = 40;
}
