#!/usr/bin/env bash
# 手动构建：一步产出各端可安装构件
#
# 用法：
#   bash scripts/build.sh              # 全量检查 + Web + 桌面
#   bash scripts/build.sh all          # 全量检查 + Web + 桌面 + Android（三端全做）
#   bash scripts/build.sh web          # 只做 Web（PWA 发行包）
#   bash scripts/build.sh desktop      # 只做桌面（禅修.app zip）
#   bash scripts/build.sh android      # 只做 Android（debug APK）
#   bash scripts/build.sh ios          # 只做 iOS（模拟器 .app，需完整 Xcode）
#   bash scripts/build.sh harmony      # 只做鸿蒙OS（hap，需 DevEco 的 hvigor）
#   bash scripts/build.sh check        # 只跑全量检查，不产出构件
#
# 产物：
#   release/chanxiu-web-<版本>.zip
#   release/chanxiu-desktop-<版本>-darwin-arm64.zip
#   release/chanxiu-android-<版本>-debug.apk
#   release/chanxiu-ios-<版本>-simulator.zip
#
# 依赖：
#   - Node 22.6+（类型剥离）、bash
#   - 桌面端另需 /tmp/chanxiu-tools/electron.zip（v45.6.0 darwin-arm64）
#   - Android 另需本机 JDK 17+ 与 Android SDK；
#     Gradle 优先用本机已装的 gradle，其次用 /tmp/chanxiu-tools 里的发行版，
#     最后才用 wrapper（wrapper 首次要联网下载发行版，可能握手失败）
set -euo pipefail
cd "$(dirname "$0")/.."

TARGET="${1:-all}"
ROOT_DIR="$PWD"
TOOLS=/tmp/chanxiu-tools

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
note() { printf '    %s\n' "$*"; }
die() { printf '\033[31m错误：%s\033[0m\n' "$*" >&2; exit 1; }

# 版本号的唯一真源是根目录的 version 文件（不是 package.json）。
# 各端的版本号（Android versionName / iOS CFBundleShortVersionString /
# 桌面 preload 的版本标记）都由这里读出后注入，不各自硬编码。
VERSION_FILE="$ROOT_DIR/version"
[ -f "$VERSION_FILE" ] || die "缺少版本文件：$VERSION_FILE"
VERSION=$(tr -d '[:space:]' < "$VERSION_FILE")
[ -n "${VERSION}" ] || die "版本文件是空的：$VERSION_FILE"
note "版本：${VERSION}（来自 version 文件）"

run_check() {
  say "全量检查（测试 + 构建 + 冒烟 + 契约）"
  # 版本号同步：version 文件是真源，package.json 跟着它走
  node scripts/sync-version.mjs
  node scripts/check.mjs
}

run_web() {
  say "构建 Web 发行包"
  note "会先跑一遍全量检查"
  node scripts/release.mjs
}

run_desktop() {
  say "构建桌面发行包"
  local platform="${1:-$(node -p 'process.platform')}"
  local arch="${2:-$(node -p 'process.arch')}"
  local tag="$platform-$arch"
  local runtime="$TOOLS/electron-v45.6.0-$tag.zip"
  if [ ! -f "$runtime" ]; then
    die "缺少 Electron 运行时：electron-v45.6.0-$tag.zip
    下载：https://github.com/electron/electron/releases/download/v45.6.0/electron-v45.6.0-$tag.zip
    放到：$runtime
    （或用 CHANXIU_TOOLS 指定工具缓存目录）"
  fi
  note "冒烟会在打包后真的点一遍导航标签"
  if [ "$platform" = "darwin" ]; then
    bash scripts/desktop-release.sh "--platform=$platform" "--arch=$arch"
  else
    node scripts/desktop-release.mjs "--platform=$platform" "--arch=$arch"
  fi
}

