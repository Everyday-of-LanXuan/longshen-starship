/**
 * 端到端冒烟：真实网络等待只用于验证跨进程行为，不作为单测手段。
 */
const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const url = base.replace(/^http/, 'ws') + '/ws?ship=01';

const socket = new WebSocket(url);
const timer = setTimeout(() => fail('超时: 未收到 welcome'), 8000);

function fail(message) {
  clearTimeout(timer);
  console.error('FAIL', message);
  process.exit(1);
}

socket.addEventListener('open', () => {
  socket.send(JSON.stringify({ type: 'login', name: '端到端测试', soul: 'twin' }));
});

let loggedIn = false;

socket.addEventListener('message', (event) => {
  const message = JSON.parse(String(event.data));
  if (message.type === 'welcome') {
    console.log('welcome regions=%d cost=%d', message.regions.length, message.teleport.cost);
    loggedIn = true;
    socket.send(JSON.stringify({ type: 'teleport', region: 'shrek' }));
    return;
  }
  if (message.type === 'state' && loggedIn && message.self.region === 'shrek') {
    console.log('teleport ok crystals=%d', message.self.crystals);
    clearTimeout(timer);
    socket.close();
    process.exit(0);
  }
  if (message.type === 'error') fail(`${message.code}: ${message.text}`);
});
