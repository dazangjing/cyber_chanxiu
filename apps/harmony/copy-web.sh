#!/usr/bin/env bash
# 把 apps/web/dist 拷进鸿蒙 rawfile（每次构建前执行）
set -euo pipefail
cd "$(dirname "$0")/../.."
DIST=apps/web/dist
RAW=apps/harmony/entry/src/main/resources/rawfile/web
[ -d "$DIST" ] || { echo "先构建：node scripts/build.mjs"; exit 1; }
rm -rf "$RAW"
mkdir -p "$RAW"
cp -R "$DIST/." "$RAW/"
echo "已拷贝 web 产物 -> $RAW"
