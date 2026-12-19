# -*- coding: utf-8 -*-
"""生成十区世界 Boss 的像素形象（每区一张 72×96×4 帧待机循环精灵表）。

输出：
  public/art/bosses/<region>.png   每张 288×96（4 帧 × 72×96）
  public/art/bosses.html           十区 Boss 一览（CSS 精灵动画 + 设定）
  （深渊圣君的明细预览仍是 public/art/boss.html；它的精灵表沿用 boss-shenyuan.png）
用法：python tools/art/gen_region_bosses.py
"""
import math
import os
import shutil

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "public", "art", "bosses")
SRC_ART = os.path.join(ROOT, "public", "art")

W, H = 72, 96
FRAMES = 4
BOB = [0, 1, 1, 0]
INK = (16, 10, 24, 255)
WHITE = (248, 250, 253, 255)
GOLD = (240, 202, 110, 255)
GOLD_DK = (164, 122, 52, 255)


def r(d, x0, y0, x1, y1, c):
    d.rectangle([x0, y0, x1, y1], fill=c)


def e(d, cx, cy, rx, ry, c, outline=None, width=1):
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=c, outline=outline, width=width)


def p(d, pts, c, outline=None):
    d.polygon(pts, fill=c, outline=outline)


def ln(d, pts, c, w=1):
    d.line(pts, fill=c, width=w)


# ============================================================ 1. 武魂平原 · 守擂斗罗·狂狮
def draw_plain(phase):
    img, d = Image.new("RGBA", (W, H), (0, 0, 0, 0)), None
    d = ImageDraw.Draw(img)
    b = BOB[phase]
    GOLD_L = (250, 210, 110, 255)
    ORANGE = (226, 132, 44, 255)
    ORANGE_DK = (150, 76, 28, 255)
    TAN = (246, 206, 152, 255)
    TAN_DK = (190, 132, 84, 255)
    BROWN = (104, 62, 34, 255)
    BROWN_DK = (66, 36, 20, 255)
    RED = (224, 60, 56, 255)

    e(d, 36, 92, 26, 4, (0, 0, 0, 60))
    # 腿与战靴
    for x0 in (25, 37):
        r(d, x0, 74 + b, x0 + 9, 88 + b, BROWN)
        r(d, x0, 80 + b, x0 + 9, 84 + b, GOLD_DK)
        r(d, x0 - 2, 86 + b, x0 + 12, 92 + b, GOLD_DK)
        r(d, x0 - 1, 86 + b, x0 + 10, 88 + b, GOLD)
    # 躯干金甲
    r(d, 22, 46 + b, 50, 76 + b, GOLD_DK)
    r(d, 24, 48 + b, 48, 74 + b, GOLD)
    r(d, 24, 48 + b, 27, 74 + b, GOLD_L)
    r(d, 45, 50 + b, 48, 74 + b, GOLD_DK)
    r(d, 23, 60 + b, 49, 62 + b, ORANGE_DK)
    r(d, 33, 54 + b, 39, 62 + b, ORANGE)
    r(d, 35, 55 + b, 37, 61 + b, RED)
    r(d, 22, 68 + b, 50, 72 + b, BROWN_DK)
    r(d, 33, 68 + b, 39, 72 + b, GOLD_L)
    # 双臂 + 金拳
    for cx, sx in ((12, 1), (60, -1)):
        e(d, cx, 58 + b, 9, 13, TAN_DK, outline=INK)
        r(d, cx - 6, 50 + b, cx + 6, 54 + b, GOLD_DK)
        e(d, cx, 74 + b, 9, 8, GOLD, outline=INK)
        e(d, cx - 2, 72 + b, 4, 3, GOLD_L)
    # 鬃毛（放射尖刺）
    for i in range(16):
        a = i * math.pi * 2 / 16
        c1 = ORANGE if i % 2 == 0 else GOLD_DK
        p(d, [(36 + math.cos(a - 0.22) * 19, 27 + b + math.sin(a - 0.22) * 19),
              (36 + math.cos(a) * 31, 27 + b + math.sin(a) * 31),
              (36 + math.cos(a + 0.22) * 19, 27 + b + math.sin(a + 0.22) * 19)], c1, outline=INK)
    e(d, 36, 27 + b, 22, 21, ORANGE, outline=INK)
    e(d, 36, 27 + b, 18, 17, GOLD_L)
    # 耳
    e(d, 22, 14 + b, 5, 5, ORANGE, outline=INK)
    e(d, 50, 14 + b, 5, 5, ORANGE, outline=INK)
    # 脸
    e(d, 36, 28 + b, 14, 13, TAN, outline=INK)
    e(d, 36, 34 + b, 9, 7, (252, 228, 190, 255))
    # 眉眼（怒）
    ln(d, [(26, 22 + b), (33, 25 + b)], BROWN_DK, 2)
    ln(d, [(46, 22 + b), (39, 25 + b)], BROWN_DK, 2)
    r(d, 29, 26 + b, 33, 29 + b, WHITE)
    r(d, 39, 26 + b, 43, 29 + b, WHITE)
    r(d, 31, 26 + b, 32, 29 + b, RED)
    r(d, 41, 26 + b, 42, 29 + b, RED)
    r(d, 29, 26 + b, 33, 26 + b, BROWN_DK)
    r(d, 39, 26 + b, 43, 26 + b, BROWN_DK)
    # 鼻、嘴、獠牙
    p(d, [(33, 31 + b), (39, 31 + b), (36, 35 + b)], BROWN_DK)
    r(d, 31, 37 + b, 41, 38 + b, BROWN_DK)
    p(d, [(30, 38 + b), (32, 38 + b), (31, 42 + b)], WHITE)
    p(d, [(40, 38 + b), (42, 38 + b), (41, 42 + b)], WHITE)
    # 小王冠
    p(d, [(28, 13 + b), (30, 6 + b), (33, 11 + b), (36, 4 + b), (39, 11 + b), (42, 6 + b), (44, 13 + b)], GOLD, outline=INK)
    r(d, 34, 10 + b, 38, 12 + b, RED)
    return img


