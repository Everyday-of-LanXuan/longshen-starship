# 05 · 歇脚冷却 / 冷却倒数 · 令牌与自动重连 · 武魂被动与区域等级门槛

- 分支：`feat/world-map-teleport`
- 日期：2026-12-19

## 背景

上一轮 review 列出的第一批高性价比问题，一并处理：
① 歇脚 0 冷却可无限刷魂币 + 行动按钮无冷却反馈；
② 登录无身份凭证（同名可抢档）、断线不自动重连、刷新要重新输名字；
③ 武魂只是存档字段、区域等级无门槛。

## ① 歇脚冷却 + 冷却倒数显示

- `src/server/game-data.ts`：`ACTIONS.rest.cooldownMs` 0 → **30_000**（每次歇脚 5 魂币，30 秒一次；其余数值未动）。
- `src/client/main.ts`：`cooldownDeadline` 由 `self.cooldowns`（剩余毫秒）换算成本地到期时间；每 500ms 的 `updateActionButtons()` 把冷却中的行动按钮置灰并显示 `· Ns`；到点恢复。`renderActions()` 重建按钮时同步维护 `actionButtons` 映射。
- `public/styles.css`：`.acts button:disabled` 置灰样式；断线时 `send()` 会 toast「连接已断开，正在重连，请稍候…」。

## ② 登录令牌 + 自动重连

- `src/contract.ts`：`PlayerRecord.token?`；`login` 增加可选 `token`；`welcome` 增加 `token` 与 `soulPassive`；错误码新增 `BAD_TOKEN`；新增 `StoredSessionSchema`（localStorage 用）。
- `src/server/ship.ts`：`login` 校验——已有 token 的存档必须带相同 token（否则 `BAD_TOKEN`，不泄露/不接管）；首次登录（含旧档）用 `crypto.randomUUID()` 生成并写回存档；welcome 下发 token。
- `src/client/main.ts`：
  - 登录成功后把 `{ name, soul, token }` 存 `localStorage['longshen.session.v1']`（读取先 `StoredSessionSchema.safeParse`）；
  - 打开页面自动登录；socket `close` 后弹「正在重连」并按 600ms→5s 退避自动重连（带 token）；`welcome` 后重置退避；
  - 收到 `BAD_TOKEN` / `NAME_TAKEN`：停重连、清凭据、回登录界面并提示；`NAME_TAKEN` 仍用于同名在线。
- `test/e2e.mjs` 重写：登录拿 token/soulPassive/bosses → 传送 forest → 错 token 返回 `BAD_TOKEN` → 正确 token 重连恢复同名同区域。

## ③ 武魂被动 + 区域等级门槛

- `src/server/game-data.ts`：
  - `SOUL_PASSIVES`：gold「金纹 · 生生不息」修炼魂力 ×1.10；silver「银纹 · 聚财」魂币 ×1.20；twin「双生 · 共鸣」行动/Boss 魂力 ×1.08（`cultivateExpMul` / `crystalMul` / `actionExpMul`）。
  - `REGIONS[].minLevel`：plain 1、forest 1、shrek 3、battle 4、swamp 5、ice 6、volcano 7、sea 8、sky 10、abyss 12；`lv` 文案改为「N 级起」，区域标签显示 `sub · lv`，传送阵热区 title 带 lv。
- `src/server/game.ts`：
  - `settle()` 修炼每步 × `cultivateExpMul`；
  - `doAction()` 行动魂力/魂币 × `actionExpMul` / `crystalMul`（`Math.round`）；
  - `hitBoss()` 奖励同样吃 `actionExpMul` / `crystalMul`；死亡/击退提示使用实际发放值；
  - `teleport()` 先校验 `minLevel`→`NEED_LEVEL`（不扣费、不移动）。
- `src/contract.ts` / `view.ts`：`RegionView.minLevel`；`SoulPassiveSchema` 与 `soulPassiveView()`（只下发 label/desc，倍率不进前端）。
- `public/index.html` + `styles.css`：登录页武魂按钮 `data-hint` 定性提示 + `#soulhint`；顶栏 `#soulpassive`（title 显示完整 desc）。
- 测试：新增「歇脚有冷却」「区域等级门槛」「武魂被动」；原传送/斗兽场断言按新规则更新（20 项全过）。

## 验证

```
pnpm typecheck → 三套 0；pnpm lint → 0；pnpm test → 20 pass / 0 fail；build:client → 457.0kb
e2e: welcome regions=10 bosses=10 token=ok → teleport ok region=forest → bad token rejected code=BAD_TOKEN → reconnect ok
无头浏览器：
  - 登录页切换武魂：提示文案随选中变化；登录后 #soulpassive = 「双生 · 共鸣」、title 为被动 desc
  - 点「接取委托」：按钮变「接取委托 · 45s」并 disabled；2 秒后变「· 43s」
  - 1 级经传送阵去史莱克城：toast「「史莱克城」需达到 3 级才能进入（当前 1 级）。」，区域不变
  - 刷新页面：localStorage 会话自动登录成功（loginHidden=true，hname 正确）
  - 断网 2 秒再恢复：自动重连；点「城内歇脚」→ toast「在城中歇脚：魂币 +5。」，魂币 145→150
```
