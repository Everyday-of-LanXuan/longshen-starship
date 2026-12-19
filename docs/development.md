# 开发说明

> 配图：[`docs/architecture.html`](architecture.html)（部署架构、登录/重连、操作处理链路、Boss 与寻路、CI/部署流程图；浏览器直接打开，可导出 PNG / PDF）。

## 架构

Cloudflare Workers + Durable Objects（SQLite-backed storage）。每艘星舰一个 `Ship` Durable Object，
WebSocket 连接、玩家状态与聊天记录都在 DO 内。Worker 只做分流（`wrangler.jsonc` 的
`assets.run_worker_first: ["/ws", "/api/*"]`）：

| 路径 | 处理者 | 说明 |
|---|---|---|
| `GET /`、静态资源 | `env.ASSETS` | `public/index.html`、`styles.css`、`/js/client/main.js`、`/map/*`、`/art/*` |
| `/ws?ship=XXX` | Worker → Ship DO | `sanitizeShipId` 校验（缺失/非法 400，非 Upgrade 426）；前端默认 `ship=01`，可用页面 `?ship=` 指定 |
| `GET /api/state?ship=&name=&token=` | Worker → Ship DO | 调试查询，经串行队列并校验 token，返回 `{ ok, state }` |
| `GET /api/healthz` | Worker → Registry DO | `{ ok, rooms, players }` 全局计数 |
| 其他 `/api/*` | Worker → Ship DO | 需合法 `ship` 参数 |

### 交互与结算流程

1. 前端 `connect()` 连 `/ws`，`open` 后发 `{ type: 'login', name, soul, token?, password? }`；入站消息先过 `src/client/guards.ts` 的 `parseServerMessage()`。
2. Ship DO 在 Hibernation API 回调（`webSocketMessage` / `webSocketClose` / `webSocketError`）中把消息放进 `enqueue()` 串行队列。
3. 每个 handler：`loadRecord()` →（已有记录）`settle(record, now, rng)` → 纯函数 `game.ts` → `saveRecord()` → 回发 `state` + `broadcastRoster()` / Boss 广播。
4. 帧上限 8192 字节（超限丢弃）；未登录连接登录失败按 attachment 计数，每分钟超过 10 次返回 `RATE_LIMITED`。
5. 坏档（`PlayerRecordSchema` 解析失败）抛 `CorruptRecordError`：拒绝登录/操作，不覆盖旧数据；其他坏档在 `pruneRecords` 时归档到 `corrupt:` 前缀。
6. 登录时 `pruneRecords(now, name)` 清理超过 30 天未登录的存档，并按 `LIMITS.storedPlayers(200)` 淘汰最久未登录者；登录成功通知 Registry `/join`，最后一条连接断开时 `/leave`。
7. 断线不再强制停止挂机；同一账号多连接时按剩余连接判断是否离线。

### 状态宿主要点

- 用 `ctx.acceptWebSocket()` / `ctx.getWebSockets()`（休眠 API），不要用 `server.accept()` + 实例 Map；DO 休眠唤醒后实例字段会重置。
- 身份存 WebSocket attachment：`{ name, lastChatAt }`（`ConnectionSchema` 校验，`strictObject` 语义由 schema 定义）。
- 未变化的玩家不写 storage；`lastSeenAt` 只在本人登舰/操作/断开更新。

| 层 | 文件 | 职责 |
|---|---|---|
| 契约 | `src/contract.ts` | 唯一 zod 结构：持久化记录、视图、协议 |
| 数值 | `src/server/game-data.ts` | 等级、区域、传送、委托、Boss、边界常量 |
| 纯逻辑 | `src/server/game.ts` | 结算回放、升级、行动、传送、Boss；注入 now/rng |
| 视图 | `src/server/view.ts` | `SelfState` / `RosterEntry` / `BossState` |
| 日志 | `src/server/log.ts` | LogTape 配置与 `appLogger()` |
| 状态宿主 | `src/server/ship.ts` | storage、串行队列、广播、handler |
| 入口 | `src/server/worker.ts` | 路由与日志初始化（`/ws`、`/api/*`、Assets） |
| 全局计数 | `src/server/registry.ts` | `Registry` DO：供 `/api/healthz` 统计在线房间与人 |
| 前端 | `src/client/main.ts` + `guards.ts` | 渲染、交互、入站守卫 |