# 找一个能用的 JDK。
#
# Gradle 对 JDK 上限有要求：跑在过新的 JDK 上会在编译 build script 时
# 报「Unsupported class file major version」。
# 优先用 21（本工程 AGP 9.x 的目标版本），退到 17 / 24。
find_jdk() {
  local candidates=(
    "${JAVA_HOME_21:-}"
    "/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home"
    "/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home"
    "/Library/Java/JavaVirtualMachines/graalvm-jdk-24.0.1/Contents/Home"
  )
  for c in "${candidates[@]}"; do
    [ -n "$c" ] && [ -x "$c/bin/java" ] && { echo "$c"; return 0; }
  done
  # 退而求其次：系统里版本号 ≤26 的 JDK
  local vh
  vh=$(/usr/libexec/java_home -V 2>&1 | grep -oE '[0-9]+\.[0-9]+(\.[0-9]+)?' | sort -V | head -1)
  if [ -n "$vh" ]; then
    local p
    p=$(/usr/libexec/java_home -v "$vh" 2>/dev/null)
    [ -n "$p" ] && { echo "$p"; return 0; }
  fi
  return 1
}

# 找一个能用的 Gradle。
#
# 优先用本地已装的 gradle（快、离线可用）；
# 其次用工具缓存 / wrapper 缓存里**已解包完整**的发行版；
# 最后才用 wrapper（wrapper 首次要联网下载发行版，可能握手失败）。
#
# 多个候选时**按版本取最新**——glob 顺序不保证，
# 拿到旧版会撞上「Unsupported class file major version」。
find_gradle() {
  # 1) 本机 PATH 上的 gradle
  if command -v gradle >/dev/null 2>&1; then
    echo "gradle"
    return 0
  fi
  # 2) 已下载的发行版（工具缓存 + wrapper 缓存），按版本降序取最新
  local best="" best_ver=""
  for d in "$TOOLS"/gradle-*/bin/gradle "$HOME"/.gradle/wrapper/dists/*/*/gradle-*/bin/gradle; do
    [ -x "$d" ] || continue
    local ver
    ver=$(basename "$(dirname "$(dirname "$d")")" | sed 's/^gradle-//')
    # 只认纯数字版本号（9.4.1 这种），rc/beta 之类跳过
    echo "$ver" | grep -qE '^[0-9]+(\.[0-9]+)*$' || continue
    if [ -z "$best_ver" ] || [ "$(printf '%s\n%s\n' "$ver" "$best_ver" | sort -V | tail -1)" = "$ver" ]; then
      best="$d"; best_ver="$ver"
    fi
  done
  if [ -n "$best" ]; then
    echo "$best"
    return 0
  fi
  # 3) wrapper
  [ -x apps/android/gradlew ] && { echo "wrapper"; return 0; }
  return 1
}

# Gradle 用户主目录：必须**可写**。
#
# Gradle 要在 $GRADLE_USER_HOME/native 下解压 native 库；
# 受限环境里 ~/.gradle 可能只读（Operation not permitted），
# 那就退到工具缓存目录，并把依赖缓存软链过去（只读够用）。
gradle_home() {
  local default="${GRADLE_USER_HOME:-$HOME/.gradle}"
  if [ -w "$default" ]; then
    echo "$default"
    return 0
  fi
  local alt="$TOOLS/gradle-home"
  mkdir -p "$alt/caches" "$alt/native" 2>/dev/null || true
  # 依赖缓存软链过去（--offline 构建只读它）
  if [ -d "$default/caches/modules-2" ] && [ ! -e "$alt/caches/modules-2" ]; then
    ln -sfn "$default/caches/modules-2" "$alt/caches/modules-2" 2>/dev/null || true
  fi
  echo "$alt"
}