# ============================================================ 2. 星斗大森林 · 泰坦巨猿
def draw_forest(phase):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    b = BOB[phase]
    BROWN = (122, 82, 48, 255)
    BROWN_DK = (72, 46, 26, 255)
    BROWN_L = (176, 128, 82, 255)
    MOSS = (70, 138, 76, 255)
    RED = (240, 76, 64, 255)

    e(d, 36, 92, 30, 4, (0, 0, 0, 60))
    # 腿
    for x0 in (22, 38):
        r(d, x0, 76 + b, x0 + 12, 90 + b, BROWN_DK)
        r(d, x0 - 2, 86 + b, x0 + 15, 92 + b, BROWN_DK)
        r(d, x0, 84 + b, x0 + 13, 86 + b, MOSS)
    # 巨大躯干
    e(d, 36, 60 + b, 24, 25, BROWN, outline=INK)
    e(d, 36, 58 + b, 15, 17, BROWN_L)
    # 胸肌线
    ln(d, [(36, 46 + b), (36, 64 + b)], BROWN_DK, 2)
    ln(d, [(25, 54 + b), (36, 58 + b), (47, 54 + b)], BROWN_DK, 2)
    # 大臂 + 拳
    for cx in (10, 62):
        e(d, cx, 60 + b, 12, 19, BROWN, outline=INK)
        e(d, cx, 78 + b, 10, 9, BROWN_DK, outline=INK)
        r(d, cx - 6, 75 + b, cx + 6, 77 + b, BROWN_L)
        r(d, cx - 8, 80 + b, cx + 8, 83 + b, BROWN_L)
    # 肩上的苔藓
    p(d, [(12, 42 + b), (26, 36 + b), (30, 42 + b), (22, 48 + b), (10, 50 + b)], MOSS)
    p(d, [(60, 42 + b), (46, 36 + b), (42, 42 + b), (50, 48 + b), (62, 50 + b)], MOSS)
    # 头
    e(d, 36, 28 + b, 14, 12, BROWN, outline=INK)
    e(d, 36, 31 + b, 10, 8, BROWN_L)
    # 眉骨
    r(d, 26, 24 + b, 46, 26 + b, BROWN_DK)
    # 眼
    r(d, 30, 27 + b, 34, 30 + b, WHITE)
    r(d, 38, 27 + b, 42, 30 + b, WHITE)
    r(d, 32, 27 + b, 33, 30 + b, RED)
    r(d, 40, 27 + b, 41, 30 + b, RED)
    # 鼻、嘴、牙
    r(d, 34, 32 + b, 38, 34 + b, BROWN_DK)
    r(d, 29, 36 + b, 43, 39 + b, (52, 28, 18, 255))
    r(d, 31, 36 + b, 33, 40 + b, WHITE)
    r(d, 39, 36 + b, 41, 40 + b, WHITE)
    # 耳
    e(d, 22, 26 + b, 4, 5, BROWN_DK, outline=INK)
    e(d, 50, 26 + b, 4, 5, BROWN_DK, outline=INK)
    # 头顶毛
    r(d, 32, 16 + b, 40, 19 + b, BROWN_DK)
    # 小眼睛红光
    r(d, 31, 28 + b, 32, 29 + b, (255, 190, 170, 255))
    r(d, 39, 28 + b, 40, 29 + b, (255, 190, 170, 255))
    return img


