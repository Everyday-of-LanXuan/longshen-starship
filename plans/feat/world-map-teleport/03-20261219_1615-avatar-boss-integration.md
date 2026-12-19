# 03 · 蓝轩宇像素小人接入 + 世界 Boss「深渊圣君」像素形象

- 分支：`feat/world-map-teleport`
- 日期：2026-12-19

## 目标

1. 把上一提交的蓝轩宇像素小人接进游戏：地图上的魂师（含自己）是像素立绘，移动时有朝向与走路动画；
2. 制作世界 Boss「深渊圣君」的像素形象，并接入游戏界面（深渊裂隙地图立绘 + 右侧 Boss 面板 + 受击抖动 + 死亡状态）。

## 改动

| 文件 | 内容 |
|---|---|
| `src/client/main.ts` | `renderMarkers()` 改为像素小人：按 roster 坐标差判断朝向（`data-dir`）、移动时加 `.walking` 播走路动画（620ms 后回待机）；顶部头像；`renderBoss()` 增加 `dead` 状态与 `#bossstate`；`flashBoss()` 受击抖动；深渊区域地图叠加 Boss 立绘（约 0.53, 0.27），`boss` 消息时刷新 |
| `public/index.html` | 顶栏 `.hportrait` 像素头像；`#bossbar` 增加 `.bossart`（Boss 立绘）与 `.bossinfo`（名称/副标题/状态） |
| `public/styles.css` | `.marker > .avatar` 64×96（2×）四方向 `background-position-y` + `xuanyu-walk` steps(4)；`.bossmarker`/`.bossmap` 144×192 待机动画；`#bossbar` 面板、`.dead` 置灰停帧、`.hit` 抖动 |
| `src/server/game.ts` | 仅文案：击退提示「深红神王」→「深渊圣君」（数值/逻辑不动） |
| `tools/art/gen_boss_sprite.py` | 新增 Boss 生成脚本（72×96×4 帧，程序化像素画） |
| `public/art/boss-shenyuan*.png/.gif`、`boss.html` | Boss 精灵表 1x/2x、GIF 预览与预览页 `/art/boss.html` |
| `docs/development.md` | 补充「像素角色接入」「世界 Boss：深渊圣君」小节 |

## Boss 设定与动画

- 形象：紫黑重甲 + 金边甲片、骨白双角 + 金冠额饰、银白碎发、苍白面容、赤瞳、胸口菱形赤红魂核、
  尖刺肩甲与利爪、破碎披风（紫面赤里）、两侧悬浮魔珠、脚下深渊魔焰。
- 4 帧待机循环：身体 1px 起伏、魔珠浮动、魂核/瞳光闪烁、魔焰跳动。
- 游戏内：进入 `abyss` 时右侧显示立绘 + HP 条 + 「降临中」；受击（`boss` 广播）抖动 0.28s；
  死亡 → `.dead`（立绘置灰停帧、HP 0、`已退潮 · 等待再临`），地图立绘隐藏；复活后恢复。
- `BOSS` 数值（`game-data.ts`，maxHp 100000 等）与 `hitBoss` / `settleBoss` 规则未改。

## 验证

```
pnpm typecheck   → worker/client/test 三套 0
pnpm lint        → 0 warnings 0 errors
pnpm test        → 15 pass / 0 fail
pnpm build:client→ main.js 453.3kb
wrangler dev + 无头 Edge 实测：
  - 登录后 .marker 立绘显示（data-dir=down）；点击地图移动 → class 含 walking、dir=right、播放走路；
  - 传送深渊裂隙 → #bossbar 显示、.bossmarker 存在、文案含「深渊圣君」；
  - 点「攻击深渊圣君」→ toast「对深渊圣君造成 81 点伤害。」，Boss 面板受击抖动。
```