## 协议

上行（客户端 → 服务端，`ClientMessageSchema` 严格对象）：

- `{ type: 'login', name, soul, token?, password? }`（`soul` = 本命魂师/武魂 key：七怪键或旧档 gold/silver/twin；`password`：新账号首次登录时设置（6–32 位），已有账号凭它登录；`token`：自动重连用的登录令牌）
- `{ type: 'move', x, y }`
- `{ type: 'chat', text }`
- `{ type: 'action', action }`（cultivate / mission / hunt / explore / rest / boss / arena / shop）
- `{ type: 'teleport', region }`
- `{ type: 'skill', skill }`（`SkillId`；只有当前区域 Boss 战可用）

下行：`welcome`（带 `token`、`soulPassive`、`skills`、`moveBounds`、`bosses`、`regions`、`self` 等）、`state`、`roster`、`chat`、`notify`、`boss`、`error`。
前端统一经 `parseServerMessage()` 校验，失败丢弃。

错误码：`BAD_TOKEN`（旧式存档令牌不匹配 / 登录令牌失效）、`BAD_CREDENTIALS`（账号或密码不正确）、`BAD_INPUT`（账号为空 / 新账号密码长度不合规）、`SKILL_LOCKED`（魂技未解锁/非本命魂师魂技）、`NO_SOUL_POWER`（魂力不足）等。

## 结算模型

- 没有定时器、没有 alarm：`settle()` 在每次交互时把 `lastSettleAt` 按整 2 秒推进到 `now`。
- 升级时 `exp = 0`（丢弃溢出），所以必须按 2 秒步回放，不能一次按大 dt 结算。
- Boss 重生同样惰性：`settleBoss()` 在交互时判断 `respawnAt`。

## 登录令牌与自动重连

- **账号密码**：`PlayerRecord.passwordSalt?` / `passwordHash?`（`src/server/auth.ts`，PBKDF2-SHA256 · 10 万次迭代 · 16 字节随机盐；只存派生哈希与盐，不存/不记录明文）。`AUTH_RULES`（contract：`accountMax=10 / passwordMin=6 / passwordMax=32`）前后端共用，`LIMITS` 从它派生。
  - 新账号：首次 `login` 带 `password` → 校验长度 → `hashPassword()` 写入记录并注册；不带密码 → `BAD_INPUT`（首次登录请设置密码）。
  - 已有账号（有哈希）：带了 `password` → `verifyPassword()`（常数时间比较），错误 → `BAD_CREDENTIALS`；没带密码但带对 `token` → 允许（自动登录）；没带密码且无有效 token → 提示用账号密码登录。
  - 旧式令牌存档（无哈希）：仍只接受原 `token` 自动登录，凭账号名/密码无法接管 → `BAD_TOKEN`（旧档请原设备自动登录）。
  - 密码登录成功后沿用/补发 `token` 返给客户端；`localStorage` 仍只存 `{name, soul, token}`，**不存密码**。
- `PlayerRecord.token`（可选）：首次登录（含旧档首次登录）由 `ship.ts` 用 `crypto.randomUUID()` 补发；`welcome` 顶层返回 `token`。
- 同名再登录：存档已有 token 时必须带相同 token，否则 `error` 返回 `BAD_TOKEN`（防止离线同名抢档）；同名的在线会话仍返回 `NAME_TAKEN`。
- 前端把 `{ name, soul, token }` 存入 `localStorage['longshen.session.v1']`（读取经 `StoredSessionSchema.safeParse`）；刷新页面自动登录；socket 断开后按 600ms → 5s 退避自动重连并重发 token；登录被拒时停止重连、清掉本地凭据并回到登录界面。
- 冷却显示：`self.cooldowns` 是剩余毫秒，前端换算成本地到期时间；每 500ms 刷新行动按钮（冷却中置灰并显示剩余秒数）。前端计时器属于展示层，不参与状态推进。