# ============================================================ 3. 极北冰原 · 冰碧帝皇蝎
def draw_ice(phase):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    b = BOB[phase]
    ICE = (146, 232, 246, 255)
    ICE_L = (224, 250, 255, 255)
    BLUE = (52, 154, 198, 255)
    BLUE_DK = (26, 84, 122, 255)
    PURPLE = (170, 110, 240, 255)
    PURPLE_DK = (100, 54, 160, 255)

    e(d, 36, 91, 28, 4, (0, 0, 0, 50))
    # 冰晶地面
    for cx, w, h in ((8, 8, 14), (18, 6, 10), (54, 6, 12), (64, 9, 16)):
        p(d, [(cx, 92), (cx - w / 2, 92), (cx, 92 - h), (cx + w / 2, 92)], ICE if cx < 36 else (170, 240, 252, 255), outline=BLUE_DK)
    # 蝎尾（从身后弯到右上）
    tail = [(42, 74 + b), (56, 66 + b), (63, 52 + b), (63, 36 + b), (56, 22 + b), (48, 14 + b)]
    for i in range(len(tail) - 1):
        ln(d, [tail[i], tail[i + 1]], BLUE_DK, 7)
        ln(d, [tail[i], tail[i + 1]], BLUE, 5)
        ln(d, [(tail[i][0] - 1, tail[i][1] - 1), (tail[i + 1][0] - 1, tail[i + 1][1] - 1)], ICE_L, 1)
    # 尾刺
    p(d, [(48, 15 + b), (42, 4 + b), (52, 10 + b)], PURPLE, outline=INK)
    r(d, 44, 6 + b, 46, 8 + b, (255, 214, 255, 255))
    # 步足
    for sx, sy, tx, ty in ((28, 56, 10, 80), (28, 64, 6, 86), (28, 72, 12, 90),
                           (44, 56, 62, 80), (44, 64, 66, 86), (44, 72, 60, 90)):
        ln(d, [(sx, sy + b), (tx, ty)], BLUE_DK, 3)
        ln(d, [(sx, sy + b), (tx, ty)], BLUE, 2)
    # 双螯
    for sign, cx in ((-1, 12), (1, 60)):
        ln(d, [(36 + sign * 14, 50 + b), (cx, 50 + b)], BLUE_DK, 5)
        e(d, cx, 48 + b, 9, 7, BLUE, outline=INK)
        e(d, cx - sign * 2, 45 + b, 5, 3, ICE_L)
        # 钳口缺口
        p(d, [(cx + sign * 7, 44 + b), (cx + sign * 13, 40 + b), (cx + sign * 12, 50 + b), (cx + sign * 7, 52 + b)], ICE, outline=BLUE_DK)
        e(d, cx + sign * 12, 46 + b, 3, 4, ICE_L, outline=BLUE_DK)
    # 身体分节
    for i, (cy, rx, ry) in enumerate([(78, 13, 7), (70, 15, 8), (61, 16, 8), (52, 15, 8), (44, 13, 8)]):
        e(d, 36, cy + b, rx, ry, BLUE_DK if i % 2 else BLUE, outline=INK)
        e(d, 36 - 3, cy - 2 + b, rx - 6, ry - 4, ICE if i % 2 == 0 else ICE_L)
    # 头
    e(d, 36, 34 + b, 11, 8, ICE, outline=INK)
    e(d, 36, 32 + b, 8, 4, ICE_L)
    r(d, 28, 33 + b, 31, 36 + b, (40, 80, 120, 255))
    r(d, 41, 33 + b, 44, 36 + b, (40, 80, 120, 255))
    r(d, 29, 34 + b, 30, 35 + b, PURPLE)
    r(d, 42, 34 + b, 43, 35 + b, PURPLE)
    # 鳌牙
    p(d, [(31, 40 + b), (33, 40 + b), (32, 44 + b)], ICE_L, outline=BLUE_DK)
    p(d, [(39, 40 + b), (41, 40 + b), (40, 44 + b)], ICE_L, outline=BLUE_DK)
    # 冰晶闪光
    if phase % 2 == 0:
        r(d, 10, 30, 11, 31, ICE_L)
        r(d, 62, 28, 63, 29, ICE_L)
    return img


# ============================================================ 4. 天空之城 · 风雷翼王
def draw_sky(phase):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    b = BOB[phase]
    VIOLET = (106, 88, 214, 255)
    VIOLET_DK = (56, 42, 132, 255)
    VIOLET_L = (166, 150, 250, 255)
    CYAN = (126, 224, 248, 255)
    WHITE = (246, 250, 255, 255)
    GOLD_B = (250, 196, 70, 255)
    BOLT = (255, 232, 120, 255)

    e(d, 36, 92, 20, 4, (0, 0, 0, 50))
    flap = [-2, 1, 0, -1][phase]
    # 翅膀
    left = [(32, 42 + b), (22, 30 + b + flap), (6, 12 + b + flap), (10, 27 + b), (2, 26 + b + flap),
            (12, 38 + b), (6, 48 + b + flap), (18, 46 + b), (16, 56 + b), (26, 52 + b)]
    right = [(72 - x, y) for (x, y) in left]
    p(d, left, VIOLET, outline=VIOLET_DK)
    p(d, right, VIOLET, outline=VIOLET_DK)
    # 翼羽高光
    for pts in ([(24, 32 + b), (9, 16 + b + flap)], [(22, 36 + b), (8, 28 + b + flap)], [(20, 42 + b), (10, 40 + b + flap)]):
        ln(d, pts, CYAN, 1)
        ln(d, [(72 - x, y) for (x, y) in pts], CYAN, 1)
    # 闪电
    if phase % 2 == 0:
        ln(d, [(8, 58), (13, 64), (9, 68), (15, 74)], BOLT, 2)
        ln(d, [(64, 58), (59, 64), (63, 68), (57, 74)], BOLT, 2)
    else:
        ln(d, [(10, 60), (14, 66), (11, 70)], BOLT, 2)
        ln(d, [(62, 60), (58, 66), (61, 70)], BOLT, 2)
    # 尾羽
    p(d, [(31, 68 + b), (41, 68 + b), (46, 90 + b), (37, 82 + b), (36, 92 + b), (33, 82 + b), (26, 90 + b)], VIOLET_DK, outline=INK)
    ln(d, [(36, 72 + b), (36, 86 + b)], VIOLET_L, 1)
    # 身体
    e(d, 36, 56 + b, 13, 17, VIOLET, outline=INK)
    e(d, 36, 58 + b, 8, 11, WHITE)
    e(d, 36, 62 + b, 6, 6, (206, 230, 246, 255))
    # 头
    e(d, 36, 30 + b, 11, 10, WHITE, outline=INK)
    # 冠羽
    for dx, dy in ((-7, -6), (0, -10), (7, -6)):
        p(d, [(36 + dx, 22 + b), (36 + dx * 1.5 - 2, 10 + b), (36 + dx * 0.6 + 2, 20 + b)], VIOLET_L, outline=VIOLET_DK)
    # 喙
    p(d, [(36, 34 + b), (29, 39 + b), (37, 42 + b), (40, 38 + b)], GOLD_B, outline=INK)
    # 眼
    r(d, 30, 27 + b, 34, 30 + b, (24, 22, 44, 255))
    r(d, 38, 27 + b, 42, 30 + b, (24, 22, 44, 255))
    r(d, 32, 28 + b, 33, 29 + b, CYAN)
    r(d, 40, 28 + b, 41, 29 + b, CYAN)
    # 眉
    ln(d, [(27, 25 + b), (34, 27 + b)], VIOLET_DK, 2)
    ln(d, [(45, 25 + b), (38, 27 + b)], VIOLET_DK, 2)
    return img


