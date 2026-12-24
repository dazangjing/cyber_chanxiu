#!/usr/bin/env python3
"""
生成禅修 logo 候选（圆相）

几何是参数化的：一条圆弧带，内、外边界半径不同，
起笔处顿而圆、收笔处渐细而出锋——像一笔写出来的，不像画出来的。

用法：
    python3 make-candidates.py            # 生成全部候选 SVG
"""
import math
from pathlib import Path

OUT = Path(__file__).parent

# ── 配色 ──────────────────────────────────────────────
BLACK_BG = "#012B36"     # 墨夜底（深青）
GOLD = "#E8B54A"        # 金黄
GOLD_DEEP = "#C9962F"

SIZE = 512              # 画布
CX = CY = SIZE / 2


def polar(r, deg):
    a = math.radians(deg)
    return CX + r * math.cos(a), CY + r * math.sin(a)


def arc_points(r, start_deg, sweep_deg, steps=180):
    """沿圆弧采样（角度增大 = 顺时针，SVG y 轴向下）"""
    pts = []
    for i in range(steps + 1):
        t = i / steps
        deg = start_deg + sweep_deg * t
        pts.append(polar(r, deg))
    return pts


def f(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


def poly_path(pts, close=False):
    d = f"M{f(pts[0][0])} {f(pts[0][1])}"
    for x, y in pts[1:]:
        d += f" L{f(x)} {f(y)}"
    if close:
        d += " Z"
    return d


def enso_paths(
    r=150,
    start_deg=-70,
    sweep_deg=350,
    w_start=36,
    w_body=15,
    w_end=2.5,
    steps=260,
):
    """
    一笔圆相：返回 (主体 path, 起点中心, 终点中心, 起笔宽, 收笔宽)

    环带宽度沿弧变化，模仿毛笔：
      起笔「顿」——最重，且停一小会儿；
      行笔——提起来，变细，略匀；
      收笔——渐细至出锋，几乎消失。
    """
    inner = []
    outer = []
    centers = []
    for i in range(steps + 1):
        t = i / steps
        deg = start_deg + sweep_deg * t
        if t < 0.045:                      # 顿笔
            w = w_start
        elif t < 0.14:                    # 提笔
            w = w_start + (w_body - w_start) * ((t - 0.045) / 0.095)
        elif t < 0.72:                    # 行笔（略匀）
            w = w_body + 2.5 * math.sin(math.pi * (t - 0.14) / 0.58)
        else:                             # 收笔出锋
            w = w_body + (w_end - w_body) * ((t - 0.72) / 0.28) ** 1.5
        c = polar(r, deg)
        centers.append(c)
        inner.append(polar(r - w / 2, deg))
        outer.append(polar(r + w / 2, deg))

    d = poly_path(outer)
    d += " " + poly_path(list(reversed(inner)), close=True)[1:]
    d += " Z"
    return d, centers[0], centers[-1], w_start, w_end


def arc_path(r, start_deg, sweep_deg, t0, t1):
    """圆弧的一段（比例 t0..t1），用于叠浓淡"""
    a = start_deg + sweep_deg * t0
    b = start_deg + sweep_deg * t1
    x0, y0 = polar(r, a)
    x1, y1 = polar(r, b)
    large = 1 if (b - a) > 180 else 0
    sweep = 1 if b > a else 0
    return f"M{f(x0)} {f(y0)} A{f(r)} {f(r)} 0 {large} {sweep} {f(x1)} {f(y1)}"


def svg_wrap(body, bg, size=SIZE):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" '
        f'width="{size}" height="{size}">\n'
        f'  <rect width="{size}" height="{size}" fill="{bg}"/>\n'
        f'{body}\n</svg>\n'
    )


def write(name, svg):
    (OUT / name).write_text(svg, encoding="utf-8")
    print("写出", name)


# ══════════════════════════════════════════════════════
# 方向 A · 一笔圆相
#   A1 起笔重、收笔出锋（最像手写的一笔）
#   A2 起收均匀、线宽匀（更像符号，小尺寸最稳）
# ══════════════════════════════════════════════════════