## 武魂被动与等级门槛

- 武魂被动 `SOUL_PASSIVES`（`src/server/game-data.ts`）：
  - gold「金纹 · 生生不息」：静心修炼魂力 +10%（`cultivateExpMul`，作用在 `settle()` 的每 2 秒步）；
  - silver「银纹 · 聚财」：所有魂币奖励 +20%（`crystalMul`，作用在 `doAction()` / `hitBoss()`）；
  - twin「双生 · 共鸣」：行动与 Boss 魂力 +8%（`actionExpMul`，`doAction()` / `hitBoss()`）。
  收益四舍五入；展示文案经 `welcome.soulPassive` 下发（`view.ts` 的 `soulPassiveView`，不含倍率），登录页提示为定性文案。
- 区域门槛：`REGIONS[].minLevel`（`RegionView.minLevel`，1–12）。`teleport()` 先校验等级，不足返回 `NEED_LEVEL` 且不扣费；`lv` 文案同步改为「N 级起」并显示在区域标签里，传送阵热区 `title` 带 `lv`。
- 休息冷却：`ACTIONS.rest.cooldownMs` 由 0 改为 `30_000`（修掉无限刷魂币的漏洞）；由 `doAction` 的冷却校验与单测守住。

## 七怪本命魂师、魂技、多人 Boss 与寻路（P4）

### 本命魂师（登录选七怪）

- `SoulSchema` 从 3 个旧武魂键扩展为 10 个：`gold` / `silver` / `twin`（旧档）+ 七怪 `xuanyu` / `baixiu` / `lanmeng` / `qianlei` / `liufeng` / `yuanen` / `tangyu`；`PlayerRecord.soul` 直接存本命魂师 key（旧档无需迁移）。
- `heroOf(soul)`（game-data）→ `HeroKey`：七怪键即自身，旧档三键归 `xuanyu`。`SelfState.hero`、`RosterEntry.hero` 下发；客户端 `src/client/heroes.ts` 的 `heroSheet/heroPortrait` 决定 `/art/xuanyu-walk.png` 或 `/art/seven/<hero>-walk.png` 与头像。
- `SOUL_PASSIVES` 新增 7 条（数值只在 game-data）：
  - 蓝轩宇·龙神血脉：修炼/行动魂力 ×1.06；
  - 白秀秀·冰潮：Boss 伤害 ×1.12（`bossDamageMul`）；
  - 蓝梦琴·冰雪：行动/Boss 出手冷却 ×0.88（`cooldownMul`）；
  - 钱磊·召唤金钱：魂币 ×1.18；
  - 刘锋·疾风：行动/Boss 魂力 ×1.12；
  - 原恩辉辉·精灵亲和：修炼 ×1.14；
  - 唐雨格·五行轮转：行动/Boss 魂力 ×1.08 + 魂币 ×1.08。
- 登录页由 `HERO_KEYS` / `HERO_META` 生成 7 张卡片（`#heroes`，`aria-pressed` 随选中同步）；旧会话自动登录时自动选中蓝轩宇。`soulhint` 为定性提示，精确说明仍由 `welcome.soulPassive` 下发。登录界面（2026-12-19 重做）：科幻风星舰终端、`<title>` 与主标题为「斗罗世界」、账号 + 密码（含显示切换）、首次登录自动注册；详见计划 10。

### 魂技

