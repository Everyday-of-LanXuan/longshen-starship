# -*- coding: utf-8 -*-
"""史莱克七怪像素形象生成器（《斗罗大陆IV 终极斗罗》新一代史莱克七怪）。

沿用蓝轩宇精灵的规格：32×48 / 4 方向 × 4 帧 / 4 倍最近邻预览 / GIF / 头像。
角色与魂技设定见 docs/characters.md，图鉴页见 public/art/shrek-seven.html。

输出（public/art/seven/）：
  <key>-walk.png       精灵表 128×192：行序 down / left / right / up，每帧 32×48
  <key>-walk@4x.png    4 倍最近邻 512×768
  <key>-walk.gif       四方向循环（128×192，4 倍，140ms/帧）
  <key>-portrait.png   正面头部头像
另把优化后的蓝轩宇覆盖回 public/art/xuanyu-walk*.png / xuanyu-walk.gif / xuanyu-portrait.png。

用法：python tools/art/gen_shrek_seven.py
"""
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
ART = os.path.join(ROOT, "public", "art")
OUT = os.path.join(ART, "seven")

W, H = 32, 48
SCALE = 4
FRAMES = 4
INK = (22, 18, 30, 255)
SHADOW = (0, 0, 0, 52)
BOB = [0, 1, 0, 1]
SWAY = [0, 1, 0, -1]
ARM_L = [-1, 0, 1, 0]
ARM_R = [1, 0, -1, 0]


def hx(s):
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), 255)


# ---------------------------------------------------------------- 调色板
BASE = dict(
    skin=hx("#fad8ba"), skin_sh=hx("#e2b090"), blush=hx("#f4a696"), mouth=hx("#b05c56"),
    hair=hx("#1e2130"), hair_hi=hx("#3e5269"), hair_acc=hx("#3e6a76"), hair_tip=None,
    eye_l=hx("#4aaef0"), eye_dk_l=hx("#1c588a"), eye_r=hx("#4aaef0"), eye_dk_r=hx("#1c588a"),
    eye_hi=hx("#eaf6ff"),
    top=hx("#f8fafd"), top_sh=hx("#ccd8e6"), top_mid=hx("#e4ecf4"),
    shoulder=hx("#42aa68"), shoulder_hi=hx("#84de9a"),
    trim=hx("#f4ce6c"), trim_dk=hx("#b88a36"), inner=hx("#28304a"),
    belt=hx("#f4ce6c"), belt_dk=hx("#b88a36"), buckle=hx("#ffeaa8"),
    legs=hx("#f8fafd"), legs_sh=hx("#ccd8e6"),
    boot_band=hx("#42aa68"), boot=hx("#349888"), boot_hi=hx("#6ed0bc"), boot_dk=hx("#1c625c"),
    sole=hx("#e4ecf4"),
    ribbon=hx("#42aa68"), ribbon_hi=hx("#84de9a"), ribbon_dk=hx("#267248"),
    cuff=hx("#42aa68"), cuff_dk=hx("#267248"),
    skirt=hx("#f8fafd"), skirt_sh=hx("#ccd8e6"), skirt_hem=hx("#42aa68"),
    ribbon_pink=hx("#fa96be"), ribbon_pink_hi=hx("#ffc6dc"), ribbon_pink_dk=hx("#ce608e"),
    accent=hx("#7fd8ff"), accent_dk=hx("#2e6ea8"),
    hair_style="xuanyu", eyes="big", body="normal",
    wear_skirt=False,
    extras=frozenset(),
)


def look(**kw):
    d = dict(BASE)
    d.update(kw)
    return d


