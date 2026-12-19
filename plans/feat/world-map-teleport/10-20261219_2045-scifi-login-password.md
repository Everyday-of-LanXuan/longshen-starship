# 10 · 科幻风登录 UI 重做 + 账号密码登录（PBKDF2）

- 分支：`feat/world-map-teleport`
- 日期：2026-12-19
- 用户要求：重新做网页登录 UI，标题「斗罗世界」，科幻风，并加入账号密码登录。

## 一、登录 UI（科幻星舰终端）

- 页面 `<title>`、`og:title`、登录主标题统一为 **斗罗世界**（`斗罗世界 · 魂师终端`）；meta description 同步。
- `public/index.html` 登录区重写为自包含的科幻终端（无内联样式/脚本，符合 CSP）：
  - `canvas#starfield` 星海（`src/client/starfield.ts`：缓慢漂移的星点 + 淡星云，随窗口/DPR 自适应；`prefers-reduced-motion` 时仅画静态星空并停 rAF；页面隐藏暂停）；
  - `.login-grid` 透视网格地面 + `.login-scan` 扫描线 + `.login-shell` HUD 边框与角标；
  - 左栏：`emblem` 三层旋转轨道 + 金色「魂」核、`STARSHIP ONLINE // 星舰已接入`、`<h1>斗罗世界</h1>`（大号加宽字距 + 青金辉光）、副标题、三条玩法要点（十区星图 / 七怪本命 / 世界 Boss）、DEEP SPACE LINK；
  - 右栏 `.login-panel`：`/ ACCESS 01 魂师登录 AUTH`、**账号**输入（`#account`，1–10 位）、**密码**输入（`#password`，6–32 位，`type=password` + 显示/隐藏按钮 `#eyebtn`，`aria-pressed` 同步）、本命魂师 7 卡片、登录按钮「登 录 星 舰」、提示与说明；
  - 顶栏 HUD：`DOULUO WORLD // 魂师终端 · SYS-ID 01 · LINK STABLE`；底栏 `ENCRYPTION · PBKDF2-SHA256` + 状态条 + 版本。
- `public/styles.css`：登录段整体替换（青蓝 `#6ff3ff` + 金 `#f5d27a` 配色、`Bahnschrift` 科技字体栈、发光边角、扫描线、轨道旋转、按钮切角、状态条流动）；`@media (max-width:860px)` 收成单栏；`prefers-reduced-motion` 停用轨道/扫描/状态条动画。
- 7 张本命魂师卡片沿用 `HERO_KEYS / HERO_META`；`#account` 预填自动登录的账号；`#password` 成功后清空、切回 password；密码显示按钮切换 type / `aria-pressed` / `aria-label`。

## 二、账号密码登录

- 契约：`AUTH_RULES = { accountMax: 10, passwordMin: 6, passwordMax: 32 }`（前后端共用；`LIMITS` 从它派生）；`PlayerRecord.passwordSalt?` / `passwordHash?`；`login` 消息新增 `password?`；错误码新增 `BAD_CREDENTIALS`。
- `src/server/auth.ts`：PBKDF2-SHA256 · 100,000 次迭代 · 16 字节随机盐（Web Crypto）；输出 hex 盐/哈希；`verifyPassword` 常数时间比较，格式异常/失败一律 false。**不存、不记录明文密码**；`StoredSession` 仍只有 `{name, soul, token}`。
- `ship.login()` 分支：
  - 新账号（无记录）：必须带 `password` 且 6–32 位 → `hashPassword()` 入库并自动注册；否则 `BAD_INPUT`。
  - 已有账号（有哈希）：带密码 → 验证，错则 `BAD_CREDENTIALS`；不带密码但 token 匹配 → 自动登录；不带密码且无有效 token → 提示用账号密码登录。
  - 旧式令牌存档（无哈希）：仍只认原 token 自动登录（`BAD_TOKEN`），不能仅凭账号名/密码接管；保持旧设备自动登录与安全语义。
  - 成功沿用/补发 token 返回 welcome；已有账号登录时忽略本次选择的 soul（以存档的本命魂师为准）。
- 客户端 `main.ts`：登录校验（账号非空、密码 ≥ `AUTH_RULES.passwordMin`），Enter 提交；`connect()` 首次登录带 password，自动重连/刷新只带 token；`welcome` 清空密码框、`session` 丢弃 password；`BAD_CREDENTIALS / BAD_TOKEN / NAME_TAKEN` 统一停重连、清凭据、回登录页并提示；`BAD_INPUT` 登录期也恢复按钮并显示 tip。
- 帮助弹窗「怎么玩 / 断线与恢复」文案同步账号密码说明。
- 兼容：之前无密码的旧存档继续用原设备 token 自动登录；旧 localStorage 会话直接恢复；新用户全部走账号密码。

## 三、测试与验证

- 新增 `test/auth.test.ts`（2 项）：随机盐/派生格式/可验证/不存明文/同密码不同哈希；坏格式安全返回 false。`package.json` 的 `test` 加入该文件；`test/e2e.mjs` 覆盖：
  - 每轮用独立星舰 `ws?ship=e2e<tag>`（fresh DO）跑，避免上一轮 Boss 伤害榜/血量残留影响断言（同时验证多星舰路由）。
  - A/B 新账号带密码注册；短密码 `123` → `BAD_INPUT`；
  - A 关连接后：错密码 → `BAD_CREDENTIALS`；错 token → `BAD_TOKEN`；正确密码登录（还故意换选 `baixiu`）→ 恢复 `xuanyu` 存档、forest / (0.56,0.72) / exp 40；带 token 重连仍成功。
- 无头 Edge 实测（1600×900）：
  - title/h1 = 斗罗世界；科幻元素（shell/emblem/hud/canvas 1574×807/grid）齐全；7 张魂师卡；
  - 空账号 tip、短密码 tip、密码显示切换 aria 正常；
  - 首次登录（白秀秀）：成功后 help 弹出、密码框已清空、localStorage 只有 name/soul/token（无 password）；
  - 刷新：token 自动登录成功（account 预填、password 空）；
  - 清 localStorage 模拟新设备：错误密码 → tip「账号或密码不正确。」+ toast、按钮恢复、密码清空；正确密码（故意选蓝轩宇）→ 恢复白秀秀存档、冰潮被动、头像 baixiu；console errors 0。
- 回归：`pnpm typecheck` 三套 0、`oxlint` 0、`pnpm test` → **34 pass**（game 28 + walk 4 + auth 2）、build:client 468.8kb。

## 部署

- 提交 `bc3ec94` 后 `wrangler deploy --temporary` 成功（临时预览号；Version ID `884e291b-35a5-4c21-b288-7c89e47a3cdc`）：
  `https://longshen-starship.lemon-milkshake-61d.workers.dev`
- 本机无法直连 `*.workers.dev`，线上页面未在本机回归；上传 / 部署 API 返回成功。
