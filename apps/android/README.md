# 禅修 · Android 端

同一份 `apps/web/dist` 构建产物 + 一个最薄的 WebView 壳（Gradle，Java）。
业务逻辑全在 core，壳只做宿主与权限（ADR-005）。

**当前状态（v0.1.0）：可构建、可装机的 debug APK。**

---

## 一、构建

```bash
# 前置：本机 Android SDK（platforms + build-tools + platform-tools）
# 1) 刷新 web 构建产物
node scripts/build.mjs
# 2) 编译（JDK 17+；本机实测 Temurin 21 通过）
cd apps/android
./gradlew :app:assembleDebug        # 首次会自动下载 Gradle 分发版
# 产物：app/build/outputs/apk/debug/app-debug.apk
adb install app/build/outputs/apk/debug/app-debug.apk
```

沙箱/受限环境可参考 `scripts/bootstrap-and-build.sh`（本地 Gradle + 显式
`GRADLE_USER_HOME` + Temurin 21；其中环境变量为本机临时方案，正常机器不需要）。

## 二、壳做了什么

| 项 | 实现 |
|---|---|
| 站点加载 | `WebViewAssetLoader`（https origin）——ES 模块与 PWA 服务工作者需要真实 origin；`file://` 下模块脚本被 CORS 阻止 |
| 录音权限 | `RECORD_AUDIO` 运行时申请；页面 `getUserMedia` 时只授予 `RESOURCE_AUDIO_CAPTURE` |
| 网络 | 应用本体零外部请求；**声明 INTERNET 权限**仅供用户自填之点评服务（深评）所用，不填则一处不出（ADR-005 隐私默认；ADR-008 之自配点评服务） |
| 主题 | 深色 #012B36（与 web 版 `--bg-1` 同值，墨夜深青），无 ActionBar，自适应启动图标（与 web 版 icon.svg 同形） |
| 熄屏显示 | Activity 带 `showWhenLocked` + `turnScreenOn`，WebView `setKeepScreenOn(true)`——熄屏全屏闹钟可见 |
| 离线 | https origin（`appassets.androidx.app`），Service Worker 可注册，`sw.js` 在站点根目录，作用域覆盖全应用 |
| 版本 | `compileSdk 36 / minSdk 26 / targetSdk 36`，applicationId `com.chanxiu.app` |

## 三、与 Web 版的差异 / 降级

- 前台行为一致：页面内定时器驱动「预备/开始/结束」三级闹钟，
  Web Audio 合成法器音，MediaRecorder 录音，IndexedDB 存储。
- 锁屏 / 后台：`setInterval` 被系统节流，闹钟会延迟；
  回前台时 core 的时间对齐逻辑自动修正进度。
  （精确后台闹钟 = 后续 native 闹钟服务，见下。）
- 语音转写：WebView 无 Web Speech 实现 → 手记走文字降级（core 已处理）。

## 四、后续（原设计文档保留项）

- **精确闹钟**：`AlarmManager.setExactAndAllowWhileIdle` + 前台服务，
  息屏可唤，误差 <1s；把三级闹钟从页面定时器迁到系统
- **独立全屏锁屏闹钟页**：目前 Activity 已带 `showWhenLocked` + `turnScreenOn`
  （锁屏时能显示、且会亮屏），但仍是用 WebView 里的 DOM 层覆盖——
  要做成独立 Activity（不经 WebView、原生渲染）才能真正抗系统回收
- **音频会话**：`AudioFocus` 独占播放，不与其它 App 混音
- **正式签名**：`keytool` 生成 keystore 后配置 `signingConfigs`
  （当前交付 debug 签名，仅供开发/自装）