LOOKS = {
    "xuanyu": look(
        name="蓝轩宇", alias="唐轩宇", epithet="龙神", role="队长",
        hair_style="xuanyu", extras=frozenset({"ribbons", "dragon_emblem"}),
        hair=hx("#1c2030"), hair_hi=hx("#3e5269"), hair_acc=hx("#3e6a76"),
        hair_hi2=hx("#c8a45c"),  # 金龙王血脉的淡金挑染
    ),
    "baixiu": look(
        name="白秀秀", alias="冻千秋", epithet="魔魂大白鲨公主", role="控制 / 强攻",
        hair_style="long", extras=frozenset({"hair_bow", "chest_bow"}), wear_skirt=True,
        hair=hx("#16335c"), hair_hi=hx("#3a66a4"), hair_acc=hx("#6aa2dc"), hair_tip=hx("#4c86c8"),
        eye_l=hx("#3f92dc"), eye_dk_l=hx("#154476"), eye_r=hx("#3f92dc"), eye_dk_r=hx("#154476"),
        skin=hx("#fbe4d2"), skin_sh=hx("#e4bca6"), mouth=hx("#c06a78"),
        top=hx("#fbfcff"), top_sh=hx("#ccd6ea"), top_mid=hx("#e7edf7"),
        shoulder=hx("#2b3150"), shoulder_hi=hx("#4a5680"),
        trim=hx("#f4a6c4"), trim_dk=hx("#c8648f"), inner=hx("#22263e"),
        belt=hx("#22263e"), belt_dk=hx("#111424"), buckle=hx("#f8b0cc"),
        skirt=hx("#fbfcff"), skirt_sh=hx("#ccd6ea"), skirt_hem=hx("#2b3150"),
        legs=hx("#f6f9ff"), legs_sh=hx("#cfdaec"),
        boot_band=hx("#f4a6c4"), boot=hx("#e8f2ff"), boot_hi=hx("#ffffff"),
        boot_dk=hx("#8fb6e2"), sole=hx("#5a90c8"),
        ribbon=hx("#5a90c8"), ribbon_hi=hx("#9cc6f0"), ribbon_dk=hx("#2e5e96"),
        cuff=hx("#f4a6c4"), cuff_dk=hx("#c8648f"),
    ),
    "lanmeng": look(
        name="蓝梦琴", alias="", epithet="冰雪女神", role="控制 / 辅助",
        hair_style="long", extras=frozenset({"snow_pin"}), wear_skirt=True,
        hair=hx("#e9f0fb"), hair_hi=hx("#ffffff"), hair_acc=hx("#a8c8e8"), hair_tip=hx("#7cc8ff"),
        eye_l=hx("#78c8ff"), eye_dk_l=hx("#2a6ea6"), eye_r=hx("#78c8ff"), eye_dk_r=hx("#2a6ea6"),
        skin=hx("#fbe4d6"), skin_sh=hx("#e6c0ae"), mouth=hx("#c47688"),
        top=hx("#f7fbff"), top_sh=hx("#c8d8ea"), top_mid=hx("#e2edf9"),
        shoulder=hx("#9cd6ff"), shoulder_hi=hx("#d2f0ff"),
        trim=hx("#e8d08c"), trim_dk=hx("#b0944a"), inner=hx("#3a6c9a"),
        belt=hx("#7fd0ff"), belt_dk=hx("#3a84be"), buckle=hx("#f4e6b0"),
        skirt=hx("#bfe6ff"), skirt_sh=hx("#8cc4ec"), skirt_hem=hx("#f7fbff"),
        legs=hx("#f2f9ff"), legs_sh=hx("#c8daec"),
        boot_band=hx("#f7fbff"), boot=hx("#8cc8f4"), boot_hi=hx("#c6ecff"),
        boot_dk=hx("#3e78b0"), sole=hx("#e8f2fc"),
        ribbon=hx("#9cd4ff"), ribbon_hi=hx("#e0f4ff"), ribbon_dk=hx("#4a8cc4"),
        cuff=hx("#9cd6ff"), cuff_dk=hx("#3a84be"),
    ),
    "qianlei": look(
        name="钱磊", alias="钱胖子", epithet="召唤系", role="召唤 / 控制",
        hair_style="short", body="chubby", extras=frozenset({"coin"}),
        hair=hx("#4a3226"), hair_hi=hx("#7a5a42"), hair_acc=hx("#5c4030"),
        eye_l=hx("#b08a52"), eye_dk_l=hx("#5a3e22"), eye_r=hx("#b08a52"), eye_dk_r=hx("#5a3e22"),
        eye_hi=hx("#fff6e2"),
        skin=hx("#fbdcc0"), skin_sh=hx("#e6b896"), blush=hx("#f0a088"),
        top=hx("#f8efd8"), top_sh=hx("#d8c8a6"), top_mid=hx("#eee2c2"),
        shoulder=hx("#2f6a60"), shoulder_hi=hx("#4e9488"),
        trim=hx("#f4ce6c"), trim_dk=hx("#b88a36"), inner=hx("#3a2a20"),
        belt=hx("#8a5a34"), belt_dk=hx("#5e3a20"), buckle=hx("#f4ce6c"),
        legs=hx("#6a523c"), legs_sh=hx("#4e3a28"),
        boot_band=hx("#8a5a34"), boot=hx("#4e3626"), boot_hi=hx("#7c5a42"), boot_dk=hx("#2e1e14"),
        sole=hx("#d8c8a6"),
        ribbon=hx("#f4ce6c"), ribbon_hi=hx("#ffeaa8"), ribbon_dk=hx("#b88a36"),
        cuff=hx("#2f6a60"), cuff_dk=hx("#1c443e"),
        hair_hi2=hx("#d8b86a"),
    ),
    "liufeng": look(
        name="刘锋", alias="疯子", epithet="白龙王", role="敏攻",
        hair_style="spiky", body="slim", eyes="narrow", extras=frozenset({"spear"}),
        hair=hx("#242c3a"), hair_hi=hx("#5c7088"), hair_acc=hx("#c6d2e2"),  # 银白发挑染
        eye_l=hx("#6cb8f0"), eye_dk_l=hx("#1e5080"), eye_r=hx("#6cb8f0"), eye_dk_r=hx("#1e5080"),
        skin=hx("#f6d5b8"), skin_sh=hx("#dcb090"), mouth=hx("#a05a58"),
        top=hx("#eef3fa"), top_sh=hx("#c2d0e2"), top_mid=hx("#dce6f2"),
        shoulder=hx("#6aaade"), shoulder_hi=hx("#b4e0ff"),
        trim=hx("#34527e"), trim_dk=hx("#1e3458"), inner=hx("#1e2c48"),
        belt=hx("#34527e"), belt_dk=hx("#1e3458"), buckle=hx("#c6e4ff"),
        legs=hx("#2a3a58"), legs_sh=hx("#1a2640"),
        boot_band=hx("#6aaade"), boot=hx("#22324e"), boot_hi=hx("#7ab4e4"), boot_dk=hx("#101b2e"),
        sole=hx("#dce6f2"),
        ribbon=hx("#7fc0f4"), ribbon_hi=hx("#c8ecff"), ribbon_dk=hx("#3a78ac"),
        cuff=hx("#6aaade"), cuff_dk=hx("#2e5e8e"),
    ),
    "yuanen": look(
        name="原恩辉辉", alias="", epithet="精灵王", role="强攻 / 控制",
        hair_style="elf", extras=frozenset({"bow_weapon"}),
        hair=hx("#f4ead8"), hair_hi=hx("#fffaf0"), hair_acc=hx("#d8c8b4"), hair_tip=hx("#f8b8d0"),
        eye_l=hx("#e0609c"), eye_dk_l=hx("#7a2450"), eye_r=hx("#9c7cff"), eye_dk_r=hx("#4a2c94"),
        skin=hx("#fce8dc"), skin_sh=hx("#e8c4b6"), blush=hx("#f6b0ac"), mouth=hx("#c47a8a"),
        top=hx("#f4fbf2"), top_sh=hx("#c4dec8"), top_mid=hx("#e0f2e2"),
        shoulder=hx("#4aaa78"), shoulder_hi=hx("#94e4b4"),
        trim=hx("#e8c878"), trim_dk=hx("#b0904a"), inner=hx("#2e6e54"),
        belt=hx("#4aaa78"), belt_dk=hx("#2a7050"), buckle=hx("#f4e6a8"),
        legs=hx("#f2f9f0"), legs_sh=hx("#c8dcc8"),
        boot_band=hx("#e8c878"), boot=hx("#6a5438"), boot_hi=hx("#b89464"), boot_dk=hx("#3e2e1c"),
        sole=hx("#e0d2b8"),
        ribbon=hx("#7c6ade"), ribbon_hi=hx("#b8acff"), ribbon_dk=hx("#4c3ea8"),
        cuff=hx("#4aaa78"), cuff_dk=hx("#2a7050"),
    ),
    "tangyu": look(
        name="唐雨格", alias="", epithet="天干麒麟", role="强攻 / 控制",
        hair_style="updo", eyes="smile", extras=frozenset({"five_beads"}), wear_skirt=True,
        hair=hx("#2e283c"), hair_hi=hx("#5a5070"), hair_acc=hx("#7c6e98"),
        eye_l=hx("#f0c060"), eye_dk_l=hx("#8a5a1a"), eye_r=hx("#f0c060"), eye_dk_r=hx("#8a5a1a"),
        eye_hi=hx("#fff8dc"),
        skin=hx("#fce0c8"), skin_sh=hx("#e6b89c"), blush=hx("#f4a898"), mouth=hx("#b45e62"),
        top=hx("#f7fbf4"), top_sh=hx("#c4d8cc"), top_mid=hx("#e2f0e4"),
        shoulder=hx("#2f8e78"), shoulder_hi=hx("#62c8ac"),
        trim=hx("#f0cc78"), trim_dk=hx("#b08a3c"), inner=hx("#1e4a44"),
        belt=hx("#f0cc78"), belt_dk=hx("#b08a3c"), buckle=hx("#fff0b8"),
        skirt=hx("#2a7a68"), skirt_sh=hx("#1e5c50"), skirt_hem=hx("#f0cc78"),
        legs=hx("#f6f3ea"), legs_sh=hx("#d4ccbc"),
        boot_band=hx("#f0cc78"), boot=hx("#2a6e62"), boot_hi=hx("#62c0ac"), boot_dk=hx("#123e36"),
        sole=hx("#f0e4c4"),
        ribbon=hx("#62c8ac"), ribbon_hi=hx("#a8f0dc"), ribbon_dk=hx("#2f8e78"),
        cuff=hx("#2f8e78"), cuff_dk=hx("#1e5c50"),
        hair_hi2=hx("#f0c060"),
    ),
}

ORDER = ["xuanyu", "baixiu", "lanmeng", "qianlei", "liufeng", "yuanen", "tangyu"]
DISPLAY_ORDER = ["baixiu", "lanmeng", "qianlei", "liufeng", "yuanen", "tangyu", "xuanyu"]


def new_canvas():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def r(d, x0, y0, x1, y1, col):
    d.rectangle([x0, y0, x1, y1], fill=col)


def thick_ribbon(d, pts, col, hi, width=3):
    for i in range(len(pts) - 1):
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        d.line([x0, y0, x1, y1], fill=col, width=width)
        d.line([x0 - 1, y0 - 1, x1 - 1, y1 - 1], fill=hi, width=1)
    x, y = pts[-1]
    d.rectangle([x - 1, y - 1, x + 1, y + 1], fill=col)


def draw_bow(d, cx, cy, col, hi, dk):
    """小蝴蝶结（宽约 11px）。"""
    d.polygon([(cx - 1, cy), (cx - 5, cy - 2), (cx - 6, cy + 2), (cx - 2, cy + 2)], fill=col)
    d.polygon([(cx + 1, cy), (cx + 5, cy - 2), (cx + 6, cy + 2), (cx + 2, cy + 2)], fill=col)
    r(d, cx - 3, cy - 2, cx - 2, cy - 1, hi)
    r(d, cx + 3, cy - 1, cx + 4, cy, hi)
    r(d, cx - 1, cy - 1, cx + 1, cy + 1, dk)


def draw_snowflake(d, cx, cy, col, hi):
    r(d, cx - 1, cy - 2, cx + 1, cy + 2, col)
    r(d, cx - 2, cy - 1, cx + 2, cy + 1, col)
    r(d, cx, cy, cx, cy, hi)
    r(d, cx - 2, cy - 2, cx - 2, cy - 2, col)
    r(d, cx + 2, cy + 2, cx + 2, cy + 2, col)


def draw_coin(d, cx, cy, L):
    d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=L["trim"], outline=L["trim_dk"])
    r(d, cx - 1, cy - 1, cx + 1, cy + 1, L["trim_dk"])
    r(d, cx, cy, cx, cy, L["buckle"])
    r(d, cx - 2, cy - 2, cx - 2, cy - 2, L["buckle"])


