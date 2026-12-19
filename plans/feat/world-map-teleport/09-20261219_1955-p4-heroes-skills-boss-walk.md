# 09 · P4：七怪本命魂师 / 魂技 / 多人 Boss / 寻路逐格行走

- 分支：`feat/world-map-teleport`
- 日期：2026-12-19
- 用户原话：「做P4，来吧」——执行上一轮列出的 P4 四项（1 七怪进游戏、2 魂技轻量落地、3 多人 Boss 深化、4 点击寻路）。

## 1) 七怪本命魂师（登录选形象 + 七套武魂被动）

- `SoulSchema` 由 3 键扩为 10 键：旧档 `gold/silver/twin` 保留 + 七怪 `xuanyu/baixiu/lanmeng/qianlei/liufeng/yuanen/tangyu`。`PlayerRecord.soul` 直接存本命魂师 key，**旧档零迁移**（旧三键归蓝轩宇形象、旧被动继续生效）。
- `heroOf(soul)` / `HeroKeySchema` / `HERO_KEYS` / `HERO_META`；`SelfState.hero`、`RosterEntry.hero` 下发；新增 `src/client/heroes.ts`（`heroKeyOf` / `heroSheet` / `heroPortrait`）。
- 登录页 7 张卡片（头像 + 名字 + 称号），`aria-pressed` 同步（顺带修掉旧版自动登录恢复武魂时 `aria-pressed` 不同步的小 bug）；`soulhint` 为定性提示，精确说明由 `welcome.soulPassive` 下发。
- 七怪被动（`SOUL_PASSIVES` 新增；`SoulPassiveSpec` 增 `bossDamageMul`、`cooldownMul`）：
  - 蓝轩宇·龙神血脉：修炼/行动魂力 ×1.06
  - 白秀秀·冰潮：Boss 伤害 ×1.12
  - 蓝梦琴·冰雪：行动/Boss 冷却 ×0.88
  - 钱磊·召唤金钱：魂币 ×1.18
  - 刘锋·疾风：行动/Boss 魂力 ×1.12
  - 原恩辉辉·精灵亲和：修炼 ×1.14
  - 唐雨格·五行轮转：行动/Boss 魂力 ×1.08 + 魂币 ×1.08
- 地图小人：`renderMarkers` 按 `entry.hero` 设置 `backgroundImage`（蓝轩宇沿用 `/art/xuanyu-walk.png`，其他 `/art/seven/<hero>-walk.png`）；顶栏头像同样随 hero 切换（`/art/seven/<hero>-portrait.png`）。

## 2) 魂技轻量落地

- `SKILLS: Record<HeroKey, readonly SkillSpec[]>`（`game-data.ts`）——每位 2 个（1 级 / 10 级解锁），共 14 个 `SkillId`：`SkillSpec` = `cost`（消耗 exp 魂力）+ `cooldownMs` + `damageBase/damagePerLevel/damageSpread`；`SKILL_BY_ID` 反查。技能名取自原著，数值为游戏化演绎。
  - 蓝轩宇：龙神咆哮 / 九元素龙息；白秀秀：冰潮 / 天魔舞天机；蓝梦琴：雪女降临 / 绝对零度；钱磊：召唤之门 / 比蒙军团召唤；刘锋：次元裂隙 / 舍身白龙陨；原恩辉辉：雷灵战鼓 / 斗灵战神；唐雨格：五行遁法 / 天地斩。
- 协议：`SkillIdSchema` / `SkillViewSchema`；welcome 增 `skills`、`moveBounds`；新增上行 `{type:'skill', skill}`；错误码增 `SKILL_LOCKED` / `NO_SOUL_POWER`。
- 纯逻辑 `useSkill(record, skillId, boss, now, rng)`：本命魂师归属 → 解锁等级 → 冷却 → Boss 是否降临时 → 魂力足够 → 扣 exp、写 `cooldowns[skillId]`、`stats.bossHits+1` → `strikeBoss`（伤害吃 `bossDamageMul` + 狂暴）；与普攻共用击杀/奖励/伤害榜/最后一击。
- 前端 `#skillsect` 魂技按钮：未解锁 `N 级解锁` / 魂力不足 `需 N 魂力` / 冷却 `Ns` / 可用 `N 魂力`；500ms ticker 同时刷新行动与魂技。
- 帮助弹窗补「魂技」一节与「本命魂师」说明；`docs/characters.md` 增「游戏内对应」表；图鉴页注记「七位均已作为可选本命魂师进入游戏」。

## 3) 多人 Boss 深化

