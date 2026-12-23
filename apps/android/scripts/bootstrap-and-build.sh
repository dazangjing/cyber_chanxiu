#!/usr/bin/env bash
# Android 构建引导：下载 Gradle（校验 sha256）→ wrapper → assembleDebug
set -euo pipefail
cd "$(dirname "$0")/.."          # apps/android
TOOLS=/tmp/chanxiu-tools
# 用 Temurin 21（标准 OpenJDK）：AGP 的 JdkImageTransform（jlink）在
# GraalVM 24 / 原生 JDK 27 上均失败（vm.ci 解析 / build signature 校验）
export JAVA_HOME=/tmp/chanxiu-tools/jdk21/Contents/Home
# 沙箱下 ~/.gradle 不可写（Seatbelt 拒绝伪装成 ENOENT），Gradle 用户主目录与 tmpdir 均指向 /tmp
mkdir -p "$TOOLS/tmp" "$TOOLS/gradle-home"
export GRADLE_USER_HOME="$TOOLS/gradle-home"
export JDK_JAVA_OPTIONS="-Djava.io.tmpdir=$TOOLS/tmp"

G_VER=9.9.3
G_SHA=4f2135b741f272acc88c168a52202a0a63fceee0cd61ee753da79694cd2b1e4b

mkdir -p "$TOOLS"
if [ ! -x "$TOOLS/gradle-$G_VER/bin/gradle" ]; then
  echo "==> 下载 gradle-$G_VER-bin.zip"
  curl -fsSL -o "$TOOLS/gradle-bin.zip" \
    "https://services.gradle.org/distributions/gradle-$G_VER-bin.zip"
  echo "$G_SHA  $TOOLS/gradle-bin.zip" | shasum -a 256 -c -
  rm -rf "$TOOLS/gradle-$G_VER"
  unzip -q "$TOOLS/gradle-bin.zip" -d "$TOOLS"
  rm -f "$TOOLS/gradle-bin.zip"
fi

GRADLE="$TOOLS/gradle-$G_VER/bin/gradle"
echo "==> 生成 wrapper（本地生成，不触发下载；使用者机器上 ./gradlew 会自取分发版）"
"$GRADLE" wrapper --gradle-version "$G_VER" --no-daemon -q
echo "==> assembleDebug（用本地 Gradle，避免沙箱内二次下载分发版）"
# ~/.android 不可写时，debug keystore 放到 $TOOLS 下（标准调试凭据）
KS="$TOOLS/debug.keystore"
if [ ! -f "$KS" ]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KS" -storepass android \
    -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 \
    -validity 10000 -dname "CN=Android Debug,O=Android,C=US" >/dev/null
fi
"$GRADLE" :app:assembleDebug --no-daemon --console=plain -Pchanxiu.debugKeystore="$KS"
echo "==> 产物："
ls -la app/build/outputs/apk/debug/
