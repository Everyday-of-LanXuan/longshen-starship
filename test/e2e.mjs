/**
 * 端到端冒烟（真实 WS 连接）：只在跨进程验证里使用真实等待，不作为单测手段。
 * 覆盖：账号密码（首次注册 / 错密码 / 正确密码登录）→ 本命魂师/被动/魂技下发 → 双客户端 roster/聊天
 *       → 移动 → 委托 → 传送 → 攻 Boss + 魂技 + 伤害榜 → 错误令牌被拒 → 带令牌重连恢复角色与坐标。
 */
const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const tag = Date.now().toString(36).slice(-4).toUpperCase();
// 每轮用独立星舰（DO）跑：避免上一轮 Boss 伤害榜/血量残留影响断言（也顺带覆盖多星舰路由）
const ship = 'e2e' + tag.toLowerCase();
const url = base.replace(/^http/, 'ws') + '/ws?ship=' + ship;
const nameA = '端A' + tag;
const nameB = '端B' + tag;
const nameC = '端C' + tag;
const passA = 'douluo-A-123';
const passB = 'douluo-B-456';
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
  // ---------- 1) 登录：令牌 / 本命魂师 / 魂技 / 十区 Boss ----------
  const a = createClient('A');
  await a.whenOpen();
  a.send({ type: 'login', name: nameA, soul: 'twin', password: passA });
  const welcomeA = await a.wait((m) => m.type === 'welcome');
  if (typeof welcomeA.token !== 'string' || welcomeA.token.length === 0) throw new Error('welcome 缺少 token');
  if (welcomeA.self.hero !== 'xuanyu') throw new Error(`旧档 twin 的 hero 应为 xuanyu，实际 ${welcomeA.self.hero}`);
  if (welcomeA.soulPassive.label !== '双生 · 共鸣') throw new Error('A 的旧武魂被动不对');
  if (welcomeA.skills.length !== 2 || welcomeA.skills[0].id !== 'xuanyu_roar' || welcomeA.skills[1].unlockLevel !== 10) {
    throw new Error('welcome.skills 不正确');
  }
  if (!welcomeA.moveBounds || welcomeA.moveBounds.min !== 0.04) throw new Error('welcome 缺少 moveBounds');
  if (!Array.isArray(welcomeA.bosses) || welcomeA.bosses.length !== 10) throw new Error('welcome.bosses 应为 10 项');
  const forestBefore = welcomeA.bosses.find((b) => b.region === 'forest');
  if (!forestBefore || forestBefore.damageBoard.length !== 0) throw new Error('fresh 星舰的 forest Boss 初始伤害榜应为空');
  const tokenA = welcomeA.token;
  console.log('welcome A regions=%d bosses=%d hero=%s skills=%d', welcomeA.regions.length, welcomeA.bosses.length, welcomeA.self.hero, welcomeA.skills.length);

  // ---------- 2) 第二个客户端：本命魂师白秀秀 + roster 广播 ----------
  const b = createClient('B');
  await b.whenOpen();
  b.send({ type: 'login', name: nameB, soul: 'baixiu', password: passB });
  const welcomeB = await b.wait((m) => m.type === 'welcome');
  if (welcomeB.self.hero !== 'baixiu' || welcomeB.soulPassive.label !== '冰潮') throw new Error('B 的本命魂师/被动不对');
  if (welcomeB.skills.map((s) => s.name).join(',') !== '冰潮,天魔舞天机') throw new Error('B 的魂技不对');
  const roster1 = await a.wait((m) => m.type === 'roster' && m.roster.some((e) => e.name === nameB));
  if (roster1.roster.find((e) => e.name === nameA)?.hero !== 'xuanyu') throw new Error('roster A hero 不对');
  if (roster1.roster.find((e) => e.name === nameB)?.hero !== 'baixiu') throw new Error('roster B hero 不对');
  console.log('heroes ok A=xuanyu(twin legacy) B=baixiu(冰潮)');

  // 首次注册：密码太短被服务端拒绝（账号不会被创建）
  const shortPw = createClient('short');
  await shortPw.whenOpen();
  shortPw.send({ type: 'login', name: nameC, soul: 'xuanyu', password: '123' });
  const shortErr = await shortPw.wait((m) => m.type === 'error');
  if (shortErr.code !== 'BAD_INPUT') throw new Error(`短密码应返回 BAD_INPUT，实际 ${shortErr.code}`);
  console.log('short password rejected code=%s', shortErr.code);
  shortPw.close();

  // ---------- 3) 世界频道聊天 ----------
  b.send({ type: 'chat', text: '你好，斗罗世界' });
  const chatA = await a.wait((m) => m.type === 'chat' && m.entry.name === nameB);
  if (chatA.entry.text !== '你好，斗罗世界') throw new Error('聊天内容不对');
  console.log('chat ok');

  // ---------- 4) 逐格移动 → roster 广播（plain 全图可走；服务端拒绝跨格瞬移） ----------
  for (const point of [
    { x: 0.546875, y: 0.568182 },
    { x: 0.578125, y: 0.568182 },
    { x: 0.609375, y: 0.568182 },
  ]) a.send({ type: 'move', ...point });
  await b.wait(
    (m) => m.type === 'roster' && m.roster.some((e) => e.name === nameA && Math.abs(e.x - 0.609375) < 0.001 && Math.abs(e.y - 0.568182) < 0.001),
  );
  console.log('step move broadcast ok (0.609375, 0.568182)');

  // ---------- 5) A 委托拿魂力（twin：exp 52，魂币 +25） ----------
  a.send({ type: 'action', action: 'mission' });
  const mission = await a.wait((m) => m.type === 'state' && m.self.exp === 52);
  if (mission.self.crystals !== 145) throw new Error(`委托后魂币应为 145，实际 ${mission.self.crystals}`);
  console.log('mission ok exp=%d crystals=%d', mission.self.exp, mission.self.crystals);

  // ---------- 6) 双方传送星斗大森林（1 级起） ----------
  a.send({ type: 'teleport', region: 'forest' });
  const teleA = await a.wait((m) => m.type === 'state' && m.self.region === 'forest');
  if (teleA.self.crystals !== 95) throw new Error('A 传送扣费不对');
  b.send({ type: 'teleport', region: 'forest' });
  const teleB = await b.wait((m) => m.type === 'state' && m.self.region === 'forest');
  if (teleB.self.crystals !== welcomeB.self.crystals - 50) throw new Error('B 传送扣费不对');
  console.log('teleport ok A crystals=%d B crystals=%d', teleA.self.crystals, teleB.self.crystals);

  // 在大森林里逐格挪一步（持久化坐标用）
  for (const point of [
    { x: 0.546875, y: 0.568182 },
    { x: 0.546875, y: 0.613636 },
  ]) a.send({ type: 'move', ...point });
  await b.wait((m) => m.type === 'roster' && m.roster.some((e) => e.name === nameA && Math.abs(e.x - 0.546875) < 0.001 && Math.abs(e.y - 0.613636) < 0.001));

  // ---------- 7) A 普攻泰坦巨猿：双方收到 boss 广播，带伤害榜 ----------
  a.send({ type: 'action', action: 'boss' });
  const bossA1 = await a.wait((m) => m.type === 'boss' && m.boss.region === 'forest');
  const bossB1 = await b.wait((m) => m.type === 'boss' && m.boss.region === 'forest');
  if (bossA1.boss.name !== '泰坦巨猿') throw new Error('Boss 名称不对');
  if (bossB1.boss.hp !== bossA1.boss.hp) throw new Error('两个客户端的 Boss 血量不一致');
  if (!(bossA1.boss.hp < forestBefore.hp)) throw new Error('Boss 血量未下降');
  if (bossA1.boss.enraged) throw new Error('满血附近不应狂暴');
  if (!bossA1.boss.damageBoard.some((row) => row.name === nameA)) throw new Error('伤害榜缺少 A');
  const damageAfterFirst = bossA1.boss.damageBoard.find((row) => row.name === nameA).damage;
  console.log('boss hit ok hp=%d→%d board=%s', forestBefore.hp, bossA1.boss.hp, JSON.stringify(bossA1.boss.damageBoard));

  // ---------- 8) A 施放魂技「龙神咆哮」：扣 12 魂力、Boss 再掉血、双方收到广播 ----------
  a.send({ type: 'skill', skill: 'xuanyu_roar' });
  const skillState = await a.wait((m) => m.type === 'state' && m.self.exp === 40);
  if (!(skillState.self.cooldowns.xuanyu_roar > 0)) throw new Error('魂技未进入冷却');
  const bossA2 = await a.wait((m) => m.type === 'boss' && m.boss.region === 'forest');
  const bossB2 = await b.wait((m) => m.type === 'boss' && m.boss.region === 'forest');
  if (!(bossA2.boss.hp < bossA1.boss.hp)) throw new Error('魂技未对 Boss 造成伤害');
  if (bossB2.boss.hp !== bossA2.boss.hp) throw new Error('魂技后两端 Boss 血量不一致');
  const skillNotice = await a.wait((m) => m.type === 'notify' && m.text.includes('龙神咆哮'));
  const damageAfterSkill = bossA2.boss.damageBoard.find((row) => row.name === nameA)?.damage ?? 0;
  if (!(damageAfterSkill > damageAfterFirst)) throw new Error('魂技后 A 的伤害榜累计没有增加');
  console.log('skill ok exp=%d cooldown=%d hp=%d→%d notice=%s', skillState.self.exp, skillState.self.cooldowns.xuanyu_roar, bossA1.boss.hp, bossA2.boss.hp, skillNotice.text);

  // ---------- 9) 账号密码 / 令牌：错密码被拒 → 错令牌被拒 → 正确密码登录 → 带令牌重连 ----------
  a.close();
  await sleep(800);

  const wrongPw = createClient('wrong-pw');
  await wrongPw.whenOpen();
  wrongPw.send({ type: 'login', name: nameA, soul: 'twin', password: 'wrong-password-999' });
  const wrongPwErr = await wrongPw.wait((m) => m.type === 'error');
  if (wrongPwErr.code !== 'BAD_CREDENTIALS') throw new Error(`错误密码应返回 BAD_CREDENTIALS，实际 ${wrongPwErr.code}`);
  console.log('wrong password rejected code=%s', wrongPwErr.code);
  wrongPw.close();
  await sleep(200);

  const bad = createClient('bad');
  await bad.whenOpen();
  bad.send({ type: 'login', name: nameA, soul: 'twin', token: 'wrong-token' });
  const denied = await bad.wait((m) => m.type === 'error');
  if (denied.code !== 'BAD_TOKEN') throw new Error(`错误令牌应返回 BAD_TOKEN，实际 ${denied.code}`);
  console.log('bad token rejected code=%s', denied.code);
  bad.close();
  await sleep(200);

  // 正确密码登录（即使换了所选本命魂师，也应沿用存档里的 xuanyu）
  const pwd = createClient('pwd');
  await pwd.whenOpen();
  pwd.send({ type: 'login', name: nameA, soul: 'baixiu', password: passA });
  const welcomePwd = await pwd.wait((m) => m.type === 'welcome');
  if (welcomePwd.self.name !== nameA || welcomePwd.self.hero !== 'xuanyu') throw new Error('密码登录后的角色/本命魂师不对');
  if (welcomePwd.self.region !== 'forest' || welcomePwd.self.exp !== 40) throw new Error('密码登录未恢复存档');
  if (Math.abs(welcomePwd.self.x - 0.546875) > 0.001 || Math.abs(welcomePwd.self.y - 0.613636) > 0.001) throw new Error('密码登录后坐标未恢复');
  console.log('password login ok name=%s hero=%s region=%s exp=%d', welcomePwd.self.name, welcomePwd.self.hero, welcomePwd.self.region, welcomePwd.self.exp);
  pwd.close();
  await sleep(800);

  const a2 = createClient('A2');
  await a2.whenOpen();
  a2.send({ type: 'login', name: nameA, soul: 'twin', token: tokenA });
  const welcome2 = await a2.wait((m) => m.type === 'welcome');
  if (welcome2.self.name !== nameA || welcome2.self.hero !== 'xuanyu') throw new Error('重连角色信息不对');
  if (welcome2.self.region !== 'forest') throw new Error('重连后区域不对');
  if (Math.abs(welcome2.self.x - 0.546875) > 0.001 || Math.abs(welcome2.self.y - 0.613636) > 0.001) throw new Error('重连后坐标未恢复');
  if (welcome2.self.exp !== 40) throw new Error('重连后魂力未恢复');
  console.log('reconnect ok name=%s region=%s pos=(%s, %s) exp=%d', welcome2.self.name, welcome2.self.region,
    welcome2.self.x.toFixed(2), welcome2.self.y.toFixed(2), welcome2.self.exp);

  a2.close();
  b.close();
  process.exit(0);
} catch (error) {
  console.error('FAIL', error instanceof Error ? error.message : String(error));
  process.exit(1);
}
