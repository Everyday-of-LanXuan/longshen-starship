# 龙神星舰 · 斗罗世界

《终极斗罗》同人联机养成网页 Demo（非官方）。

Cloudflare Workers + Durable Objects + TypeScript：每艘星舰一个 Durable Object，
状态存在 SQLite-backed storage 中；十块区域地形与万象传送阵的数据全部来自
`src/server/game-data.ts`（唯一数值来源）。

## 运行

```bash
corepack enable
pnpm install
pnpm build:client      # esbuild 打包前端 → public/js/client/main.js
pnpm dev               # wrangler dev，默认 http://127.0.0.1:8787
```

打开 `/`，输入魂师名讳与武魂后进入斗罗世界。

## 检查

```bash
pnpm typecheck   # Worker / 前端 / 测试 三套 tsconfig
pnpm lint        # oxlint：any / 非空断言 / console / 前端跨界 import
pnpm test        # 数值对账与结算回放单测
pnpm check       # 上面三条串联
```

端到端：`pnpm dev` 后运行 `node test/e2e.mjs http://127.0.0.1:8787`。

## 文档

- 用户向：[README.md](README.md)（本文件）
- 开发向：[docs/development.md](docs/development.md)
- AI 约定：[CLAUDE.md](CLAUDE.md)

## 说明

非商业同人作品，原著《斗罗大陆IV 终极斗罗》版权归唐家三少及权利方。