- `SKILLS`（game-data）：`Record<HeroKey, readonly SkillSpec[]>`，每位 2 个（1 级 / 10 级解锁，共 14 个 `SkillId`）；`SkillSpec` = `cost`（消耗 exp）+ `cooldownMs` + `damageBase/damagePerLevel/damageSpread`；`SKILL_BY_ID` 反查。
- welcome 下发 `skills: SkillView[]`（不含伤害数值）；上行 `{type:'skill', skill}` → `ship.onSkill` → `bossStrike`（与普攻统一流程）。
- 纯逻辑 `useSkill(record, skillId, boss, now, rng)`（game.ts）：校验归属 → 解锁等级 → 冷却 → Boss 是否降临时 → 魂力 ≥ cost；扣 exp、写 `cooldowns[skillId]`、`stats.bossHits+1`，伤害走 `strikeBoss`（含 `bossDamageMul`、狂暴倍率）；击杀照常发奖励 + 最后一击奖励。
- 前端 `#skillsect`：`renderSkills/updateSkillButtons` 显示 未解锁 `N 级解锁` / 魂力不足 `需 N 魂力` / 冷却 `Ns` / 可用 `N 魂力`；500ms ticker 同时刷新行动与魂技按钮。

### 多人 Boss 深化

- `BossRecord` 加 `damage?: Record<name, number>`、`killer?: string`；`BossState` 加 `enraged`、`damageBoard`（降序前 `BOSS_DAMAGE_BOARD_SIZE=5`）、`killer?`，由 `view.bossState` 计算。
- `strikeBoss` 统一：伤害 = `round(raw × bossDamageMul × (狂暴 ? BOSS_ENRAGE_DAMAGE_MUL : 1))`；`enraged` 条件 `hp / maxHp <= BOSS_ENRAGE_RATIO(0.5)`；`applied = min(damage, hp)` 累计进 `damage[name]`；击杀写 `killer`、`respawnAt`，奖励 = 基础奖励×被动 + `BOSS_FINISH_BONUS`（25 exp / 20 魂币，各吃 actionExpMul / crystalMul）。
- `settleBoss()` 重生时丢弃 `damage/killer`；`loadBoss()` 返回 `{boss, revived}`；`bossStrike` 遇到 `revived` 播报「XX 再度降临」，击杀时 `pushSystemChat('【全舰播报】…击败了…')`（写入聊天历史并广播）+ 对其他在线者发 `notify`；`onAction('boss')` 与 `onSkill` 共用 `bossStrike`，结束后 `broadcastRoster()`。
- 前端：`#bossboard` 伤害榜；`#bossbar.enraged` 高亮 + 状态「狂暴 · 伤害 +20%」；`boss` 消息检测 倒地→复活 / →狂暴 并 toast；死亡状态显示「已退潮 · <killer> 击败」。

### 寻路 + 逐格行走

- `src/client/walk.ts` 新增 `findWalkPath(walkable, from, to, bounds)`：32×22 网格 BFS（四方向），返回起点格之外的逐格中心点；`[]` = 同格，`null` = 不可达。终点先夹到 `moveBounds`（welcome 下发，来自 `MOVE_BOUNDS`）；只允许中心落在边界内的格（避免服务端 clamp 改变落格）。
- `main.ts` 的 `walkTo()`：点击 → BFS → 每 `WALK_STEP_MS=260ms` 发一次 `{type:'move'}`（逐格；服务端逐格校验、落库、广播）；同格轻点直接 move；中途点击重算路径；传送/换区/断线调用 `stopWalk()`；`.marker` 过渡 0.26s 配合走路动画。
- 服务端 `move()`：目标必须在界内、可行走，且与当前位置格距 ≤ `MOVE_MAX_STEPS(1.0001)`（防跨图瞬移）；NaN/越界/阻挡原地不动。e2e 已改为逐格 move。

## 扩展一个区域

1. `src/server/game-data.ts`：在 `REGIONS` 增加条目（含 `minLevel`）、`TELEPORT.order` 加入 key；
2. `public/map/regions/<key>.png` 放源图（史莱克城大图由 `tools/map/gen-shrek-city.ts` 生成：68×44 格、3 倍输出 3264×2112），再运行 `tools/map/gen-webp.ts` 生成运行时 `.webp`；
3. `src/contract.ts`：`RegionKeySchema` 增加枚举值；
4. `test/game.test.ts`：补一条区域行动或传送的数值断言。
5. `tools/map/gen-walkable.ts`：在 `SPAWNS` 与规则里补上新区域并重跑，生成 `src/server/map-walkable.ts`（同时 `game-data.ts` 的 `SPAWNS` 也要补）。