- `BossRecord` + `damage?: Record<name, number>`、`killer?: string`；`BossState` + `enraged`、`damageBoard`（前 `BOSS_DAMAGE_BOARD_SIZE = 5`）、`killer?`。
- `strikeBoss` 统一结算：伤害 = `round(raw × bossDamageMul × (狂暴 ? BOSS_ENRAGE_DAMAGE_MUL : 1))`；`enraged` = `hp/maxHp ≤ BOSS_ENRAGE_RATIO(0.5)`；`applied = min(damage, hp)` 记入 `damage[name]`；击杀写 `killer`/`respawnAt`，奖励 = 基础×被动 + `BOSS_FINISH_BONUS`（25 exp / 20 魂币，各吃 actionExpMul / crystalMul）。
- `settleBoss` 重生清空 `damage/killer`；`loadBoss` 返回 `{boss, revived}`；`bossStrike` 在 `revived` 时 `pushSystemChat('【全舰播报】XX 再度降临！')`；击杀时系统播报（写 chat 历史 + 广播）+ 对其他在线者 `notify`；`onAction('boss')` 与 `onSkill` 共用 `bossStrike`，结束 `broadcastRoster()`（升级后同步）。
- 前端：`#bossboard` 伤害榜；`#bossbar.enraged` 红框/高亮 + 状态「狂暴 · 伤害 +20%」；`boss` 消息检测 倒地→复活 / →狂暴 并 toast；死亡状态「已退潮 · <killer> 击败」。
- 侧栏：加魂技区后 807px 屏会溢出 → `aside { overflow-y:auto }`、Boss 面板立绘 144×192 → 96×128、`.sect` padding 收紧、`#onlineList max-height 140`、`#chatlog min-height 110`，可滚动查看聊天（截图验证）。
- 顺带修复：Boss 击杀/升级后未广播 roster 的问题（现在 `bossStrike` 末尾 `broadcastRoster()`）。

## 4) 点击寻路 + 逐格行走

- `walk.ts` 新增 `findWalkPath(walkable, from, to, bounds)`：32×22 网格 BFS（四方向）；返回起点格之外的逐格中心点；`[]` 同格、`null` 不可达；终点先夹到 `moveBounds`（welcome 下发，值来自 `MOVE_BOUNDS`），只允许中心落在边界内的格（防服务端 clamp 改落格）。
- 前端 `walkTo`：点击 → BFS → 每 `WALK_STEP_MS=260ms` 发一次 `{type:'move'}`（服务端逐格校验/落库/广播）；同格轻点直接 move；重新点击/传送/换区/断线 `stopWalk()`；`.marker` 过渡 0.26s 与走路动画衔接（朝右→朝上随路径切换）。
- 服务端 `move()` 不变（仍校验目标可行走）；e2e 直接 move 兼容。
- 单测：`walk.test.ts` 增 2 项（直线逐格/同格/边界夹取、海域不可达 + 绕墙不踩阻挡格）。

## 验证

```
pnpm typecheck 三套 0 · pnpm lint 0 · pnpm build:client 465.8kb
pnpm test → 32 pass（game.test 28 + walk.test 4）
e2e（本地 wrangler dev）：
  A 旧档 twin→hero xuanyu / skills 2；B baixiu→冰潮 / 冰潮·天魔舞天机；roster hero 正确；
  委托 exp 52 / 魂币 145；传送 forest；普攻泰坦巨猿 → 伤害榜含 A；魂技龙神咆哮 → exp 40 / 冷却 8000 / Boss 再掉血 / notify；
  BAD_TOKEN；重连带 token 恢复 forest/(0.56,0.72)/exp 40 ✓
无头 Edge（/）：
  - 登录：7 张本命魂师卡；点白秀秀 aria-pressed 正确、提示「白秀秀 · 冰潮…」
  - 登录后：顶栏被动「冰潮」、头像 seven/baixiu-portrait.png、小人 background=seven/baixiu-walk.png、
    技能按钮「冰潮 · 需 12 魂力」「天魔舞天机 · 10 级解锁」
  - 委托后：exp 48、冰潮按钮变为「冰潮 · 12 魂力」可点
  - 点击地图 (0.70, 0.30)：采样位置逐格变化 674.8→752→829.1→867.7，朝向 right→up，终点点与目标格中心完全一致
  - 传送森林后施放冰潮：exp 48→36、按钮「冰潮 · 7s」、Boss 98%、伤害榜 3 人、toast「施放【冰潮】…227 点伤害（魂力 -12）」；console errors 0
```

## 部署

- 提交 `a972556` 后再次 `wrangler deploy --temporary` 成功（Version ID `25577c5b-7c6b-4d9f-a2c0-e03a8a3b4db5`，复用同一临时预览名）：
  `https://longshen-starship.regular-napkin-7f9.workers.dev`
- 本机仍无法直连 `*.workers.dev`，线上未在本机回归；上传/部署 API 返回成功。
