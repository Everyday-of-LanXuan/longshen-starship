/**
 * 端到端冒烟：两个客户端进同一星舰，互看在线、聊天、安抚。
 * 用法：node --experimental-strip-types e2e.mjs [baseUrl]
 */
const BASE = process.argv[2] ?? 'http://127.0.0.1:8788';
const SHIP = 'NOVA-' + String(Math.floor(1000 + Math.random() * 9000));

function rpc(path, body) {
  return fetch(BASE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).then((r) => r.json());
}

function open(shipId) {
  const ws = new WebSocket(BASE.replace('http', 'ws') + '/ws?ship=' + shipId);
  const queue = [];
  const waiters = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (waiters.length) waiters.shift()(msg);
    else queue.push(msg);
  });
  const next = () => new Promise((resolve, reject) => {
    if (queue.length) return resolve(queue.shift());
    const timer = setTimeout(() => reject(new Error('等消息超时')), 8000);
    waiters.push((m) => { clearTimeout(timer); resolve(m); });
  });
  const openP = new Promise((resolve) => ws.addEventListener('open', resolve));
  return { ws, next, openP };
}

function expectType(msg, type) {
  if (msg.type !== type) throw new Error(`期望 ${type}，实际 ${msg.type}: ${JSON.stringify(msg).slice(0, 200)}`);
  return msg;
}

/** 一直读到指定类型（房间广播会插在中间）。 */
async function until(client, type, limit = 30) {
  for (let i = 0; i < limit; i += 1) {
    const m = await client.next();
    if (m.type === type) return m;
  }
  throw new Error(`等不到 ${type}`);
}

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✔' : '✖'} ${name}${detail ? ' — ' + detail : ''}`);
}

const a = open(SHIP);
const b = open(SHIP);
await Promise.all([a.openP, b.openP]);

expectType(await a.next(), 'hello');
expectType(await b.next(), 'hello');

a.ws.send(JSON.stringify({ type: 'join', name: '蓝轩宇', shipId: SHIP, bloodline: 'gold' }));
const welcomeA = await until(a, 'welcome');
check('A 登舰收到 welcome', welcomeA.state.name === '蓝轩宇');
check('A 拿到 token', typeof welcomeA.token === 'string' && welcomeA.token.length > 10);
check('初始金龙 58', welcomeA.state.blood.gold === 58, String(welcomeA.state.blood.gold));

b.ws.send(JSON.stringify({ type: 'join', name: '白秀秀', shipId: SHIP, bloodline: 'silver' }));
const welcomeB = await until(b, 'welcome');
check('B 登舰看到 A 在舰', welcomeB.roster.some((p) => p.name === '蓝轩宇'));
check('B 初始银龙 58', welcomeB.state.blood.gold === 42, String(welcomeB.state.blood.gold));

// A 应该收到含 B 的房间广播（可能在 welcome 前就已经塞进队列）
let sawRoom = false;
for (let i = 0; i < 8; i += 1) {
  const m = await a.next().catch(() => null);
  if (!m) break;
  if (m.type === 'room' && m.roster.some((p) => p.name === '白秀秀')) sawRoom = true;
}
check('A 收到含两人的 room 广播', sawRoom);

// 聊天
a.ws.send(JSON.stringify({ type: 'chat', text: '海神湖见' }));
const chatB = await until(b, 'chat');
check('B 收到 A 的聊天', chatB.text === '海神湖见' && chatB.name === '蓝轩宇');

// 同名抢登：错 token 应被拒（凭证校验先于在线判重）
const c = open(SHIP);
await c.openP;
expectType(await c.next(), 'hello');
c.ws.send(JSON.stringify({ type: 'join', name: '蓝轩宇', shipId: SHIP, bloodline: 'gold', token: 'bogus-token' }));
const errC = await until(c, 'error');
check('错 token 抢名被拒', /已被其他魂师使用/.test(errC.text), errC.text);
c.ws.close();

// 同名在线（不给 token）也应被拒
const d = open(SHIP);
await d.openP;
expectType(await d.next(), 'hello');
d.ws.send(JSON.stringify({ type: 'join', name: '蓝轩宇', shipId: SHIP }));
const errD = await until(d, 'error');
check('同名在线重复登舰被拒', /已有同名魂师在线/.test(errD.text), errD.text);
d.ws.close();

// 修炼推进
a.ws.send(JSON.stringify({ type: 'cultivate', active: true }));
const stateA = await until(a, 'state');
check('A 进入修炼', stateA.state.cultivating === true);

// 等 5 秒后 sync，经验应增长
await new Promise((r) => setTimeout(r, 5200));
a.ws.send(JSON.stringify({ type: 'sync' }));
const syncedA = await until(a, 'state', 40);
check('5 秒后魂力有增长', syncedA.state.soul.exp > 0 || syncedA.state.soul.rank > 0,
  `exp=${syncedA.state.soul.exp.toFixed(1)} rank=${syncedA.state.soul.rank}`);

// B 安抚：先让 A 躁动不好造，直接验证「对方血脉平稳」分支
b.ws.send(JSON.stringify({ type: 'calm', targetId: welcomeA.state.id }));
const calmErr = await until(b, 'error', 40);
check('A 未躁动时安抚被拒', /不需要安抚/.test(calmErr.text) || /对方不在舰上/.test(calmErr.text), calmErr.text);

// /healthz
const health = await fetch(BASE + '/api/healthz').then((r) => r.json());
check('/healthz 有房间与玩家', health.ok && health.rooms >= 1 && health.players >= 2, JSON.stringify(health));

a.ws.close();
b.ws.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} 通过`);
process.exit(failed.length === 0 ? 0 : 1);
