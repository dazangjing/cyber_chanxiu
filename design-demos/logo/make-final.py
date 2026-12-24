#!/usr/bin/env python3
"""
生成禅修的正式图标资产。

定稿方向：A1 · 一笔圆相（笔意）——起笔顿、收笔出锋，缺口明显。
用户 2026-12-13 选定（见 direction-approved.md）。

产出：
  apps/web/icon.svg            黑金（主）
  apps/web/icon-gold.svg       金黄（另一配色）
  apps/web/icon-maskable.svg   黑金 + 留安全区（Android adaptive 前景用）
  apps/android/.../ic_launcher_foreground.xml   Android 前景（矢量）
  apps/ios/.../AppIcon-1024-black.png / -gold.png   iOS 1024

用法：python3 make-final.py
"""
import math
import subprocess
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parent.parent

# ── 配色（与设计系统一致，见 brand-spec.md）────────────────
BLACK_BG = "#012B36"     # 墨夜底（深青）
GOLD = "#E8B54A"        # 金黄
GOLD_DEEP = "#C9962F"

SIZE = 512
CX = CY = SIZE / 2


def polar(r, deg, cx=None, cy=None):
    a = math.radians(deg)
    return (CX if cx is None else cx) + r * math.cos(a), (CY if cy is None else cy) + r * math.sin(a)


def f(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


def poly_path(pts, close=False):
    d = f"M{f(pts[0][0])} {f(pts[0][1])}"
    for x, y in pts[1:]:
        d += f" L{f(x)} {f(y)}"
    if close:
        d += " Z"
    return d


def enso(r, start_deg, sweep_deg, w_start, w_body, w_end, steps=260, cx=None, cy=None):
    """一笔圆相：起笔顿、行笔提、收笔出锋。返回 (path, 起点, w_start)"""
    inner, outer, centers = [], [], []
    for i in range(steps + 1):
        t = i / steps
        deg = start_deg + sweep_deg * t
        if t < 0.045:
            w = w_start                      # 顿笔
        elif t < 0.14:
            w = w_start + (w_body - w_start) * ((t - 0.045) / 0.095)   # 提笔
        elif t < 0.72:
            w = w_body + 2.5 * math.sin(math.pi * (t - 0.14) / 0.58)    # 行笔
        else:
            w = w_body + (w_end - w_body) * ((t - 0.72) / 0.28) ** 1.5  # 出锋
        centers.append(polar(r, deg, cx, cy))
        inner.append(polar(r - w / 2, deg, cx, cy))
        outer.append(polar(r + w / 2, deg, cx, cy))
    d = poly_path(outer) + " " + poly_path(list(reversed(inner)), close=True)[1:] + " Z"
    return d, centers[0], w_start


def draw(r=143, start_deg=-72, sweep_deg=352, w_start=36, w_body=25, w_end=4):
    """圆相之参数 —— **以已定稿之 `apps/web/icon.svg` 为准**（2026-12-24 归一）

    昔此函数之参数与已定稿资产已漂移（脚本出环带 15.8px，契约要求 ≥24px），
    致重跑脚本即得细环之异形。今据已定稿资产反推此组参数（点距 <1px），
    故脚本与资产同源：改此组参数须同时重出图标并跑契约。"""
    """返回圆相的 SVG 片段（不含背景）"""
    d, s0, ws = enso(r, start_deg, sweep_deg, w_start, w_body, w_end)
    return (
        f'  <path d="{d}" fill="%s"/>\n'
        f'  <circle cx="{f(s0[0])}" cy="{f(s0[1])}" r="{f(ws / 2)}" fill="%s" fill-opacity="0.5"/>\n'
    )


def svg(bg, fg, art, size=SIZE, view=SIZE):
    body = art % (fg, fg)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {view} {view}" '
        f'width="{size}" height="{size}" role="img" aria-label="禅修">\n'
        f'  <rect width="{view}" height="{view}" fill="{bg}"/>\n'
        f'{body}</svg>\n'
    )


