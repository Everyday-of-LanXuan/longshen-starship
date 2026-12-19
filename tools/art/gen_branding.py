# -*- coding: utf-8 -*-
"""生成站点品牌图：favicon、apple-touch-icon、OG 分享封面。

输出（public/）：
  favicon.png            64×64（由蓝轩宇像素头像缩放）
  apple-touch-icon.png   180×180
  art/og-cover.png       1200×630 分享封面（史莱克城地图 + 像素 Boss + 像素小人 + 标题）
用法：python tools/art/gen_branding.py
"""
import os

from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
PUB = os.path.join(ROOT, "public")
ART = os.path.join(PUB, "art")

FONT_CN = r"C:\Windows\Fonts\msyh.ttc"
FONT_SERIF = r"C:\Windows\Fonts\simsun.ttc"


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def main():
    # favicon：像素头像
    portrait = Image.open(os.path.join(ART, "xuanyu-portrait.png")).convert("RGBA")
    portrait.resize((64, 64), Image.NEAREST).save(os.path.join(PUB, "favicon.png"))
    portrait.resize((180, 180), Image.NEAREST).save(os.path.join(PUB, "apple-touch-icon.png"))

    # OG 封面 1200×630
    W, H = 1200, 630
    cover = Image.new("RGB", (W, H), (7, 11, 19))
    # 背景：史莱克城地图（裁切中部）
    shrek = Image.open(os.path.join(PUB, "map", "regions", "shrek.png")).convert("RGB")
    # 目标比例 1200/630
    scale = max(W / shrek.width, H / shrek.height) * 1.05
    sw, sh = int(shrek.width * scale), int(shrek.height * scale)
    shrek = shrek.resize((sw, sh), Image.LANCZOS)
    left = (sw - W) // 2
    top = max(0, (sh - H) // 2 - 20)
    cover.paste(shrek.crop((left, top, left + W, top + H)), (0, 0))
    # 左侧暗色渐变遮罩（方便压字）
    veil = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    vd = ImageDraw.Draw(veil)
    for x in range(W):
        alpha = int(235 * max(0.0, 1 - x / (W * 0.72)) ** 1.35)
        vd.line([(x, 0), (x, H)], fill=(5, 8, 15, alpha))
    cover = Image.alpha_composite(cover.convert("RGBA"), veil)
    d = ImageDraw.Draw(cover)

    gold = (232, 200, 126)
    cyan = (127, 216, 255)
    dim = (166, 186, 214)
    # 左上小标
    d.rectangle([70, 74, 78, 116], fill=gold)
    d.text((96, 70), "DOULUO WORLD · FAN PROJECT", font=font(FONT_CN, 22), fill=gold)
    # 主标题
    d.text((70, 126), "龙神星舰", font=font(FONT_CN, 100), fill=(248, 236, 206))
    d.text((72, 258), "斗 罗 世 界", font=font(FONT_CN, 54), fill=gold)
    # 副标题
    d.text((72, 352), "《终极斗罗》同人联机养成网页 Demo", font=font(FONT_CN, 28), fill=(228, 236, 250))
    d.text((72, 396), "十区大地图 · 万象传送阵", font=font(FONT_CN, 25), fill=cyan)
    d.text((72, 432), "十位世界 Boss · 像素小人", font=font(FONT_CN, 25), fill=cyan)
    # 底部
    d.text((72, 548), "非官方 · 非商业同人作品 · 仅供学习交流", font=font(FONT_CN, 20), fill=dim)

    # 右侧：深渊圣君（2x 精灵表第 1 帧）+ 蓝轩宇（4x 第一行第 1 帧）
    boss = Image.open(os.path.join(ART, "bosses", "abyss.png")).convert("RGBA").crop((0, 0, 72, 96))
    boss = boss.resize((288, 384), Image.NEAREST)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([760, 180, 1140, 560], fill=(160, 40, 70, 80))
    glow = glow.filter(ImageFilter.GaussianBlur(60))
    cover = Image.alpha_composite(cover, glow)
    cover.alpha_composite(boss, (800, 168))
    xuanyu = Image.open(os.path.join(ART, "xuanyu-walk@4x.png")).convert("RGBA").crop((0, 0, 128, 192))
    cover.alpha_composite(xuanyu.resize((192, 288), Image.NEAREST), (630, 320))

    cover.convert("RGB").save(os.path.join(ART, "og-cover.png"))
    print("saved favicon/apple-touch-icon/og-cover")


if __name__ == "__main__":
    main()
