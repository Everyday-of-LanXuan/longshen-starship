# -*- coding: utf-8 -*-
"""生成蓝轩宇像素形象与四方向走路循环。

参考：蓝轩宇立绘（黑发蓝眼；白底绿纹外套；金色腰带；绿色飘带；白裤；青绿短靴）。
输出（public/art/）：
  xuanyu-walk.png        精灵表：4 方向 × 4 帧，每帧 32×48（row：正面 / 侧面朝右 / 背面 / 朝左，由前两者镜像）
  xuanyu-walk@4x.png     同一张图 4 倍最近邻放大（512×768）
  xuanyu-walk.gif        四方向循环展示（128×192，4 倍，140ms/帧）
  xuanyu-portrait.png    像素头像（正面头部裁切 4 倍）
  xuanyu.html            交互预览页（CSS sprite 动画 + 速度控制）
用法：python tools/art/gen_xuanyu_sprite.py
"""
import math
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "public", "art")

W, H = 32, 48
SCALE = 4
FRAMES = 4

# ---------------------------------------------------------------- 调色板
INK = (24, 20, 34, 255)
BROW = (46, 34, 38, 255)
HAIR = (30, 33, 48, 255)
HAIR_HI = (58, 74, 100, 255)
HAIR_TEAL = (62, 106, 118, 255)
SKIN = (250, 216, 186, 255)
SKIN_SH = (228, 176, 144, 255)
BLUSH = (244, 166, 150, 255)
MOUTH = (176, 92, 86, 255)
WHITE = (248, 250, 253, 255)
WHITE_SH = (204, 216, 230, 255)
WHITE_MID = (228, 236, 244, 255)
GREEN = (66, 170, 104, 255)
GREEN_DK = (38, 114, 72, 255)
GREEN_HI = (132, 222, 154, 255)
GOLD = (244, 206, 108, 255)
GOLD_DK = (184, 138, 54, 255)
TEAL = (52, 152, 136, 255)
TEAL_DK = (28, 98, 92, 255)
TEAL_HI = (110, 208, 188, 255)
EYE = (74, 174, 236, 255)
EYE_DK = (28, 88, 136, 255)
EYE_HI = (232, 246, 255, 255)
NAVY = (40, 48, 74, 255)
SHADOW = (0, 0, 0, 52)

# 每帧身体起伏（正面/背面/侧面）与飘带摆动
BOB = [0, 1, 0, 1]
SWAY = [0, 1, 0, -1]


def new_canvas():
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def r(d, x0, y0, x1, y1, col):
    d.rectangle([x0, y0, x1, y1], fill=col)


def thick_ribbon(d, pts, col, hi, width=3):
    """沿折线画一条带高光的飘带。"""
    for i in range(len(pts) - 1):
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        d.line([x0, y0, x1, y1], fill=col, width=width)
        d.line([x0 - 1, y0 - 1, x1 - 1, y1 - 1], fill=hi, width=1)
    x, y = pts[-1]
    d.rectangle([x - 1, y - 1, x + 1, y + 1], fill=col)


# ---------------------------------------------------------------- 正面