# ============================================================ 5. 荒古战场 · 断剑战将
def draw_battle(phase):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    b = BOB[phase]
    STEEL = (132, 142, 164, 255)
    STEEL_DK = (72, 80, 102, 255)
    STEEL_L = (206, 214, 228, 255)
    TEAL = (110, 232, 204, 255)
    TEAL_DK = (40, 120, 110, 255)
    RED_DK = (120, 34, 48, 255)
    RED = (196, 60, 72, 255)
    GOLD_B = (236, 196, 112, 255)

    # 残破披风
    p(d, [(24, 40 + b), (10, 60 + b), (4, 84 + b), (14, 78 + b), (18, 90 + b), (26, 82 + b),
          (34, 92 + b), (42, 84 + b), (50, 90 + b), (56, 78 + b), (68, 84 + b), (62, 60 + b), (48, 40 + b)],
      RED_DK, outline=INK)
    ln(d, [(12, 62 + b), (8, 80 + b)], RED, 2)
    ln(d, [(60, 62 + b), (64, 80 + b)], RED, 2)
    # 幽灵下摆
    w = [0, 2, 1, 0][phase]
    p(d, [(26, 72 + b), (46, 72 + b), (44, 86 + w), (38, 80 + w), (36, 94 + w), (32, 84 + w), (26, 90 + w)], TEAL_DK, outline=INK)
    p(d, [(30, 74 + b), (42, 74 + b), (38, 84 + w), (35, 86 + w), (31, 82 + w)], TEAL)
    # 躯干铠甲
    e(d, 36, 58 + b, 16, 18, STEEL_DK, outline=INK)
    e(d, 36, 56 + b, 12, 14, STEEL)
    ln(d, [(36, 44 + b), (36, 62 + b)], STEEL_DK, 2)
    ln(d, [(26, 52 + b), (36, 56 + b), (46, 52 + b)], STEEL_L, 1)
    r(d, 24, 64 + b, 48, 68 + b, RED_DK)
    r(d, 34, 65 + b, 38, 68 + b, GOLD_B)
    # 肩甲
    e(d, 20, 46 + b, 9, 7, STEEL_DK, outline=INK)
    e(d, 52, 46 + b, 9, 7, STEEL_DK, outline=INK)
    p(d, [(12, 44 + b), (8, 32 + b), (18, 40 + b)], STEEL, outline=INK)
    p(d, [(60, 44 + b), (64, 32 + b), (54, 40 + b)], STEEL, outline=INK)
    # 左臂与护手
    r(d, 12, 50 + b, 20, 64 + b, STEEL)
    r(d, 10, 62 + b, 22, 68 + b, STEEL_DK)
    # 右手持断剑
    p(d, [(58, 50 + b), (66, 50 + b), (67, 22 + b), (65, 14 + b), (62, 24 + b), (60, 18 + b), (58, 28 + b)], STEEL, outline=INK)
    ln(d, [(60, 48 + b), (62, 22 + b)], STEEL_L, 1)
    r(d, 56, 48 + b, 68, 52 + b, GOLD_B)
    r(d, 60, 42 + b, 64, 48 + b, GOLD_B)
    r(d, 52, 56 + b, 62, 64 + b, STEEL_DK)
    # 头盔
    e(d, 36, 26 + b, 11, 11, STEEL, outline=INK)
    e(d, 36, 24 + b, 9, 7, STEEL_L)
    # 面甲缝与幽光眼
    r(d, 27, 26 + b, 45, 28 + b, (18, 20, 32, 255))
    r(d, 30, 26 + b, 33, 28 + b, TEAL if phase % 2 == 0 else WHITE)
    r(d, 39, 26 + b, 42, 28 + b, TEAL if phase % 2 == 0 else WHITE)
    r(d, 33, 30 + b, 39, 33 + b, STEEL_DK)
    r(d, 35, 30 + b, 37, 33 + b, (44, 48, 64, 255))
    # 红缨
    for i, dx in enumerate((-8, -3, 3, 8)):
        ln(d, [(36, 16 + b), (36 + dx, 6 + b)], RED, 3)
    # 断剑寒光
    if phase % 2 == 0:
        r(d, 63, 18 + b, 64, 20 + b, WHITE)
    return img


