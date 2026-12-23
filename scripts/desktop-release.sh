#!/usr/bin/env bash
# 桌面端发行（macOS 快捷入口）
#
# 真正的实现是 scripts/desktop-release.mjs（跨平台，支持 macOS / Windows / Linux）。
# 本脚本只做两件事：转发参数、并在 macOS 上补上图标（icns）。
#
# 用法：
#   bash scripts/desktop-release.sh                      # 当前平台（macOS）
#   bash scripts/desktop-release.sh --platform=win32    # 交叉打包 Windows
#   bash scripts/desktop-release.sh --platform=linux    # 交叉打包 Linux
#   bash scripts/desktop-release.sh --arch=x64
#   bash scripts/desktop-release.sh --smoke-only
set -euo pipefail
cd "$(dirname "$0")/.."

TOOLS=${CHANXIU_TOOLS:-/tmp/chanxiu-tools}
ROOT_DIR="$PWD"
# 版本号唯一真源：根目录的 version 文件
VERSION=$(tr -d '[:space:]' < "$ROOT_DIR/version")
ARCH=$(node -p "process.arch")
PLATFORM=$(node -p "process.platform")
for a in "$@"; do
  case "$a" in
    --platform=*) PLATFORM="${a#*=}" ;;
    --arch=*)     ARCH="${a#*=}" ;;
  esac
done

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
note() { printf '    %s\n' "$*"; }

# ── 图标：仅 macOS 需要（icns） ────────────────────────────────
# Windows 用 .ico、Linux 用 png 集合，都需要额外的转换工具；
# 当前交付聚焦 macOS，其余平台的图标留作后续（应用仍可运行，只是默认图标）。

make_macos_icon() {
  command -v sips >/dev/null 2>&1 || return 1
  command -v iconutil >/dev/null 2>&1 || return 1
  local set="$TOOLS/zen.iconset"
  rm -rf "$set" && mkdir -p "$set"
  # 用仓库里的渲染器（CDP 走 Chrome）出 1024 PNG。
  # 原来用 qlmanage，但它在受限环境里会「sandbox initialization failed」，
  # 导致桌面端一直没有图标。
  local png="$set/icon_512x512@2x.png"
  node scripts/svg2png.mjs apps/web/icon.svg "$png" 1024 >/dev/null 2>&1 || return 1
  [ -f "$png" ] || return 1
  for spec in \
    "16 icon_16x16.png" "32 icon_16x16@2x.png" "32 icon_32x32.png" \
    "64 icon_32x32@2x.png" "128 icon_128x128.png" "256 icon_128x128@2x.png" \
    "256 icon_256x256.png" "512 icon_256x256@2x.png" "512 icon_512x512@2x.png" \
    "1024 icon_512x512@2x.png"; do
    local sz=${spec%% *}
    local name=${spec##* }
    sips -z "$sz" "$sz" "$png" --out "$set/$name" >/dev/null 2>&1 || return 1
  done
  iconutil -c icns "$set" -o "$TOOLS/icon.icns" 2>/dev/null || return 1
  return 0
}

# ── Windows 图标（.ico） ──────────────────────────────────────
# 需要 iconutil 之外的工具；用 Python 的 PIL 或 ImageMagick 皆可。
# 没有就跳过——不影响功能，只是默认图标。
make_windows_icon() {
  command -v convert >/dev/null 2>&1 || return 1
  convert -background none apps/web/icon.svg -define icon:auto-resize=256,128,64,48,32,16 \
    "$TOOLS/icon.ico" 2>/dev/null || return 1
  return 0
}

say "桌面端发行 ${VERSION} · $PLATFORM-$ARCH"
note "实现：scripts/desktop-release.mjs（跨平台）"

ICON=""
if [ "$PLATFORM" = "darwin" ]; then
  if make_macos_icon; then
    ICON="$TOOLS/icon.icns"
    note "图标：已生成 icns"
  else
    note "图标：跳过（qlmanage/sips/iconutil 不可用），沿用默认"
  fi
elif [ "$PLATFORM" = "win32" ]; then
  if make_windows_icon; then
    ICON="$TOOLS/icon.ico"
    note "图标：已生成 ico"
  else
    note "图标：跳过（需要 ImageMagick 的 convert）"
  fi
fi

# 发行脚本（跨平台实现）
if [ -n "$ICON" ]; then
  CHANXIU_DESKTOP_ICON="$ICON" node scripts/desktop-release.mjs "$@"
else
  node scripts/desktop-release.mjs "$@"
fi
