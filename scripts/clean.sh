#!/usr/bin/env bash
# 手动清理：删掉构建产物与缓存，不碰源码
#
# 用法：
#   bash scripts/clean.sh              # 清理构建产物（安全：可重新构建出来）
#   bash scripts/clean.sh --all        # 连同发行包、桌面 stage、工具缓存一起清
#   bash scripts/clean.sh --dist-only  # 只清 web 构建产物（最小动作）
#   bash scripts/clean.sh --dry-run    # 只列出会删什么，不真删
#
# 永不删除：
#   - 源码（packages/ apps/*/src scripts/ docs/）
#   - release/*.sha256（校验和文件很小，留着便于比对历史包）
#   - /tmp/chanxiu-tools/electron.zip（除非 --all，约 115MB 下载不易）
set -euo pipefail
cd "$(dirname "$0")/.."

DRY=0
ALL=0
DIST_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --all)       ALL=1 ;;
    --dist-only) DIST_ONLY=1 ;;
    --dry-run)   DRY=1 ;;
    -h|--help)
      # 只打印注释部分（到第一个非 # 行为止）
      sed -n '2,/^[^#]/p' "$0" | sed 's/^# \{0,1\}//' | sed '$d'
      exit 0
      ;;
    *) echo "未知参数：${arg}（见 bash scripts/clean.sh --help）" >&2; exit 1 ;;
  esac
done

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
note() { printf '    %s\n' "$*"; }

# 待清理项：路径 | 说明 | 是否需要 --all
ITEMS=(
  "apps/web/dist|Web 构建产物（build.mjs 生成）|0"
  "apps/android/app/build|Android Gradle 构建产物|0"
  "apps/android/.gradle|Android Gradle 本地缓存|0"
  "apps/ios/build|iOS 构建产物（若有）|0"
  "release/*.zip|发行包（Web / 桌面 / Android）|0"
  "release/chanxiu-web-*/|Web 发行包装配目录（只删目录，不删 .zip/.sha256）|0"
  "release/禅修.app|桌面 .app（若解包在此）|0"
)

ALL_ITEMS=(
  "/tmp/chanxiu-tools/desktop-stage|桌面打包用 stage（可重建）|1"
  "/tmp/chanxiu-tools/electron.zip|Electron 运行时缓存（约 115MB，需重下）|1"
  "/tmp/chanxiu-smoke|桌面冒烟标记文件|1"
  "/tmp/chanxiu-smoke-result|桌面冒烟结果文件|1"
)

remove() {
  local path="$1" desc="$2"
  local matches=()
  # shellcheck disable=SC2206
  matches=($path)
  # 以 / 结尾的通配只匹配目录（避免误删同名 .zip / .sha256）
  if [ "${path%/}" != "$path" ]; then
    matches=()
    for m in $path; do
      [ -d "$m" ] && matches+=("$m")
    done
    # set -u 下空数组会报错，用一个哑元元素占位
    [ ${#matches[@]} -eq 0 ] && matches=("")
  fi
  local found=0
  for m in "${matches[@]}"; do
    [ -n "$m" ] || continue
    [ -e "$m" ] || continue
    found=1
    local size
    size=$(du -sh "$m" 2>/dev/null | cut -f1)
    if [ "$DRY" = "1" ]; then
      printf '    将删：%s（%s）— %s\n' "$m" "${size:-?}" "$desc"
    else
      rm -rf "$m"
      printf '    已删：%s（%s）— %s\n' "$m" "${size:-?}" "$desc"
    fi
  done
  [ "$found" = "0" ] && [ "$DRY" = "1" ] && printf '    无：%s\n' "$path"
  return 0
}

if [ "$DIST_ONLY" = "1" ]; then
  say "只清理 Web 构建产物"
  remove "apps/web/dist" "Web 构建产物"
  say "完成"
  exit 0
fi

say "清理构建产物"
for row in "${ITEMS[@]}"; do
  IFS='|' read -r path desc _ <<< "$row"
  remove "$path" "$desc"
done

if [ "$ALL" = "1" ]; then
  say "清理工具缓存（--all）"
  for row in "${ALL_ITEMS[@]}"; do
    IFS='|' read -r path desc _ <<< "$row"
    remove "$path" "$desc"
  done
fi

say "完成"
if [ "$DRY" != "1" ]; then
  note "可随时重建：bash scripts/build.sh"
  note "跑验收：node scripts/check.mjs"
fi