def cand_a1(bg, fg):
    """起笔最重、收笔出锋——最像手写的一笔"""
    d, s0, s1, ws, we = enso_paths(r=148, start_deg=-72, sweep_deg=352,
                                   w_start=27, w_body=14, w_end=5)
    body = f'  <path d="{d}" fill="{fg}"/>\n'
    # 顿点：坐在起笔端上，与环带连成一体（不是浮在外面的一颗）
    body += f'  <circle cx="{f(s0[0])}" cy="{f(s0[1])}" r="{f(ws / 2)}" fill="{fg}"/>\n'
    return svg_wrap(body, bg)


def cand_a2(bg, fg):
    """匀笔——更像符号，小尺寸最稳"""
    d, s0, s1, ws, we = enso_paths(r=150, start_deg=-66, sweep_deg=344,
                                   w_start=25, w_body=22, w_end=13)
    body = f'  <path d="{d}" fill="{fg}"/>\n'
    return svg_wrap(body, bg)


# ══════════════════════════════════════════════════════
# 方向 B · 香轮圆相（与 UI 的香轮同源）
#   B1 一圈由浓到淡（香轮的浓淡）
#   B2 缺口环（未满的一刻）
# ══════════════════════════════════════════════════════

def cand_b1(bg, fg):
    """闭相·带锋——缺口只有一两度，两端几乎相接；庄重，也最像一枚法轮"""
    d, s0, s1, ws, we = enso_paths(r=149, start_deg=-72, sweep_deg=357,
                                   w_start=26, w_body=14, w_end=6)
    body = f'  <path d="{d}" fill="{fg}"/>\n'
    body += f'  <circle cx="{f(s0[0])}" cy="{f(s0[1])}" r="{f(ws / 2)}" fill="{fg}"/>\n'
    return svg_wrap(body, bg)


def cand_b2(bg, fg):
    """闭相·匀笔——完全闭合的圆环，线宽匀；最稳，最像印记"""
    d, s0, s1, ws, we = enso_paths(r=149, start_deg=-72, sweep_deg=360,
                                   w_start=22, w_body=22, w_end=22)
    body = f'  <path d="{d}" fill="{fg}"/>\n'
    return svg_wrap(body, bg)


# ══════════════════════════════════════════════════════
# 方向 C · 双相（大圆相内留白 / 内含一点）
#   C1 内含一点（孤轮独照）
#   C2 内含一线（一炷香 / 禅杖）
# ══════════════════════════════════════════════════════

def cand_c1(bg, fg):
    """缺口明显的圆相 + 内点——最像写出来的"""
    d, s0, s1, ws, we = enso_paths(r=150, start_deg=-72, sweep_deg=334,
                                   w_start=30, w_body=14, w_end=4)
    body = f'  <path d="{d}" fill="{fg}"/>\n'
    body += f'  <circle cx="{f(CX)}" cy="{f(CY)}" r="19" fill="{fg}"/>\n'
    return svg_wrap(body, bg)


def cand_c2(bg, fg):
    """一笔圆相 + 内点——既有落笔的痕迹，又有中心的一点"""
    d, s0, s1, ws, we = enso_paths(r=150, start_deg=-70, sweep_deg=355,
                                   w_start=26, w_body=13, w_end=6)
    body = f'  <path d="{d}" fill="{fg}"/>\n'
    body += f'  <circle cx="{f(CX)}" cy="{f(CY)}" r="19" fill="{fg}"/>\n'
    return svg_wrap(body, bg)


CANDS = {
    "a1-enso-brush": cand_a1,
    "a2-enso-even": cand_a2,
    "b1-closed-brush": cand_b1,
    "b2-closed-even": cand_b2,
    "c1-dual-dot": cand_c1,
    "c2-brush-dot": cand_c2,
}

if __name__ == "__main__":
    for name, fn in CANDS.items():
        write(f"{name}-black.svg", fn(BLACK_BG, GOLD))
        write(f"{name}-gold.svg", fn(GOLD, BLACK_BG))
    print("完成")
