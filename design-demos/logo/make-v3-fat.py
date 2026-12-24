#!/usr/bin/env python3
"""圆相加粗（去掉中心那一点）

用户要求：「中间一点不要了，圆相笔画粗一些」。

**外轮廓不动**，只把笔加厚——画布构图与 maskable 安全区都不变。
做法：按角度分桶，算出每段的「外缘半径」与「带宽」，
把带宽放大后重新映射回 [外缘 - 新带宽, 外缘]。

原来的笔压（起笔顿、收笔出锋）按比例保留：顿挫段本来就重，
放大后更重，但设了上限，不至于糊成一团。
"""
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "design-demos" / "logo"

# 加粗系数与上限
GROW = 1.65      # 带宽放大倍数
MAX_BAND = 34.0  # 带宽上限（再粗就糊了）
NEIGHBOR = 4.0   # 邻域角度（度），用来估每段的外缘


def parse_points(d: str):
    nums = re.findall(r'(-?\d+\.?\d*)\s+(-?\d+\.?\d*)', d)
    return [(float(a), float(b)) for a, b in nums]


def fmt(v: float) -> str:
    s = f'{v:.2f}'.rstrip('0').rstrip('.')
    return s if s else '0'


def thicken(d: str):
    pts = parse_points(d)
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    cx = (min(xs) + max(xs)) / 2
    cy = (min(ys) + max(ys)) / 2

    # 每个点的半径与角度
    polar = []
    for x, y in pts:
        dx, dy = x - cx, y - cy
        r = math.hypot(dx, dy)
        a = (math.degrees(math.atan2(dy, dx)) + 360) % 360
        polar.append((a, r))

    # 邻域统计：外缘半径与带宽
    out = []
    for a, r in polar:
        near = [rr for aa, rr in polar
                if min(abs(aa - a), 360 - abs(aa - a)) <= NEIGHBOR]
        if len(near) < 3:
            out.append(r)
            continue
        r_max = max(near)
        r_min = min(near)
        band_old = max(r_max - r_min, 1.0)
        band_new = min(band_old * GROW, MAX_BAND)
        # 外缘不动，内缘内推
        out.append(r_max - (r_max - r) * (band_new / band_old))

    new_pts = []
    for (a, r_old), r_new in zip(polar, out):
        ang = math.radians(a)
        new_pts.append((cx + r_new * math.cos(ang), cy + r_new * math.sin(ang)))

    # 重建 path：M + 一串 L
    head = f'M{fmt(new_pts[0][0])} {fmt(new_pts[0][1])}'
    body = ' '.join(f'L{fmt(x)} {fmt(y)}' for x, y in new_pts[1:])
    return head + ' ' + body + ' Z', new_pts


def report(pts, label):
    cx = (min(p[0] for p in pts) + max(p[0] for p in pts)) / 2
    cy = (min(p[1] for p in pts) + max(p[1] for p in pts)) / 2
    rs = [math.hypot(x - cx, y - cy) for x, y in pts]
    print(f'  {label}: 外径 {max(rs):.1f}  内径 {min(rs):.1f}  带宽 {max(rs)-min(rs):.1f}')


def build(src_path: Path, out_path: Path, bg: str, fg: str, dot: str | None):
    src = src_path.read_text()
    d = re.search(r'<path d="([^"]+)"', src).group(1)
    start = re.search(
        r'<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" fill="([^"]+)" fill-opacity="([\d.]+)"/>',
        src)
    new_d, new_pts = thicken(d)

    print(f'{src_path.name}:')
    report(parse_points(d), '改前')
    report(new_pts, '改后')

    # 起笔的顿点：笔粗了，顿点也跟着重一点
    sx, sy, sr = float(start.group(1)), float(start.group(2)), float(start.group(3))
    new_sr = sr * GROW * 0.62
    print(f'  起笔顿点 r {sr} -> {new_sr:.1f}')

    body = f'  <path d="{new_d}" fill="{fg}"/>\n'
    body += (f'  <circle cx="{fmt(sx)}" cy="{fmt(sy)}" r="{fmt(new_sr)}" '
             f'fill="{fg}" fill-opacity="{start.group(5)}"/>\n')
    if dot:
        body += dot

    html = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" '
        'role="img" aria-label="禅修">\n'
        f'  <rect width="512" height="512" fill="{bg}"/>\n'
        f'{body}</svg>\n'
    )
    out_path.write_text(html)
    print(f'  写出 {out_path.relative_to(ROOT)}')


# 当前在用：B 案（中心一点要去掉）
build(ROOT / "apps" / "web" / "icon.svg",
      OUT / "v3-fat-black.svg",
      bg="#012B36", fg="#E8B54A", dot=None)

build(ROOT / "apps" / "web" / "icon-gold.svg",
      OUT / "v3-fat-gold.svg",
      bg="#E8B54A", fg="#012B36", dot=None)