def write(path: Path, content: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")
    print("写出", path.relative_to(ROOT))


ART = draw()

# ── 1. Web：黑金（主）与金黄 ───────────────────────────────
write(ROOT / "apps/web/icon.svg", svg(BLACK_BG, GOLD, ART))
write(ROOT / "apps/web/icon-gold.svg", svg(GOLD, BLACK_BG, ART))

# 图标图形直径占画布 58%，已在 maskable 安全区（中心 80%）内，
# 故 icon.svg 同时充当 any 与 maskable，不再另出文件。

# ── 3. Android 前景矢量（背景用色值，前景是圆相）───────────
# Android 的 adaptive icon 前景画布 108dp，安全区 66dp；图形直径约 72dp
and_bg = ROOT / "apps/android/app/src/main/res/values/ic_launcher_background.xml"
and_fg = ROOT / "apps/android/app/src/main/res/drawable/ic_launcher_foreground.xml"

d, s0, ws = enso(29, -72, 352, 5.5, 2.8, 1.0, cx=54, cy=54)
and_fg.write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<!-- 一笔圆相（起笔顿、收笔出锋）——见 design-demos/logo/direction-approved.md -->\n'
    '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
    '    android:width="108dp"\n'
    '    android:height="108dp"\n'
    '    android:viewportWidth="108"\n'
    '    android:viewportHeight="108">\n'
    f'    <path android:fillColor="#E8B54A" android:pathData="{d}" />\n'
    f'    <path android:fillColor="#E8B54A" android:pathData="M{f(s0[0])},{f(s0[1])} m-{f(ws / 2)},0 a{f(ws / 2)},{f(ws / 2)} 0 1,0 {f(ws)},0 a{f(ws / 2)},{f(ws / 2)} 0 1,0 -{f(ws)},0" />\n'
    '</vector>\n',
    encoding="utf-8",
)
print("写出", and_fg.relative_to(ROOT))

# 背景色：与黑金版一致
and_bg.write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<resources>\n'
    '    <color name="ic_launcher_background">' + BLACK_BG + '</color>\n'
    '</resources>\n',
    encoding="utf-8",
)
print("写出", and_bg.relative_to(ROOT))

# ── 4. iOS：1024×1024 PNG ─────────────────────────────────
# iOS 规范：1024 方形、不做圆角遮罩、内容居中、无透明通道
ios_dir = ROOT / "apps/ios/Chanxiu/Chanxiu/Assets.xcassets/AppIcon.appiconset"
ios_dir.mkdir(parents=True, exist_ok=True)


def render_png(svg_text: str, out: Path, px: int = 1024):
    """用 Chrome 把 SVG 渲染成 PNG（无头，尺寸精确）"""
    tmp_svg = Path("/tmp/_icon_render.svg")
    tmp_svg.write_text(svg_text, encoding="utf-8")
    html = (
        f'<!DOCTYPE html><html><body style="margin:0;background:transparent">'
        f'<img src="file://{tmp_svg}" width="{px}" height="{px}"></body></html>'
    )
    tmp_html = Path("/tmp/_icon_render.html")
    tmp_html.write_text(html, encoding="utf-8")
    subprocess.run(
        [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "--headless=new", "--disable-gpu", "--no-sandbox",
            "--default-background-color=00000000",
            f"--screenshot={out}",
            "--window-size={px},{px}",
            f"file://{tmp_html}",
        ],
        check=False,
        capture_output=True,
    )


