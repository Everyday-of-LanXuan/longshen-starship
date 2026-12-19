# 08 · 史莱克七怪像素形象 / 原著魂技图鉴 / 蓝轩宇优化

- 分支：`feat/world-map-teleport`
- 日期：2026-12-19
- 依据：唐家三少《斗罗大陆IV 终极斗罗》原著设定（考据与来源见 `docs/characters.md`）

## 一、七怪名单（原著）

**蓝轩宇（唐轩宇）、白秀秀（冻千秋）、蓝梦琴、钱磊、刘锋、原恩辉辉、唐雨格**。
（先核对 360 百科词条与原著节点，再落关键词，未按同人设定补写。）

## 二、像素形象（按蓝轩宇规格）

- `tools/art/gen_shrek_seven.py`：统一 32×48 / 4 方向 × 4 帧 / 4 倍预览 / GIF / 头像的模板（沿用蓝轩宇精灵的规格与姿势节奏），按角色配置发色、发型、眼睛、服饰、裙/裤、饰物与体型。
- 输出 `public/art/seven/<key>-{walk.png,walk@4x.png,walk.gif,portrait.png}`，7 人：
  - `xuanyu` 蓝轩宇（优化版）：黑发蓝眼、白底绿纹外套、金腰带、绿飘带、青绿短靴；**优化**：金银双色挑染（`hair_hi2`）、胸前龙纹金徽、双肩龙鳞金点、更亮的发丝/飘带高光。生成后同时覆盖回 `public/art/xuanyu-walk*.png` / `.gif` / `xuanyu-portrait.png`，游戏内 `/art/xuanyu-walk.png` 立即生效。
  - `baixiu` 白秀秀：深蓝长发、粉红蝴蝶结（脑后 + 胸前）、黑白裙装、蓝白鞋、珊瑚发饰。
  - `lanmeng` 蓝梦琴：白长发冰蓝发梢、冰蓝眼、白/冰蓝裙装、雪花发饰。
  - `qianlei` 钱磊：圆润体型、棕色短发、金棕学院装、召唤金钱徽记 + 钱袋。
  - `liufeng` 刘锋：尖刺黑发 + 银白挑染、狭长眼、银白劲装、白龙王枪（右手侧竖持，四方向可见）。
  - `yuanen` 原恩辉辉：奶白长发粉色发梢、精灵尖耳、紫红/紫罗兰异色瞳、绿白精灵装、精灵王弓（左侧背弓 + 紫宝石）。
  - `tangyu` 唐雨格：盘发发髻 + 五色发丝/五色珠、青绿金裙装、五色腰带。
- 迭代：先出 contact sheet 检查 → 修正刘锋长枪从前视角被头挡住的问题（改竖持）、原恩辉辉耳朵/弓被头发挡住（加大耳廓 + 弓外移）、蓝梦琴白发对比度；再出最终图。

## 三、原著魂技（`docs/characters.md` + 图鉴页）

- 蓝轩宇：九环九彩（元素掌控 + 金龙王技 → 龙神技），九魂技完整；血脉、魂灵、融合技。
- 白秀秀：九魂技（冰元素掌控 / 冰潮 / 冰爆术 / 深蓝凝视 / 死亡凋零·天魔倒转·天魔场域 / 冰魔雪 / 武魂真身 / 深渊吞噬 / 天魔舞天机）+ 领域、融合技。
- 蓝梦琴：双生武魂两套完整九魂技（玉凰琴/翡翠玉凰琴表 + 冰天雪女表）。
- 原恩辉辉：紫星灵弓/精灵王弓九魂技（神灵凝神/毒灵噬魂/火灵命克/雨灵潮汐/雷灵战鼓/精灵体·光灵必杀/精灵王真身·风灵御风/冰灵寒砺/斗灵战神）+ 自创、特殊能力、法则之箭。
- 唐雨格：五行麒麟→天干麒麟九魂技（五遁 / 遁法 / 麒麟真身 / 神针 / 天地斩）+ 麒麟分身、自创魂光、融合技。
- 钱磊：召唤金钱；只列原著明确出现的 召唤之门 / 复刻 / 本命召唤 / 比蒙军团召唤 / 紫晶附体（异文标注），其余未命名不臆造。
- 刘锋：白龙枪→白龙王枪；只列 次元裂隙 / 舍身白龙陨，其余未命名不臆造（明确排除同人「白龙体/白龙劲」）。
- 资料来源：360 百科词条（蓝轩宇/冻千秋/蓝梦琴/原恩辉辉/唐雨格/白龙枪/金胖子/斗罗大陆Ⅳ终极斗罗）与原著/漫画可考节点（第1250章、漫画512~513话、477话）——均列在 `docs/characters.md` 末尾。

## 四、图鉴页与入口

- 新增 `public/art/shrek-seven.html`：全员 GIF 列队 + 七张人物卡（走路循环、头像、武魂/魂灵/融合技、原著魂技表、来源提示）；自包含样式与数据；通过 `/art/shrek-seven.html` 访问。
- 游戏内入口：页脚「史莱克七怪图鉴」+ 帮助弹窗底部链接（`public/index.html` + `styles.css`）。
- `public/art/xuanyu.html`：更新说明（优化点 + 新生成器 `gen_shrek_seven.py`）并加图鉴入口；旧 `gen_xuanyu_sprite.py` 保留作初版对照。
- `public/art/characters.md`：`docs/characters.md` 的同文副本（网页内的「设定考据」链接）。
- README / docs/development.md 同步；新增 `docs/screenshots/shrek-seven.png`（图鉴页截图）。

## 五、测试与验证

```
pnpm typecheck → 三套 0；pnpm lint → 0；pnpm test → 26 pass（新增「史莱克七怪像素资源齐全」）；
pnpm build:client → 458.4kb；e2e → 全过（welcome / roster / chat / move / boss / teleport / BAD_TOKEN / reconnect）。
wrangler dev + 无头 Edge：
  - /art/shrek-seven.html：title 正确；7 张卡片、7 个列队、21 张图片全部加载（broken 0）、console errors 0；
    蓝轩宇魂技表 9 行；/art/characters.md 返回 200。
  - 游戏内：帮助弹窗与 footer 均有 /art/shrek-seven.html 链接；头像/小人仍走 xuanyu-walk.png（优化版生效）；console errors 0。
```

## 六、部署

- 提交后重新 `wrangler deploy --temporary` 更新临时预览（2026-12-19 19:12）：`https://longshen-starship.regular-napkin-7f9.workers.dev`（Version ID `06c35410-442d-4304-87e7-8acce51887b1`；此前 49cae18 的临时地址已失效）。本机仍无法直连 `*.workers.dev`，未在本机回归线上页面；上传/部署 API 返回成功。
