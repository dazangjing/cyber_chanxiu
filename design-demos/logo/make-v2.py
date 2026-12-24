#!/usr/bin/env python3
"""生成圆相中点的几个方向，供对比。

约束（来自 design-demos/logo/brand-spec.md）：
  - 保留「一笔圆相」的主体，不换元素
  - 内部留白是「无」，不能塞满——所以中间只放「一点」
  - 两套配色只换主色，不换元素
  - maskable 安全区：内容在中心 66%~80%

四个方向：
  A 朱丹一点   —— 与「香轮」同源：一圈是时间，中间那点是此刻（备选）
  B 月白一点   —— 气质最静，留白最多（**用户选定，当前在用**）
  C 香轮一点   —— 与首页进度环同构：淡内环 + 中心一点
  D 浓淡相生   —— 中间仍空，把圆相的笔意（起笔浓、收笔淡）做足

当前在用的是 B：apps/web/icon.svg 与 icon-gold.svg 直接由本脚本的 B 分支生成。
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "design-demos" / "logo"
SRC = (ROOT / "apps" / "web" / "icon.svg").read_text()

# 取现成的圆相 path
path_m = re.search(r'<path d="([^"]+)" fill="([^"]+)"/>', SRC)
PATH = path_m.group(1)

# 起笔点的坐标**写死**，不从文件里读。
#
# 踩过的坑：早先这里用正则从 icon.svg 里读第一个 <circle>，
# 可脚本重跑时读的已经是改过的 icon.svg——第一个 circle 变成了圆心那一点，
# 于是起笔点被搬到圆心，和中心点叠在一起，看起来却「没问题」。
# 坐标是品牌资产的一部分，写死最稳。
DOT_CX, DOT_CY, DOT_R = 301.73, 115.24, 10.0

BG = "#012B36"
GOLD = "#E8B54A"
VERMILION = "#E2483D"   # 朱丹：App 的「进行中 / 行动」主色
MOON = "#F2EDE3"         # 米白：正文色

# 圆相的实际圆心（从 path 的极值估）
CX, CY = 256.0, 258.0

HEAD = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" '
    'role="img" aria-label="禅修">\n'
    f'  <rect width="512" height="512" fill="{BG}"/>\n'
)
TAIL = "</svg>\n"


def enso(fill=GOLD, opacity=None):
    op = f' fill-opacity="{opacity}"' if opacity is not None else ""
    return f'  <path d="{PATH}" fill="{fill}"{op}/>\n'


def start_dot(fill=GOLD, r=None, opacity=None):
    rr = r if r else DOT_R
    op = f' fill-opacity="{opacity}"' if opacity is not None else ""
    return f'  <circle cx="{DOT_CX}" cy="{DOT_CY}" r="{rr}" fill="{fill}"{op}/>\n'


def write(name, body, desc):
    p = OUT / name
    p.write_text(HEAD + body + TAIL)
    print(f"写出 {p.relative_to(ROOT)}  — {desc}")


# ── A 朱丹一点 ────────────────────────────────────────
write(
    "v2-a-vermilion.svg",
    enso()
    + start_dot(GOLD, r=10, opacity=0.5)
    + f'  <circle cx="{CX}" cy="{CY}" r="19" fill="{VERMILION}"/>\n',
    "朱丹一点：一圈是时间，中间那点是此刻",
)

# ── B 月白一点 ────────────────────────────────────────
write(
    "v2-b-moon.svg",
    enso()
    + start_dot(GOLD, r=10, opacity=0.5)
    + f'  <circle cx="{CX}" cy="{CY}" r="17" fill="{MOON}"/>\n',
    "月白一点：留白最多，气质最静",
)

# ── C 香轮一点（内环 + 中心一点）────────────────────────
write(
    "v2-c-wheel.svg",
    enso()
    + start_dot(GOLD, r=10, opacity=0.5)
    + f'  <circle cx="{CX}" cy="{CY}" r="62" fill="none" stroke="{GOLD}" '
    + 'stroke-width="7" stroke-opacity="0.34"/>\n'
    + f'  <circle cx="{CX}" cy="{CY}" r="15" fill="{VERMILION}"/>\n',
    "香轮一点：与首页进度环同构",
)

# ── D 浓淡相生（中间仍空，笔意做足）────────────────────
# 用渐变：起笔处浓、收笔处淡
write(
    "v2-d-ink.svg",
    f'  <defs><linearGradient id="g" x1="0.85" y1="0.1" x2="0.15" y2="0.9">\n'
    f'    <stop offset="0" stop-color="{GOLD}"/>\n'
    f'    <stop offset="0.55" stop-color="{GOLD}"/>\n'
    f'    <stop offset="1" stop-color="{GOLD}" stop-opacity="0.42"/>\n'
    "  </linearGradient></defs>\n"
    f'  <path d="{PATH}" fill="url(#g)"/>\n'
    + start_dot(GOLD, r=11, opacity=0.6),
    "浓淡相生：中间仍空，把一笔的浓淡做足",
)

# 金黄版（只换主色，不换元素）
#
# 用占位符换色：直接按顺序替换会互相打架——
# 先把金色换成墨黑，紧接着「底色换成金色」那一步会把刚换好的圆相又换回金色。
for name in ["v2-a-vermilion", "v2-b-moon", "v2-c-wheel", "v2-d-ink"]:
    src = (OUT / f"{name}.svg").read_text()
    gold = src.replace(f'fill="{GOLD}"', 'fill="@FG@"')
    gold = gold.replace(f'fill="{BG}"', 'fill="@BG@"')
    gold = gold.replace(f'stroke="{GOLD}"', 'stroke="@FG@"')
    gold = gold.replace('stop-color="#E8B54A"', 'stop-color="@FG@"')
    gold = gold.replace('fill="@BG@"', 'fill="#E8B54A"')
    gold = gold.replace('fill="@FG@"', 'fill="#15130F"')
    gold = gold.replace('stroke="@FG@"', 'stroke="#15130F"')
    gold = gold.replace('stop-color="@FG@"', 'stop-color="#15130F"')
    gold = gold.replace(f'fill="{VERMILION}"', 'fill="#C83120"')
    gold = gold.replace(f'fill="{MOON}"', 'fill="#15130F"')
    (OUT / f"{name}-gold.svg").write_text(gold)
    print(f"写出 design-demos/logo/{name}-gold.svg")