# ============================================================ 6. 幽冥沼泽 · 碧磷蛇皇
def draw_swamp(phase):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    b = BOB[phase]
    GREEN = (74, 170, 86, 255)
    GREEN_DK = (30, 94, 50, 255)
    GREEN_L = (150, 222, 110, 255)
    YELLOW = (250, 226, 110, 255)
    PURPLE = (176, 110, 222, 255)
    PURPLE_DK = (100, 52, 150, 255)
    RED_T = (220, 70, 70, 255)

    # 沼泽气泡
    for (cx, cy, rr) in ((8, 80, 3), (64, 74, 4), (60, 88, 2), (10, 90, 2)):
        cy2 = cy - (phase * 2) % 6
        e(d, cx, cy2, rr, rr, (60, 120, 90, 200), outline=(120, 180, 140, 255))
    e(d, 36, 93, 28, 4, (0, 0, 0, 60))
    # 盘身
    e(d, 36, 84 + b, 26, 9, GREEN_DK, outline=INK)
    e(d, 36, 82 + b, 22, 6, GREEN)
    e(d, 34, 74 + b, 20, 8, GREEN_DK, outline=INK)
    e(d, 34, 72 + b, 17, 5, GREEN)
    e(d, 40, 64 + b, 15, 7, GREEN_DK, outline=INK)
    e(d, 40, 62 + b, 12, 4, GREEN_L)
    # 鳞纹
    for cx, cy in ((26, 84), (36, 82), (46, 82), (28, 74), (40, 72), (32, 64), (45, 64)):
        r(d, cx, cy + b, cx + 2, cy + 1 + b, GREEN_L if (cx + cy) % 3 else YELLOW)
    # 立起的颈
    p(d, [(29, 62 + b), (43, 62 + b), (42, 36 + b), (30, 36 + b)], GREEN, outline=INK)
    for yy in range(42, 60, 7):
        r(d, 33, yy + b, 39, yy + 2 + b, GREEN_L)
    # 颈侧
    r(d, 29, 38 + b, 32, 60 + b, GREEN_DK)
    # 展开的蛇兜
    hood = [(36, 20 + b), (52, 24 + b), (64, 38 + b), (58, 56 + b), (46, 54 + b), (36, 50 + b),
            (26, 54 + b), (14, 56 + b), (8, 38 + b), (20, 24 + b)]
    p(d, hood, GREEN_DK, outline=INK)
    inner = [(36, 24 + b), (49, 28 + b), (58, 40 + b), (53, 52 + b), (43, 50 + b), (36, 46 + b),
             (29, 50 + b), (19, 52 + b), (14, 40 + b), (23, 28 + b)]
    p(d, inner, GREEN)
    # 蛇兜眼斑
    for cx in (21, 51):
        e(d, cx, 40 + b, 5, 5, YELLOW, outline=GREEN_DK)
        r(d, cx - 1, 39 + b, cx + 1, 41 + b, (40, 40, 26, 255))
        r(d, cx - 1, 39 + b, cx, 40 + b, (255, 250, 200, 255))
    # 头
    e(d, 36, 26 + b, 10, 8, GREEN_L, outline=INK)
    r(d, 28, 23 + b, 31, 27 + b, YELLOW)
    r(d, 41, 23 + b, 44, 27 + b, YELLOW)
    r(d, 29, 24 + b, 30, 27 + b, (30, 30, 20, 255))
    r(d, 42, 24 + b, 43, 27 + b, (30, 30, 20, 255))
    # 信子（分叉摆动）
    tx = [0, 2, 0, -2][phase]
    ln(d, [(36, 32 + b), (36, 36 + b), (36 + tx, 39 + b)], RED_T, 2)
    ln(d, [(36 + tx, 39 + b), (35 + tx, 41 + b)], RED_T, 1)
    ln(d, [(36 + tx, 39 + b), (38 + tx, 41 + b)], RED_T, 1)
    # 毒液滴
    for i, cx in enumerate((28, 44)):
        dy = (phase + i) % 3
        e(d, cx, 46 + b + dy * 2, 2, 3, PURPLE, outline=PURPLE_DK)
    return img