run_android() {
  say "构建 Android debug APK"
  if ! command -v java >/dev/null 2>&1; then
    die "本机没有 java（需要 JDK 17+；本工程用 Java 17 target）"
  fi

  note "先刷新 web 产物（安卓壳装的是同一份）"
  node scripts/build.mjs

  if [ ! -f apps/android/local.properties ]; then
    note "没有 local.properties，Gradle 将用 ANDROID_HOME 或默认路径找 SDK"
  fi

  local g
  g=$(find_gradle) || die "找不到可用的 Gradle。
    装一个：brew install gradle
    或让 wrapper 下载：cd apps/android && ./gradlew --version"

  local gh
  gh=$(gradle_home)
  note "Gradle：${g}"
  note "GRADLE_USER_HOME：${gh}"

  # JDK：跑在过新的 JDK 上会报「Unsupported class file major version」
  local jdk
  jdk=$(find_jdk) || note "没找到指定版本的 JDK，用默认的 java"
  if [ -n "$jdk" ]; then
    export JAVA_HOME="$jdk"
    note "JAVA_HOME：$jdk"
  fi

  # debug keystore：默认位置 ~/.android 在受限环境里可能不可写，
  # 那就在工具缓存里生成一份，传 -Pchanxiu.debugKeystore 给 Gradle。
  local ks="" ks_prop=""
  local default_ks="$HOME/.android/debug.keystore"
  if [ -f "$default_ks" ] && [ -w "$default_ks" ] && [ -w "$(dirname "$default_ks")" ]; then
    ks="$default_ks"
  else
    ks="$TOOLS/debug.keystore"
    if [ ! -f "$ks" ]; then
      note "生成 debug keystore（标准调试凭据）：$ks"
      mkdir -p "$TOOLS"
      keytool -genkeypair -v -keystore "$ks" -storepass android \
        -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 \
        -validity 10000 -dname "CN=Android Debug,O=Android,C=US" \
        >/dev/null 2>&1 || die "生成 debug keystore 失败"
    fi
    ks_prop="-Pchanxiu.debugKeystore=$ks"
  fi
  [ -n "$ks" ] && note "keystore：$ks"

  local cmd=("$g" ":app:assembleDebug")
  [ "$g" = "wrapper" ] && cmd=(./gradlew ":app:assembleDebug")
  # 版本号：显式传给 Gradle（真源是根目录的 version 文件）。
  # build.gradle 里也有一层读同一文件的兜底，供直接用 IDE 打开时使用。
  cmd+=("-Pchanxiu.version=${VERSION}")
  # keystore 参数：非空才加（macOS bash 3.2 在 set -u 下展开空数组会报错）
  [ -n "$ks_prop" ] && cmd+=("$ks_prop")

  # 缓存里有依赖就离线编，省时间也不受网络影响；
  # 缺依赖（版本比缓存新）时自动联网补——离线失败会白等一轮。
  local offline=()
  if [ -d "$gh/caches/modules-2" ]; then
    offline=(--offline)
    note "先试离线构建（缓存里有依赖就更快）"
  fi

  local rc=0
  ( cd apps/android && GRADLE_USER_HOME="$gh" "${cmd[@]}" "${offline[@]}" ) || rc=$?
  # 离线失败多半是「缓存里没有这个版本」，联网再试一次
  if [ "$rc" != "0" ] && [ ${#offline[@]} -gt 0 ]; then
    note "离线构建没成（多半是缓存缺依赖），联网重试"
    ( cd apps/android && GRADLE_USER_HOME="$gh" "${cmd[@]}" ) \
      || die "Android 构建失败（详见上方 Gradle 输出）"
  elif [ "$rc" != "0" ]; then
    die "Android 构建失败（详见上方 Gradle 输出）"
  fi

  local apk
  apk=$(find apps/android/app/build/outputs/apk -name '*debug*.apk' | head -1)
  [ -n "$apk" ] || die "构建成功但没找到 APK"
  mkdir -p release
  cp "$apk" "release/chanxiu-android-${VERSION}-debug.apk"
  note "产物：release/chanxiu-android-${VERSION}-debug.apk"
  ( cd release && shasum -a 256 "chanxiu-android-${VERSION}-debug.apk" > "chanxiu-android-${VERSION}-debug.apk.sha256" )
}

run_ios() {
  say "构建 iOS App（模拟器）"
  # Xcode 可能没被 xcode-select 指向，但 /Applications/Xcode.app 往往在
  local xcode="/Applications/Xcode.app/Contents/Developer"
  if [ ! -d "$xcode" ]; then
    die "本机没有完整 Xcode（只有 Command Line Tools 也编不了 iOS）
  下载 Xcode 后重试，或用 iOS 工程源在 Xcode 里手动构建：
  open apps/ios/Chanxiu/Chanxiu.xcodeproj"
  fi
  export DEVELOPER_DIR="$xcode"
  note "DEVELOPER_DIR：$DEVELOPER_DIR"

  note "先刷新 web 产物（iOS 壳装的是同一份）"
  node scripts/build.mjs

  # 版本号注入 Info.plist（真源是根目录的 version 文件）。
  # 记下原值，构建完还原——不把仓库里的 Info.plist 改成动态产物。
  local plist="apps/ios/Chanxiu/Chanxiu/Info.plist"
  local plist_bak
  plist_bak=$(mktemp)
  cp "$plist" "$plist_bak"
  /usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString ${VERSION}" "$plist" 2>/dev/null \
    || sed -i '' "s|<string>0\.1\.0</string>|<string>${VERSION}</string>|" "$plist"

  local dd="$TOOLS/ios-dd"
  local rc=0
  ( cd apps/ios && xcodebuild \
      -project Chanxiu/Chanxiu.xcodeproj \
      -scheme Chanxiu \
      -sdk iphonesimulator \
      -destination 'generic/platform=iOS Simulator' \
      -configuration Debug \
      -derivedDataPath "$dd" \
      build ) || rc=$?
  # 还原 Info.plist
  cp "$plist_bak" "$plist"
  rm -f "$plist_bak"
  [ "$rc" = "0" ] || die "iOS 构建失败（详见上方 xcodebuild 输出）"

  local app
  app=$(find "$dd/Build/Products" -maxdepth 2 -name 'Chanxiu.app' | head -1)
  [ -n "$app" ] || die "构建成功但没找到 .app"
  mkdir -p release
  # 打成 zip（模拟器产物；真机需在 Xcode 里签名打包）
  ( cd "$(dirname "$app")" && zip -qry "$ROOT_DIR/release/chanxiu-ios-${VERSION}-simulator.zip" "$(basename "$app")" )
  note "产物：release/chanxiu-ios-${VERSION}-simulator.zip"
  ( cd release && shasum -a 256 "chanxiu-ios-${VERSION}-simulator.zip" > "chanxiu-ios-${VERSION}-simulator.zip.sha256" )
}

run_harmony() {
  say "构建鸿蒙OS HAP"
  if ! command -v hvigorw >/dev/null 2>&1 && [ ! -f apps/harmony/hvigorw ]; then
    die "本机没有 hvigor（需 DevEco Studio 的鸿蒙 SDK）
  或在 DevEco Studio 里直接 Build > Build Hap(s)"
  fi
  note "先刷新 web 产物并拷进 rawfile"
  node scripts/build.mjs
  bash apps/harmony/copy-web.sh
  ( cd apps/harmony && ./hvigorw assembleHap --mode module -p product=default -p buildMode=debug )
  local hap
  hap=$(find apps/harmony -name '*.hap' | head -1)
  [ -n "$hap" ] || die "构建成功但没找到 HAP"
  note "产物：${hap}"
}

case "$TARGET" in
  check)   run_check ;;
  web)     run_web ;;
  desktop) run_desktop ;;
  android) run_android ;;
  ios)     run_ios ;;
  harmony) run_harmony ;;
  all)
    run_check
    run_web
    run_desktop
    run_android
    run_ios
    ;;
  *)
    die "未知目标：${TARGET}（可用：check / web / desktop / android / ios / harmony / all）"
    ;;
esac

say "完成"
if [ -d release ]; then
  note "产物目录：release/"
  ls -lh release/*.zip release/*.apk 2>/dev/null || true
fi
