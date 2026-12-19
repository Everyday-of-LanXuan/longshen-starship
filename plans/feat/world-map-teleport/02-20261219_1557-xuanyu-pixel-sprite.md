# 02 · 蓝轩宇像素形象与四方向走路循环

- 分支：`feat/world-map-teleport`
- 模块：`public/art/`、`tools/art/`
- 日期：2026-12-19

## 目标

按参考立绘（蓝轩宇：黑发蓝眼、白底绿纹外套、金腰带、绿飘带、白裤、青绿短靴）做一套像素小人，
并包含可循环的走路动作；同时接入一份可视化预览页。

## 产出

| 文件 | 说明 |
|---|---|
| `public/art/xuanyu-walk.png` | 精灵表 128×192：4 行 = 正面 / 朝左 / 朝右 / 背面；每行 4 帧走路循环，32×48 一帧 |
| `public/art/xuanyu-walk@4x.png` | 同表 4 倍最近邻放大（512×768），用于预览 |
| `public/art/xuanyu-walk.gif` | 四方向 16 帧循环预览（128×192，140ms/帧） |
| `public/art/xuanyu-portrait.png` | 正面头部裁切的像素头像 |
| `public/art/xuanyu.html` | 交互预览页：CSS `steps(4)` 动画、速度/暂停控制、下载链接 |
| `tools/art/gen_xuanyu_sprite.py` | 生成脚本（Python 3.12 + Pillow，纯程序化像素绘制，可改参数重出） |
| `docs/development.md` | 新增「像素角色：蓝轩宇」资源约定与接入说明 |

## 设计

- **头**：近黑短发（青蓝高光、呆毛、尖刘海）、大蓝眼（双层高光）、淡腮红、小嘴；背面为后脑发 + 绿色发带 + 金饰。
- **衣**：白色立领外套，绿肩饰、深色 V 领内衬、金边衣襟与金扣；金色腰带（双扣 + 左侧垂穗）；左腰绿色长飘带。
- **下装**：白裤 + 青绿短靴（绿靴口、白鞋尖、深色鞋底）。
- **动作**：正面/背面原地踏步（左右脚交替抬起 1px、手臂反向摆动 1px、身体 1px 起伏、飘带摆动）；侧面为前后迈步（前腿 +4px / 后腿 −3px 交替，手臂反向摆）。朝左由朝右水平镜像。

## 约定

- 精灵表列 = 帧（4 帧循环），行 = 方向（`down / left / right / up`，0 起）。游戏接入时按行取 `background-position-y`，按帧 `steps(4)` 横向滚动。
- 预览页地址：`/art/xuanyu.html`（`pnpm dev` 后）。

## 验证

- `python tools/art/gen_xuanyu_sprite.py` 重出资源无报错；`xuanyu-walk.png` 尺寸 128×192、`@4x` 512×768、GIF 16 帧。
- 无头 Edge 打开 `http://127.0.0.1:8891/xuanyu.html` 截图确认四方向动画、精灵表、头像与下载链接正常渲染。
- 未改 `src/`、数值表与测试；现有 `pnpm typecheck / lint / test` 不受影响。