`RegionView.spots` 是区域地标列表（如史莱克城的史莱克学院、海神阁、海神湖、唐门、传灵塔、斗兽场、商铺街、拍卖行、天空之城），
前端以标签形式展示；`actions` 里可用的行动决定右侧按钮。

## 史莱克城（shrek）

- 地图：`public/map/regions/shrek.png`（3264×2112，68×44 格）。生成脚本 `tools/map/gen-shrek-city.ts`，只依赖 Node（tools/lib/raster.ts）。
- 布局：西北史莱克学院（海神阁、教学楼、学院广场、校门）；西南海神湖（海神岛、栈桥、石桥）；北侧传灵塔；东北唐门（大殿、演武场、牌坊）；东南斗兽场；中轴商铺街与拍卖行；云端天空之城。
- 行动：`cultivate`（海神湖修炼）、`mission`（学院委托）、`arena`（斗兽场试炼：60 秒冷却，魂力 +60+10×等级，魂币 +20+2×等级）、`shop`（商铺淬炼：花 30 魂币换 120+12×等级魂力，10 秒冷却）。
- 相关数值只在 `game-data.ts` 的 `ACTIONS`；纯逻辑在 `game.ts` 的 `doAction`（统一先校验区域、冷却，再校验并扣除 `cost`）。

## 扩展一个数值

只改 `game-data.ts`，并在 `test/game.test.ts` 更新对应断言；不要在 handler 或前端写数字。

## 像素角色：蓝轩宇

- 资源目录：`public/art/`
  - `xuanyu-walk.png`：精灵表 128×192。4 行依次为「正面 / 朝左 / 朝右 / 背面」，每行 4 帧走路循环，每帧 32×48；朝左由朝右水平镜像。
  - `xuanyu-walk@4x.png`：同表 4 倍最近邻（512×768）；`xuanyu-walk.gif`：四方向 16 帧循环预览；`xuanyu-portrait.png`：正面头部裁切的像素头像。
  - `xuanyu.html`：交互预览页（CSS `steps(4)` 精灵动画、速度/暂停控制、下载链接）；`pnpm dev` 后访问 `/art/xuanyu.html`。
- 设定对照：黑发蓝眼（青蓝高光 + 呆毛）、白底绿纹立领外套（绿肩饰 / 金边内襟 / 金扣）、金腰带（双扣 + 垂穗）、左腰绿飘带、白裤、青绿短靴（绿靴口 / 白鞋尖）；背面为绿色发带 + 金饰、背部绿纹与金徽、两条长飘带。
- 动作：正面/背面原地踏步（左右脚交替抬起、手臂反向摆动、身体 1px 起伏、飘带摆动）；侧面为前后迈步（前腿 +4px / 后腿 −3px 交替，手臂反向摆）。
- 生成脚本：`tools/art/gen-shrek-seven.ts`（2026-12 优化版；旧的 `gen-xuanyu-sprite.ts` 保留作初版对照，重跑旧脚本会把资源退回初版）。改完重跑即覆写 `public/art/` 下资源；精灵表列=帧、行=方向。
- **2026-12 蓝轩宇优化**：新增金银双色挑染（hair_hi2）、胸前龙纹金徽、双肩龙鳞金点、更亮的发丝/飘带高光；并补齐原著九魂技（见 `docs/characters.md`）。
- **游戏内接入**（`src/client/main.ts` → `renderMarkers()`）：
  - 地图上的魂师（含自己）用 `.marker > .avatar` 显示，2 倍像素（64×96），`data-dir` 决定精灵表行（down/left/right/up）。
  - 走过位置变化 > 0.003 时：按 x/y 差值判断朝向、加 `.walking` 播放 `xuanyu-walk`（0.48s steps(4) 循环）；停 620ms 后自动回到待机帧。位置仍走服务器权威的 roster 广播（`left/top` 过渡 0.35s）。
  - 顶栏 `.hportrait` 显示像素头像。

