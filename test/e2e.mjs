/**
 * 端到端冒烟：真实网络等待只用于验证跨进程行为，不作为单测手段。
 * 覆盖：登录（令牌 / 武魂被动 / 十区 Boss）→ 传送（等级门槛通过）→ 错误令牌被拒 → 带令牌重连。
 */
const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const url = base.replace(/^http/, 'ws') + '/ws?ship=01';
const name = '端到端' + Date.now().toString(36).slice(-4).toUpperCase();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function openSocket() {
  const socket = new WebSocket(url);
  return new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve(socket));
    socket.addEventListener('error', () => reject(new Error('连接失败')));
  });
}

function nextMessage(socket, predicate, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('超时: 未收到期望消息'));
    }, timeoutMs);
    const onMessage = (event) => {
      const message = JSON.parse(String(event.data));
      if (predicate(message)) {
        cleanup();
        resolve(message);
      }
    };
    const onClose = () => {
      cleanup();
      reject(new Error('连接提前关闭'));
    };
    function cleanup() {
      clearTimeout(timer);
      socket.removeEventListener('message', onMessage);
      socket.removeEventListener('close', onClose);
    }
    socket.addEventListener('message', onMessage);
    socket.addEventListener('close', onClose);
  });
}

try {
  // 1) 首次登录：拿令牌、武魂被动、十区 Boss
  const s1 = await openSocket();
  s1.send(JSON.stringify({ type: 'login', name, soul: 'twin' }));
  const welcome = await nextMessage(s1, (m) => m.type === 'welcome');
  if (typeof welcome.token !== 'string' || welcome.token.length === 0) throw new Error('welcome 缺少 token');
  if (!welcome.soulPassive || !welcome.soulPassive.label) throw new Error('welcome 缺少 soulPassive');
  if (!Array.isArray(welcome.bosses) || welcome.bosses.length !== 10) throw new Error('welcome.bosses 应为 10 项');
  const token = welcome.token;
  console.log('welcome regions=%d bosses=%d token=ok', welcome.regions.length, welcome.bosses.length);

  // 2) 传送：1 级可去星斗大森林（minLevel 1）
  s1.send(JSON.stringify({ type: 'teleport', region: 'forest' }));
  const state = await nextMessage(s1, (m) => m.type === 'state' && m.self.region === 'forest');
  console.log('teleport ok region=%s crystals=%d', state.self.region, state.self.crystals);
  s1.close();
  await sleep(800);

  // 3) 错误令牌被拒
  const s2 = await openSocket();
  s2.send(JSON.stringify({ type: 'login', name, soul: 'twin', token: 'wrong-token' }));
  const denied = await nextMessage(s2, (m) => m.type === 'error');
  if (denied.code !== 'BAD_TOKEN') throw new Error(`错误令牌应返回 BAD_TOKEN，实际 ${denied.code}`);
  console.log('bad token rejected code=%s', denied.code);
  s2.close();
  await sleep(300);

  // 4) 带正确令牌重连：恢复同一角色与所在区域
  const s3 = await openSocket();
  s3.send(JSON.stringify({ type: 'login', name, soul: 'twin', token }));
  const welcome2 = await nextMessage(s3, (m) => m.type === 'welcome');
  if (welcome2.self.name !== name || welcome2.self.region !== 'forest') throw new Error('重连未恢复原角色');
  console.log('reconnect ok name=%s region=%s', welcome2.self.name, welcome2.self.region);
  s3.close();
  process.exit(0);
} catch (error) {
  console.error('FAIL', error instanceof Error ? error.message : String(error));
  process.exit(1);
}