def draw_front(phase):
    img, d = new_canvas()
    b = BOB[phase]
    sw = SWAY[phase]
    lift_l = phase == 0
    lift_r = phase == 2
    arm_l = [-1, 0, 1, 0][phase]
    arm_r = [1, 0, -1, 0][phase]

    # 地面投影
    d.ellipse([6, 43, 26, 47], fill=SHADOW)

    # 绿色飘带（身后）
    thick_ribbon(d, [(8, 30), (4 + sw, 35), (3 + sw, 41), (5 + sw, 45)], GREEN, GREEN_HI, 3)
    thick_ribbon(d, [(10, 31), (8 + sw, 38), (8 + sw, 43)], GREEN_DK, GREEN, 2)

    # 双腿（白裤 + 青绿短靴）
    for side, lift in (("L", lift_l), ("R", lift_r)):
        if side == "L":
            x0, x1 = 10, 15
        else:
            x0, x1 = 17, 22
        dy = -1 if lift else 0
        r(d, x0, 33, x1, 40, WHITE)
        r(d, x0, 33, x1, 33, WHITE_SH)
        # 裤侧阴影
        if side == "L":
            r(d, x1 - 1, 34, x1, 40, WHITE_SH)
        else:
            r(d, x0, 34, x0 + 1, 40, WHITE_SH)
        # 靴口：绿边
        by = 40 + dy
        bx0 = x0 - 1 if side == "L" else x0
        bx1 = x1 if side == "L" else x1 + 1
        r(d, bx0, by, bx1, by + 1, GREEN)
        r(d, bx0, by + 2, bx1, by + 5, TEAL)
        r(d, bx0, by + 2, bx0 + 2, by + 5, TEAL_HI)
        r(d, bx0, by + 4, bx1, by + 5, TEAL_DK)
        r(d, x0, by + 5, x1, by + 6, WHITE_MID)
        r(d, bx0, by + 6, bx1, by + 7, INK)

    # 躯干（白外套）
    ty = 20 + b
    r(d, 9, ty, 23, ty + 11, WHITE)
    r(d, 8, ty + 2, 9, ty + 10, WHITE_SH)
    r(d, 23, ty, 23, ty + 10, WHITE_SH)
    r(d, 9, ty + 10, 23, ty + 11, WHITE_SH)
    # 绿色肩部
    d.polygon([(9, ty), (13, ty), (12, ty + 4), (8, ty + 5)], fill=GREEN)
    d.polygon([(23, ty), (19, ty), (20, ty + 4), (24, ty + 5)], fill=GREEN)
    d.line([(9, ty), (13, ty)], fill=GREEN_HI, width=1)
    # 深色内衬 V 领
    d.polygon([(14, ty), (18, ty), (17, ty + 6), (15, ty + 6)], fill=NAVY)
    # 衣襟金边
    d.line([(13, ty), (15, ty + 6)], fill=GOLD, width=1)
    d.line([(19, ty), (17, ty + 6)], fill=GOLD, width=1)
    # 金扣
    r(d, 16, ty + 7, 16, ty + 7, GOLD_DK)
    r(d, 16, ty + 9, 16, ty + 9, GOLD_DK)
    # 腰带
    r(d, 8, ty + 11, 24, ty + 13, GOLD)
    r(d, 8, ty + 13, 24, ty + 13, GOLD_DK)
    r(d, 14, ty + 12, 18, ty + 14, GOLD_DK)
    r(d, 15, ty + 12, 17, ty + 13, (255, 238, 170, 255))
    # 腰带左侧垂下的绿穗
    thick_ribbon(d, [(8, ty + 13), (6 + sw, ty + 16), (6 + sw, ty + 20)], GREEN_DK, GREEN, 2)

    # 双臂（白袖 + 绿袖口 + 手）
    for side, ady in (("L", arm_l), ("R", arm_r)):
        if side == "L":
            ax0, ax1 = 4, 8
        else:
            ax0, ax1 = 24, 28
        ay = 22 + b + ady
        r(d, ax0, ay, ax1, ay + 7, WHITE)
        r(d, ax0, ay, ax1, ay, WHITE_MID)
        if side == "L":
            r(d, ax0, ay, ax0, ay + 7, WHITE_SH)
        else:
            r(d, ax1, ay, ax1, ay + 7, WHITE_SH)
        r(d, ax0, ay + 7, ax1, ay + 9, GREEN)
        r(d, ax0, ay + 9, ax1, ay + 9, GREEN_DK)
        r(d, ax0 + 1, ay + 10, ax1 - 1, ay + 12, SKIN)
        r(d, ax0 + 1, ay + 12, ax1 - 1, ay + 12, SKIN_SH)

    # 脖子
    r(d, 14, 17, 18, 20, SKIN_SH)

    # 头：后发 → 脸 → 侧发/刘海
    hy = 2  # 头部不随 b 移动，只身体起伏
    d.ellipse([5, hy, 27, hy + 16], fill=HAIR)
    d.ellipse([8, hy + 6, 24, hy + 17], fill=SKIN)
    # 脸颊下方阴影
    r(d, 10, hy + 15, 22, hy + 16, SKIN_SH)
    # 侧发
    r(d, 6, hy + 6, 8, hy + 17, HAIR)
    r(d, 24, hy + 6, 26, hy + 17, HAIR)
    r(d, 6, hy + 16, 8, hy + 19, HAIR)
    r(d, 24, hy + 16, 26, hy + 19, HAIR)
    # 刘海（尖刘海）
    r(d, 7, hy, 25, hy + 5, HAIR)
    for (x0, x1, y1) in [(8, 10, hy + 9), (11, 13, hy + 8), (15, 16, hy + 7), (18, 20, hy + 8), (22, 24, hy + 9)]:
        d.polygon([(x0, hy + 4), (x1, hy + 4), ((x0 + x1) // 2, y1)], fill=HAIR)
    # 顶部呆毛
    d.polygon([(15, hy + 1), (17, hy), (18, hy + 3), (16, hy + 3)], fill=HAIR)
    r(d, 16, hy - 2, 17, hy, HAIR)
    # 发丝高光
    r(d, 9, hy + 2, 13, hy + 3, HAIR_HI)
    r(d, 18, hy + 1, 22, hy + 2, HAIR_TEAL)
    r(d, 7, hy + 5, 8, hy + 7, HAIR_HI)
    # 眉毛
    r(d, 10, hy + 9, 13, hy + 9, BROW)
    r(d, 19, hy + 9, 22, hy + 9, BROW)
    # 眼睛（大蓝眼）
    for ex in (10, 18):
        r(d, ex, hy + 10, ex + 4, hy + 14, INK)
        r(d, ex + 1, hy + 10, ex + 3, hy + 14, WHITE)
        r(d, ex + 1, hy + 11, ex + 3, hy + 13, EYE)
        r(d, ex + 2, hy + 12, ex + 3, hy + 14, EYE_DK)
        r(d, ex + 1, hy + 10, ex + 1, hy + 11, EYE_HI)
        r(d, ex + 3, hy + 13, ex + 3, hy + 13, EYE_HI)
    # 腮红、嘴
    r(d, 8, hy + 14, 9, hy + 14, BLUSH)
    r(d, 23, hy + 14, 24, hy + 14, BLUSH)
    r(d, 15, hy + 16, 17, hy + 16, MOUTH)
    r(d, 16, hy + 17, 16, hy + 17, MOUTH)

    return img


# ---------------------------------------------------------------- 背面

def draw_back(phase):
    img, d = new_canvas()
    b = BOB[phase]
    sw = SWAY[phase]
    lift_l = phase == 0
    lift_r = phase == 2
    arm_l = [-1, 0, 1, 0][phase]
    arm_r = [1, 0, -1, 0][phase]

    d.ellipse([6, 43, 26, 47], fill=SHADOW)

    # 身后两条长飘带
    thick_ribbon(d, [(13, 21), (9 + sw, 28), (7 + sw, 35), (9 + sw, 40)], GREEN, GREEN_HI, 3)
    thick_ribbon(d, [(19, 21), (22 + sw, 28), (24 + sw, 34), (22 + sw, 39)], GREEN_DK, GREEN, 3)

    # 腿与靴（背面）
    for side, lift in (("L", lift_l), ("R", lift_r)):
        x0, x1 = (10, 15) if side == "L" else (17, 22)
        dy = -1 if lift else 0
        r(d, x0, 33, x1, 40, WHITE)
        r(d, x0, 33, x1, 33, WHITE_SH)
        by = 40 + dy
        bx0 = x0 - 1 if side == "L" else x0
        bx1 = x1 if side == "L" else x1 + 1
        r(d, bx0, by, bx1, by + 1, GREEN)
        r(d, bx0, by + 2, bx1, by + 5, TEAL)
        r(d, bx0, by + 2, bx0 + 2, by + 5, TEAL_DK)
        r(d, bx0, by + 4, bx1, by + 5, TEAL_DK)
        r(d, x0, by + 5, x1, by + 6, WHITE_MID)
        r(d, bx0, by + 6, bx1, by + 7, INK)

    # 给背面双腿加裤褶
    r(d, 12, 36, 13, 39, WHITE_SH)
    r(d, 19, 36, 20, 39, WHITE_SH)

    # 躯干背面
    ty = 20 + b
    r(d, 9, ty, 23, ty + 11, WHITE)
    r(d, 8, ty + 2, 9, ty + 10, WHITE_SH)
    r(d, 23, ty, 23, ty + 10, WHITE_SH)
    r(d, 9, ty + 10, 23, ty + 11, WHITE_SH)
    # 后领绿色
    r(d, 11, ty, 21, ty + 2, GREEN)
    r(d, 11, ty, 21, ty, GREEN_HI)
    # 背部绿色纹样 + 金色徽记
    r(d, 15, ty + 3, 17, ty + 9, GREEN)
    r(d, 14, ty + 5, 18, ty + 7, GREEN)
    r(d, 15, ty + 4, 17, ty + 8, GREEN_DK)
    r(d, 16, ty + 5, 16, ty + 6, GOLD)
    r(d, 15, ty + 5, 17, ty + 6, GOLD)
    r(d, 16, ty + 6, 16, ty + 7, GOLD_DK)
    # 腰带
    r(d, 8, ty + 11, 24, ty + 13, GOLD)
    r(d, 8, ty + 13, 24, ty + 13, GOLD_DK)

    # 双臂背面
    for side, ady in (("L", arm_l), ("R", arm_r)):
        ax0, ax1 = (4, 8) if side == "L" else (24, 28)
        ay = 22 + b + ady
        r(d, ax0, ay, ax1, ay + 7, WHITE)
        r(d, ax0, ay, ax1, ay, WHITE_MID)
        r(d, ax0, ay, ax0, ay + 7, WHITE_SH)
        r(d, ax0, ay + 7, ax1, ay + 9, GREEN)
        r(d, ax0, ay + 9, ax1, ay + 9, GREEN_DK)
        r(d, ax0 + 1, ay + 10, ax1 - 1, ay + 12, SKIN)
        r(d, ax0 + 1, ay + 12, ax1 - 1, ay + 12, SKIN_SH)

    r(d, 14, 17, 18, 20, SKIN_SH)

    # 后脑勺
    d.ellipse([5, 2, 27, 19], fill=HAIR)
    d.ellipse([8, 8, 24, 18], fill=HAIR)
    # 后发分缕
    r(d, 15, 7, 16, 16, HAIR_TEAL)
    r(d, 9, 5, 14, 6, HAIR_HI)
    r(d, 19, 4, 24, 5, HAIR_HI)
    r(d, 6, 10, 8, 15, HAIR_HI)
    # 后颈发尾
    r(d, 9, 16, 11, 19, HAIR)
    r(d, 21, 16, 23, 19, HAIR)
    r(d, 15, 17, 17, 19, HAIR)
    # 头顶呆毛 + 绿发带
    r(d, 15, 0, 16, 2, HAIR)
    r(d, 17, 1, 18, 2, HAIR)
    d.line([(9, 10), (23, 10)], fill=GREEN, width=2)
    d.line([(9, 10), (23, 10)], fill=GREEN_HI, width=1)
    r(d, 15, 9, 17, 12, GOLD)
    r(d, 16, 10, 16, 11, GOLD_DK)

    return img


# ---------------------------------------------------------------- 侧面（朝右）

def draw_side(phase):
    img, d = new_canvas()
    b = BOB[phase]
    sw = SWAY[phase]
    # 前腿/后腿水平偏移；摆动幅度逐帧
    off_front = [4, 1, -3, -1][phase]
    off_back = [-3, -1, 4, 1][phase]
    arm_dx = [-2, 0, 2, 0][phase]

    d.ellipse([5, 43, 27, 47], fill=SHADOW)

    # 身后飘带（向左后方）
    thick_ribbon(d, [(11, 30), (6 + sw, 34), (3 + sw, 40), (4 + sw, 44)], GREEN, GREEN_HI, 3)
    thick_ribbon(d, [(10, 28), (5 + sw, 31), (2 + sw, 35)], GREEN_DK, GREEN, 2)

    # 后腿（暗一点）
    bx = 12 + off_back
    r(d, bx, 33, bx + 5, 40, WHITE_MID)
    r(d, bx, 33, bx + 5, 33, WHITE_SH)
    r(d, bx - 1, 40, bx + 6, 41, GREEN_DK)
    r(d, bx - 1, 42, bx + 6, 45, TEAL_DK)
    r(d, bx - 2, 43, bx + 7, 46, TEAL)
    r(d, bx - 2, 44, bx + 7, 45, TEAL_HI)
    r(d, bx - 1, 45, bx + 7, 46, INK)
    r(d, bx + 5, 43, bx + 8, 46, WHITE_MID)

    # 前腿
    fx = 12 + off_front
    r(d, fx, 33, fx + 5, 40, WHITE)
    r(d, fx, 33, fx + 5, 33, WHITE_SH)
    r(d, fx + 3, 34, fx + 5, 40, WHITE_SH)
    r(d, fx - 1, 40, fx + 6, 41, GREEN)
    r(d, fx - 1, 42, fx + 6, 45, TEAL)
    r(d, fx - 2, 43, fx + 7, 46, TEAL)
    r(d, fx - 2, 43, fx + 7, 44, TEAL_HI)
    r(d, fx + 2, 44, fx + 8, 46, WHITE_MID)
    r(d, fx - 1, 45, fx + 8, 46, INK)

    # 躯干（侧向，略窄）
    ty = 20 + b
    r(d, 11, ty, 21, ty + 11, WHITE)
    r(d, 11, ty + 2, 12, ty + 10, WHITE_SH)
    r(d, 20, ty, 21, ty + 10, WHITE_MID)
    r(d, 11, ty + 10, 21, ty + 11, WHITE_SH)
    # 绿色肩
    d.polygon([(11, ty), (16, ty), (15, ty + 4), (11, ty + 5)], fill=GREEN)
    r(d, 11, ty, 16, ty, GREEN_HI)
    # 前襟金边
    r(d, 19, ty, 20, ty + 8, GOLD)
    # 腰带
    r(d, 10, ty + 11, 22, ty + 13, GOLD)
    r(d, 10, ty + 13, 22, ty + 13, GOLD_DK)
    r(d, 18, ty + 12, 20, ty + 14, GOLD_DK)

    # 可见手臂（摆动）
    ax = 14 + arm_dx
    r(d, ax, ty + 2, ax + 4, ty + 8, WHITE)
    r(d, ax, ty + 2, ax + 1, ty + 8, WHITE_SH)
    r(d, ax, ty + 8, ax + 4, ty + 10, GREEN)
    r(d, ax, ty + 9, ax + 4, ty + 10, GREEN_DK)
    r(d, ax + 1, ty + 10, ax + 4, ty + 12, SKIN)
    r(d, ax + 1, ty + 12, ax + 4, ty + 12, SKIN_SH)

    # 脖子
    r(d, 14, 17, 17, 20, SKIN_SH)

    # 头（侧面朝右）
    d.ellipse([5, 2, 27, 18], fill=HAIR)
    d.ellipse([11, 7, 24, 19], fill=SKIN)
    # 后脑发与鬓角
    r(d, 6, 8, 10, 17, HAIR)
    r(d, 6, 15, 9, 19, HAIR)
    r(d, 8, 16, 12, 19, HAIR)
    # 刘海尖向额前
    r(d, 12, 2, 24, 5, HAIR)
    for (x0, x1, y1) in [(18, 20, 10), (21, 23, 9), (24, 25, 8)]:
        d.polygon([(x0, 5), (x1, 5), (min(x1 + 1, 26), y1)], fill=HAIR)
    # 呆毛
    r(d, 16, 0, 17, 2, HAIR)
    r(d, 18, 0, 19, 1, HAIR)
    # 高光
    r(d, 9, 4, 14, 5, HAIR_HI)
    r(d, 17, 3, 22, 4, HAIR_TEAL)
    r(d, 8, 8, 9, 12, HAIR_HI)
    # 眉毛与单眼
    r(d, 19, 9, 22, 9, BROW)
    r(d, 19, 10, 23, 14, INK)
    r(d, 20, 10, 22, 14, WHITE)
    r(d, 20, 11, 22, 13, EYE)
    r(d, 21, 12, 22, 14, EYE_DK)
    r(d, 20, 10, 20, 11, EYE_HI)
    # 腮红、鼻尖、嘴
    r(d, 23, 14, 24, 14, BLUSH)
    r(d, 24, 14, 24, 15, SKIN_SH)
    r(d, 23, 16, 24, 16, MOUTH)
    r(d, 24, 17, 24, 17, MOUTH)

    return img


def flip(img):
    return img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)


# ---------------------------------------------------------------- 输出

def main():
    os.makedirs(OUT, exist_ok=True)
    rows = {
        "down": [draw_front(p) for p in range(FRAMES)],
        "right": [draw_side(p) for p in range(FRAMES)],
        "up": [draw_back(p) for p in range(FRAMES)],
        "left": [flip(draw_side(p)) for p in range(FRAMES)],
    }
    order = ["down", "left", "right", "up"]
    sheet = Image.new("RGBA", (W * FRAMES, H * len(order)), (0, 0, 0, 0))
    for ri, name in enumerate(order):
        for ci, frame in enumerate(rows[name]):
            sheet.alpha_composite(frame, (ci * W, ri * H))
    sheet.save(os.path.join(OUT, "xuanyu-walk.png"))
    sheet.resize((sheet.width * SCALE, sheet.height * SCALE), Image.NEAREST).save(os.path.join(OUT, "xuanyu-walk@4x.png"))

    # 预览 GIF：down×4 → left×4 → right×4 → up×4，4 倍放大，每帧 140ms
    gif_frames = []
    for name in ["down", "left", "right", "up"]:
        for frame in rows[name]:
            big = Image.new("RGBA", (W, H), (236, 240, 228, 255))
            big.alpha_composite(frame)
            gif_frames.append(big.resize((W * SCALE, H * SCALE), Image.NEAREST).convert("P", palette=Image.Palette.ADAPTIVE, colors=255))
    gif_frames[0].save(os.path.join(OUT, "xuanyu-walk.gif"), save_all=True, append_images=gif_frames[1:],
                       duration=140, loop=0, disposal=2, optimize=False)

    # 像素头像：裁正面头部
    head = rows["down"][0].crop((3, 0, 29, 26))
    head.resize((head.width * 6, head.height * 6), Image.NEAREST).save(os.path.join(OUT, "xuanyu-portrait.png"))

    print("saved:", OUT)
    print("sheet", sheet.size, "gif frames", len(gif_frames))


if __name__ == "__main__":
    main()
