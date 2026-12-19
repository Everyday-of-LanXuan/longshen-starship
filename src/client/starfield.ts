/**
 * 登录页星海背景：canvas 缓慢漂移的星点 + 少量高亮星（纯展示，不参与玩法）。
 * 尊重 prefers-reduced-motion：只画静态星空，不启动 rAF 循环。
 */
type Star = { x: number; y: number; z: number; r: number; a: number; tw: number; hue: string };

const PALETTE = ['#dff8ff', '#9fe9ff', '#f5d27a', '#b6c8ff', '#ffffff'];

export function startStarfield(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let width = 1;
  let height = 1;
  let stars: Star[] = [];
  let raf = 0;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function seed(): void {
    const count = Math.round(Math.min(180, Math.max(40, (width * height) / 9000)));
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      z: Math.random(),
      r: 0.4 + Math.random() * 1.5,
      a: 0.25 + Math.random() * 0.6,
      tw: Math.random() * Math.PI * 2,
      hue: PALETTE[Math.floor(Math.random() * PALETTE.length)] ?? '#dff8ff',
    }));
  }

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }

  function draw(time: number): void {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    // 淡星云
    const glow = ctx.createRadialGradient(width * 0.72, height * 0.25, 0, width * 0.72, height * 0.25, Math.max(width, height) * 0.55);
    glow.addColorStop(0, 'rgba(66, 170, 210, 0.10)');
    glow.addColorStop(0.5, 'rgba(50, 80, 160, 0.05)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    for (const star of stars) {
      let x = star.x;
      let y = star.y;
      if (reduce) {
        ctx.globalAlpha = star.a;
      } else {
        x = (star.x + time * 0.004 * (0.3 + star.z)) % width;
        y = star.y + Math.sin(time * 0.0004 + star.tw) * 0.6;
        ctx.globalAlpha = star.a * (0.7 + 0.3 * Math.sin(time * 0.0015 + star.tw));
      }
      ctx.fillStyle = star.hue;
      ctx.beginPath();
      ctx.arc(x, y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function loop(time: number): void {
    draw(time);
    raf = window.requestAnimationFrame(loop);
  }

  resize();
  window.addEventListener('resize', () => {
    resize();
    if (reduce) draw(0);
  });
  if (reduce) {
    draw(0);
  } else {
    raf = window.requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => {
      window.cancelAnimationFrame(raf);
      if (!document.hidden) raf = window.requestAnimationFrame(loop);
    });
  }
}
