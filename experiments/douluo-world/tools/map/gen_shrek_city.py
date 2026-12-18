# -*- coding: utf-8 -*-
"""生成《斗罗世界》史莱克城大图（像素风）。

布局（68×44 格，每格 16px，3 倍最近邻输出 3264×2112）：
  北：天空之城（云海浮岛）；城墙内自北向南：传灵塔、拍卖行、中央广场
  西北：史莱克学院（海神阁、教学楼、学院广场、宿舍）
  西南：海神湖（湖心岛、栈桥、石桥）
  东北：唐门（大殿、演武场、木人桩）
  东南：斗兽场（环形看台、沙地、双门）
  中南：商铺街（沿主干道两侧）
用法：python tools/map/gen_shrek_city.py
输出：public/map/regions/shrek.png
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT_PATH = os.path.join(ROOT, "public", "map", "regions", "shrek.png")

TS = 16
PW, PH = 68, 44
W, H = PW * TS, PH * TS
SCALE = 3

random.seed(20261218)

C = {
    "ink": (20, 16, 24),
    "grass": (84, 148, 72), "grass_hi": (98, 164, 82), "grass_lo": (72, 132, 64),
    "grass_pale": (108, 166, 88),
    "sand": (216, 194, 142), "sand_lo": (188, 164, 114),
    "stone": (150, 154, 164), "stone_lo": (98, 102, 114), "stone_hi": (194, 198, 208),
    "plaza": (176, 178, 190), "plaza_lo": (150, 152, 166), "plaza_hi": (204, 206, 216),
    "water_deep": (40, 100, 150), "water_mid": (64, 136, 184), "water_lo": (104, 176, 212),
    "foam": (170, 224, 244),
    "roof": (168, 64, 64), "roof_hi": (208, 96, 88), "roof_lo": (118, 40, 44),
    "gold": (234, 202, 128), "gold_lo": (170, 136, 72),
    "paper": (236, 228, 204), "wood": (132, 96, 60), "wood_lo": (92, 64, 40),
    "tree": (52, 132, 74), "tree_hi": (86, 176, 102), "tree_lo": (36, 94, 56), "trunk": (96, 68, 42),
    "pine": (46, 120, 92), "pine_hi": (76, 160, 122),
    "sky": (176, 208, 238), "sky_hi": (206, 228, 248), "cloud": (244, 248, 254), "cloud_lo": (224, 236, 246),
    "sand_arena": (224, 196, 130), "sand_arena_lo": (198, 172, 108),
    "seat": (126, 128, 142), "seat_hi": (160, 164, 178), "seat_lo": (88, 92, 106),
    "awning_b": (72, 140, 190), "awning_r": (196, 84, 72), "awning_g": (72, 150, 100), "awning_y": (214, 176, 88),
    "crystal": (150, 210, 246),
}

FONT_PATH = r"C:\Windows\Fonts\simsun.ttc"


def font(size):
    try:
        return ImageFont.truetype(FONT_PATH, size)
    except Exception:
        return ImageFont.load_default()


# ---------------------------------------------------------------- 精灵（ASCII，自动描边 + 投影）

SPR = {
    "house": [
        "....RRRRRRRR....",
        "...RRRRRRRRRR...",
        "..RRRRRRRRRRRR..",
        ".RRRRRRRRRRRRRR.",
        "..WWWWWWWWWWWW..",
        "..WWDDWWWWDDWW..",
        "..WWDDWWWWDDWW..",
        "..WWWWWWWWWWWW..",
        "..WWWWDDDDWWWW..",
        "..WWWWDDDDWWWW..",
        "..WWWWWWWWWWWW..",
    ],
    "hall": [
        "......RRRRRRRR......",
        "....RRRRRRRRRRRR....",
        "...RRRRRRRRRRRRRR...",
        "..RRRRRRRRRRRRRRRR..",
        ".GGGGGGGGGGGGGGGGGG.",
        "..WWWWWWWWWWWWWWWW..",
        "..WWDDWWWWWWWWDDWW..",
        "..WWDDWWWWWWWWDDWW..",
        "..WWWWWWWWWWWWWWWW..",
        "..WWWWWWDDDDWWWWWW..",
        "..WWWWWWDDDDWWWWWW..",
        "..WWWWWWDDDDWWWWWW..",
        "..WWWWWWWWWWWWWWWW..",
    ],
    "tower": [
        ".......RRRR.......",
        "......RRRRRR......",
        ".....RRRRRRRR.....",
        "....SSSSSSSSSS....",
        "....SWWWWWWWWS....",
        "....SWWWWWWWWS....",
        "....SSSSSSSSSS....",
        "....SWWWWWWWWS....",
        "....SWWWWWWWWS....",
        "....SSSSSSSSSS....",
        "....SWWWWWWWWS....",
        "....SWWWWWWWWS....",
        "....SSSSSSSSSS....",
        ".....SSSSSSSS.....",
        ".....SSSSSSSS.....",
        ".....SSSSSSSS.....",
        "....SSSSSSSSSS....",
    ],
    "gate": [
        "..RRRRRRRRRRRRRRRRRR..",
        ".RRRRRRRRRRRRRRRRRRRR.",
        "..SSSSSSSSSSSSSSSSSS..",
        "..SS....SSSSSS....SS..",
        "..SS....SSSSSS....SS..",
        "..SS....SSSSSS....SS..",
        "..SS....SSSSSS....SS..",
        "..SS....SSSSSS....SS..",
        ".SSSS...SSSSSS...SSSS.",
    ],
    "pavilion": [
        ".......RRRR.......",
        "......RRRRRR......",
        ".....RRRRRRRR.....",
        "....RRRRRRRRRR....",
        "...RRRRRRRRRRRR...",
        "....SSSSSSSSSS....",
        "....S........S....",
        "....S........S....",
        "....S........S....",
        "....S........S....",
        "...SSSSSSSSSSSS...",
    ],
    "statue": [
        ".......GG.........",
        "......GGGG........",
        ".......GG.........",
        "......SSSS........",
        ".....SSSSSS.......",
        ".......SS.........",
        ".......SS.........",
        "......SSSS........",
        ".....SSSSSS.......",
        "......SSSS........",
        "......SSSS........",
        ".....SSSSSS.......",
        "....SSSSSSSS......",
        "...SSSSSSSSSS.....",
        "..SSSSSSSSSSSS....",
    ],
    "crate": [
        "..TTTTTT..",
        "..TLLLLT..",
        "..TLLLLT..",
        "..TTTTTT..",
    ],
    "lotus": [
        "....PP....",
        "...PPPP...",
        "..PPLLPP..",
        "...PPPP...",
        "....PP....",
    ],
    "reeds": [
        ".....G.G....",
        "....GG.GG...",
        "....GG.GG...",
        ".....G.G....",
        ".....GGG....",
    ],
    "flag": [
        "..TT............",
        "..TFFFFF........",
        "..TFFFFFFF......",
        "..TFFFFF........",
        "..T.............",
        "..T.............",
        "..T.............",
        "..T.............",
    ],
    "lamp": [
        "......YY......",
        ".....YYYY.....",
        "......YY......",
        "......TT......",
        "......TT......",
        "......TT......",
        "......TT......",
        ".....TTTT.....",
    ],
    "dummy": [
        "....TTTT....",
        "...TTTTTT...",
        "..TT....TT..",
        "..TT....TT..",
        "...TTTTTT...",
        "....TTTT....",
        ".....TT.....",
        ".....TT.....",
        "....TTTT....",
    ],
    "stall": [
        "..AAAAAAAAAAAA..",
        ".ABABABABABABAB.",
        "..AAAAAAAAAAAA..",
        "..T..........T..",
        "..T..........T..",
        "..TTTTTTTTTTTT..",
        "..TLLLLLLLLLLT..",
        "..TTTTTTTTTTTT..",
    ],
}


def make_pal():
    return {
        "R": C["roof"], "W": C["paper"], "D": C["wood_lo"], "S": C["stone"], "G": C["gold"],
        "T": C["wood_lo"], "L": C["wood"], "P": (244, 170, 206), "G": C["gold"],
        "F": C["roof_hi"], "Y": (255, 232, 150), "A": C["awning_r"], "B": C["paper"],
    }


PAL = make_pal()


class Scene:
    def __init__(self):
        self.img = Image.new("RGB", (W, H), C["grass"])
        self.d = ImageDraw.Draw(self.img)
        self.blocked = [[False] * PW for _ in range(PH)]

    # --- 基础绘制
    def rect(self, tx, ty, w, h, col):
        self.d.rectangle([tx * TS, ty * TS, (tx + w) * TS - 1, (ty + h) * TS - 1], fill=col)

    def box(self, x, y, w, h, col):
        self.d.rectangle([x, y, x + w - 1, y + h - 1], fill=col)

    def ellipse(self, cx, cy, rx, ry, fill=None, outline=None, width=1):
        self.d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=fill, outline=outline, width=width)

    def px(self, x, y, col):
        if 0 <= x < W and 0 <= y < H:
            self.img.putpixel((x, y), col)

    def block(self, tx, ty, w=1, h=1):
        for y in range(ty, ty + h):
            for x in range(tx, tx + w):
                if 0 <= x < PW and 0 <= y < PH:
                    self.blocked[y][x] = True

    def ground(self, base, hi, lo):
        self.rect(0, 0, PW, PH, base)
        for ty in range(PH):
            for tx in range(PW):
                x, y = tx * TS, ty * TS
                if (tx * 3 + ty * 5) % 4 == 0:
                    self.box(x + 3, y + 5, 4, 1, hi)
                if (tx * 5 + ty * 3) % 5 == 0:
                    self.box(x + 9, y + 11, 3, 1, lo)
                if (tx + ty) % 7 == 0:
                    self.box(x + 12, y + 3, 2, 1, hi)

    def speckle(self, n, colors, w=2, h=1):
        for _ in range(n):
            x = random.randrange(W)
            y = random.randrange(H)
            self.box(x, y, random.choice([w, w, w + 1]), h, random.choice(colors))

    # --- 铺装
    def pave(self, tx, ty, w, h, base=None, seam=None, edge=None):
        base = base or C["plaza"]
        seam = seam or C["plaza_lo"]
        edge = edge or C["stone_lo"]
        x0, y0, x1, y1 = tx * TS, ty * TS, (tx + w) * TS - 1, (ty + h) * TS - 1
        self.d.rectangle([x0, y0, x1, y1], fill=base)
        for gx in range(tx, tx + w):
            self.box(gx * TS, y0, 1, y1 - y0 + 1, seam)
        for gy in range(ty, ty + h):
            self.box(x0, gy * TS, x1 - x0 + 1, 1, seam)
        if edge is not None:
            self.d.rectangle([x0, y0, x1, y1], outline=edge)
        self.block(tx, ty, w, h)

    def road(self, tx, ty, w, h):
        self.pave(tx, ty, w, h, C["plaza"], C["plaza_lo"], C["stone_lo"])
        # 中线纹
        if w >= 4:
            mid = tx * TS + (w * TS) // 2
            for yy in range(ty * TS + 6, (ty + h) * TS - 4, 14):
                self.box(mid - 1, yy, 3, 6, C["plaza_hi"])
        if h >= 4:
            mid = ty * TS + (h * TS) // 2
            for xx in range(tx * TS + 6, (tx + w) * TS - 4, 14):
                self.box(xx, mid - 1, 6, 3, C["plaza_hi"])

    # --- 水面
    def water(self, cx, cy, rx, ry, deep, mid, shore=None, foam=True):
        for ty in range(PH):
            for tx in range(PW):
                dx = (tx + 0.5 - cx / TS) / (rx / TS)
                dy = (ty + 0.5 - cy / TS) / (ry / TS)
                dist = dx * dx + dy * dy
                if dist < 0.72:
                    self.rect(tx, ty, 1, 1, deep)
                    self.block(tx, ty)
                elif dist < 1.0:
                    self.rect(tx, ty, 1, 1, mid)
                    self.block(tx, ty)
                elif dist < 1.1 and shore:
                    self.rect(tx, ty, 1, 1, shore)
        if foam:
            for ty in range(PH):
                for tx in range(PW):
                    if self.blocked[ty][tx] and (tx + ty * 2) % 3 == 0:
                        self.box(tx * TS + 3, ty * TS + 6, 8, 1, C["foam"])
                        self.box(tx * TS + 7, ty * TS + 11, 6, 1, C["foam"])

    # --- 精灵
    def sprite(self, name, tx, ty, pal=None, dx=0, dy=0, shadow=True, tint=None):
        pal = pal or PAL
        rows = SPR[name]
        sx, sy = tx * TS + dx, ty * TS + dy
        pts = {}
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch != ".":
                    col = pal.get(ch, C["ink"])
                    if tint and ch in tint:
                        col = tint[ch]
                    pts[(x, y)] = col
        if not pts:
            return
        if shadow:
            w = max(p[0] for p in pts) + 1
            self.d.ellipse([sx + 2, sy + len(rows) - 3, sx + w - 2, sy + len(rows) + 1], fill=(0, 0, 0))
        for (x, y) in pts:
            for nx in (x - 1, x, x + 1):
                for ny in (y - 1, y, y + 1):
                    if (nx, ny) not in pts:
                        xx, yy = sx + nx, sy + ny
                        if 0 <= xx < W and 0 <= yy < H:
                            self.img.putpixel((xx, yy), C["ink"])
        for (x, y), col in pts.items():
            xx, yy = sx + x, sy + y
            if 0 <= xx < W and 0 <= yy < H:
                self.img.putpixel((xx, yy), col)

    def tree(self, tx, ty, dx=0, dy=0, big=True):
        """圆冠树：三层椭圆树冠 + 树干。"""
        x, y = tx * TS + dx, ty * TS + dy
        w, h = (22, 24) if big else (16, 17)
        self.d.ellipse([x - w // 2 + 2, y + h - 10, x + w // 2 - 2, y + h - 4], fill=(0, 0, 0))
        self.box(x - 3, y + h - 14, 6, 11, C["trunk"])
        self.box(x - 3, y + h - 14, 2, 11, (68, 48, 30))
        # 描边圆冠
        for rr, col in [((w + 6, h + 4), C["ink"]), ((w + 2, h), C["tree_lo"]), ((w - 2, h - 4), C["tree"])]:
            self.d.ellipse([x - rr[0] // 2, y - rr[1] // 2, x + rr[0] // 2, y + rr[1] // 2], fill=col)
        self.d.ellipse([x - w // 4 - 2, y - h // 3, x + w // 4 - 2, y - h // 3 + 5], fill=C["tree_hi"])
        self.d.ellipse([x + 1, y - h // 4, x + w // 4, y + 2], fill=C["tree_hi"])

    def pine(self, tx, ty, dx=0, dy=0):
        x, y = tx * TS + dx, ty * TS + dy
        self.d.ellipse([x - 6, y + 16, x + 6, y + 20], fill=(0, 0, 0))
        self.box(x - 2, y + 8, 4, 9, C["trunk"])
        for i, (w, yy) in enumerate([(16, 0), (20, 5), (24, 10)]):
            self.d.polygon([(x, y - 2 + yy), (x - w // 2, y + 10 + yy), (x + w // 2, y + 10 + yy)],
                           fill=C["pine"] if i else C["pine_hi"], outline=C["ink"])

    def label(self, text, x, y, size, fill, anchor=None):
        f = font(size)
        for ox, oy in ((1, 0), (-1, 0), (0, 1), (0, -1), (2, 2)):
            self.d.text((x + ox, y + oy), text, font=f, fill=C["ink"])
        self.d.text((x, y), text, font=f, fill=fill)


# ---------------------------------------------------------------- 各区域绘制

def sky_and_skycity(c):
    """顶部云海 + 天空之城浮岛。"""
    for ty in range(0, 6):
        col = C["sky"] if ty < 3 else C["sky_hi"]
        c.rect(0, ty, PW, 1, col)
    for _ in range(60):
        x = random.randrange(-20, W)
        y = random.randrange(0, 6 * TS - 12)
        w = random.randrange(26, 70)
        h = random.randrange(8, 18)
        c.d.ellipse([x, y, x + w, y + h], fill=C["cloud"] if random.random() < 0.7 else C["cloud_lo"])
    cx, cy = 52 * TS, 42
    rx, ry = int(8.6 * TS), int(1.9 * TS)
    # 云托
    c.d.ellipse([cx - rx - 12, cy - ry + 6, cx + rx + 12, cy + ry + 18], fill=C["cloud"])
    c.d.ellipse([cx - rx - 4, cy - ry + 2, cx + rx + 4, cy + ry + 12], fill=C["cloud_lo"])
    # 浮岛与岛底倒锥岩石
    c.d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=C["grass"], outline=C["ink"], width=3)
    c.d.ellipse([cx - rx + 8, cy - ry + 5, cx + rx - 8, cy + ry - 8], fill=C["grass_hi"])
    for k in range(5):
        w = int(rx * (1 - k * 0.19))
        c.box(cx - w, cy + ry - 2 + k * 5, w * 2, 5, C["stone_lo"] if k % 2 == 0 else C["stone"])
    c.box(cx - rx + 10, cy + ry - 4, rx * 2 - 20, 3, C["stone"])
    # 神殿、塔、树
    c.sprite("pavilion", 51, 0, dy=2, tint={"R": C["gold"]})
    c.sprite("pavilion", 53, 0, dy=2)
    c.sprite("tower", 47, 0, dy=2)
    c.sprite("tower", 57, 0, dy=2)
    for tx, ty in [(43, 1), (45, 2), (59, 1), (60, 2), (49, 0)]:
        c.tree(tx, ty, dx=random.randrange(-3, 4), dy=random.randrange(-2, 2), big=False)
    # 光梯：浮岛 → 城内
    for yy in range(cy + ry + 4, 6 * TS + 2, 8):
        c.box(cx - 5, yy, 10, 3, (214, 236, 250))
        c.box(cx - 2, yy + 3, 4, 4, C["gold"])
    c.d.ellipse([cx - 14, 6 * TS - 6, cx + 14, 6 * TS + 8], fill=C["gold"], outline=C["ink"])
    c.label("天空之城", 41 * TS, 24, 15, (236, 240, 255))


def palette_shift(ch, col):
    pal = dict(PAL)
    pal[ch] = col
    return pal


# ---------------------------------------------------------------- 大型建筑（程序化像素楼）

def big_hall(c, tx, ty, tw, th, roof=None, roof_hi=None, accent=None):
    """重檐大殿：台基、立柱、纸窗、门洞与双层屋顶。"""
    roof = roof or C["roof"]
    roof_hi = roof_hi or C["roof_hi"]
    accent = accent or C["gold"]
    x0, y0, w, h = tx * TS, ty * TS, tw * TS, th * TS
    c.d.ellipse([x0 - 6, y0 + h - 12, x0 + w + 6, y0 + h + 8], fill=(0, 0, 0))
    ph = 14
    wall_top = y0 + int(h * 0.42)
    wall_bot = y0 + h - ph
    # 台基与台阶
    c.box(x0 - 4, wall_bot, w + 8, ph, C["stone"])
    c.box(x0 - 4, wall_bot, w + 8, 3, C["stone_hi"])
    c.box(x0 - 4, y0 + h - 3, w + 8, 3, C["stone_lo"])
    c.box(x0 + w // 2 - 18, y0 + h - 4, 36, 9, C["stone_hi"])
    c.box(x0 + w // 2 - 14, y0 + h - 4, 28, 2, C["stone_lo"])
    # 墙身与立柱
    c.box(x0 + 10, wall_top, w - 20, wall_bot - wall_top, C["paper"])
    c.d.rectangle([x0 + 10, wall_top, x0 + w - 11, wall_bot - 1], outline=C["wood_lo"])
    n = max(3, tw // 2)
    for i in range(n + 1):
        cx = x0 + 12 + int(i * (w - 24) / n)
        c.box(cx - 2, wall_top, 4, wall_bot - wall_top, C["wood"])
        c.box(cx - 2, wall_top, 4, 4, C["wood_lo"])
    # 门洞
    dx = x0 + w // 2
    c.box(dx - 13, wall_bot - 26, 26, 26, C["wood_lo"])
    c.box(dx - 9, wall_bot - 22, 18, 22, (56, 38, 24))
    c.box(dx - 1, wall_bot - 22, 2, 22, C["wood"])
    # 重檐屋顶
    c.d.polygon([(x0 - 8, wall_top + 4), (x0 + w + 8, wall_top + 4),
                 (x0 + w - 12, wall_top - 14), (x0 + 12, wall_top - 14)],
                fill=roof_hi, outline=C["ink"])
    c.d.polygon([(x0 + 16, wall_top - 14), (x0 + w - 16, wall_top - 14),
                 (x0 + w - 34, wall_top - 30), (x0 + 34, wall_top - 30)],
                fill=roof, outline=C["ink"])
    c.box(x0 + 34, wall_top - 34, w - 68, 6, accent)
    c.box(x0 + 28, wall_top - 40, 8, 12, accent)
    c.box(x0 + w - 36, wall_top - 40, 8, 12, accent)
    c.box(x0 + 16, wall_top - 12, w - 32, 2, (255, 214, 170))
    # 匾额
    c.box(dx - 13, wall_top + 4, 26, 11, accent)
    c.box(dx - 10, wall_top + 6, 20, 7, C["roof_lo"])


def big_tower(c, tx, ty, tw, th, roof=None, roof_hi=None, accent=None):
    """高塔：塔刹、多层飞檐与窗带。"""
    roof = roof or C["roof"]
    roof_hi = roof_hi or C["roof_hi"]
    accent = accent or C["gold"]
    x0, y0, w, h = tx * TS, ty * TS, tw * TS, th * TS
    c.d.ellipse([x0 - 4, y0 + h - 10, x0 + w + 4, y0 + h + 6], fill=(0, 0, 0))
    body_top = y0 + 22
    c.box(x0 + 4, body_top, w - 8, h - 28, C["stone_hi"])
    c.box(x0 + 4, body_top, 3, h - 28, C["stone"])
    c.box(x0 + w - 9, body_top, 5, h - 28, C["stone"])
    c.box(x0 + 2, y0 + h - 8, w - 4, 8, C["stone_lo"])
    c.box(x0 + 2, y0 + h - 8, w - 4, 2, C["stone"])
    tiers = max(2, int((h - 34) / 44))
    span = max(1, (h - 40) // tiers)
    for i in range(tiers):
        yy = body_top + 10 + i * span
        c.box(x0 + 11, yy + 14, w - 22, 13, (120, 196, 228))
        c.box(x0 + 11, yy + 14, w - 22, 3, (196, 236, 250))
        c.box(x0 + w // 2 - 3, yy + 14, 6, 13, C["stone"])
        c.box(x0 - 4, yy, w + 8, 7, roof)
        c.box(x0 - 4, yy, w + 8, 2, roof_hi)
        c.box(x0 + 6, yy - 5, w - 12, 5, roof_hi)
        c.box(x0 - 4, yy + 7, w + 8, 1, C["ink"])
    # 塔刹
    cx = x0 + w // 2
    c.d.polygon([(cx, y0 + 4), (cx - 14, y0 + 24), (cx + 14, y0 + 24)], fill=roof_hi, outline=C["ink"])
    c.box(cx - 2, y0 - 2, 4, 14, accent)
    c.d.ellipse([cx - 6, y0 - 10, cx + 6, y0 + 2], fill=accent, outline=C["ink"])
    c.box(x0 - 6, body_top - 2, w + 12, 8, roof)
    c.box(x0 - 6, body_top - 2, w + 12, 2, roof_hi)


def big_gate(c, tx, ty, tw=5, th=3, roof=None):
    """牌坊式门楼。"""
    roof = roof or C["roof"]
    x0, y0, w, h = tx * TS, ty * TS, tw * TS, th * TS
    c.d.ellipse([x0 - 4, y0 + h - 8, x0 + w + 4, y0 + h + 4], fill=(0, 0, 0))
    pil = w // 5
    for px in (x0, x0 + w - pil):
        c.box(px, y0 + 14, pil, h - 14, C["wood"])
        c.box(px, y0 + 14, 3, h - 14, C["wood_lo"])
        c.box(px - 2, y0 + h - 6, pil + 4, 6, C["stone"])
        c.box(px - 2, y0 + h - 6, pil + 4, 2, C["stone_hi"])
    c.box(x0 - 2, y0 + 12, w + 4, 8, roof)
    c.box(x0 - 2, y0 + 12, w + 4, 2, C["roof_hi"])
    c.box(x0, y0 + 2, w, 8, roof)
    c.box(x0 - 5, y0, w + 10, 5, C["roof_hi"])
    c.box(x0 - 5, y0, w + 10, 1, C["ink"])
    c.box(x0 + w // 2 - 14, y0 + 14, 28, 10, C["gold"])
    c.box(x0 + w // 2 - 11, y0 + 16, 22, 6, C["roof_lo"])


def big_shop(c, tx, ty, awning=None):
    """沿街商铺：红瓦、条纹雨棚与招牌。"""
    awning = awning or C["awning_r"]
    x0, y0 = tx * TS, ty * TS
    w, h = 30, 30
    c.d.ellipse([x0 - 2, y0 + h - 6, x0 + w + 2, y0 + h + 4], fill=(0, 0, 0))
    c.d.polygon([(x0 - 2, y0 + 12), (x0 + w + 2, y0 + 12), (x0 + w - 4, y0), (x0 + 4, y0)],
                fill=C["roof_hi"], outline=C["ink"])
    c.box(x0 + 4, y0, w - 8, 2, C["roof"])
    c.box(x0 + 2, y0 + 12, w - 4, h - 14, C["paper"])
    c.d.rectangle([x0 + 2, y0 + 12, x0 + w - 3, y0 + h - 3], outline=C["wood_lo"])
    for i in range(0, w - 4, 6):
        col = awning if (i // 6) % 2 == 0 else C["paper"]
        c.box(x0 + 2 + i, y0 + 14, 4, 10, col)
    c.box(x0 + 2, y0 + 13, w - 4, 1, C["ink"])
    c.box(x0 + 2, y0 + 24, w - 4, 1, C["ink"])
    c.box(x0 + w // 2 - 5, y0 + 21, 10, h - 23, C["wood_lo"])
    c.box(x0 + w // 2 - 8, y0 + 3, 16, 6, C["gold"])
    c.box(x0 + w // 2 - 6, y0 + 4, 12, 4, C["roof_lo"])


def city_wall(c):
    """城墙：2..65 × 6..41，四门开口。"""
    x0, y0, x1, y1 = 2, 6, 65, 41

    def wall_tile(tx, ty):
        x, y = tx * TS, ty * TS
        c.rect(tx, ty, 1, 1, C["stone_lo"])
        c.box(x, y, TS, 5, C["stone"])
        c.box(x, y, TS, 2, C["stone_hi"])
        c.box(x + 2, y + 6, TS - 4, 6, C["stone"])
        if tx % 2 == 0:
            c.box(x + 2, y - 2, 5, 5, C["stone_hi"])
            c.box(x + 2, y - 2, 5, 1, C["ink"])
        c.box(x + TS - 1, y, 1, TS, C["stone_lo"])
        c.box(x, y + TS - 1, TS, 1, C["ink"])

    for tx in range(x0, x1 + 1):
        if not (32 <= tx <= 35):
            wall_tile(tx, y0)
        if not (32 <= tx <= 35):
            wall_tile(tx, y1)
    for ty in range(y0, y1 + 1):
        if not (21 <= ty <= 24):
            wall_tile(x0, ty)
            wall_tile(x1, ty)
    c.block(x0, y0, x1 - x0 + 1, 1)
    c.block(x0, y1, x1 - x0 + 1, 1)
    c.block(x0, y0, 1, y1 - y0 + 1)
    c.block(x1, y0, 1, y1 - y0 + 1)

    # 四门：门楼 + 开口
    # 南门 / 北门
    for gx in (32,):
        c.rect(gx, 41, 4, 1, C["plaza"])
        c.sprite("gate", gx, 40, dy=-2)
        c.label("南门", gx * TS + 6, 42 * TS + 1, 12, (240, 230, 200))
        c.rect(gx, 6, 4, 1, C["plaza"])
        c.sprite("gate", gx, 5, dy=-2)
        c.label("北门", gx * TS + 6, 4 * TS, 12, (240, 230, 200))
    # 东西门
    for gy in (21,):
        c.rect(2, gy, 1, 4, C["plaza"])
        c.rect(65, gy, 1, 4, C["plaza"])
        c.label("西门", 0, gy * TS + 20, 12, (240, 230, 200))
        c.label("东门", 63 * TS - 2, gy * TS + 20, 12, (240, 230, 200))


def avenues_and_plaza(c):
    # 主干道（南北）与横街（东西）
    c.road(32, 7, 4, 34)
    c.road(3, 21, 62, 4)
    # 中央广场
    cx, cy = 33.5 * TS, 22.5 * TS
    c.d.ellipse([cx - 7.4 * TS, cy - 6.4 * TS, cx + 7.4 * TS, cy + 6.4 * TS], fill=C["stone_lo"])
    c.d.ellipse([cx - 7.0 * TS, cy - 6.0 * TS, cx + 7.0 * TS, cy + 6.0 * TS], fill=C["plaza_hi"])
    c.d.ellipse([cx - 5.6 * TS, cy - 4.8 * TS, cx + 5.6 * TS, cy + 4.8 * TS], fill=C["plaza"], outline=C["plaza_lo"])
    for i in range(12):
        a = i * math.pi / 6
        x1, y1 = cx + math.cos(a) * 2.2 * TS, cy + math.sin(a) * 1.9 * TS
        x2, y2 = cx + math.cos(a) * 4.6 * TS, cy + math.sin(a) * 4.0 * TS
        c.d.line([x1, y1, x2, y2], fill=C["plaza_lo"], width=2)
    # 喷泉 / 海神像
    c.d.ellipse([cx - 30, cy - 26, cx + 30, cy + 26], fill=C["stone"], outline=C["ink"], width=2)
    c.d.ellipse([cx - 24, cy - 20, cx + 24, cy + 20], fill=C["water_mid"], outline=C["water_lo"], width=2)
    c.sprite("statue", 33, 21, dx=1, dy=-10)
    c.box(cx - 16, cy + 14, 32, 5, C["stone_hi"])
    # 广场四角灯柱
    for ang in (45, 135, 225, 315):
        a = math.radians(ang)
        c.sprite("lamp", int(33.5 + math.cos(a) * 6.0), int(22.5 + math.sin(a) * 5.0))
    c.label("中央广场", 30 * TS + 6, 24 * TS + 6, 12, (250, 244, 220))


def academy(c):
    """西北：史莱克学院（海神阁、教学楼、学院广场、校门）。"""
    # 海神阁：主殿 + 双塔
    big_hall(c, 6, 8, 12, 6)
    big_tower(c, 4, 7, 3, 10)
    big_tower(c, 17, 7, 3, 10)
    c.label("海神阁", 8 * TS + 2, 14 * TS + 5, 13, C["gold"])
    # 教学楼
    big_hall(c, 22, 9, 8, 5, roof=C["roof"], roof_hi=C["roof_hi"])
    c.label("教学楼", 23 * TS, 13 * TS + 8, 10, (250, 244, 220))
    # 学院广场
    c.pave(5, 16, 24, 3, C["plaza_hi"], C["plaza"], C["stone_lo"])
    c.sprite("flag", 7, 16, tint={"F": C["awning_b"]})
    c.sprite("flag", 26, 16, tint={"F": C["awning_b"]})
    c.tree(28, 16, dx=0, dy=-2, big=False)
    c.tree(29, 14, dx=-4, dy=-4, big=False)
    c.tree(27, 11, dx=2, dy=-2, big=False)
    # 校门牌坊（朝南）
    big_gate(c, 19, 18, 5, 3)
    c.label("史莱克学院", 4 * TS + 2, 7 * TS - 4, 15, (236, 246, 224))


def sea_god_lake(c):
    """西南：海神湖（湖心岛、栈桥、石桥）。"""
    cx, cy = 15.5 * TS, 32.5 * TS
    rx, ry = 11.2 * TS, 6.3 * TS
    c.d.ellipse([cx - rx - 10, cy - ry - 10, cx + rx + 10, cy + ry + 10], fill=C["sand_lo"], outline=C["ink"], width=2)
    c.water(cx, cy, rx, ry, C["water_deep"], C["water_mid"], shore=C["sand"], foam=True)
    for _ in range(26):
        a = random.uniform(0, 2 * math.pi)
        rr = random.uniform(0.25, 0.9)
        x = int(cx + math.cos(a) * rx * rr)
        y = int(cy + math.sin(a) * ry * rr)
        c.box(x, y, random.choice([6, 9, 12]), 1, C["foam"])
    # 湖心岛（海神岛）
    c.d.ellipse([cx - 62, cy - 40, cx + 62, cy + 40], fill=C["sand"], outline=C["ink"], width=2)
    c.d.ellipse([cx - 54, cy - 33, cx + 54, cy + 33], fill=C["grass"], outline=C["tree_lo"], width=2)
    c.sprite("pavilion", 14, 31, dy=-8, tint={"R": C["roof_hi"]})
    c.tree(13, 33, dx=0, dy=-4, big=False)
    c.tree(18, 32, dx=2, dy=-2, big=False)
    c.label("海神岛", 14 * TS, 30 * TS - 2, 9, (255, 246, 220))
    # 北岸栈桥 → 湖心岛
    for i in range(8):
        yy = 24 * TS + 10 + i * 8
        c.box(cx - 13, yy, 26, 6, C["wood"] if i % 2 == 0 else C["wood_lo"])
        c.box(cx - 13, yy, 26, 1, C["ink"])
    # 东岸石桥
    c.box(26 * TS - 4, cy - 12, 3 * TS + 6, 24, C["stone"])
    c.box(26 * TS - 4, cy - 12, 3 * TS + 6, 3, C["stone_hi"])
    c.box(26 * TS - 4, cy - 12, 3, 24, C["stone_lo"])
    for i in range(6):
        c.box(26 * TS - 4 + i * 10, cy - 10, 3, 20, C["stone_lo"])
    # 荷花与芦苇
    for tx, ty in [(7, 30), (10, 36), (20, 36), (23, 30), (9, 33), (22, 34), (17, 38)]:
        c.sprite("lotus", tx, ty)
    for tx, ty in [(5, 27), (6, 34), (24, 37), (25, 28), (19, 26)]:
        c.sprite("reeds", tx, ty)
    c.label("海神湖", 6 * TS, 37 * TS + 2, 14, (200, 236, 255))


def spirit_tower(c):
    """北侧偏东：传灵塔与环形广场。"""
    cx, cy = 41.5 * TS, 13.0 * TS
    c.d.ellipse([cx - 4.0 * TS, cy - 3.4 * TS, cx + 4.0 * TS, cy + 3.4 * TS], fill=C["stone_lo"], outline=C["ink"], width=2)
    c.d.ellipse([cx - 3.5 * TS, cy - 2.9 * TS, cx + 3.5 * TS, cy + 2.9 * TS], fill=C["plaza"], outline=C["plaza_lo"])
    for i in range(8):
        a = i * math.pi / 4
        c.d.line([cx + math.cos(a) * 2.0 * TS, cy + math.sin(a) * 1.6 * TS,
                  cx + math.cos(a) * 3.2 * TS, cy + math.sin(a) * 2.6 * TS], fill=C["plaza_lo"], width=2)
    big_tower(c, 40, 7, 3, 11)
    c.label("传灵塔", 37 * TS - 6, 7 * TS + 2, 13, (240, 232, 255))


def auction_house(c):
    """拍卖行（传灵塔与唐门之间）。"""
    big_hall(c, 45, 10, 5, 5, roof=C["roof_hi"], roof_hi=C["roof"])
    c.label("拍卖行", 45 * TS + 4, 8 * TS, 11, (250, 236, 196))


def tang_sect(c):
    """东北：唐门（大殿、演武场、木人桩、牌坊）。"""
    big_hall(c, 51, 8, 12, 6, roof=C["roof"], roof_hi=C["roof_hi"])
    c.label("唐门", 52 * TS, 7 * TS - 2, 15, (255, 224, 210))
    # 演武场
    c.pave(48, 15, 15, 4, C["plaza"], C["plaza_lo"], C["stone_lo"])
    c.sprite("flag", 49, 15, tint={"F": C["roof_hi"]})
    c.sprite("flag", 61, 15, tint={"F": C["roof_hi"]})
    for tx, ty in [(49, 16), (51, 17), (58, 16), (60, 17), (62, 16)]:
        c.sprite("dummy", tx, ty)
    # 牌坊
    big_gate(c, 53, 19, 5, 3)


def colosseum(c):
    """东南：斗兽场（中心 52,31，外径 9.6×5.9 格）。"""
    cx, cy = 52 * TS, 31 * TS
    rx, ry = int(9.6 * TS), int(5.9 * TS)
    c.d.ellipse([cx - rx - 8, cy - ry - 4, cx + rx + 8, cy + ry + 12], fill=(0, 0, 0))
    c.d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=C["stone"], outline=C["ink"], width=3)
    c.d.ellipse([cx - rx + 8, cy - ry + 8, cx + rx - 8, cy + ry - 8], fill=C["seat_hi"], outline=C["ink"], width=2)
    c.d.ellipse([cx - rx + 20, cy - ry + 18, cx + rx - 20, cy + ry - 18], fill=C["seat"], outline=C["ink"], width=2)
    c.d.ellipse([cx - rx + 30, cy - ry + 26, cx + rx - 30, cy + ry - 26], fill=C["seat_lo"])
    for i in range(24):
        a = i * 2 * math.pi / 24
        x1, y1 = cx + math.cos(a) * (rx - 30), cy + math.sin(a) * (ry - 26)
        x2, y2 = cx + math.cos(a) * (rx - 8), cy + math.sin(a) * (ry - 8)
        c.d.line([x1, y1, x2, y2], fill=C["seat_lo"], width=2)
    c.d.ellipse([cx - rx + 46, cy - ry + 34, cx + rx - 46, cy + ry - 34],
                fill=C["sand_arena"], outline=C["ink"], width=3)
    c.d.ellipse([cx - rx + 62, cy - ry + 46, cx + rx - 62, cy + ry - 46], fill=(236, 210, 150))
    c.d.ellipse([cx - 14, cy - 9, cx + 14, cy + 9], fill=C["sand_arena_lo"], outline=C["roof_lo"])
    c.box(cx - 2, cy - 8, 4, 16, C["gold"])
    c.d.arc([cx - rx + 8, cy - ry + 8, cx + rx - 8, cy + ry - 8], 180, 360, fill=C["stone_hi"], width=2)
    for gy, yy in [(25, cy - ry - 6), (37, cy + ry - 8)]:
        c.box(cx - 30, yy, 60, 12, C["stone_lo"])
        c.box(cx - 30, yy, 60, 3, C["stone_hi"])
        c.box(cx - 20, yy + 3, 40, 12, C["ink"])
        c.d.arc([cx - 20, yy - 6, cx + 20, yy + 14], 180, 360, fill=C["gold"], width=3)
    for ang in (30, 90, 150, 210, 270, 330):
        a = math.radians(ang)
        tx = int(cx / TS + math.cos(a) * 9.2)
        ty = int(cy / TS + math.sin(a) * 5.7)
        c.sprite("flag", tx, ty, tint={"F": C["awning_r"]})
    c.label("斗兽场", 48 * TS, 37 * TS - 2, 15, (255, 224, 196))


def shops(c):
    """中轴两侧：商铺街（整齐的铺面与小摊）。"""
    cols = ["awning_r", "awning_b", "awning_g", "awning_y"]
    rows = [26, 29, 32, 35]
    for i, ty in enumerate(rows):
        big_shop(c, 29, ty, C[cols[i]])
        big_shop(c, 38, ty, C[cols[(i + 2) % 4]])
        c.sprite("stall", 27, ty + 1, tint={"A": C[cols[(i + 1) % 4]]})
        c.sprite("stall", 40, ty + 1, tint={"A": C[cols[(i + 3) % 4]]})
    c.sprite("crate", 31, 38)
    c.sprite("crate", 37, 38)
    c.label("商铺街", 36 * TS, 25 * TS + 2, 12, (255, 236, 190))


def greenery(c):
    # 城外树木（西、东、南边缘）
    for tx, ty in [(0, 8), (0, 14), (0, 30), (0, 36), (1, 12), (1, 32), (1, 39),
                   (66, 9), (66, 15), (66, 30), (66, 36), (67, 12), (67, 33), (67, 39)]:
        c.tree(tx, ty, dx=random.randrange(-4, 5), dy=random.randrange(-6, 3), big=random.random() < 0.6)
    for tx, ty in [(3, 42), (8, 42), (14, 42), (22, 42), (26, 42), (40, 42), (46, 42), (54, 42), (61, 42), (64, 42)]:
        c.tree(tx, ty, dx=random.randrange(-4, 5), dy=random.randrange(-2, 2), big=random.random() < 0.5)
    # 灯柱
    for ty in (8, 12, 16, 20, 26, 30, 34, 38):
        c.sprite("lamp", 32, ty, dx=-8, dy=-2)
        c.sprite("lamp", 35, ty, dx=2, dy=-2)
    for tx in (6, 12, 18, 24, 42, 48, 54, 60):
        c.sprite("lamp", tx, 21, dx=0, dy=-4)
    # 草地小花
    c.speckle(60, [(210, 200, 120), (236, 170, 180)], 1, 1)


def build():
    c = Scene()
    c.ground(C["grass"], C["grass_hi"], C["grass_lo"])
    c.speckle(420, [C["grass_hi"], C["grass_lo"], (96, 160, 82)], 2, 1)

    sky_and_skycity(c)
    avenues_and_plaza(c)
    academy(c)
    sea_god_lake(c)
    spirit_tower(c)
    auction_house(c)
    tang_sect(c)
    colosseum(c)
    shops(c)
    city_wall(c)
    greenery(c)

    c.img.save(OUT_PATH)
    c.img.resize((W * SCALE, H * SCALE), Image.NEAREST).save(OUT_PATH)
    print("saved", OUT_PATH, (W * SCALE, H * SCALE))


if __name__ == "__main__":
    build()
