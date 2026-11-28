"""生成扩展图标（无第三方依赖，直接手写 PNG）。

设计：圆角方形 + 蓝色渐变底 + 白色「下载箭头」，4 倍超采样做抗锯齿。
用法：python make_icons.py [输出目录]
"""

import os
import struct
import sys
import zlib

SIZES = (16, 32, 48, 128)
SUPERSAMPLE = 4


def lerp(a, b, t):
    return a + (b - a) * t


def rounded_rect_alpha(x, y, w, h, radius, px, py):
    """点 (px,py) 在圆角矩形内的覆盖率（非 0 即 1，超采样时已足够）。"""
    if px < x or py < y or px > x + w or py > y + h:
        return 0.0
    # 四个角用距圆心距离判断
    cx = min(max(px, x + radius), x + w - radius)
    cy = min(max(py, y + radius), y + h - radius)
    dx, dy = px - cx, py - cy
    if dx * dx + dy * dy > radius * radius:
        return 0.0
    return 1.0


def arrow_coverage(px, py, size):
    """白色下载箭头（竖杆 + 三角头 + 底部横线），坐标按 128 基准缩放。"""
    s = size / 128.0
    x = px / s
    y = py / s

    # 竖杆
    if 56 <= x <= 72 and 30 <= y <= 76:
        return 1.0
    # 箭头三角
    if 68 <= y <= 92:
        t = (y - 68) / (92 - 68)
        half = 30 * (1 - t)
        if abs(x - 64) <= half:
            return 1.0
    # 托盘
    if 30 <= y <= 100 and 26 <= x <= 102:
        if y >= 92 or (62 <= x <= 66 and 78 <= y <= 92):
            return 1.0
    return 0.0


def render(size):
    pad = size * 0.02
    radius = size * 0.22
    pixels = []
    total = float(SUPERSAMPLE * SUPERSAMPLE)
    for j in range(size):
        row = []
        for i in range(size):
            bg_count = 0
            arrow_count = 0
            for sj in range(SUPERSAMPLE):
                for si in range(SUPERSAMPLE):
                    px = i + (si + 0.5) / SUPERSAMPLE
                    py = j + (sj + 0.5) / SUPERSAMPLE
                    if rounded_rect_alpha(pad, pad, size - 2 * pad, size - 2 * pad, radius, px, py):
                        bg_count += 1
                        if arrow_coverage(px, py, size):
                            arrow_count += 1
            color_t = (j + 0.5) / size
            base = (lerp(96, 47, color_t), lerp(140, 111, color_t), lerp(255, 237, color_t))
            if bg_count:
                white = arrow_count / bg_count
                r = lerp(base[0], 255.0, white)
                g = lerp(base[1], 255.0, white)
                b = lerp(base[2], 255.0, white)
                a = 255.0 * bg_count / total
            else:
                r = g = b = a = 0.0
            row.append((round(r), round(g), round(b), round(a)))
        pixels.append(row)
    return pixels


def write_png(path, pixels):
    height = len(pixels)
    width = len(pixels[0])
    raw = bytearray()
    for row in pixels:
        raw.append(0)
        for r, g, b, a in row:
            raw.extend((r, g, b, a))

    def chunk(tag, data):
        payload = struct.pack(">I", len(data)) + tag + data
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return payload + struct.pack(">I", crc)

    header = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", header)
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as handle:
        handle.write(png)


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "icons")
    os.makedirs(out_dir, exist_ok=True)
    for size in SIZES:
        path = os.path.join(out_dir, f"icon{size}.png")
        write_png(path, render(size))
        print(f"wrote {path} ({os.path.getsize(path)} bytes)")


if __name__ == "__main__":
    main()