## 史莱克七怪像素形象与图鉴（2026-12）

- 依据《斗罗大陆IV 终极斗罗》：蓝轩宇（唐轩宇）、白秀秀（冻千秋）、蓝梦琴、钱磊、刘锋、原恩辉辉、唐雨格。
- 生成器：`tools/art/gen-shrek-seven.ts`（统一 32×48 / 4 方向 × 4 帧模板，按角色配置发色、发型、服饰、饰物与体型）；输出 `public/art/seven/<key>-{walk.png,walk@4x.png,walk.gif,portrait.png}`，并把优化后的蓝轩宇写回 `public/art/xuanyu-*`（游戏内 `/art/xuanyu-walk.png` 立即生效）。
- 角色 key 与造型要点：
  - `xuanyu` 蓝轩宇：黑发蓝眼、白底绿纹外套、金腰带、绿飘带、青绿短靴；优化加金银挑染、龙纹金徽、双肩金点。
  - `baixiu` 白秀秀：深蓝长发、粉红蝴蝶结（脑后排发 + 胸前）、黑白裙装、蓝白鞋、珊瑚发饰。
  - `lanmeng` 蓝梦琴：白长发冰蓝发梢、冰蓝眼、白/冰蓝裙装、雪花发饰。
  - `qianlei` 钱磊：圆润体型、棕色短发、金棕学院装、召唤金钱徽记 + 钱袋。
  - `liufeng` 刘锋：尖刺黑发 + 银白挑染、狭长眼、银白劲装、白龙王枪（右手侧竖持）。
  - `yuanen` 原恩辉辉：奶白长发粉色发梢、精灵尖耳、紫红/紫罗兰异色瞳、绿白精灵装、精灵王弓（左侧背弓 + 紫色宝石）。
  - `tangyu` 唐雨格：盘发发髻 + 五色发丝/五色珠、青绿金裙装、五色腰带。
- 图鉴页：`public/art/shrek-seven.html`（全员 GIF 列队 + 每人四方向走路/头像/武魂魂灵/原著魂技表）；游戏页 footer 与帮助弹窗已加入口。
- 设定考据：`docs/characters.md`（魂技表、进阶关系、哪些是原著明确命名、未命名不臆造、资料来源）。
- 测试：`test/game.test.ts` 的「史莱克七怪像素资源齐全」检查 7×4 个文件与 xuanyu 旧路径。

## 世界 Boss：十区各一位