# ============================================================ 7. 落日火山 · 火龙王·赤王
def draw_volcano(phase):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    b = BOB[phase]
    RED = (206, 66, 44, 255)
    RED_DK = (112, 30, 24, 255)
    ORANGE = (242, 138, 44, 255)
    ORANGE_L = (255, 208, 120, 255)
    GOLD_B = (250, 214, 90, 255)
    YELLOW = (255, 238, 130, 255)
    DARK = (56, 20, 18, 255)

    e(d, 36, 92, 24, 4, (0, 0, 0, 60))
    # 火焰气场
    for cx, h in ((10, 16), (62, 16), (18, 10), (54, 10)):
        hh = h + (phase % 2) * 3
        p(d, [(cx - 4, 92), (cx + 4, 92), (cx + 1, 92 - hh // 2), (cx + 3, 92 - hh), (cx - 2, 92 - hh * 2 // 3)], ORANGE)
    # 双翼（膜翼）
    flap = [-2, 0, 2, 0][phase]
    left = [(28, 44 + b), (8, 24 + b + flap), (2, 36 + b), (8, 40 + b), (4, 52 + b), (14, 48 + b), (18, 60 + b), (26, 54 + b)]
    right = [(72 - x, y) for (x, y) in left]
    p(d, left, RED_DK, outline=INK)
    p(d, right, RED_DK, outline=INK)
    ln(d, [(24, 46 + b), (10, 30 + b + flap)], ORANGE, 1)
    ln(d, [(48, 46 + b), (62, 30 + b + flap)], ORANGE, 1)
    # 尾巴
    p(d, [(46, 72 + b), (60, 82 + b), (68, 74 + b), (64, 68 + b), (58, 74 + b), (48, 66 + b)], RED_DK, outline=INK)
    # 身体
    e(d, 36, 62 + b, 15, 18, RED, outline=INK)
    e(d, 36, 66 + b, 9, 12, GOLD_B)
    for yy in (60, 66, 72):
        ln(d, [(29, yy + b), (43, yy + b)], GOLD_DK, 1)
    # 小爪
    for cx in (24, 48):
        r(d, cx - 3, 80 + b, cx + 3, 88 + b, RED_DK)
        p(d, [(cx - 4, 88 + b), (cx - 4, 92 + b), (cx, 88 + b)], GOLD_B)
        p(d, [(cx + 4, 88 + b), (cx + 4, 92 + b), (cx, 88 + b)], GOLD_B)
    # 头
    e(d, 36, 32 + b, 14, 13, RED, outline=INK)
    e(d, 36, 38 + b, 9, 7, ORANGE)
    e(d, 36, 41 + b, 6, 4, ORANGE_L)
    # 角
    p(d, [(26, 22 + b), (16, 6 + b), (22, 10 + b), (30, 20 + b)], GOLD_B, outline=INK)
    p(d, [(46, 22 + b), (56, 6 + b), (50, 10 + b), (42, 20 + b)], GOLD_B, outline=INK)
    # 头顶棘
    for dx in (-4, 0, 4):
        p(d, [(36 + dx - 2, 21 + b), (36 + dx, 12 + b), (36 + dx + 2, 21 + b)], ORANGE, outline=INK)
    # 眼（金瞳）
    r(d, 27, 29 + b, 32, 32 + b, YELLOW)
    r(d, 40, 29 + b, 45, 32 + b, YELLOW)
    r(d, 29, 30 + b, 30, 32 + b, DARK)
    r(d, 42, 30 + b, 43, 32 + b, DARK)
    ln(d, [(25, 27 + b), (32, 29 + b)], DARK, 2)
    ln(d, [(47, 27 + b), (40, 29 + b)], DARK, 2)
    # 鼻与口
    r(d, 32, 36 + b, 34, 37 + b, DARK)
    r(d, 38, 36 + b, 40, 37 + b, DARK)
    r(d, 29, 41 + b, 43, 42 + b, DARK)
    for tx in (30, 34, 38, 42):
        p(d, [(tx, 42 + b), (tx + 2, 42 + b), (tx + 1, 45 + b)], WHITE)
    # 口内火星
    if phase % 2 == 0:
        r(d, 35, 42 + b, 37, 44 + b, YELLOW)
    return img


# ============================================================ 8. 海神海域 · 深海魔鲸王
def draw_sea(phase):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    b = BOB[phase]
    BLUE = (46, 106, 168, 255)
    BLUE_DK = (22, 56, 100, 255)
    BLUE_L = (104, 172, 226, 255)
    BELLY = (206, 232, 242, 255)
    CYAN = (140, 228, 250, 255)
    YELLOW = (250, 224, 120, 255)

    e(d, 36, 92, 28, 4, (0, 0, 0, 60))
    # 尾鳍（右侧）
    p(d, [(58, 50 + b), (70, 34 + b), (69, 48 + b), (62, 56 + b), (72, 64 + b), (66, 68 + b), (54, 62 + b)], BLUE_DK, outline=INK)
    # 背鳍
    p(d, [(36, 34 + b), (46, 18 + b), (50, 36 + b)], BLUE_DK, outline=INK)
    # 身体
    e(d, 36, 56 + b, 29, 21, BLUE, outline=INK)
    # 背部亮面
    e(d, 34, 46 + b, 22, 9, BLUE_L)
    # 腹部与鲸须沟
    e(d, 34, 66 + b, 24, 11, BELLY)
    for yy in (64, 68, 72, 76):
        ln(d, [(18, yy + b), (48, yy + b)], (150, 184, 204, 255), 1)
    # 胸鳍
    p(d, [(24, 68 + b), (12, 80 + b), (26, 80 + b), (34, 72 + b)], BLUE_DK, outline=INK)
    # 眼睛
    e(d, 20, 52 + b, 4, 4, WHITE, outline=INK)
    e(d, 21, 52 + b, 2, 2, (30, 46, 80, 255))
    r(d, 20, 51 + b, 20, 51 + b, CYAN)
    # 嘴
    ln(d, [(10, 60 + b), (26, 64 + b)], (24, 50, 66, 255), 2)
    # 牙齿
    for tx in (14, 19, 24):
        p(d, [(tx, 61 + b), (tx + 3, 62 + b), (tx + 1, 67 + b)], WHITE)
    # 藤壶 / 骨刺
    for cx, cy in ((48, 40), (56, 48), (38, 38)):
        p(d, [(cx, cy + b), (cx + 3, cy - 5 + b), (cx + 5, cy + 1 + b)], (150, 190, 210, 255), outline=BLUE_DK)
    # 喷泉
    sp = [6, 10, 8, 4][phase]
    for dx in (-8, 0, 8):
        ln(d, [(32, 34 + b), (32 + dx, 34 - sp + b), (32 + dx * 1.4, 32 - sp * 2 + b)], CYAN, 2)
    for dx, dy in ((-12, -sp * 2), (12, -sp * 2), (-2, -sp * 2 - 6), (6, -sp * 2 - 8)):
        r(d, 32 + dx, 32 + dy + b, 33 + dx, 33 + dy + b, CYAN)
    # 气泡
    for i, (cx, cy) in enumerate(((12, 42), (60, 84), (6, 70), (64, 30))):
        yy = cy - (phase * 3 + i * 2) % 10 + b
        e(d, cx, yy, 2, 2, (140, 210, 240, 180), outline=(190, 230, 250, 255))
    return img


# ============================================================ 9. 史莱克城 · 海神湖海神投影
def draw_shrek(phase):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    b = BOB[phase]
    CYAN = (112, 224, 244, 255)
    CYAN_DK = (38, 128, 176, 255)
    CYAN_L = (206, 248, 255, 255)
    BLUE = (42, 110, 196, 255)
    GOLD_G = (244, 210, 124, 255)
    GOLD_DK = (168, 128, 60, 255)
    WHITE = (250, 254, 255, 255)

    # 水波底座
    e(d, 36, 88 + b, 28, 7, CYAN_DK, outline=INK)
    e(d, 36, 88 + b, 22, 5, CYAN)
    for i in range(3):
        ln(d, [(12 + i * 4, 86 + b), (20 + i * 4, 84 + b), (28 + i * 4, 86 + b)], CYAN_L, 1)
        ln(d, [(42 + i * 4, 86 + b), (50 + i * 4, 84 + b), (58 + i * 4, 86 + b)], CYAN_L, 1)
    # 水袍
    p(d, [(26, 36 + b), (46, 36 + b), (52, 70 + b), (46, 78 + b), (42, 72 + b), (38, 82 + b),
          (36, 74 + b), (34, 82 + b), (30, 72 + b), (26, 78 + b), (20, 70 + b)], BLUE, outline=INK)
    p(d, [(29, 40 + b), (43, 40 + b), (47, 68 + b), (40, 72 + b), (36, 64 + b), (32, 72 + b), (25, 68 + b)], CYAN_DK)
    ln(d, [(36, 42 + b), (36, 70 + b)], CYAN_L, 2)
    r(d, 34, 50 + b, 38, 56 + b, GOLD_G)
    r(d, 35, 52 + b, 37, 54 + b, CYAN_L)
    # 左臂
    p(d, [(26, 42 + b), (16, 50 + b), (18, 58 + b), (26, 56 + b)], BLUE, outline=INK)
    e(d, 16, 58 + b, 4, 4, CYAN_L, outline=CYAN_DK)
    # 右臂举三叉戟
    p(d, [(46, 42 + b), (56, 36 + b), (60, 42 + b), (52, 50 + b)], BLUE, outline=INK)
    e(d, 58, 40 + b, 4, 4, CYAN_L, outline=CYAN_DK)
    # 三叉戟
    qx = 60
    ln(d, [(qx, 14 + b), (qx, 82 + b)], GOLD_DK, 4)
    ln(d, [(qx, 16 + b), (qx, 80 + b)], GOLD_G, 2)
    for dx, top in ((-8, 8), (0, 2), (8, 8)):
        ln(d, [(qx + dx, 22 + b), (qx + dx, top + 2 + b)], GOLD_DK, 3)
        ln(d, [(qx + dx, 22 + b), (qx + dx, top + 2 + b)], GOLD_G, 1)
    ln(d, [(qx - 8, 24 + b), (qx + 8, 24 + b)], GOLD_G, 3)
    p(d, [(qx, 2 + b), (qx + 3, 8 + b), (qx, 10 + b), (qx - 3, 8 + b)], CYAN_L, outline=CYAN_DK)
    if phase % 2 == 0:
        r(d, qx + 2, 7 + b, qx + 3, 8 + b, WHITE)
    # 头部（水元素）
    e(d, 36, 26 + b, 11, 10, CYAN, outline=INK)
    e(d, 36, 24 + b, 8, 6, CYAN_L)
    # 水波长发
    for sx in (-1, 1):
        for i, dy in enumerate((0, 8, 16)):
            w = [0, 2, 0, -2][phase]
            ln(d, [(36 + sx * 10, 22 + b + dy), (36 + sx * (16 + w), 28 + b + dy), (36 + sx * (14 + w), 36 + b + dy)], CYAN_DK, 3)
            ln(d, [(36 + sx * 10, 22 + b + dy), (36 + sx * (16 + w), 28 + b + dy)], CYAN_L, 1)
    # 金冠
    p(d, [(27, 16 + b), (29, 10 + b), (33, 14 + b), (36, 8 + b), (39, 14 + b), (43, 10 + b), (45, 16 + b)], GOLD_G, outline=INK)
    r(d, 34, 13 + b, 38, 15 + b, CYAN_L)
    # 眼（发光）
    r(d, 30, 24 + b, 34, 27 + b, WHITE)
    r(d, 38, 24 + b, 42, 27 + b, WHITE)
    r(d, 31, 25 + b, 32, 27 + b, CYAN_DK)
    r(d, 39, 25 + b, 40, 27 + b, CYAN_DK)
    # 眉、口
    ln(d, [(28, 22 + b), (34, 24 + b)], CYAN_DK, 2)
    ln(d, [(44, 22 + b), (38, 24 + b)], CYAN_DK, 2)
    r(d, 34, 31 + b, 38, 32 + b, CYAN_DK)
    # 水滴
    for i, (cx, cy) in enumerate(((8, 70), (66, 72), (12, 44), (64, 56))):
        yy = cy - (phase * 2 + i) % 6 + b
        p(d, [(cx, yy + 3), (cx - 2, yy), (cx + 2, yy)], CYAN_L, outline=CYAN_DK)
    return img


DRAW = {
    "plain": draw_plain,
    "shrek": draw_shrek,
    "forest": draw_forest,
    "ice": draw_ice,
    "sky": draw_sky,
    "battle": draw_battle,
    "swamp": draw_swamp,
    "volcano": draw_volcano,
    "sea": draw_sea,
}

META = {
    "plain": ("守擂斗罗·狂狮", "武魂广场 · 擂台守关", "金鬃狮王与铁拳擂台"),
    "shrek": ("海神投影", "海神湖 · 学院试炼", "海神湖上的碧波神影，手持三叉戟"),
    "forest": ("泰坦巨猿", "星斗大森林 · 万兽之王", "肩覆青苔的森林巨猿"),
    "ice": ("冰碧帝皇蝎", "极北冰原 · 冰帝", "冰晶尾刺与双螯的极北帝皇"),
    "sky": ("风雷翼王", "天空之城 · 云海霸主", "垂天双翼与紫电雷光"),
    "battle": ("断剑战将", "荒古战场 · 万年战魂", "断剑残甲的幽影战魂"),
    "swamp": ("碧磷蛇皇", "幽冥沼泽 · 毒沼之主", "展兜吐信的碧磷毒皇"),
    "volcano": ("火龙王·赤王", "落日火山 · 地火之王", "赤鳞金瞳的火龙之王"),
    "sea": ("深海魔鲸王", "海神海域 · 深海霸主", "喷涌水柱的深海巨鲸"),
    "abyss": ("深渊圣君", "深渊裂隙 · 世界 Boss", "紫黑重甲的深渊之主（沿用原图）"),
}

ORDER = ["plain", "shrek", "forest", "ice", "sky", "battle", "swamp", "volcano", "sea", "abyss"]


def build_html():
    cards = []
    for i, key in enumerate(ORDER):
        name, title, desc = META[key]
        cards.append(
            f'<div class="card"><div class="stage"><div class="boss boss-{key}"></div></div>'
            f'<div class="nm">{name}</div><div class="ti">{title}</div><div class="ds">{desc}</div></div>'
        )
    css = "\n".join(
        f'.boss-{key} {{ background-image: url("bosses/{key}.png"); }}' for key in ORDER
    )
    return f'''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>十区世界 Boss · 像素图鉴</title>
<style>
  :root {{ --gold:#e8c87e; --ink:#070b13; --line:rgba(232,200,126,.22); }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; padding: 28px 18px 50px; color: #d5e2f2; font-family: "STSong", "SimSun", "Microsoft YaHei", serif;
    background: radial-gradient(1100px 500px at 50% 0%, rgba(90, 26, 60, .26), transparent 70%), var(--ink); }}
  header {{ max-width: 1180px; margin: 0 auto 18px; }}
  h1 {{ margin: 0 0 6px; font-size: 26px; letter-spacing: 4px; color: #ffb4bf; font-weight: 500; }}
  .sub {{ font-size: 12px; color: #b98a9a; letter-spacing: 1px; }}
  .grid {{ max-width: 1180px; margin: 0 auto; display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; }}
  .card {{ border: 1px solid var(--line); background: #0d1524; padding: 10px 8px 10px; text-align: center; }}
  .stage {{ height: 196px; display: flex; justify-content: center; align-items: flex-end; margin-top: 6px; }}
  .boss {{ width: 144px; height: 192px; image-rendering: pixelated; background-size: 576px 192px; background-repeat: no-repeat;
    animation: boss-idle 0.72s steps(4) infinite; filter: drop-shadow(0 0 10px rgba(255, 100, 130, .35)); }}
  @keyframes boss-idle {{ from {{ background-position-x: 0; }} to {{ background-position-x: -576px; }} }}
  .nm {{ font-size: 14px; color: #ffd0d8; letter-spacing: 1px; margin-top: 6px; }}
  .ti {{ font-size: 10.5px; color: #b98a9a; margin-top: 2px; }}
  .ds {{ font-size: 11px; color: #8fa6c8; margin-top: 4px; line-height: 1.6; }}
  .links {{ max-width: 1180px; margin: 18px auto 0; font-size: 12px; color: #8fa6c8; }}
  .links a {{ color: #7fd8ff; }}
  @media (max-width: 980px) {{ .grid {{ grid-template-columns: repeat(3, 1fr); }} }}
  @media (max-width: 600px) {{ .grid {{ grid-template-columns: repeat(2, 1fr); }} }}
</style>
</head>
<body>
<header>
  <h1>十区世界 Boss · 像素图鉴</h1>
  <div class="sub">每区一位 Boss · 72×96 像素 · 4 帧待机循环 · 地图落点与数值见 src/server/game-data.ts（BOSSES）与 src/client/main.ts（BOSS_SPOTS）</div>
</header>
<div class="grid">
{''.join(cards)}
</div>
<div class="links">另见：<a href="boss.html">深渊圣君图鉴</a> · <a href="xuanyu.html">蓝轩宇像素小人预览</a> · <a href="bosses/abyss.png">深渊圣君精灵表</a></div>
<style>{css}</style>
</body>
</html>'''


def main():
    os.makedirs(OUT, exist_ok=True)
    for key in ORDER:
        if key == "abyss":
            shutil.copyfile(os.path.join(SRC_ART, "boss-shenyuan.png"), os.path.join(OUT, "abyss.png"))
            print("bosses/abyss.png ← boss-shenyuan.png")
            continue
        frames = [DRAW[key](p) for p in range(FRAMES)]
        sheet = Image.new("RGBA", (W * FRAMES, H), (0, 0, 0, 0))
        for i, f in enumerate(frames):
            sheet.alpha_composite(f, (i * W, 0))
        sheet.save(os.path.join(OUT, key + ".png"))
        print("bosses/" + key + ".png")
    with open(os.path.join(SRC_ART, "bosses.html"), "w", encoding="utf-8") as f:
        f.write(build_html())
    print("bosses.html")


if __name__ == "__main__":
    main()
