# -*- coding: utf-8 -*-
"""把天空之城区域地图（public/map/regions/sky.png）上烘焙的大标题改为「永恒之城」。

原始 gen_scenes.py 已遗失，这里按原图原位重绘：保留原图其余像素，只擦除标题区域并
按下方背景补齐，再用 16px 宋体点阵 ×3 最近邻放大 + 3px 深色描边重画 4 个字的标题，
风格与原图（浅紫填充 + 深色描边）一致。可重复执行（幂等）。

用法：python tools/map/patch_sky_title.py
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
SRC = os.path.join(ROOT, "public", "map", "regions", "sky.png")

# 原图标题墨迹 bbox（含描边）
X0, X1, Y0, Y1 = 444, 676, 0, 68
SKY = (206, 218, 236)
CLOUD = (242, 247, 254)
INK = (20, 16, 24)
FILL = (226, 212, 255)
FONT = r"C:\Windows\Fonts\simsun.ttc"


def main():
    im = Image.open(SRC).convert("RGB")
    px = im.load()

    # 1) 用标题下方一行的背景（云 / 天空）按列向上补齐，擦掉旧标题
    for x in range(X0, X1):
        col = CLOUD if any(px[x, yy] == CLOUD for yy in range(Y1, min(im.height, Y1 + 14))) else SKY
        for y in range(Y0, Y1):
            px[x, y] = col

    # 2) 16px 点阵字（阈值去抗锯齿）×3 最近邻放大，加 3px 描边
    size = 20
    font = ImageFont.truetype(FONT, size)
    tmp = Image.new("L", (size * 6, size * 2), 0)
    ImageDraw.Draw(tmp).text((2, 0), "永恒之城", font=font, fill=255)
    crop = tmp.crop(tmp.getbbox())
    arr = np.asarray(crop)
    mask = Image.fromarray(np.where(arr > 110, 255, 0).astype("uint8"))
    mask = mask.resize((mask.width * 3, mask.height * 3), Image.NEAREST)

    pad = 4
    big = Image.new("L", (mask.width + pad * 2, mask.height + pad * 2), 0)
    big.paste(mask, (pad, pad))
    outline = big.filter(ImageFilter.MaxFilter(7))

    ox = X0 + ((X1 - X0) - big.width) // 2
    oy = 0
    im.paste(Image.new("RGB", big.size, INK), (ox, oy), outline)
    im.paste(Image.new("RGB", big.size, FILL), (ox, oy), big)

    im.save(SRC)
    print("patched", SRC, "title bbox", (X0, Y0, X1, Y1), "new size", big.size)


if __name__ == "__main__":
    main()