- 数值：`src/server/game-data.ts` 的 `BOSSES`（按 `RegionKey` 取）。字段 `name / title / maxHp / respawnMs / damageBase / damagePerLevel / damageSpread / cooldownMs / rewardExp / rewardCrystals`。深渊圣君沿用原 `BOSS` 数值（100000 HP、30000ms 重生、60+12 伤害、300 经验、200 魂币），其余九位为新增；十区 `actions` 都含 `boss`。
- 十位 Boss：plain 守擂斗罗·狂狮 → shrek 海神投影 → forest 泰坦巨猿 → ice 冰碧帝皇蝎 → sky 风雷翼王 → battle 断剑战将 → swamp 碧磷蛇皇 → volcano 火龙王·赤王 → sea 深海魔鲸王 → abyss 深渊圣君。
- 资源：`public/art/bosses/<region>.png`，每张 288×96（4 帧 × 72×96 待机循环）；图鉴 `public/art/bosses.html`。生成脚本 `tools/art/gen-region-bosses.ts`；深渊圣君另见 `boss-shenyuan.png` / `boss.html` / `tools/art/gen-boss-sprite.ts`。
- 地图落点：`src/client/main.ts` 的 `BOSS_SPOTS`（按各地图祭坛 / 擂台 / 湖心等取归一化坐标）；立绘 2 倍像素显示（144×192）。
- 协议：`welcome` 的 `boss` 改为 `bosses: BossState[]`（每项带 `region / name / title / hp / maxHp / dead`）；`{ type: 'boss', boss }` 的 `boss` 也带 `region`，客户端按 `self.region` 取 `currentBoss()`。
- 存储：每区一份 `boss:<region>` 的 `BossRecord`；旧 `boss` 键仅用于深渊圣君的迁移读取。
- 规则：`makeBoss(region, now)` / `settleBoss(region, boss, now)` 按区取 `BOSSES`；`hitBoss(record, boss, now, rng)` 用 `record.region` 的 Boss 数值结算（伤害、冷却、奖励、重生）；`cooldowns.boss` 为每区独立冷却。
- 前端：`renderBoss()` 按当前区 Boss 设置 `#bossname` / `#bosssub` / `#bosssprite` / `#bosshplabel` 与 HP；`dead` 时加 `.dead`（置灰停帧、0 血条、「已退潮 · 等待再临」）。`renderMarkers()` 在当前区地图的 `BOSS_SPOTS` 位置叠加 `bossmarker` 待机立绘，死亡隐藏；`flashBoss()` 受击抖动 0.28s。
- 测试：`test/game.test.ts` 覆盖十区 Boss 配置、深渊圣君数值快照、按区结算伤害/冷却、击退奖励与重生倒计时。

## 前端体验与无障碍（P2）

- **可行走网格（碰撞）**：`tools/map/gen-walkable.ts` 从各地图按颜色 / 几何生成 32×22 网格 → `src/server/map-walkable.ts`（`WALKABLE`、`isWalkable(region,x,y)`）；`WALK_COLS/ROWS` 在 `contract.ts`，网格随 `RegionView.walkable` 下发。
  - 规则：plain / battle / swamp / abyss 全图可走；forest 水域（青蓝）、ice 冰湖、sea 海水、volcano 岩浆按颜色识别；sky 只留浮空岛（云海与底部岩体阻挡）；shrek 只留城墙内（顶部天空带、四周外侧、海神湖水面阻挡）。
  - `game.ts` 的 `move()` 目标落在阻挡格时原地不动；客户端 `isWalkableSpot()` 点击先过滤并 toast「那里走不过去…」。
  - `SPAWNS`（`game-data.ts`）：传送到各区的落点；落日火山默认中心是岩浆，落点改左侧岩地（0.22, 0.55），生成器同步强制出生点 3×3 可走。
- **玩法说明弹窗**：`public/index.html` 的 `#help`（角色/行动冷却/传送阵/世界 Boss/武魂被动/断线恢复）；首次登录自动弹出（`localStorage['longshen.help.seen']`），之后点顶栏 `?` 重看；支持 Esc、点遮罩、关闭按钮，关闭后焦点归还触发按钮。
- **分享与品牌**：`tools/art/gen-branding.ts` 生成 `public/favicon.png`、`apple-touch-icon.png`、`art/og-cover.png`；`index.html` 增加 description / theme-color / icon / og / twitter 元信息。
- **Boss 地图立绘**：`BOSS_SPOTS` 调整（forest 移到魂兽祭坛、swamp 移到古墓群、volcano 保留火灵祭坛等）；地图立绘由 144×192 缩为 **96×128**（`boss-idle-map`，面板仍 2× 144×192），并压到小人与标签之下（`.bossmarker z-index:1` / `.marker z-index:2`）。
- **无障碍与动效**：`zoneimg` 的 alt 随区域更新（`X区域地图`）；本命魂师卡片 `aria-pressed`、组 `role=group/aria-label=本命魂师`、传送热点 `aria-label=区域名（等级）`、聊天输入 `aria-label`、help/hub `role=dialog`；`:focus-visible` 金色焦点环；`prefers-reduced-motion` 下停用走路/Boss 待机/受击动画与位移过渡。
- 测试新增：可行走网格长度、出生点可走、海面 / 岩浆阻挡、传送落点 = `SPAWNS`（共 21 项）。

