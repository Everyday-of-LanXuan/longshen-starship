import type { RosterEntry, SelfState } from '../server/protocol.ts';
import { $, $$, esc, fmtTime, formatRemain, secondsLeft } from './dom.ts';
import { toast } from './ui.ts';
import { state } from './app.ts';
import type { Tab } from './state.ts';

/* ============================ 顶栏与导航 ============================ */

export function renderHeader(): void {
  const chip = $<HTMLElement>('#ship-chip');
  const shipId = $('#ship-id');
  const onlineCount = $('#online-count');
  if (!chip || !shipId || !onlineCount) return;
  const self = state.self;
  if (self) {
    chip.hidden = false;
    shipId.textContent = self.shipId;
    const online =
      typeof self.onlineCount === 'number'
        ? self.onlineCount
        : state.roster.filter((p) => p.online).length;
    onlineCount.textContent = String(online);
  } else {
    chip.hidden = true;
  }
}

export function renderTabs(): void {
  $$('#tabs .tab').forEach((btn) => {
    const active = (btn as HTMLElement).dataset.tab === state.tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  const badge = $<HTMLElement>('#chat-badge');
  if (!badge) return;
  if (state.unread > 0) {
    badge.hidden = false;
    badge.textContent = state.unread > 9 ? '9+' : String(state.unread);
  } else {
    badge.hidden = true;
  }
}

export function renderAll(): void {
  renderHeader();
  renderTabs();
  renderCreate();
  renderCultivate();
  renderMissions();
  renderArchive();
  renderChatRoster();
}

export function switchTab(tab: Tab): void {
  if (tab !== 'create' && !state.self) {
    toast('请先在「创建角色」登舰。', 'gold');
    return;
  }
  state.tab = tab;
  $$('.panel').forEach((panel) => panel.classList.toggle('active', panel.id === `panel-${tab}`));
  renderTabs();
  if (tab === 'chat') {
    state.unread = 0;
    renderTabs();
    renderChat();
    scrollChat();
  }
  if (tab === 'archive') renderArchive();
  if (tab === 'missions') renderMissions();
  if (tab === 'cultivate') renderCultivate();
  if (tab === 'create') renderCreate();
}

/* ============================ 创建页 ============================ */

export function renderCreate(): void {
  const form = $<HTMLElement>('#join-form');
  const boarded = $<HTMLElement>('#boarded-card');
  const text = $('#boarded-text');
  if (!form || !boarded || !text) return;
  const self = state.self;
  if (self) {
    form.hidden = true;
    boarded.hidden = false;
    text.textContent =
      `魂师「${self.name}」正在星舰 ${self.shipId} 上。当前魂力「${self.soul.name}」，` +
      `精神力「${self.spirit.name}」。`;
  } else {
    form.hidden = false;
    boarded.hidden = true;
  }
}

/* ============================ 修炼场 ============================ */

interface BloodStatus {
  key: 'agitated' | 'resonance' | 'calm';
  text: string;
}

function bloodStatus(self: SelfState): BloodStatus {
  if (self.blood.agitated) return { key: 'agitated', text: '血脉躁动' };
  if (self.blood.resonance) return { key: 'resonance', text: '两脉共鸣' };
  return { key: 'calm', text: '血脉平稳' };
}

export function renderCultivate(): void {
  const box = $('#cultivate-body');
  if (!box) return;
  const self = state.self;
  if (!self) {
    box.innerHTML =
      '<div class="lock"><b>尚未登舰</b>先在「创建角色」登记，才能进入海神湖。</div>';
    return;
  }

  const soul = self.soul;
  const spirit = self.spirit;
  const blood = self.blood;
  const status = bloodStatus(self);
  const rings = self.rings;
  const dots = rings
    .map((color, i) => {
      const angle = (Math.PI * 2 * i) / 9 - Math.PI / 2;
      const x = 50 + Math.cos(angle) * 45;
      const y = 50 + Math.sin(angle) * 45;
      return `<span class="ring-dot" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--c:${color}"></span>`;
    })
    .join('');

  const agitatedLeft = blood.agitated ? secondsLeft(blood.agitationEndsAt) : 0;
  const resonanceLeft = blood.resonance ? secondsLeft(blood.buffEndsAt) : 0;

  let bloodTip: string;
  if (blood.agitated) {
    bloodTip =
      '<strong>两脉相斥，修炼收益降至 40%。</strong>请同舰魂师在下方列表点击「安抚」，为你梳理血脉。' +
      (agitatedLeft > 0 ? ` 预计还需 ${agitatedLeft} 秒自行平息。` : '');
  } else if (blood.resonance) {
    bloodTip = `<strong>共鸣余韵：修炼收益 +25%。</strong>剩余 ${resonanceLeft} 秒。与同舰魂师互相安抚可延长默契。`;
  } else {
    bloodTip = '金龙王与银龙王维持着微妙平衡。持续修炼会让两脉缓慢偏移，排斥度越高，躁动概率越大。';
  }

  const mates: RosterEntry[] = state.roster.length
    ? state.roster
    : [
        {
          id: self.id,
          name: self.name,
          soulRank: soul.name,
          spiritRank: spirit.name,
          cultivating: self.cultivating,
          agitated: blood.agitated,
          online: true,
          bloodlineLabel: self.bloodlineLabel,
        },
      ];

  const mateHtml = mates
    .map((mate) => {
      const isSelf = mate.id === self.id;
      const canCalm = !isSelf && mate.online && mate.agitated;
      let action: string;
      if (isSelf) {
        action = '<span class="tag">本尊</span>';
      } else if (canCalm) {
        action = `<button class="btn gold small" data-action="calm" data-id="${esc(mate.id)}">安抚</button>`;
      } else {
        action =
          `<span class="tag ${mate.cultivating ? 'cultivating' : ''}">` +
          `${mate.online ? (mate.cultivating ? '修炼中' : '静立') : '离线'}</span>`;
      }
      return (
        `<div class="mate${isSelf ? ' self' : ''}">` +
        `<span class="status ${mate.online ? 'on' : ''}"></span>` +
        `<div class="mate-main"><b>${esc(mate.name)}</b>` +
        `<small>${esc(mate.soulRank)} · ${esc(mate.spiritRank)}</small></div>` +
        action +
        '</div>'
      );
    })
    .join('');

  const logHtml =
    state.log
      .slice(0, 8)
      .map(
        (item) =>
          `<li><time>${fmtTime(item.ts)}</time><span class="${esc(item.kind)}">${esc(item.text)}</span></li>`,
      )
      .join('') || '<li class="empty-line">尚无修炼记录。</li>';

  box.innerHTML =
    '<div class="cultivate-grid">' +
    '<div class="card core-card">' +
    '<div class="core">' +
    '<span class="halo"></span>' +
    '<span class="core-ring r1"></span>' +
    '<span class="core-ring r2"></span>' +
    dots +
    '<div class="core-inner">' +
    '<span class="core-label">魂力等级</span>' +
    `<strong>${esc(soul.name)}</strong>` +
    `<span class="core-foot">${soul.max ? '神级圆满' : `下一阶 · ${esc(soul.next)}`}</span>` +
    `<div class="core-mini-bar"><i style="width:${soul.percent}%"></i></div>` +
    '</div>' +
    '</div>' +
    '<div class="core-meta">' +
    `<span class="pill ${self.cultivating ? 'ok' : ''}">${self.cultivating ? '修炼中' : '静立'}</span>` +
    '<span class="pill gold">龙神武魂</span>' +
    `<span class="pill">${rings.length} 道魂环</span>` +
    `<span class="pill">魂骨 +${self.boneBonus}%</span>` +
    '</div>' +
    `<button class="btn ${self.cultivating ? 'ghost' : 'primary'} wide" data-action="cultivate" data-active="${self.cultivating ? '0' : '1'}">` +
    `${self.cultivating ? '停止修炼' : '开始挂机修炼'}` +
    '</button>' +
    '<p class="mini">挂机时每 2 秒结算一次魂力与精神力；血脉躁动时收益降至 40%。</p>' +
    '</div>' +
    '<div class="stack">' +
    '<div class="card stat-card">' +
    `<div class="stat-top"><h3>魂力等级</h3><span class="rank">${esc(soul.name)}</span></div>` +
    `<div class="bar"><i style="width:${soul.percent}%"></i></div>` +
    `<div class="stat-foot"><span>${soul.max ? '已至神级' : `${soul.exp} / ${soul.need} · 下一阶 ${esc(soul.next)}`}</span><b>${soul.percent}%</b></div>` +
    '</div>' +
    '<div class="card stat-card">' +
    `<div class="stat-top"><h3>精神力境界</h3><span class="rank gold">${esc(spirit.name)}</span></div>` +
    `<div class="bar gold"><i style="width:${spirit.percent}%"></i></div>` +
    `<div class="stat-foot"><span>${spirit.max ? '已至神元境' : `${spirit.exp} / ${spirit.need} · 下一境 ${esc(spirit.next)}`}</span><b>${spirit.percent}%</b></div>` +
    '</div>' +
    '<div class="card blood-card">' +
    `<div class="card-top"><h3>血脉状态</h3><span class="state-tag ${status.key}">${status.text}</span></div>` +
    `<div class="blood-line gold"><span>金龙王血脉</span><b>${blood.gold.toFixed(1)}%</b></div>` +
    `<div class="bar gold"><i style="width:${blood.gold}%"></i></div>` +
    `<div class="blood-line silver"><span>银龙王血脉</span><b>${blood.silver.toFixed(1)}%</b></div>` +
    `<div class="bar silver"><i style="width:${blood.silver}%"></i></div>` +
    '<div class="discord">' +
    `<div class="blood-line"><span>两脉排斥度</span><b>${blood.discord} / 100</b></div>` +
    `<div class="bar danger"><i style="width:${blood.discord}%"></i></div>` +
    '</div>' +
    `<p class="blood-tip">${bloodTip}</p>` +
    '</div>' +
    '</div>' +
    '</div>' +
    '<div class="grid-2">' +
    '<div class="card">' +
    `<div class="card-top"><h3>同舰魂师</h3><span class="muted">${state.roster.filter((p) => p.online).length} 人在线</span></div>` +
    `<div class="mate-list">${mateHtml}</div>` +
    '</div>' +
    '<div class="card">' +
    '<div class="card-top"><h3>修炼手记</h3><span class="muted">最近 8 条</span></div>' +
    `<ul class="log-list">${logHtml}</ul>` +
    '</div>' +
    '</div>';
}

/* ============================ 委托站 ============================ */

export function renderMissions(): void {
  const box = $('#missions-body');
  if (!box) return;
  const self = state.self;
  if (!self) {
    box.innerHTML =
      '<div class="lock"><b>尚未登舰</b>登舰后即可承接史莱克学院、传灵塔与龙马星系的委托。</div>';
    return;
  }

  const active = self.activeMission;
  let activeHtml = '';
  if (active) {
    const mission = state.missions.find((m) => m.id === active.id);
    const total = mission ? mission.seconds * 1000 : 1;
    const remain = Math.max(0, active.endsAt - Date.now());
    const percent = Math.max(0, Math.min(100, Math.round(((total - remain) / total) * 100)));
    activeHtml =
      '<div class="card active-mission">' +
      `<div><p class="eyebrow">进行中的委托</p><h3>${esc(active.name)}</h3>` +
      `<p class="muted">${esc(active.category)} · ${active.done ? '目标已完成' : '正在执行'}</p></div>` +
      `<div class="mission-progress"><div class="bar"><i style="width:${percent}%"></i></div>` +
      `<span>${active.done ? '可领取奖励' : `剩余 ${formatRemain(remain)}`}</span></div>` +
      `<button class="btn gold" data-action="claim" ${active.done ? '' : 'disabled'}>领取奖励</button>` +
      '</div>';
  }

  const categories = ['史莱克学院任务', '传灵塔委托', '龙马星系探索'];
  const catsHtml = categories
    .map((cat) => {
      const missions = state.missions.filter((m) => m.category === cat);
      const cards = missions
        .map((m) => {
          const lockedSoul = self.soul.rank < m.soulReq;
          const lockedSpirit = self.spirit.rank < m.spiritReq;
          const locked = lockedSoul || lockedSpirit;
          const busy = Boolean(active);
          const disabled = locked || busy;
          let label = '接受委托';
          if (busy) label = active && active.id === m.id ? '委托进行中' : '已有委托';
          else if (locked) label = '尚未达到条件';
          const rewards: string[] = [];
          rewards.push(`本源晶石 +${m.rewards.crystals}`);
          rewards.push(`魂骨材料 +${m.rewards.boneMats}`);
          if (m.rewards.essence) rewards.push(`魂灵精魄 +${m.rewards.essence}`);
          if (m.rewards.boneChance) {
            rewards.push(`魂骨 ${Math.round(m.rewards.boneChance * 100)}%`);
          }
          return (
            `<article class="mission-card${locked ? ' locked' : ''}">` +
            `<div class="mission-top"><span class="tier">T${m.tier}</span><span class="dur">${m.seconds} 秒</span></div>` +
            `<h4>${esc(m.name)}</h4>` +
            `<p>${esc(m.desc)}</p>` +
            `<div class="reqs"><span>魂力 ${esc(state.ranks.soul[m.soulReq] || '—')}</span>` +
            `<span>精神力 ${esc(state.ranks.spirit[m.spiritReq] || '—')}</span></div>` +
            `<div class="rewards">${rewards.map((r) => `<span>${esc(r)}</span>`).join('')}</div>` +
            `<button class="btn ${disabled ? 'ghost' : 'primary'}" data-action="accept" data-id="${esc(m.id)}" ${disabled ? 'disabled' : ''}>${label}</button>` +
            '</article>'
          );
        })
        .join('');
      const scene = missions[0] ? missions[0].scene : '';
      return (
        '<section class="mission-col">' +
        `<div class="col-head"><h3>${cat}</h3><span>${esc(scene)}</span></div>` +
        cards +
        '</section>'
      );
    })
    .join('');

  box.innerHTML = `${activeHtml}<div class="mission-cats">${catsHtml}</div>`;
}

/* ============================ 档案舱 ============================ */

export function renderArchive(): void {
  const box = $('#archive-body');
  if (!box) return;
  const self = state.self;
  if (!self) {
    box.innerHTML =
      '<div class="lock"><b>尚未登舰</b>登舰后这里会记录你的武魂、魂环、血脉与魂灵。</div>';
    return;
  }

  const status = bloodStatus(self);
  const rings = self.rings;
  const ringsHtml = rings.length
    ? rings.map((c) => `<span class="soul-ring" style="--c:${c}"></span>`).join('')
    : '<span class="none">尚未凝成魂环</span>';

  box.innerHTML =
    '<div class="archive-grid">' +
    '<div class="card profile-card">' +
    '<div class="profile-head">' +
    '<div class="avatar">龙</div>' +
    `<div><h3>${esc(self.name)}</h3><p>星舰 ${esc(self.shipId)} · 史莱克学院</p></div>` +
    `<span class="rank-badge">${esc(self.soul.name)}</span>` +
    '</div>' +
    '<div class="profile-rows">' +
    '<div><span>武魂</span><b>龙神</b></div>' +
    `<div><span>血脉倾向</span><b>${esc(self.bloodlineLabel)}</b></div>` +
    `<div><span>魂力等级</span><b>${esc(self.soul.name)}${self.soul.max ? '' : ` → ${esc(self.soul.next)}`}</b></div>` +
    `<div><span>精神力境界</span><b>${esc(self.spirit.name)}${self.spirit.max ? '' : ` → ${esc(self.spirit.next)}`}</b></div>` +
    '<div><span>绑定魂灵</span><b>白秀秀 · 魔魂大白鲨</b></div>' +
    `<div><span>魂骨加持</span><b>+${self.boneBonus}% 修炼效率</b></div>` +
    '</div>' +
    `<div class="soul-rings"><span class="ring-label">龙神魂环 · ${rings.length} 道</span><div class="rings">${ringsHtml}</div></div>` +
    '</div>' +
    '<div class="card blood-archive">' +
    `<div class="state-row"><h3>血脉状态</h3><span class="state-tag ${status.key}">${status.text}</span></div>` +
    `<div class="blood-line gold"><span>金龙王血脉</span><b>${self.blood.gold.toFixed(1)}%</b></div>` +
    `<div class="bar gold"><i style="width:${self.blood.gold}%"></i></div>` +
    `<div class="blood-line silver"><span>银龙王血脉</span><b>${self.blood.silver.toFixed(1)}%</b></div>` +
    `<div class="bar silver"><i style="width:${self.blood.silver}%"></i></div>` +
    '<div class="discord">' +
    `<div class="blood-line"><span>两脉排斥度</span><b>${self.blood.discord} / 100</b></div>` +
    `<div class="bar danger"><i style="width:${self.blood.discord}%"></i></div>` +
    '</div>' +
    '<p class="desc">金龙王与银龙王血脉天生相斥。修炼时排斥度会缓慢累积，躁动期间魂力与精神力收益降至 40%。同星舰魂师可为你安抚血脉，双方获得 25 秒共鸣。' +
    `当前累计修炼 ${Math.floor(self.stats.cultivateSeconds / 60)} 分钟，完成委托 ${self.stats.missions} 次。</p>` +
    '</div>' +
    '</div>' +
    '<div class="card bag">' +
    `<div class="card-top"><h3>随身背包</h3><span class="muted">本源晶石 ${self.inventory.crystals} · 魂骨材料 ${self.inventory.boneMats} · 魂灵精魄 ${self.inventory.essence}</span></div>` +
    '<div class="seg" role="tablist">' +
    `<button data-action="bag" data-bag="bones" class="${state.bagTab === 'bones' ? 'active' : ''}">魂骨</button>` +
    `<button data-action="bag" data-bag="materials" class="${state.bagTab === 'materials' ? 'active' : ''}">本源材料</button>` +
    `<button data-action="bag" data-bag="spirits" class="${state.bagTab === 'spirits' ? 'active' : ''}">契约魂灵</button>` +
    '</div>' +
    `<div id="bag-body">${renderBag(self)}</div>` +
    '</div>';
}

export function renderBag(self: SelfState): string {
  if (state.bagTab === 'materials') {
    return (
      '<div class="material-grid">' +
      `<div class="material"><span>本源晶石</span><b>${self.inventory.crystals}</b><p>龙马星系矿脉凝结的本源结晶，可用于锻造魂骨。</p></div>` +
      `<div class="material"><span>魂骨材料</span><b>${self.inventory.boneMats}</b><p>从古战场与委托中收集的魂骨原胚。</p></div>` +
      `<div class="material"><span>魂灵精魄</span><b>${self.inventory.essence}</b><p>传灵塔凝练的魂灵精魄，可滋养契约魂灵。</p></div>` +
      '</div>'
    );
  }

  if (state.bagTab === 'spirits') {
    const spirit = self.inventory.spirits[0];
    if (!spirit) return '<p class="empty-line">暂无契约魂灵。</p>';
    return (
      '<div class="spirit-card">' +
      '<div class="spirit-orb">秀</div>' +
      '<div class="spirit-info">' +
      `<b>${esc(spirit.name)} · ${esc(spirit.species)}</b>` +
      '<small>龙神武魂绑定魂灵 · 亲密度</small>' +
      `<div class="bar"><i style="width:${spirit.intimacy}%"></i></div>` +
      `<span class="num">${spirit.intimacy} / 100</span>` +
      '</div>' +
      '<button class="btn ghost small" data-action="feed">喂养 · 2 精魄</button>' +
      '</div>' +
      '<p class="mini" style="margin-top:10px;color:#6f829b;font-size:10px;line-height:1.7">喂养消耗 2 枚魂灵精魄，亲密度 +4，并获得少量精神力淬炼。</p>'
    );
  }

  const bones = self.inventory.bones;
  const equipped = bones.filter((b) => b.equipped).length;
  const boneHtml = bones.length
    ? bones
        .map(
          (bone) =>
            `<div class="bone" style="--bone-color:${bone.color}">` +
            `<div class="bone-top"><b>${esc(bone.quality)}·${esc(bone.name)}</b>` +
            `<span>${bone.equipped ? '<i class="equipped-tag">已融合</i>' : '魂骨'}</span></div>` +
            `<p>修炼效率 <b>+${bone.bonus}%</b></p>` +
            `<button class="btn ghost" data-action="bone" data-id="${esc(bone.id)}">${bone.equipped ? '卸下' : '融合'}</button>` +
            '</div>',
        )
        .join('')
    : '<p class="empty-line">尚未获得魂骨，可在委托中获取，或消耗材料锻造。</p>';

  return (
    `<div class="bag-head"><span>已融合 ${equipped} / 6 枚</span><span>每枚魂骨提供独立修炼效率加成</span></div>` +
    `<div class="bone-grid">${boneHtml}</div>` +
    '<div class="forge">' +
    '<div><b>魂骨锻造</b><p>消耗 18 魂骨材料与 10 本源晶石，锻造一枚随机魂骨。</p></div>' +
    `<button class="btn gold small" data-action="forge" ${self.inventory.boneMats < 18 || self.inventory.crystals < 10 ? 'disabled' : ''}>锻造魂骨</button>` +
    '</div>'
  );
}

/* ============================ 通讯频道 ============================ */

export function renderChatBody(): void {
  const box = $('#chat-body');
  if (!box) return;
  if (!state.self) {
    box.innerHTML =
      '<div class="lock"><b>尚未登舰</b>输入星舰编号登舰后，才能接入通讯频道。</div>';
    return;
  }
  if ($('#chat-log')) {
    renderChatRoster();
    return;
  }
  box.innerHTML =
    '<div class="card chat-shell">' +
    '<aside class="chat-roster">' +
    `<div class="card-top"><h3>在线魂师</h3><span class="muted" id="roster-count">${state.roster.filter((p) => p.online).length} / ${state.roster.length}</span></div>` +
    '<div class="list" id="chat-roster-list"></div>' +
    '</aside>' +
    '<div class="chat-main">' +
    '<div class="chat-head">' +
    `<div><h3>星舰通讯频道</h3><p>${esc(state.self.shipId)} · 全体频道</p></div>` +
    '<span class="live"><i></i>实时</span>' +
    '</div>' +
    '<div class="chat-log" id="chat-log"></div>' +
    '<form class="chat-form" id="chat-form" autocomplete="off">' +
    '<input type="text" id="chat-input" maxlength="120" placeholder="向同舰魂师发送讯息…">' +
    '<button class="btn primary" type="submit">发送</button>' +
    '</form>' +
    '</div>' +
    '</div>';
  renderChatRoster();
  renderChat();
}

export function renderChatRoster(): void {
  const list = $('#chat-roster-list');
  if (!list) return;
  const count = $('#roster-count');
  if (count) {
    count.textContent = `${state.roster.filter((p) => p.online).length} / ${state.roster.length}`;
  }
  if (!state.roster.length) {
    list.innerHTML = '<p class="empty-line">暂无同舰魂师。</p>';
    return;
  }
  list.innerHTML = state.roster
    .map((p) => {
      const isSelf = Boolean(state.self && p.id === state.self.id);
      return (
        `<div class="roster-row${p.online ? '' : ' off'}">` +
        `<span class="status ${p.online ? 'on' : ''}"></span>` +
        `<div class="info"><b>${esc(p.name)}${isSelf ? ' · 本尊' : ''}</b>` +
        `<small>${esc(p.soulRank)} · ${esc(p.spiritRank)}</small></div>` +
        (p.agitated
          ? '<span class="flag">躁动</span>'
          : p.cultivating && p.online
            ? '<span class="flag">修炼</span>'
            : '') +
        '</div>'
      );
    })
    .join('');
}

function createChatNode(entry: ChatStateLike): HTMLElement {
  if (entry.kind === 'system') {
    const wrap = document.createElement('div');
    wrap.className = 'msg system';
    const p = document.createElement('p');
    p.textContent = entry.text;
    wrap.appendChild(p);
    return wrap;
  }
  const self = state.self;
  const own = Boolean(self && entry.id === self.id);
  const wrap = document.createElement('div');
  wrap.className = `msg${own ? ' own' : ''}`;
  const meta = document.createElement('div');
  meta.className = 'meta';
  const name = document.createElement('b');
  name.textContent = `${entry.name ?? ''}${own ? '（你）' : ''}`;
  const time = document.createElement('time');
  time.textContent = fmtTime(entry.ts);
  meta.appendChild(name);
  meta.appendChild(time);
  const p = document.createElement('p');
  p.textContent = entry.text;
  wrap.appendChild(meta);
  wrap.appendChild(p);
  return wrap;
}

interface ChatStateLike {
  kind: 'chat' | 'system';
  id?: string;
  name?: string;
  text: string;
  ts: number;
}

export function appendChatNode(entry: ChatStateLike): void {
  const log = $('#chat-log');
  if (!log) return;
  log.appendChild(createChatNode(entry));
  while (log.children.length > 200) log.removeChild(log.firstChild as Node);
}

export function renderChat(): void {
  renderChatBody();
  const log = $('#chat-log');
  if (!log) return;
  log.innerHTML = '';
  state.chats.forEach((entry) => log.appendChild(createChatNode(entry)));
  if (!state.chats.length) {
    const tip = document.createElement('div');
    tip.className = 'msg system';
    const p = document.createElement('p');
    p.textContent = '频道安静，向同舰魂师打个招呼吧。';
    tip.appendChild(p);
    log.appendChild(tip);
  }
  scrollChat();
}

export function scrollChat(): void {
  const log = $('#chat-log');
  if (log) log.scrollTop = log.scrollHeight;
}
