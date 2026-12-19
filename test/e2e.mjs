/**
 * 端到端冒烟（真实 WS 连接）：只在跨进程验证里使用真实等待，不作为单测手段。
 * 覆盖：登录令牌 / 武魂被动 / 十区 Boss → 双客户端 roster/聊天/移动/Boss 广播
 *       → 传送 → 错误令牌被拒 → 带令牌重连恢复角色与坐标。
 */
const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const url = base.replace(/^http/, 'ws') + '/ws?ship=01';
const tag = Date.now().toString(36).slice(-4).toUpperCase();
const nameA = '端A' + tag;
const nameB = '端B' + tag;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createClient(label) {
  const socket = new WebSocket(url);
  const inbox = [];
  const waiters = [];
  socket.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data));
    for (let i = 0; i < waiters.length; i += 1) {
      const waiter = waiters[i];
      if (waiter.pred(msg)) {
        waiters.splice(i, 1);
        clearTimeout(waiter.timer);
        waiter.resolve(msg);
        return;
      }
    }
    inbox.push(msg);
  });
  return {
    label,
    whenOpen: () => new Promise((resolve, reject) => {
      if (socket.readyState === WebSocket.OPEN) {
        resolve();
        return;
      }
      socket.addEventListener('open', () => resolve(), { once: true });
      socket.addEventListener('error', () => reject(new Error(`${label} 连接失败`)), { once: true });
    }),
    send: (obj) => socket.send(JSON.stringify(obj)),
    wait(pred, timeoutMs = 8000) {
      const idx = inbox.findIndex(pred);
      if (idx !== -1) return Promise.resolve(inbox.splice(idx, 1)[0]);
      return new Promise((resolve, reject) => {
        const waiter = { pred, resolve, timer: 0 };
        waiter.timer = setTimeout(() => {
          const i = waiters.indexOf(waiter);
          if (i !== -1) waiters.splice(i, 1);
          reject(new Error(`${label} 超时等待消息`));
        }, timeoutMs);
        waiters.push(waiter);
      });
    },
    close: () => {
      try {
        socket.close();
      } catch {
        /* 已关闭 */
      }
    },
  };
}

try {
  // ---------- 1) 登录：token / soulPassive / bosses ----------
  const a = createClient('A');
  await a.whenOpen();
  a.send({ type: 'login', name: nameA, soul: 'twin' });
  const welcomeA = await a.wait((m) => m.type === 'welcome');
  if (typeof welcomeA.token !== 'string' || welcomeA.token.length === 0) throw new Error('welcome 缺少 token');
  if (!welcomeA.soulPassive || !welcomeA.soulPassive.label) throw new Error('welcome 缺少 soulPassive');
  if (!Array.isArray(welcomeA.bosses) || welcomeA.bosses.length !== 10) throw new Error('welcome.bosses 应为 10 项');
  const plainBefore = welcomeA.bosses.find((b) => b.region === 'plain');
  if (!plainBefore) throw new Error('welcome 缺少 plain 的 Boss');
  const tokenA = welcomeA.token;
  console.log('welcome regions=%d bosses=%d token=ok', welcomeA.regions.length, welcomeA.bosses.length);

  // ---------- 2) 第二个客户端：roster 广播 ----------
  const b = createClient('B');
  await b.whenOpen();
  b.send({ type: 'login', name: nameB, soul: 'silver' });
  const welcomeB = await b.wait((m) => m.type === 'welcome');
  if (welcomeB.soulPassive.label.indexOf('银纹') === -1) throw new Error('B 的武魂被动不对');
  const roster1 = await a.wait(
    (m) => m.type === 'roster' && m.roster.some((e) => e.name === nameB),
  );
  if (!roster1.roster.some((e) => e.name === nameA)) throw new Error('roster 缺少 A');
  console.log('roster broadcast ok online=%d', roster1.roster.filter((e) => e.online).length);

  // ---------- 3) 世界频道聊天 ----------
  b.send({ type: 'chat', text: '你好，斗罗世界' });
  const chatA = await a.wait((m) => m.type === 'chat' && m.entry.name === nameB);
  if (chatA.entry.text !== '你好，斗罗世界') throw new Error('聊天内容不对');
  console.log('chat ok');

  // ---------- 4) 移动 → roster 广播（plain 全图可走） ----------
  a.send({ type: 'move', x: 0.7, y: 0.3 });
  await b.wait(
    (m) => m.type === 'roster' && m.roster.some((e) => e.name === nameA && Math.abs(e.x - 0.7) < 0.001 && Math.abs(e.y - 0.3) < 0.001),
  );
  console.log('move broadcast ok (0.70, 0.30)');

  // ---------- 5) 攻击世界 Boss → 双方都收到 boss 广播 ----------
  a.send({ type: 'action', action: 'boss' });
  const bossA = await a.wait((m) => m.type === 'boss' && m.boss.region === 'plain');
  const bossB = await b.wait((m) => m.type === 'boss' && m.boss.region === 'plain');
  if (bossB.boss.hp !== bossA.boss.hp) throw new Error('两个客户端的 Boss 血量不一致');
  if (!(bossA.boss.hp < plainBefore.hp)) throw new Error('Boss 血量未下降');
  if (bossA.boss.name !== '守擂斗罗·狂狮') throw new Error('Boss 名称不对');
  const notifyA = await a.wait((m) => m.type === 'notify' && m.text.includes('守擂斗罗·狂狮'));
  console.log('boss hit broadcast ok hp=%d→%d（%s）', plainBefore.hp, bossA.boss.hp, notifyA.text);

  // ---------- 6) 传送：B 去星斗大森林（1 级起） ----------
  b.send({ type: 'teleport', region: 'forest' });
  const teleB = await b.wait((m) => m.type === 'state' && m.self.region === 'forest');
  if (teleB.self.crystals !== welcomeB.self.crystals - 50) throw new Error('传送未扣 50 魂币');
  console.log('teleport ok region=forest crystals=%d', teleB.self.crystals);

  // ---------- 7) 错误令牌被拒 → 正确令牌重连并恢复坐标 ----------
  a.close();
  await sleep(800);
  const bad = createClient('bad');
  await bad.whenOpen();
  bad.send({ type: 'login', name: nameA, soul: 'twin', token: 'wrong-token' });
  const denied = await bad.wait((m) => m.type === 'error');
  if (denied.code !== 'BAD_TOKEN') throw new Error(`错误令牌应返回 BAD_TOKEN，实际 ${denied.code}`);
  console.log('bad token rejected code=%s', denied.code);
  bad.close();
  await sleep(300);

  const a2 = createClient('A2');
  await a2.whenOpen();
  a2.send({ type: 'login', name: nameA, soul: 'twin', token: tokenA });
  const welcome2 = await a2.wait((m) => m.type === 'welcome');
  if (welcome2.self.name !== nameA) throw new Error('重连角色名不对');
  if (welcome2.self.region !== 'plain') throw new Error('重连后区域不对');
  if (Math.abs(welcome2.self.x - 0.7) > 0.001 || Math.abs(welcome2.self.y - 0.3) > 0.001) {
    throw new Error('重连后坐标未恢复');
  }
  console.log('reconnect ok name=%s region=%s pos=(%s, %s)', welcome2.self.name, welcome2.self.region,
    welcome2.self.x.toFixed(2), welcome2.self.y.toFixed(2));

  a2.close();
  b.close();
  process.exit(0);
} catch (error) {
  console.error('FAIL', error instanceof Error ? error.message : String(error));
  process.exit(1);
}