# Chrome CLI 在本机会崩，改走 CDP
def render_png_cdp(svg_text: str, out: Path, px: int = 1024):
    import json
    import socket
    import time
    import base64

    tmp_svg = Path("/tmp/_icon_render.svg")
    tmp_svg.write_text(svg_text, encoding="utf-8")
    data_url = "data:image/svg+xml;base64," + base64.b64encode(
        svg_text.encode("utf-8")
    ).decode()
    html = (
        f'<!DOCTYPE html><html><body style="margin:0">'
        f'<img id="i" src="{data_url}" width="{px}" height="{px}"></body></html>'
    )
    tmp_html = Path("/tmp/_icon_render.html")
    tmp_html.write_text(html, encoding="utf-8")

    port = 9600 + (time.time() * 1000) % 300
    profile = "/tmp/_icon_chrome"
    subprocess.run(["rm", "-rf", profile])
    proc = subprocess.Popen(
        [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "--headless=new", "--disable-gpu", "--no-sandbox", "--hide-scrollbars",
            f"--remote-debugging-port={port}",
            f"--user-data-dir={profile}",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        import urllib.request

        ws_url = None
        for _ in range(80):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/json/list") as r:
                    lst = json.load(r)
                page = next((t for t in lst if t["type"] == "page"), None)
                if page and page.get("webSocketDebuggerUrl"):
                    ws_url = page["webSocketDebuggerUrl"]
                    break
            except Exception:
                pass
            time.sleep(0.2)
        if not ws_url:
            print("！Chrome 未就绪，跳过 PNG 渲染")
            return False

        import os

        r_fd, w_fd = socket.socketpair()
        key = base64.b64encode(os.urandom(16)).decode()
        proc_id = 1

        # 简单的 websocket 客户端（只发文本帧）
        from urllib.parse import urlparse

        u = urlparse(ws_url)
        s = socket.create_connection((u.hostname, u.port))
        handshake = (
            f"GET {u.path} HTTP/1.1\r\nHost: {u.hostname}:{u.port}\r\n"
            f"Upgrade: websocket\r\nConnection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
        )
        s.send(handshake.encode())
        s.recv(4096)

        def send_msg(obj):
            payload = json.dumps(obj).encode()
            header = bytearray([0x81])
            mask = os.urandom(4)
            n = len(payload)
            if n < 126:
                header.append(0x80 | n)
            elif n < 65536:
                header.append(0x80 | 126)
                header += n.to_bytes(2, "big")
            else:
                header.append(0x80 | 127)
                header += n.to_bytes(8, "big")
            header += mask
            masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
            s.send(bytes(header) + masked)

        def recv_msg():
            h = s.recv(2)
            if not h:
                return None
            ln = h[1] & 0x7F
            if ln == 126:
                ln = int.from_bytes(s.recv(2), "big")
            elif ln == 127:
                ln = int.from_bytes(s.recv(8), "big")
            data = b""
            while len(data) < ln:
                chunk = s.recv(ln - len(data))
                if not chunk:
                    break
                data += chunk
            return json.loads(data)

        mid = 0

        def cmd(method, params=None):
            nonlocal mid
            mid += 1
            send_msg({"id": mid, "method": method, "params": params or {}})
            while True:
                m = recv_msg()
                if m and m.get("id") == mid:
                    return m.get("result", {})

        cmd("Page.enable")
        cmd("Emulation.setDeviceMetricsOverride",
            {"width": px, "height": px, "deviceScaleFactor": 1, "mobile": False})
        cmd("Page.navigate", {"url": f"file://{tmp_html}"})
        time.sleep(2.0)
        shot = cmd("Page.captureScreenshot", {"format": "png"})
        out.write_bytes(base64.b64decode(shot["data"]))
        return True
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


for name, bg, fg in [
    ("AppIcon-1024-black.png", BLACK_BG, GOLD),
    ("AppIcon-1024-gold.png", GOLD, BLACK_BG),
]:
    # 1024 画布：图形按 512 的比例放大一倍，圆心在正中
    art1024 = draw(r=296, start_deg=-72, sweep_deg=352, w_start=54, w_body=28, w_end=10)
    svg1024 = svg(bg, fg, art1024, size=1024, view=1024)
    ok = render_png_cdp(svg1024, ios_dir / name)
    print(("写出 " if ok else "！失败 ") + str((ios_dir / name).relative_to(ROOT)))