## 本地检查

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build:client
node test/e2e.mjs http://127.0.0.1:8787
```

## 排查

- WebSocket 连不上：`wrangler dev` 日志里看 `/ws` 转发是否到 DO；确认 `wrangler.jsonc` 的 `SHIP` / `REGISTRY` 绑定与 migration，且 `?ship=` 编号合法（汉字/字母/数字/下划线/短横线，≤12 字符）。
- 前端无反应：先跑 `pnpm build:client`，`public/js/` 不进仓库。
- 存档异常：DO storage 的 key 是 `player:<name>`；坏档会被 `PlayerRecordSchema` 拦下并拒绝登录/操作（不覆盖旧数据），其他坏档在清理时归档到 `corrupt:player:<name>`。

## 工程完善（P3）

- **命名**：原 `sky` 区「天空之城」改名 **「永恒之城」**（与史莱克城内的「天空之城」地标区分开）。改动点：`REGIONS.sky.name` / `spots[0]`、`BOSSES.sky.title`、`sky.png` 烘焙标题（`tools/map/patch-sky-title.ts` 原位重绘为「永恒之城」）、Boss 图鉴 META、`sky.webp`。史莱克城里的「天空之城」地标保持不变。
- **测试覆盖**：
  - `test/game.test.ts`：数值、回放（含 24h 封顶与未修炼推锚点）、Boss（伤害榜/狂暴/最后一击）、等级门槛、武魂/七怪被动、魂技、行走网格与单步移动限制、资源存在性、命名等（31 项）。
  - `test/walk.test.ts`：前端纯逻辑 `src/client/walk.ts`（`stepFacing`、`isWalkableCell`、`findWalkPath` 寻路/绕障/不可达）4 项。
  - `test/auth.test.ts`：密码哈希（随机盐/可验证/不存明文/坏格式安全）2 项；`pnpm test` 跑三份（共 37 项）。
  - `test/e2e.mjs`：双客户端冒烟——账号密码注册/错密码/错令牌 → 武魂被动/十区 Boss → roster 广播 → 世界频道 → 逐格移动 → 攻 Boss 双端 boss 广播 → 魂技 → 传送 → 密码登录 → 带令牌重连恢复坐标。
- **资源**：`tools/map/gen-webp.ts` 把地图源图 PNG 转无损 WebP（总计约 394KB → 134KB，约 34%），`game-data.ts` 的 `img` / `hubImage` 指向 `.webp`；PNG 作为源图保留给生成器。传送阵大图 `#hubimg` 改为 `loading="lazy"` + 首次打开传送阵时才设 `src`。
- **安全头**：`public/_headers`（Workers Static Assets）设置 CSP、`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Permissions-Policy`、`COOP`；`/art/*` 单独放宽内联样式脚本（图鉴页自包含），并给 `/map/*`、`/art/*` 加 `Cache-Control`。`public/robots.txt` 一并补上。
- **文档**：README 重写（特色表 / 截图 / 快速开始 / 命令 / 玩法 / 目录 / 部署说明）；`plans/README.md` 说明计划归档与历史路径；`CLAUDE.md` 修正过时事实（`registry` → 仅 `ship / log`、单测描述）；`docs/architecture.html` 架构与流程图。
- **部署**：`wrangler deploy --dry-run` 验证通过；本机未登录 Cloudflare 账号，改用 `wrangler deploy --temporary` 的临时预览账号成功上传（48 assets / Worker 启动 38 ms，URL 见 `plans/feat/world-map-teleport/07-…md`）。正式 `wrangler deploy` 仍需账号与 Secrets，步骤见 README「部署」。本机网络无法直连 `*.workers.dev`（DNS 污染、连接超时），临时 URL 未能从本机回归；上传与部署 API 均返回成功。
