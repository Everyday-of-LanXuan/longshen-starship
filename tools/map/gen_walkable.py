# -*- coding: utf-8 -*-
"""从区域地图生成「可行走网格」（32×22），供服务端 move() 校验与前端点击过滤。

规则（只针对明显不可行走的地形）：
  plain / battle / swamp / abyss —— 全图可走；
  forest 水域（青蓝）、ice 冰湖（蓝）、sea 海水（深蓝）、volcano 岩浆（橙红）按颜色识别；
  sky 只保留浮空岛（绿/灰），云海不可走；
  shrek 只保留城墙内（去掉顶部天空带与四周外侧），海神湖等水面不可走。
输出：src/server/map-walkable.ts
同时把 blocked 单元格叠加到预览图（D:/dsh/long-shen-shot/walkable-preview-*.png）。
用法：python tools/map/gen_walkable.py
"""
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
MAPS = os.path.join(ROOT, "public", "map", "regions")
OUT_TS = os.path.join(ROOT, "src", "server", "map-walkable.ts")
PREVIEW = r"D:\dsh\long-shen-shot"

COLS, ROWS = 32, 22
ORDER = ["plain", "shrek", "forest", "ice", "sky", "battle", "swamp", "volcano", "sea", "abyss"]

# 与 game-data.ts 的 SPAWNS 保持一致（默认 0.5, 0.55；落日火山出生点避开岩浆）
SPAWNS = {
    "plain": (0.5, 0.55),
    "shrek": (0.5, 0.55),
    "forest": (0.5, 0.55),
    "ice": (0.5, 0.55),
    "sky": (0.5, 0.55),
    "battle": (0.5, 0.55),
    "swamp": (0.5, 0.55),
    "volcano": (0.22, 0.55),
    "sea": (0.5, 0.55),
    "abyss": (0.5, 0.55),
}


def is_blocked(region, x, y, r, g, b):
    if region == "forest":
        return (b - r > 15) and (b > 60)
    if region == "ice":
        return (b - r > 30) and (b > 140)
    if region == "sea":
        return (b - r > 30) and (b > 70)
    if region == "volcano":
        return (r > 120) and (r > g * 1.45) and (r > b * 1.9)
    if region == "sky":
        if y > 0.86:
            return True
        green = (g > r + 8) and (g > b + 4)
        gray = (max(r, g, b) - min(r, g, b) < 28) and (80 <= r <= 215)
        return not (green or gray)
    if region == "shrek":
        if y < 0.14:
            return True
        if x < 0.045 or x > 0.955 or y > 0.945:
            return True
        return (b - r > 25) and (b > 90)
    return False


def build(region):
    img = Image.open(os.path.join(MAPS, region + ".png")).convert("RGB")
    w, h = img.size
    px = img.load()
    rows = []
    for ry in range(ROWS):
        line = []
        for rx in range(COLS):
            blocked = 0
            total = 0
            x0, x1 = int(w * rx / COLS), int(w * (rx + 1) / COLS)
            y0, y1 = int(h * ry / ROWS), int(h * (ry + 1) / ROWS)
            sx = max(1, (x1 - x0) // 8)
            sy = max(1, (y1 - y0) // 8)
            for yy in range(y0, y1, sy):
                for xx in range(x0, x1, sx):
                    r, g, b = px[xx, yy]
                    total += 1
                    if is_blocked(region, xx / w, yy / h, r, g, b):
                        blocked += 1
            line.append("0" if blocked / total > 0.35 else "1")
        rows.append("".join(line))
    # 出生点所在 3×3 强制可走
    sx, sy = SPAWNS[region]
    scx, scy = min(COLS - 1, int(sx * COLS)), min(ROWS - 1, int(sy * ROWS))
    rows = [list(r) for r in rows]
    for yy in range(max(0, scy - 1), min(ROWS, scy + 2)):
        for xx in range(max(0, scx - 1), min(COLS, scx + 2)):
            rows[yy][xx] = "1"
    rows = ["".join(r) for r in rows]
    return rows, img.size


def main():
    os.makedirs(PREVIEW, exist_ok=True)
    all_rows = {}
    for region in ORDER:
        rows, _ = build(region)
        all_rows[region] = rows
        walk = sum(r.count("1") for r in rows)
        print(region, f"walkable {walk}/{COLS*ROWS}")
        # 叠加预览
        img = Image.open(os.path.join(MAPS, region + ".png")).convert("RGB").resize((768, 512))
        ov = Image.new("RGBA", img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(ov)
        cw, ch = img.width / COLS, img.height / ROWS
        for ry in range(ROWS):
            for rx in range(COLS):
                if rows[ry][rx] == "0":
                    d.rectangle([rx * cw, ry * ch, (rx + 1) * cw, (ry + 1) * ch], fill=(255, 40, 80, 95))
        img = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
        img.save(os.path.join(PREVIEW, f"walkable-{region}.png"))
    # 写 TS 模块
    lines = []
    lines.append("/**")
    lines.append(" * 可行走网格（由 tools/map/gen_walkable.py 从地图生成，勿手改）。")
    lines.append(" * 每区 32×22，按行拼接：'1' 可走，'0' 阻挡；索引 = y * 32 + x。")
    lines.append(" */")
    lines.append("import { WALK_COLS, WALK_ROWS, type RegionKey } from '../contract.ts';")
    lines.append("")
    lines.append("export const WALKABLE: Record<RegionKey, string> = {")
    for region in ORDER:
        lines.append(f"  {region}: [")
        for row in all_rows[region]:
            lines.append(f"    '{row}',")
        lines.append("  ].join(''),")
    lines.append("};")
    lines.append("")
    lines.append("/** 归一化坐标 → 该格是否可行走。 */")
    lines.append("export function isWalkable(region: RegionKey, x: number, y: number): boolean {")
    lines.append("  const grid = WALKABLE[region];")
    lines.append("  const cx = Math.min(WALK_COLS - 1, Math.max(0, Math.floor(x * WALK_COLS)));")
    lines.append("  const cy = Math.min(WALK_ROWS - 1, Math.max(0, Math.floor(y * WALK_ROWS)));")
    lines.append("  return grid[cy * WALK_COLS + cx] === '1';")
    lines.append("}")
    lines.append("")
    with open(OUT_TS, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print("wrote", OUT_TS)


if __name__ == "__main__":
    main()
