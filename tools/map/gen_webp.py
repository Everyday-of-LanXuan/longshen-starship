# -*- coding: utf-8 -*-
"""把地图源图 PNG 转成运行时用的无损 WebP（体积约省 65%）。

源图（png）保留：gen_walkable.py / gen_branding.py / patch_sky_title.py 仍读 PNG；
运行时的 RegionView.img 与 TeleportView.hubImage 指向 .webp。
用法：python tools/map/gen_webp.py
"""
import glob
import os

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
MAP = os.path.join(ROOT, "public", "map")


def main():
    files = sorted(glob.glob(os.path.join(MAP, "regions", "*.png"))) + [os.path.join(MAP, "teleport-hub.png")]
    src_total = dst_total = 0
    for png in files:
        webp = png[:-4] + ".webp"
        Image.open(png).convert("RGBA").save(webp, "WEBP", lossless=True, quality=100, method=6)
        s, d = os.path.getsize(png), os.path.getsize(webp)
        src_total += s
        dst_total += d
        print(f"{os.path.basename(png):>18} {s:>8} → {d:>7}  ({d / s * 100:.0f}%)")
    print(f"total {src_total} → {dst_total} ({dst_total / src_total * 100:.0f}%)")


if __name__ == "__main__":
    main()