def draw_spear(d, phase=0):
    """刘锋的白龙王枪（右手侧竖持，四方向都可见）。"""
    ink = (30, 40, 58, 255)
    shaft = (236, 242, 250, 255)
    hi = (255, 255, 255, 255)
    sh = (150, 172, 200, 255)
    tip = (214, 234, 252, 255)
    glow = (118, 200, 255, 255)
    tassel = (92, 178, 240, 255)
    x = 29
    d.line([(x, 46), (x, 8)], fill=ink, width=4)
    d.line([(x, 46), (x, 8)], fill=shaft, width=2)
    d.line([(x - 1, 44), (x - 1, 12)], fill=sh, width=1)
    # 枪头（白龙龙头状）
    d.polygon([(29, 0), (31, 4), (31, 8), (29, 11), (27, 8), (27, 4)], fill=tip, outline=ink)
    r(d, 28, 3, 29, 5, glow)
    r(d, 28, 2, 28, 3, hi)
    # 枪缨
    thick_ribbon(d, [(27, 10), (24, 13), (24, 17)], tassel, glow, 1)
    if phase in (0, 2):
        r(d, 30, 6, 30, 6, hi)
        r(d, 27, 1, 27, 1, hi)


def draw_bow_weapon(d, phase=0):
    """原恩辉辉的精灵王弓（背在身后，左侧竖弧）。"""
    green = (74, 170, 120, 255)
    hi = (150, 240, 190, 255)
    dk = (36, 104, 78, 255)
    purple = (126, 102, 214, 255)
    purple_hi = (190, 174, 255, 255)
    string = (232, 240, 250, 200)
    thick_ribbon(d, [(9, 8), (4, 14), (2, 23), (4, 32), (9, 39)], green, hi, 2)
    r(d, 8, 9, 8, 38, dk)
    d.line([(9, 9), (9, 38)], fill=string, width=1)
    r(d, 1, 21, 2, 25, purple)
    r(d, 1, 22, 1, 23, purple_hi)
    r(d, 7, 7, 9, 9, hi)
    if phase in (1, 3):
        r(d, 0, 20, 0, 20, purple_hi)
        r(d, 9, 11, 9, 11, hi)


# ---------------------------------------------------------------- 腿 / 裙

def draw_legs(d, L, phase):
    lift_l = phase == 0
    lift_r = phase == 2
    chubby = L["body"] == "chubby"
    if chubby:
        spans = ((9, 15), (17, 23))
    else:
        spans = ((10, 15), (17, 22))
    for side, lift in (("L", lift_l), ("R", lift_r)):
        x0, x1 = spans[0] if side == "L" else spans[1]
        dy = -1 if lift else 0
        r(d, x0, 33, x1, 40, L["legs"])
        r(d, x0, 33, x1, 33, L["legs_sh"])
        if side == "L":
            r(d, x1 - 1, 34, x1, 40, L["legs_sh"])
        else:
            r(d, x0, 34, x0 + 1, 40, L["legs_sh"])
        by = 40 + dy
        bx0 = x0 - 1 if side == "L" else x0
        bx1 = x1 if side == "L" else x1 + 1
        r(d, bx0, by, bx1, by + 1, L["boot_band"])
        r(d, bx0, by + 2, bx1, by + 5, L["boot"])
        r(d, bx0, by + 2, bx0 + 2, by + 5, L["boot_hi"])
        r(d, bx0, by + 4, bx1, by + 5, L["boot_dk"])
        r(d, x0, by + 5, x1, by + 6, L["sole"])
        r(d, bx0, by + 6, bx1, by + 7, INK)


def draw_skirt(d, L, ty, sw):
    top = ty + 10
    sk, sh, hem = L["skirt"], L["skirt_sh"], L["skirt_hem"]
    d.polygon([(10, top), (22, top), (25 + sw, top + 8), (7 + sw, top + 8)], fill=sk)
    r(d, 10, top, 22, top + 1, sk)
    r(d, 7 + sw, top + 8, 25 + sw, top + 9, hem)
    r(d, 9 + sw, top + 7, 23 + sw, top + 7, sh)
    # 裙褶
    r(d, 13, top + 3, 13, top + 7, sh)
    r(d, 16, top + 2, 16, top + 7, sh)
    r(d, 19, top + 3, 19, top + 7, sh)
    r(d, 22 + (sw if sw > 0 else 0), top + 3, 22 + (sw if sw > 0 else 0), top + 7, sh)


# ---------------------------------------------------------------- 头（正面 / 背面公用）

def face_front(d, L, hy, chubby=False):
    if chubby:
        d.ellipse([6, hy + 6, 26, hy + 18], fill=L["skin"])
        r(d, 8, hy + 17, 24, hy + 18, L["skin_sh"])
        r(d, 6, hy + 12, 7, hy + 15, L["skin_sh"])
        r(d, 25, hy + 12, 26, hy + 15, L["skin_sh"])
    else:
        d.ellipse([8, hy + 6, 24, hy + 17], fill=L["skin"])
        r(d, 10, hy + 15, 22, hy + 16, L["skin_sh"])


def eyes_front(d, L, hy, chubby=False):
    exs = (9, 19) if chubby else (10, 18)
    if L["eyes"] == "narrow":
        for i, ex in enumerate(exs):
            col = L["eye_l"] if i == 0 else L["eye_r"]
            dk = L["eye_dk_l"] if i == 0 else L["eye_dk_r"]
            r(d, ex, hy + 10, ex + 4, hy + 13, INK)
            r(d, ex + 1, hy + 10, ex + 3, hy + 12, L["eye_hi"])
            r(d, ex + 1, hy + 11, ex + 3, hy + 12, col)
            r(d, ex + 2, hy + 12, ex + 2, hy + 13, dk)
            r(d, ex + 1, hy + 10, ex + 1, hy + 11, col)
        # 锋利的剑眉
        d.line([(9, hy + 8), (13, hy + 9)], fill=L["hair"], width=1)
        d.line([(23, hy + 8), (19, hy + 9)], fill=L["hair"], width=1)
        return
    for i, ex in enumerate(exs):
        col = L["eye_l"] if i == 0 else L["eye_r"]
        dk = L["eye_dk_l"] if i == 0 else L["eye_dk_r"]
        r(d, ex, hy + 10, ex + 4, hy + 14, INK)
        r(d, ex + 1, hy + 10, ex + 3, hy + 14, L["eye_hi"])
        r(d, ex + 1, hy + 11, ex + 3, hy + 13, col)
        r(d, ex + 2, hy + 12, ex + 3, hy + 14, dk)
        r(d, ex + 1, hy + 10, ex + 1, hy + 11, L["eye_hi"])
        r(d, ex + 3, hy + 13, ex + 3, hy + 13, L["eye_hi"])
    if L["eyes"] == "smile":
        r(d, 9, hy + 14, 9, hy + 14, L["blush"])
        r(d, 24, hy + 14, 24, hy + 14, L["blush"])
        r(d, 15, hy + 16, 17, hy + 16, L["mouth"])
        r(d, 14, hy + 15, 14, hy + 15, L["mouth"])
        r(d, 18, hy + 15, 18, hy + 15, L["mouth"])
    else:
        r(d, 8, hy + 14, 9, hy + 14, L["blush"])
        r(d, 23, hy + 14, 24, hy + 14, L["blush"])
        r(d, 15, hy + 16, 17, hy + 16, L["mouth"])
        r(d, 16, hy + 17, 16, hy + 17, L["mouth"])


def brows_front(d, L, hy):
    if L["eyes"] == "narrow":
        return
    brow = L["hair"]
    r(d, 10, hy + 9, 13, hy + 9, brow)
    r(d, 19, hy + 9, 22, hy + 9, brow)


