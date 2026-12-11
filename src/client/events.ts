import { state } from './app.ts';
import { $, $$, secondsLeft } from './dom.ts';
import { connect, send } from './net.ts';
import { toast } from './ui.ts';
import { clearSave, saveGame } from './storage.ts';
import { renderAll, renderChatBody, switchTab } from './render.ts';
import type { BagTab, Tab } from './state.ts';
import type { BloodlineKey } from '../contract.ts';

export function bindEvents(): void {
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const tabBtn = target.closest<HTMLElement>('#tabs .tab');
    if (tabBtn) {
      switchTab(tabOf(tabBtn.dataset.tab));
      return;
    }
    const link = target.closest<HTMLElement>('[data-tab-link]');
    if (link) {
      event.preventDefault();
      switchTab(tabOf(link.dataset.tabLink));
      return;
    }
    const actionEl = target.closest<HTMLElement>('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;

    if (!state.self) {
      toast('请先登舰。', 'gold');
      return;
    }

    switch (action) {
      case 'cultivate': {
        const active = actionEl.dataset.active === '1';
        if (send({ type: 'cultivate', active })) {
          if (actionEl instanceof HTMLButtonElement) actionEl.disabled = true;
        } else {
          toast('连接已断开，正在重连…', 'danger');
        }
        return;
      }
      case 'calm':
        if (send({ type: 'calm', targetId: actionEl.dataset.id ?? '' })) {
          if (actionEl instanceof HTMLButtonElement) actionEl.disabled = true;
        }
        return;
      case 'accept':
        if (send({ type: 'acceptMission', missionId: actionEl.dataset.id ?? '' })) {
          if (actionEl instanceof HTMLButtonElement) actionEl.disabled = true;
        }
        return;
      case 'claim':
        send({ type: 'claimMission' });
        return;
      case 'bag':
        state.bagTab = bagTabOf(actionEl.dataset.bag);
        renderAll();
        return;
      case 'bone':
        send({ type: 'toggleBone', boneId: actionEl.dataset.id ?? '' });
        return;
      case 'forge':
        send({ type: 'forgeBone' });
        return;
      case 'feed':
        send({ type: 'feedSpirit' });
        return;
      default:
        return;
    }
  });

  document.addEventListener('submit', (event) => {
    const form = event.target instanceof HTMLFormElement ? event.target : null;
    if (!form) return;

    if (form.id === 'join-form') {
      event.preventDefault();
      const nameInput = $<HTMLInputElement>('#join-name');
      const shipInput = $<HTMLInputElement>('#join-ship');
      const name = nameInput?.value.trim() ?? '';
      const shipId = shipInput?.value.trim() ?? '';
      if (!name || !shipId) {
        toast('请填写魂师名讳与星舰编号。', 'danger');
        return;
      }
      if (!/^[\w一-龥-]{1,12}$/.test(shipId)) {
        toast('星舰编号仅支持汉字、字母、数字、下划线与短横线。', 'danger');
        return;
      }
      const picked = document.querySelector<HTMLInputElement>(
        'input[name="bloodline"]:checked',
      );
      const bloodline = bloodlineOf(picked?.value);
      const payload = {
        name: name.slice(0, 12),
        shipId: shipId.toUpperCase().slice(0, 12),
        bloodline,
        token: state.token,
      };
      state.saved = payload;
      state.shipId = payload.shipId;
      state.token = state.saved.token || '';
      saveGame(state.saved);
      if (
        state.ws &&
        state.ws.readyState === WebSocket.OPEN &&
        state.wsShip === payload.shipId
      ) {
        // 这里直接发 join，不走 joinShip：后者会读 state.token 覆盖 payload
        if (send({ type: 'join', ...payload })) {
          state.joinPending = true;
          const btn = $<HTMLButtonElement>('#join-btn');
          if (btn) {
            btn.disabled = true;
            btn.textContent = '正在接入星舰…';
          }
        }
      } else {
        state.joined = false;
        connect(payload.shipId);
      }
      return;
    }

    if (form.id === 'chat-form') {
      event.preventDefault();
      if (!state.self) {
        toast('请先登舰。', 'gold');
        return;
      }
      const input = $<HTMLInputElement>('#chat-input');
      const text = input?.value.trim() ?? '';
      if (!text) return;
      if (!send({ type: 'chat', text })) {
        toast('连接已断开，正在重连…', 'danger');
        return;
      }
      if (input) {
        input.value = '';
        input.focus();
      }
    }
  });

  $('#random-ship')?.addEventListener('click', () => {
    const num = String(Math.floor(1000 + Math.random() * 9000));
    const input = $<HTMLInputElement>('#join-ship');
    if (input) input.value = `NOVA-${num}`;
  });

  $('#leave-btn')?.addEventListener('click', () => {
    if (!window.confirm('离舰后本局角色会从星舰移除，确认离舰？')) return;
    send({ type: 'leave' });
    state.manualLeave = true;
    state.joined = false;
    state.joinPending = false;
    state.self = null;
    state.roster = [];
    state.chats = [];
    state.log = [];
    state.unread = 0;
    state.saved = null;
    state.shipId = '';
    state.wsShip = '';
    state.token = '';
    clearSave();
    try {
      if (state.ws) state.ws.close();
    } catch {
      /* 忽略 */
    }
    state.ws = null;
    renderAll();
    renderChatBody();
    switchTab('create');
    toast('已离舰，可重新登记。', 'gold');
    setTimeout(() => {
      state.manualLeave = false;
    }, 600);
  });

  // 切回标签页时向服务端对账：DO 不会再定时推送
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.joined) {
      send({ type: 'sync' });
    }
  });

  // 每秒刷新躁动倒计时（纯前端渲染，不产生请求）
  setInterval(() => {
    if (state.tab !== 'cultivate' || !state.self) return;
    const tag = $('.blood-card .state-tag');
    if (!tag) return;
    const blood = state.self.blood;
    if (blood.agitated) {
      const left = secondsLeft(blood.agitationEndsAt);
      if (tag.textContent !== '血脉躁动') tag.textContent = '血脉躁动';
      const tip = $('.blood-tip');
      if (tip) {
        tip.innerHTML =
          '<strong>两脉相斥，修炼收益降至 40%。</strong>请同舰魂师在下方列表点击「安抚」，为你梳理血脉。' +
          (left > 0 ? ` 预计还需 ${left} 秒自行平息。` : '');
      }
    }
  }, 1000);
}

function tabOf(raw: string | undefined): Tab {
  switch (raw) {
    case 'cultivate':
    case 'missions':
    case 'archive':
    case 'chat':
      return raw;
    default:
      return 'create';
  }
}

function bagTabOf(raw: string | undefined): BagTab {
  switch (raw) {
    case 'materials':
    case 'spirits':
      return raw;
    default:
      return 'bones';
  }
}

function bloodlineOf(raw: string | undefined): BloodlineKey {
  switch (raw) {
    case 'gold':
    case 'silver':
      return raw;
    default:
      return 'balance';
  }
}

/** 初始化：回填存档、刷新界面、建立连接。 */
export function init(): void {
  const saved = state.saved;
  const nameInput = $<HTMLInputElement>('#join-name');
  const shipInput = $<HTMLInputElement>('#join-ship');
  if (saved) {
    if (nameInput) nameInput.value = saved.name;
    if (shipInput) shipInput.value = saved.shipId;
    const picked = document.querySelector<HTMLInputElement>(
      `input[name="bloodline"][value="${saved.bloodline}"]`,
    );
    if (picked) picked.checked = true;
    state.shipId = saved.shipId;
    state.token = saved.token || '';
  }

  void $$;
  renderAll();
  connect(state.shipId);
}
