# 04 · 十区世界 Boss：设定、像素形象与代码

- 分支：`feat/world-map-teleport`
- 日期：2026-12-19

## 目标

按地图与设定给十区各配一位世界 Boss（像素形象 + 待机动画），把 Boss 系统从「只有深渊裂隙一个」
改成「每区独立 Boss」：独立血量 / 重生 / 伤害 / 冷却 / 奖励，地图落点、右侧 Boss 面板与行动按钮都随区域切换。

## 十位 Boss（`game-data.ts` → `BOSSES`）

| 区域 | Boss | 称号 | HP | 伤害（基础+等级×） | 奖励（魂力/魂币） |
|---|---|---|---:|---|---|
| plain 武魂平原 | 守擂斗罗·狂狮 | 武魂广场 · 擂台守关 | 1,200 | 30 + 12×等级 | 60 / 30 |
| shrek 史莱克城 | 海神投影 | 海神湖 · 学院试炼 | 18,000 | 50 + 10×等级 | 180 / 120 |
| forest 星斗大森林 | 泰坦巨猿 | 星斗大森林 · 万兽之王 | 30,000 | 55 + 10×等级 | 200 / 140 |
| ice 极北冰原 | 冰碧帝皇蝎 | 极北冰原 · 冰帝 | 26,000 | 52 + 10×等级 | 190 / 130 |
| sky 天空之城 | 风雷翼王 | 天空之城 · 云海霸主 | 60,000 | 80 + 14×等级 | 320 / 220 |
| battle 荒古战场 | 断剑战将 | 荒古战场 · 万年战魂 | 40,000 | 65 + 12×等级 | 240 / 160 |
| swamp 幽冥沼泽 | 碧磷蛇皇 | 幽冥沼泽 · 毒沼之主 | 22,000 | 48 + 10×等级 | 170 / 110 |
| volcano 落日火山 | 火龙王·赤王 | 落日火山 · 地火之王 | 42,000 | 65 + 12×等级 | 250 / 170 |
| sea 海神海域 | 深海魔鲸王 | 海神海域 · 深海霸主 | 55,000 | 75 + 13×等级 | 300 / 200 |
| abyss 深渊裂隙 | 深渊圣君 | 深渊裂隙 · 世界 Boss | 100,000 | 60 + 12×等级 | 300 / 200 |

- 重生：plain 20s，其余 25s / 天空、海神、深渊 30s；全体冷却 1000ms；伤害散布 20–50。
- 深渊圣君沿用原 `BOSS` 全部数值（未改）；十区 `actions` 都加入 `boss`。
- 旧 `BOSS` 常量由 `BOSSES` 取代。

## 代码改动

| 文件 | 内容 |
|---|---|
| `src/server/game-data.ts` | `BOSSES: Record<RegionKey, BossSpec>`；十区 actions 加 `boss` |
| `src/contract.ts` | `BossState` 增加 `region / name / title`；`welcome.boss` → `welcome.bosses` 数组 |
| `src/server/game.ts` | `makeBoss(region, now)` / `settleBoss(region, boss, now)`；`hitBoss` 按 `record.region` 的 Boss 数值结算；去掉只限深渊的 `NOT_HERE` 分支 |
| `src/server/view.ts` | `bossState(region, boss)` 带上名称与称号 |
| `src/server/ship.ts` | 每区 `boss:<region>` 存储（旧 `boss` 键仅给深渊圣君迁移）；welcome 发全部十位；受击广播带 region 的 BossState |
| `src/client/main.ts` | `state.bosses`；`currentBoss()`；`BOSS_SPOTS` 十区落点；`renderBoss`/`renderMarkers`/`renderActions` 按当前区 Boss 切换名称、称号、立绘与按钮「挑战<名>」；HP 标签动态 |
| `public/index.html` / `styles.css` | `#bossname` / `#bosssub` / `#bosssplabel` / `#bosssprite`；Boss 立绘背景图改由 JS 按区设置（默认 `bosses/abyss.png`） |
| `tools/art/gen_region_bosses.py` | 九位新 Boss 程序化像素画 + 图鉴生成（深渊沿用 `gen_boss_sprite.py`） |
| `public/art/bosses/*.png`、`bosses.html` | 十张 288×96 精灵表（4 帧 ×72×96）与十区 Boss 图鉴 |
| `test/game.test.ts` | 十区配置/深渊数值快照/按区伤害冷却/击退奖励与重生（17 项测试） |

## 像素形象

- plain 狂狮：金鬃狮王 + 王冠 + 铁拳金甲；shrek 海神投影：碧波水神 + 三叉戟；forest 泰坦巨猿：青苔巨猿；
  ice 冰碧帝皇蝎：双螯冰晶尾刺；sky 风雷翼王：紫翼雷鹰；battle 断剑战将：残甲幽影 + 断剑；
  swamp 碧磷蛇皇：展兜吐信；volcano 火龙王·赤王：赤鳞金瞳翼龙；sea 深海魔鲸王：喷水巨鲸；abyss 深渊圣君：沿用原图。
- 全套 72×96 × 4 帧待机循环；图鉴：`/art/bosses.html`。

## 验证

```
pnpm typecheck / lint / test（17 pass）/ build:client
wrangler dev + e2e（welcome regions=10 cost=50 → teleport ok）
无头 Edge 实测：
  - 武魂平原：Boss 面板「守擂斗罗·狂狮 / 武魂广场 · 擂台守关」、地图 .bossmarker、按钮「挑战守擂斗罗·狂狮」；
    一击 toast「对守擂斗罗·狂狮造成 52 点伤害。」，HP 96%→91%，HP 标签「守擂斗罗·狂狮 HP」；
  - 传送天空之城：面板/标记/背景图/按钮全部切换为「风雷翼王 / 天空之城 · 云海霸主 / bosses/sky.png」。
```