def hair_front_xuanyu(d, L, hy):
    d.ellipse([5, hy, 27, hy + 16], fill=L["hair"])
    d.ellipse([8, hy + 6, 24, hy + 17], fill=L["skin"])
    r(d, 10, hy + 15, 22, hy + 16, L["skin_sh"])
    r(d, 6, hy + 6, 8, hy + 17, L["hair"])
    r(d, 24, hy + 6, 26, hy + 17, L["hair"])
    r(d, 6, hy + 16, 8, hy + 19, L["hair"])
    r(d, 24, hy + 16, 26, hy + 19, L["hair"])
    r(d, 7, hy, 25, hy + 5, L["hair"])
    for (x0, x1, y1) in [(8, 10, hy + 9), (11, 13, hy + 8), (15, 16, hy + 7), (18, 20, hy + 8), (22, 24, hy + 9)]:
        d.polygon([(x0, hy + 4), (x1, hy + 4), ((x0 + x1) // 2, y1)], fill=L["hair"])
    d.polygon([(15, hy + 1), (17, hy), (18, hy + 3), (16, hy + 3)], fill=L["hair"])
    r(d, 16, hy - 2, 17, hy, L["hair"])
    r(d, 9, hy + 2, 13, hy + 3, L["hair_hi"])
    r(d, 18, hy + 1, 22, hy + 2, L["hair_acc"])
    r(d, 7, hy + 5, 8, hy + 7, L["hair_hi"])
    # 优化：金银双色挑染 + 发丝高光
    r(d, 10, hy + 3, 12, hy + 4, L.get("hair_hi2", L["hair_hi"]))
    r(d, 11, hy + 5, 11, hy + 6, L.get("hair_hi2", L["hair_hi"]))
    r(d, 20, hy + 1, 23, hy + 2, (206, 218, 232, 255))
    r(d, 24, hy + 8, 25, hy + 11, L["hair_hi"])
    r(d, 21, hy + 2, 22, hy + 2, L["hair_hi"])
    r(d, 15, hy + 2, 15, hy + 3, L["hair_acc"])


def hair_front_long(d, L, hy):
    h, hi, acc, tip = L["hair"], L["hair_hi"], L["hair_acc"], L.get("hair_tip") or L["hair_acc"]
    # 后发（长）
    d.ellipse([4, hy, 28, hy + 18], fill=h)
    r(d, 4, hy + 12, 8, hy + 24, h)
    r(d, 24, hy + 12, 28, hy + 24, h)
    r(d, 4, hy + 22, 8, hy + 26, tip)
    r(d, 24, hy + 22, 28, hy + 26, tip)
    # 脸
    d.ellipse([8, hy + 6, 24, hy + 17], fill=L["skin"])
    r(d, 10, hy + 15, 22, hy + 16, L["skin_sh"])
    # 侧发
    r(d, 5, hy + 7, 7, hy + 19, h)
    r(d, 25, hy + 7, 27, hy + 19, h)
    r(d, 5, hy + 19, 8, hy + 27, h)
    r(d, 24, hy + 19, 27, hy + 27, h)
    r(d, 8, hy + 26, 8, hy + 27, tip)
    r(d, 24, hy + 26, 24, hy + 27, tip)
    # 头顶
    r(d, 7, hy, 25, hy + 5, h)
    d.polygon([(8, hy + 4), (10, hy + 4), (9, hy + 9)], fill=h)
    d.polygon([(12, hy + 4), (15, hy + 4), (13, hy + 8)], fill=h)
    d.polygon([(18, hy + 4), (21, hy + 4), (20, hy + 8)], fill=h)
    d.polygon([(23, hy + 4), (25, hy + 4), (25, hy + 9)], fill=h)
    # 高光
    r(d, 9, hy + 2, 14, hy + 3, hi)
    r(d, 18, hy + 1, 23, hy + 2, acc)
    r(d, 6, hy + 8, 6, hy + 12, hi)
    r(d, 25, hy + 10, 25, hy + 14, hi)
    r(d, 7, hy + 13, 7, hy + 19, acc)
    r(d, 25, hy + 13, 25, hy + 19, acc)
    # 发梢渐变
    r(d, 6, hy + 20, 7, hy + 22, tip)
    r(d, 25, hy + 20, 26, hy + 22, tip)


def hair_front_updo(d, L, hy):
    h, hi, acc = L["hair"], L["hair_hi"], L["hair_acc"]
    # 发髻（头顶）
    d.ellipse([11, 0, 21, 8], fill=h)
    d.ellipse([14, 0, 20, 5], fill=hi)
    r(d, 12, 6, 20, 8, h)
    # 头
    d.ellipse([5, hy, 27, hy + 16], fill=h)
    d.ellipse([8, hy + 6, 24, hy + 17], fill=L["skin"])
    r(d, 10, hy + 15, 22, hy + 16, L["skin_sh"])
    r(d, 6, hy + 6, 8, hy + 15, h)
    r(d, 24, hy + 6, 26, hy + 15, h)
    r(d, 6, hy + 14, 7, hy + 18, h)
    r(d, 25, hy + 14, 26, hy + 18, h)
    r(d, 7, hy, 25, hy + 5, h)
    # 五色发丝：青、红、黄、金、蓝
    colors = [(96, 220, 206, 255), (244, 112, 112, 255), (248, 216, 110, 255), (240, 190, 96, 255), (104, 156, 240, 255)]
    for i, col in enumerate(colors):
        x = 7 + i * 4
        r(d, x, hy + 3, x + 1, hy + 6, col)
        r(d, x, hy + 5, x + 1, hy + 8, col)
    r(d, 9, hy + 1, 13, hy + 2, hi)
    r(d, 18, hy + 1, 22, hy + 2, acc)
    # 发簪
    r(d, 10, 3, 22, 3, L["trim"])
    r(d, 15, 2, 17, 4, L["trim_dk"])
    r(d, 15, 2, 16, 3, L["buckle"])


def hair_front_short(d, L, hy):
    h, hi, acc = L["hair"], L["hair_hi"], L["hair_acc"]
    d.ellipse([4, hy, 28, hy + 17], fill=h)
    if L["body"] == "chubby":
        d.ellipse([6, hy + 6, 26, hy + 18], fill=L["skin"])
        r(d, 8, hy + 17, 24, hy + 18, L["skin_sh"])
        r(d, 6, hy + 12, 7, hy + 15, L["skin_sh"])
        r(d, 25, hy + 12, 26, hy + 15, L["skin_sh"])
    else:
        d.ellipse([8, hy + 6, 24, hy + 17], fill=L["skin"])
        r(d, 10, hy + 15, 22, hy + 16, L["skin_sh"])
    # 短发鬓角
    r(d, 5, hy + 6, 7, hy + 13, h)
    r(d, 25, hy + 6, 27, hy + 13, h)
    # 平刘海 + 小尖
    r(d, 7, hy, 25, hy + 5, h)
    for (x0, x1, y1) in [(8, 11, hy + 8), (13, 15, hy + 7), (17, 19, hy + 8), (21, 24, hy + 8)]:
        d.polygon([(x0, hy + 4), (x1, hy + 4), ((x0 + x1) // 2, y1)], fill=h)
    r(d, 10, hy + 2, 15, hy + 3, hi)
    r(d, 19, hy + 2, 23, hy + 3, acc)
    # 头顶小呆毛
    r(d, 16, hy - 1, 17, hy + 1, h)
    r(d, 18, hy, 19, hy + 1, h)


def hair_front_spiky(d, L, hy):
    h, hi, acc = L["hair"], L["hair_hi"], L["hair_acc"]
    d.ellipse([5, hy + 1, 27, hy + 16], fill=h)
    # 刺猬头：尖刺
    for x0 in (6, 10, 14, 18, 22):
        d.polygon([(x0, hy + 4), (x0 + 4, hy + 4), (x0 + 2, hy - 2)], fill=h)
    r(d, 7, hy + 2, 25, hy + 6, h)
    d.ellipse([8, hy + 6, 24, hy + 17], fill=L["skin"])
    r(d, 10, hy + 15, 22, hy + 16, L["skin_sh"])
    r(d, 6, hy + 8, 8, hy + 14, h)
    r(d, 24, hy + 8, 26, hy + 14, h)
    # 刘海斜尖
    d.polygon([(9, hy + 4), (15, hy + 5), (12, hy + 10)], fill=h)
    d.polygon([(16, hy + 5), (23, hy + 4), (20, hy + 10)], fill=h)
    # 银白挑染
    r(d, 17, hy + 1, 19, hy + 2, acc)
    r(d, 20, hy + 4, 21, hy + 7, acc)
    r(d, 8, hy + 3, 12, hy + 4, hi)
    r(d, 12, hy + 2, 13, hy + 4, hi)


def hair_front_elf(d, L, hy):
    hair_front_long(d, L, hy)
    # 尖耳（精灵，向外伸出的长耳）
    ear, ear_in = L["skin"], L["blush"]
    d.polygon([(8, hy + 10), (1, hy + 6), (4, hy + 15), (8, hy + 14)], fill=ear)
    d.polygon([(24, hy + 10), (31, hy + 6), (28, hy + 15), (24, hy + 14)], fill=ear)
    # 耳廓描边 + 耳内粉
    d.line([(1, hy + 6), (4, hy + 15), (8, hy + 14)], fill=L["skin_sh"])
    d.line([(31, hy + 6), (28, hy + 15), (24, hy + 14)], fill=L["skin_sh"])
    r(d, 3, hy + 9, 5, hy + 12, ear_in)
    r(d, 27, hy + 9, 29, hy + 12, ear_in)
    r(d, 2, hy + 7, 2, hy + 8, L["skin_sh"])
    r(d, 30, hy + 7, 30, hy + 8, L["skin_sh"])


def hair_back(d, L, phase, hy=2):
    h, hi, acc = L["hair"], L["hair_hi"], L["hair_acc"]
    tip = L.get("hair_tip") or acc
    sw = SWAY[phase]
    style = L["hair_style"]
    if style in ("long", "elf"):
        # 大片长发披在背后
        d.ellipse([4, hy, 28, hy + 18], fill=h)
        r(d, 5, hy + 12, 27, hy + 30, h)
        r(d, 5, hy + 28, 27, hy + 32, h)
        r(d, 6 + sw, hy + 31, 12 + sw, hy + 34, h)
        r(d, 20 + sw, hy + 31, 26 + sw, hy + 34, tip)
        r(d, 8, hy + 32, 14, hy + 34, tip)
        # 发流高光
        r(d, 9, hy + 4, 15, hy + 5, hi)
        r(d, 18, hy + 2, 23, hy + 3, hi)
        r(d, 15, hy + 6, 16, hy + 26, acc)
        r(d, 8, hy + 10, 8, hy + 22, acc)
        r(d, 23, hy + 9, 23, hy + 22, acc)
        r(d, 11, hy + 20, 11, hy + 28, hi)
        r(d, 20, hy + 18, 20, hy + 28, hi)
        # 发梢分缕
        r(d, 7, hy + 27, 9, hy + 31, tip)
        r(d, 14, hy + 28, 15, hy + 31, tip)
        r(d, 22, hy + 27, 24, hy + 31, tip)
    elif style == "updo":
        # 发髻 + 收拢的头发
        d.ellipse([11, 0, 21, 8], fill=h)
        d.ellipse([14, 0, 20, 5], fill=hi)
        r(d, 12, 6, 20, 8, h)
        d.ellipse([5, hy, 27, hy + 18], fill=h)
        r(d, 7, hy + 14, 25, hy + 22, h)
        r(d, 9, hy + 21, 23, hy + 23, h)
        r(d, 9, hy + 22, 14, hy + 24, tip)
        r(d, 19, hy + 22, 23, hy + 24, tip)
        # 五色发丝（发髻下）
        colors = [(96, 220, 206, 255), (244, 112, 112, 255), (248, 216, 110, 255), (240, 190, 96, 255), (104, 156, 240, 255)]
        for i, col in enumerate(colors):
            x = 8 + i * 4
            r(d, x, hy + 8, x + 1, hy + 15, col)
        r(d, 9, hy + 3, 14, hy + 4, hi)
        r(d, 18, hy + 3, 23, hy + 4, acc)
        r(d, 10, 3, 22, 3, L["trim"])
        r(d, 15, 2, 17, 4, L["trim_dk"])
    else:
        d.ellipse([4, hy, 28, hy + 18], fill=h)
        r(d, 7, hy + 14, 25, hy + 20, h)
        r(d, 10, hy + 19, 22, hy + 21, tip if style == "xuanyu" else h)
        r(d, 9, hy + 3, 15, hy + 4, hi)
        r(d, 18, hy + 2, 23, hy + 3, hi)
        r(d, 15, hy + 6, 16, hy + 16, acc)
        r(d, 8, hy + 8, 8, hy + 15, hi)
        r(d, 23, hy + 8, 23, hy + 15, hi)
        if style == "spiky":
            for x0 in (6, 10, 14, 18, 22):
                d.polygon([(x0, hy + 5), (x0 + 4, hy + 5), (x0 + 2, hy - 1)], fill=h)
            r(d, 17, hy + 2, 19, hy + 3, acc)
        if style == "short":
            r(d, 16, hy - 1, 17, hy + 1, h)


# ---------------------------------------------------------------- 正面

def draw_front(L, phase):
    img, d = new_canvas()
    b, sw = BOB[phase], SWAY[phase]
    lift_l, lift_r = phase == 0, phase == 2
    arm_l, arm_r = ARM_L[phase], ARM_R[phase]
    h = L["hair_style"]
    ex = L["extras"]

    d.ellipse([6, 43, 26, 47], fill=SHADOW)

    # 身后：飘带 / 长发的后发尾部 / 武器
    if "ribbons" in ex:
        thick_ribbon(d, [(8, 30), (4 + sw, 35), (3 + sw, 41), (5 + sw, 45)], L["ribbon"], L["ribbon_hi"], 3)
        thick_ribbon(d, [(10, 31), (8 + sw, 38), (8 + sw, 43)], L["ribbon_dk"], L["ribbon"], 2)
    if h in ("long", "elf"):
        side = L["hair"]
        tip = L.get("hair_tip") or L["hair_acc"]
        r(d, 4, 17, 7, 28, side)
        r(d, 25, 17, 28, 28, side)
        r(d, 4, 26, 7, 29, tip)
        r(d, 25, 26, 28, 29, tip)
    if "spear" in ex:
        draw_spear(d, phase)
    if "bow_weapon" in ex:
        draw_bow_weapon(d, phase)

    draw_legs(d, L, phase)
    ty = 20 + b
    if L["wear_skirt"]:
        draw_skirt(d, L, ty, sw)

    # ---- 躯干
    chubby = L["body"] == "chubby"
    slim = L["body"] == "slim" or L["wear_skirt"]
    lo, hi = (7, 25) if chubby else ((10, 22) if slim else (9, 23))
    top, tsh, tmid = L["top"], L["top_sh"], L["top_mid"]
    r(d, lo, ty, hi, ty + 11, top)
    r(d, lo, ty + 2, lo + 1, ty + 10, tsh)
    r(d, hi - 1, ty, hi, ty + 10, tsh)
    r(d, lo, ty + 10, hi, ty + 11, tsh)
    # 肩部色块
    d.polygon([(lo, ty), (lo + 4, ty), (lo + 3, ty + 4), (lo - 1, ty + 5)], fill=L["shoulder"])
    d.polygon([(hi, ty), (hi - 4, ty), (hi - 3, ty + 4), (hi + 1, ty + 5)], fill=L["shoulder"])
    d.line([(lo, ty), (lo + 4, ty)], fill=L["shoulder_hi"], width=1)
    d.line([(hi, ty), (hi - 4, ty)], fill=L["shoulder_hi"], width=1)
    if chubby:
        r(d, lo + 1, ty + 7, lo + 2, ty + 10, tsh)
        r(d, hi - 2, ty + 7, hi - 1, ty + 10, tsh)
    # 内衬 V 领 / 衣襟
    if "coin" not in ex:
        cx = 16
        d.polygon([(cx - 2, ty), (cx + 2, ty), (cx + 1, ty + 6), (cx - 1, ty + 6)], fill=L["inner"])
        d.line([(cx - 3, ty), (cx - 1, ty + 6)], fill=L["trim"], width=1)
        d.line([(cx + 3, ty), (cx + 1, ty + 6)], fill=L["trim"], width=1)
        r(d, cx, ty + 7, cx, ty + 7, L["trim_dk"])
        r(d, cx, ty + 9, cx, ty + 9, L["trim_dk"])
    else:
        r(d, 14, ty, 18, ty + 2, L["shoulder"])
        r(d, 14, ty, 18, ty, L["shoulder_hi"])
    # 腰带
    r(d, lo - 1, ty + 11, hi + 1, ty + 13, L["belt"])
    r(d, lo - 1, ty + 13, hi + 1, ty + 13, L["belt_dk"])
    r(d, 14, ty + 12, 18, ty + 14, L["belt_dk"])
    r(d, 15, ty + 12, 17, ty + 13, L["buckle"])
    if "ribbons" in ex:
        thick_ribbon(d, [(lo - 1, ty + 13), (6 + sw, ty + 16), (6 + sw, ty + 20)], L["ribbon_dk"], L["ribbon"], 2)

    # ---- 双臂
    if chubby:
        ax_l, ax_r = (2, 7), (25, 30)
    elif slim:
        ax_l, ax_r = (5, 8), (24, 27)
    else:
        ax_l, ax_r = (4, 8), (24, 28)
    for side, ady in (("L", arm_l), ("R", arm_r)):
        ax0, ax1 = ax_l if side == "L" else ax_r
        ay = 22 + b + ady
        r(d, ax0, ay, ax1, ay + 7, top)
        r(d, ax0, ay, ax1, ay, tmid)
        if side == "L":
            r(d, ax0, ay, ax0, ay + 7, tsh)
        else:
            r(d, ax1, ay, ax1, ay + 7, tsh)
        r(d, ax0, ay + 7, ax1, ay + 9, L["cuff"])
        r(d, ax0, ay + 9, ax1, ay + 9, L["cuff_dk"])
        r(d, ax0 + 1, ay + 10, ax1 - 1, ay + 12, L["skin"])
        r(d, ax0 + 1, ay + 12, ax1 - 1, ay + 12, L["skin_sh"])

    # 脖子
    r(d, 14, 17, 18, 20, L["skin_sh"])

    # ---- 头与脸
    hy = 2
    if h == "xuanyu":
        hair_front_xuanyu(d, L, hy)
    elif h in ("long",):
        hair_front_long(d, L, hy)
    elif h == "updo":
        hair_front_updo(d, L, hy)
    elif h == "short":
        hair_front_short(d, L, hy)
    elif h == "spiky":
        hair_front_spiky(d, L, hy)
    elif h == "elf":
        hair_front_elf(d, L, hy)
    brows_front(d, L, hy)
    eyes_front(d, L, hy, chubby=chubby)

    # 头顶 / 发饰
    if "hair_bow" in ex:
        draw_bow(d, 16, 2, L["ribbon_pink"], L["ribbon_pink_hi"], L["ribbon_pink_dk"])
        # 珊瑚色发饰
        r(d, 7, 2, 8, 4, (240, 150, 110, 255))
        r(d, 8, 1, 9, 2, (255, 196, 160, 255))
    if "snow_pin" in ex:
        draw_snowflake(d, 8, 5, (200, 234, 255, 255), (255, 255, 255, 255))
        r(d, 10, 7, 11, 8, L["accent_dk"])
    if "five_beads" in ex:
        # 发髻上的五色珠
        colors = [(96, 220, 206, 255), (244, 112, 112, 255), (248, 216, 110, 255), (240, 190, 96, 255), (104, 156, 240, 255)]
        for i, col in enumerate(colors):
            r(d, 11 + i * 2, 6, 12 + i * 2, 7, col)

    # ---- 胸前饰物
    if "chest_bow" in ex:
        draw_bow(d, 16, ty + 2, L["ribbon_pink"], L["ribbon_pink_hi"], L["ribbon_pink_dk"])
        thick_ribbon(d, [(14, ty + 3), (12 + sw, ty + 7), (12 + sw, ty + 11)], L["ribbon_pink"], L["ribbon_pink_hi"], 1)
        thick_ribbon(d, [(18, ty + 3), (20 + sw, ty + 7), (20 + sw, ty + 11)], L["ribbon_pink_dk"], L["ribbon_pink"], 1)
    if "coin" in ex:
        draw_coin(d, 16, ty + 5, L)
        draw_coin(d, lo + 1, ty + 11, L)
        # 钱袋
        r(d, lo - 2, ty + 12, lo + 1, ty + 15, L["belt"])
        r(d, lo - 1, ty + 11, lo, ty + 12, L["trim"])
    if "five_beads" in ex:
        colors = [(96, 220, 206, 255), (244, 112, 112, 255), (248, 216, 110, 255), (240, 190, 96, 255), (104, 156, 240, 255)]
        for i, col in enumerate(colors):
            r(d, 9 + i * 3, ty + 11, 10 + i * 3, ty + 12, col)
    if "dragon_emblem" in ex:
        # 胸口龙纹金徽
        r(d, 15, ty + 7, 17, ty + 9, L["trim"])
        r(d, 14, ty + 8, 18, ty + 8, L["trim_dk"])
        r(d, 16, ty + 7, 16, ty + 8, L["buckle"])
        # 双肩龙鳞金点
        r(d, lo + 1, ty + 2, lo + 1, ty + 3, L["trim"])
        r(d, lo + 3, ty + 1, lo + 3, ty + 2, L["trim"])
        r(d, hi - 1, ty + 2, hi - 1, ty + 3, L["trim"])
        r(d, hi - 3, ty + 1, hi - 3, ty + 2, L["trim"])

    return img


# ---------------------------------------------------------------- 背面

def draw_back(L, phase):
    img, d = new_canvas()
    b, sw = BOB[phase], SWAY[phase]
    lift_l, lift_r = phase == 0, phase == 2
    arm_l, arm_r = ARM_L[phase], ARM_R[phase]
    h = L["hair_style"]
    ex = L["extras"]

    d.ellipse([6, 43, 26, 47], fill=SHADOW)

    if "ribbons" in ex:
        thick_ribbon(d, [(13, 21), (9 + sw, 28), (7 + sw, 35), (9 + sw, 40)], L["ribbon"], L["ribbon_hi"], 3)
        thick_ribbon(d, [(19, 21), (22 + sw, 28), (24 + sw, 34), (22 + sw, 39)], L["ribbon_dk"], L["ribbon"], 3)
    if "spear" in ex:
        draw_spear(d, phase)

    draw_legs(d, L, phase)
    ty = 20 + b
    if L["wear_skirt"]:
        draw_skirt(d, L, ty, sw)

    # ---- 躯干背面
    chubby = L["body"] == "chubby"
    slim = L["body"] == "slim" or L["wear_skirt"]
    lo, hi = (7, 25) if chubby else ((10, 22) if slim else (9, 23))
    top, tsh = L["top"], L["top_sh"]
    r(d, lo, ty, hi, ty + 11, top)
    r(d, lo, ty + 2, lo + 1, ty + 10, tsh)
    r(d, hi, ty, hi, ty + 10, tsh)
    r(d, lo, ty + 10, hi, ty + 11, tsh)
    # 后领
    r(d, lo + 2, ty, hi - 2, ty + 2, L["shoulder"])
    r(d, lo + 2, ty, hi - 2, ty, L["shoulder_hi"])
    # 背部纹样（统一用肩色 + 金徽）
    c = 16
    if "dragon_emblem" in ex:
        r(d, c - 1, ty + 3, c + 1, ty + 9, L["shoulder"])
        r(d, c - 2, ty + 5, c + 2, ty + 7, L["shoulder"])
        r(d, c - 1, ty + 4, c + 1, ty + 8, L["shoulder"])
        r(d, c, ty + 5, c, ty + 6, L["trim"])
        r(d, c - 1, ty + 5, c + 1, ty + 6, L["trim"])
        r(d, c, ty + 6, c, ty + 7, L["trim_dk"])
    elif "coin" in ex:
        draw_coin(d, c, ty + 6, L)
    elif "ribbons" not in ex:
        r(d, c, ty + 3, c, ty + 8, L["shoulder"])
        r(d, c - 1, ty + 5, c + 1, ty + 6, L["shoulder"])
        r(d, c, ty + 5, c, ty + 5, L["trim"])
    # 腰带
    r(d, lo - 1, ty + 11, hi + 1, ty + 13, L["belt"])
    r(d, lo - 1, ty + 13, hi + 1, ty + 13, L["belt_dk"])
    if "five_beads" in ex:
        colors = [(96, 220, 206, 255), (244, 112, 112, 255), (248, 216, 110, 255), (240, 190, 96, 255), (104, 156, 240, 255)]
        for i, col in enumerate(colors):
            r(d, 9 + i * 3, ty + 11, 10 + i * 3, ty + 12, col)

    # ---- 双臂背面
    if chubby:
        ax_l, ax_r = (2, 7), (25, 30)
    elif slim:
        ax_l, ax_r = (5, 8), (24, 27)
    else:
        ax_l, ax_r = (4, 8), (24, 28)
    for side, ady in (("L", arm_l), ("R", arm_r)):
        ax0, ax1 = ax_l if side == "L" else ax_r
        ay = 22 + b + ady
        r(d, ax0, ay, ax1, ay + 7, top)
        r(d, ax0, ay, ax1, ay, L["top_mid"])
        r(d, ax0, ay, ax0, ay + 7, tsh)
        r(d, ax0, ay + 7, ax1, ay + 9, L["cuff"])
        r(d, ax0, ay + 9, ax1, ay + 9, L["cuff_dk"])
        r(d, ax0 + 1, ay + 10, ax1 - 1, ay + 12, L["skin"])
        r(d, ax0 + 1, ay + 12, ax1 - 1, ay + 12, L["skin_sh"])

    r(d, 14, 17, 18, 20, L["skin_sh"])

    # ---- 后脑勺 / 后发
    hair_back(d, L, phase)

    # 背面饰物
    if "hair_bow" in ex:
        draw_bow(d, 16, 13, L["ribbon_pink"], L["ribbon_pink_hi"], L["ribbon_pink_dk"])
        thick_ribbon(d, [(13, 15), (12 + sw, 22), (12 + sw, 28)], L["ribbon_pink"], L["ribbon_pink_hi"], 2)
        thick_ribbon(d, [(19, 15), (20 + sw, 22), (20 + sw, 28)], L["ribbon_pink_dk"], L["ribbon_pink"], 2)
    if "bow_weapon" in ex:
        draw_bow_weapon(d, phase)
    if "snow_pin" in ex:
        draw_snowflake(d, 8, 6, (200, 234, 255, 255), (255, 255, 255, 255))

    return img


# ---------------------------------------------------------------- 侧面（朝右）

def draw_side(L, phase):
    img, d = new_canvas()
    b, sw = BOB[phase], SWAY[phase]
    off_front = [4, 1, -3, -1][phase]
    off_back = [-3, -1, 4, 1][phase]
    arm_dx = [-2, 0, 2, 0][phase]
    h = L["hair_style"]
    ex = L["extras"]
    chubby = L["body"] == "chubby"
    slim = L["body"] == "slim" or L["wear_skirt"]

    d.ellipse([5, 43, 27, 47], fill=SHADOW)

    if "ribbons" in ex:
        thick_ribbon(d, [(11, 30), (6 + sw, 34), (3 + sw, 40), (4 + sw, 44)], L["ribbon"], L["ribbon_hi"], 3)
        thick_ribbon(d, [(10, 28), (5 + sw, 31), (2 + sw, 35)], L["ribbon_dk"], L["ribbon"], 2)
    if "spear" in ex:
        draw_spear(d, phase)
    if "bow_weapon" in ex:
        draw_bow_weapon(d, phase)

    # ---- 腿
    if chubby:
        legw = 7
        bx = 10 + off_back
        fx = 12 + off_front
    else:
        legw = 5
        bx = 12 + off_back
        fx = 12 + off_front
    # 后腿
    r(d, bx, 33, bx + legw, 40, L["legs_sh"])
    r(d, bx, 33, bx + legw, 33, L["top_sh"])
    r(d, bx - 1, 40, bx + legw + 1, 41, L["boot_band"])
    r(d, bx - 1, 42, bx + legw + 1, 45, L["boot_dk"])
    r(d, bx - 2, 43, bx + legw + 2, 46, L["boot"])
    r(d, bx - 2, 44, bx + legw + 2, 45, L["boot_hi"])
    r(d, bx - 1, 45, bx + legw + 2, 46, INK)
    r(d, bx + legw, 43, bx + legw + 2, 46, L["sole"])
    # 前腿
    r(d, fx, 33, fx + legw, 40, L["legs"])
    r(d, fx, 33, fx + legw, 33, L["legs_sh"])
    r(d, fx + legw - 1, 34, fx + legw, 40, L["legs_sh"])
    r(d, fx - 1, 40, fx + legw + 1, 41, L["boot_band"])
    r(d, fx - 1, 42, fx + legw + 1, 45, L["boot"])
    r(d, fx - 2, 43, fx + legw + 2, 46, L["boot"])
    r(d, fx - 2, 43, fx + legw + 2, 44, L["boot_hi"])
    r(d, fx + 2, 44, fx + legw + 3, 46, L["sole"])
    r(d, fx - 1, 45, fx + legw + 3, 46, INK)

    ty = 20 + b
    if L["wear_skirt"]:
        sk, sh, hem = L["skirt"], L["skirt_sh"], L["skirt_hem"]
        d.polygon([(10, ty + 10), (21, ty + 10), (23 + sw, ty + 19), (6 + sw, ty + 19)], fill=sk)
        r(d, 6 + sw, ty + 18, 23 + sw, ty + 19, hem)
        r(d, 6 + sw, ty + 17, 23 + sw, ty + 17, sh)
        r(d, 15, ty + 13, 15, ty + 17, sh)

    # ---- 躯干
    lo, hi = (7, 23) if chubby else ((11, 21) if slim else (11, 21))
    r(d, lo, ty, hi, ty + 11, L["top"])
    r(d, lo, ty + 2, lo + 1, ty + 10, L["top_sh"])
    r(d, hi - 1, ty, hi, ty + 10, L["top_mid"])
    r(d, lo, ty + 10, hi, ty + 11, L["top_sh"])
    # 肩
    d.polygon([(lo, ty), (lo + 5, ty), (lo + 4, ty + 4), (lo, ty + 5)], fill=L["shoulder"])
    r(d, lo, ty, lo + 5, ty, L["shoulder_hi"])
    # 前襟
    r(d, hi - 2, ty, hi - 1, ty + 8, L["trim"])
    # 腰带
    r(d, lo - 1, ty + 11, hi + 1, ty + 13, L["belt"])
    r(d, lo - 1, ty + 13, hi + 1, ty + 13, L["belt_dk"])
    r(d, hi - 3, ty + 12, hi - 1, ty + 14, L["belt_dk"])

    # 可见手臂
    if chubby:
        ax = 12 + arm_dx
        aw = 5
    else:
        ax = 14 + arm_dx
        aw = 4
    r(d, ax, ty + 2, ax + aw, ty + 8, L["top"])
    r(d, ax, ty + 2, ax + 1, ty + 8, L["top_sh"])
    r(d, ax, ty + 8, ax + aw, ty + 10, L["cuff"])
    r(d, ax, ty + 9, ax + aw, ty + 10, L["cuff_dk"])
    r(d, ax + 1, ty + 10, ax + aw, ty + 12, L["skin"])
    r(d, ax + 1, ty + 12, ax + aw, ty + 12, L["skin_sh"])

    # 脖子
    r(d, 14, 17, 17, 20, L["skin_sh"])

    # ---- 头（朝右）
    hy = 2
    hair = L["hair"]
    if h == "xuanyu":
        d.ellipse([5, hy, 27, hy + 18], fill=hair)
        d.ellipse([11, hy + 7, 24, hy + 19], fill=L["skin"])
        r(d, 6, hy + 8, 10, hy + 17, hair)
        r(d, 6, hy + 15, 9, hy + 19, hair)
        r(d, 8, hy + 16, 12, hy + 19, hair)
        r(d, 12, hy + 2, 24, hy + 5, hair)
        for (x0, x1, y1) in [(18, 20, hy + 10), (21, 23, hy + 9), (24, 25, hy + 8)]:
            d.polygon([(x0, hy + 5), (x1, hy + 5), (min(x1 + 1, 26), y1)], fill=hair)
        r(d, 16, hy, 17, hy + 2, hair)
        r(d, 18, hy, 19, hy + 1, hair)
        r(d, 9, hy + 4, 14, hy + 5, L["hair_hi"])
        r(d, 17, hy + 3, 22, hy + 4, L["hair_acc"])
        r(d, 8, hy + 8, 9, hy + 12, L["hair_hi"])
        r(d, 19, hy + 4, 20, hy + 4, L.get("hair_hi2", L["hair_hi"]))
    elif h in ("long", "elf"):
        tip = L.get("hair_tip") or L["hair_acc"]
        d.ellipse([4, hy, 28, hy + 18], fill=hair)
        # 向后垂的长发
        r(d, 3, hy + 10, 8, hy + 27, hair)
        r(d, 3 + sw, hy + 25, 9 + sw, hy + 30, hair)
        r(d, 4 + sw, hy + 29, 10 + sw, hy + 31, tip)
        r(d, 5, hy + 13, 5, hy + 24, L["hair_hi"])
        r(d, 7, hy + 20, 7, hy + 27, tip)
        d.ellipse([11, hy + 7, 24, hy + 19], fill=L["skin"])
        r(d, 8, hy + 8, 10, hy + 17, hair)
        r(d, 12, hy + 2, 24, hy + 5, hair)
        for (x0, x1, y1) in [(19, 21, hy + 10), (22, 24, hy + 9), (25, 26, hy + 8)]:
            d.polygon([(x0, hy + 5), (x1, hy + 5), (min(x1 + 1, 26), y1)], fill=hair)
        r(d, 9, hy + 4, 14, hy + 5, L["hair_hi"])
        r(d, 17, hy + 3, 22, hy + 4, L["hair_acc"])
        r(d, 7, hy + 9, 8, hy + 13, L["hair_hi"])
        if h == "elf":
            d.polygon([(12, hy + 10), (3, hy + 4), (7, hy + 16), (12, hy + 15)], fill=L["skin"])
            d.line([(3, hy + 4), (7, hy + 16)], fill=L["skin_sh"])
            r(d, 6, hy + 9, 9, hy + 12, L["blush"])
    elif h == "updo":
        # 发髻
        d.ellipse([12, 0, 22, 8], fill=hair)
        d.ellipse([15, 0, 21, 5], fill=L["hair_hi"])
        r(d, 13, 6, 21, 8, hair)
        d.ellipse([5, hy, 27, hy + 18], fill=hair)
        d.ellipse([11, hy + 7, 24, hy + 19], fill=L["skin"])
        r(d, 6, hy + 8, 10, hy + 15, hair)
        r(d, 6, hy + 14, 9, hy + 18, hair)
        r(d, 12, hy + 2, 24, hy + 5, hair)
        for (x0, x1, y1) in [(19, 21, hy + 10), (22, 24, hy + 9), (25, 26, hy + 8)]:
            d.polygon([(x0, hy + 5), (x1, hy + 5), (min(x1 + 1, 26), y1)], fill=hair)
        colors = [(96, 220, 206, 255), (244, 112, 112, 255), (248, 216, 110, 255), (240, 190, 96, 255), (104, 156, 240, 255)]
        for i, col in enumerate(colors):
            x = 8 + i * 3
            r(d, x, hy + 6, x + 1, hy + 11, col)
        r(d, 9, hy + 4, 14, hy + 5, L["hair_hi"])
        r(d, 12, 3, 22, 3, L["trim"])
        r(d, 16, 2, 18, 4, L["trim_dk"])
    elif h == "short":
        d.ellipse([4, hy, 28, hy + 17], fill=hair)
        if chubby:
            d.ellipse([8, hy + 7, 25, hy + 19], fill=L["skin"])
            r(d, 8, hy + 17, 23, hy + 18, L["skin_sh"])
        else:
            d.ellipse([11, hy + 7, 24, hy + 19], fill=L["skin"])
        r(d, 6, hy + 8, 10, hy + 15, hair)
        r(d, 12, hy + 2, 24, hy + 5, hair)
        for (x0, x1, y1) in [(19, 21, hy + 9), (22, 24, hy + 9)]:
            d.polygon([(x0, hy + 5), (x1, hy + 5), (min(x1 + 1, 26), y1)], fill=hair)
        r(d, 9, hy + 4, 14, hy + 5, L["hair_hi"])
        r(d, 17, hy + 3, 22, hy + 4, L["hair_acc"])
    elif h == "spiky":
        d.ellipse([5, hy + 1, 27, hy + 17], fill=hair)
        for x0 in (9, 13, 17, 21, 24):
            d.polygon([(x0, hy + 5), (x0 + 3, hy + 5), (x0 + 1, hy - 2)], fill=hair)
        d.ellipse([11, hy + 7, 24, hy + 19], fill=L["skin"])
        r(d, 7, hy + 8, 10, hy + 15, hair)
        r(d, 12, hy + 3, 24, hy + 6, hair)
        d.polygon([(19, hy + 5), (25, hy + 5), (22, hy + 11)], fill=hair)
        d.polygon([(24, hy + 4), (29, hy + 6), (25, hy + 11)], fill=hair)
        r(d, 9, hy + 4, 13, hy + 5, L["hair_hi"])
        r(d, 18, hy + 3, 21, hy + 4, L["hair_acc"])

    # ---- 侧脸五官
    eye_col = L["eye_r"] if h == "elf" else L["eye_l"]
    eye_dk = L["eye_dk_r"] if h == "elf" else L["eye_dk_l"]
    if L["eyes"] == "narrow":
        r(d, 19, hy + 9, 22, hy + 9, L["hair"])
        r(d, 19, hy + 10, 23, hy + 13, INK)
        r(d, 20, hy + 10, 22, hy + 12, L["eye_hi"])
        r(d, 20, hy + 11, 22, hy + 12, eye_col)
        r(d, 21, hy + 12, 22, hy + 13, eye_dk)
    else:
        r(d, 19, hy + 9, 22, hy + 9, L["hair"] if L["eyes"] != "smile" else L["hair"])
        r(d, 19, hy + 10, 23, hy + 14, INK)
        r(d, 20, hy + 10, 22, hy + 14, L["eye_hi"])
        r(d, 20, hy + 11, 22, hy + 13, eye_col)
        r(d, 21, hy + 12, 22, hy + 14, eye_dk)
        r(d, 20, hy + 10, 20, hy + 11, L["eye_hi"])
    # 腮红、鼻、嘴
    r(d, 23, hy + 14, 24, hy + 14, L["blush"])
    r(d, 24, hy + 14, 24, hy + 15, L["skin_sh"])
    if L["eyes"] == "smile":
        r(d, 22, hy + 16, 24, hy + 16, L["mouth"])
        r(d, 25, hy + 15, 25, hy + 15, L["mouth"])
    else:
        r(d, 23, hy + 16, 24, hy + 16, L["mouth"])
        r(d, 24, hy + 17, 24, hy + 17, L["mouth"])

    # ---- 侧面饰物
    if "hair_bow" in ex:
        draw_bow(d, 8, 6, L["ribbon_pink"], L["ribbon_pink_hi"], L["ribbon_pink_dk"])
        thick_ribbon(d, [(6, 8), (4 + sw, 15), (4 + sw, 22)], L["ribbon_pink"], L["ribbon_pink_hi"], 1)
    if "snow_pin" in ex:
        draw_snowflake(d, 18, 4, (200, 234, 255, 255), (255, 255, 255, 255))
    if "five_beads" in ex:
        colors = [(96, 220, 206, 255), (244, 112, 112, 255), (248, 216, 110, 255), (240, 190, 96, 255), (104, 156, 240, 255)]
        for i, col in enumerate(colors):
            r(d, 14 + i * 2, 5, 15 + i * 2, 6, col)
    if "chest_bow" in ex:
        draw_bow(d, 20, ty + 2, L["ribbon_pink"], L["ribbon_pink_hi"], L["ribbon_pink_dk"])
    if "coin" in ex:
        draw_coin(d, 20, ty + 6, L)
    if "dragon_emblem" in ex:
        r(d, 19, ty + 6, 20, ty + 8, L["trim"])

    return img


def flip(img):
    return img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)


# ---------------------------------------------------------------- 输出

def render_character(key):
    L = LOOKS[key]
    rows = {
        "down": [draw_front(L, p) for p in range(FRAMES)],
        "right": [draw_side(L, p) for p in range(FRAMES)],
        "up": [draw_back(L, p) for p in range(FRAMES)],
        "left": [flip(draw_side(L, p)) for p in range(FRAMES)],
    }
    order = ["down", "left", "right", "up"]
    sheet = Image.new("RGBA", (W * FRAMES, H * len(order)), (0, 0, 0, 0))
    for ri, name in enumerate(order):
        for ci, frame in enumerate(rows[name]):
            sheet.alpha_composite(frame, (ci * W, ri * H))
    sheet.save(os.path.join(OUT, f"{key}-walk.png"))
    sheet.resize((sheet.width * SCALE, sheet.height * SCALE), Image.NEAREST).save(os.path.join(OUT, f"{key}-walk@4x.png"))

    gif_frames = []
    for name in ["down", "left", "right", "up"]:
        for frame in rows[name]:
            big = Image.new("RGBA", (W, H), (236, 240, 228, 255))
            big.alpha_composite(frame)
            gif_frames.append(big.resize((W * SCALE, H * SCALE), Image.NEAREST).convert("P", palette=Image.Palette.ADAPTIVE, colors=255))
    gif_frames[0].save(os.path.join(OUT, f"{key}-walk.gif"), save_all=True, append_images=gif_frames[1:],
                       duration=140, loop=0, disposal=2, optimize=False)

    if key == "xuanyu":
        crop = (3, 0, 29, 26)
        mult = 6
    elif L["hair_style"] == "elf":
        crop = (1, 0, 31, 26)
        mult = 6
    else:
        crop = (2, 0, 30, 26)
        mult = 6
    head = rows["down"][0].crop(crop)
    head.resize((head.width * mult, head.height * mult), Image.NEAREST).save(os.path.join(OUT, f"{key}-portrait.png"))
    return sheet, rows


def main():
    os.makedirs(OUT, exist_ok=True)
    for key in ORDER:
        sheet, _ = render_character(key)
        print("saved", key, sheet.size)
    # 蓝轩宇资源覆盖回旧路径，游戏里直接生效
    for name in ("xuanyu-walk.png", "xuanyu-walk@4x.png", "xuanyu-walk.gif", "xuanyu-portrait.png"):
        src = os.path.join(OUT, name)
        dst = os.path.join(ART, name)
        with open(src, "rb") as fi, open(dst, "wb") as fo:
            fo.write(fi.read())
    print("xuanyu assets updated ->", ART)


if __name__ == "__main__":
    main()
