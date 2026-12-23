# 禅修 · 鸿蒙OS 壳（ArkWeb 宿主）

> 对应 ADR-005：逻辑在 `packages/core`，页面能力在 `packages/platform/web`（ArkWeb 同源可用），
> 壳只负责 **ArkWeb 宿主 + 精确闹钟 + 权限**，不做业务逻辑。

与 Web / Android / iOS 是**同一份 `apps/web/dist` 构建产物**——行为一致。

---

## 一、工程结构

```
apps/harmony/
├── README.md
├── copy-web.sh                    # 把 web 产物拷进 rawfile
├── oh-package.json5               # 工程级依赖声明
├── hvigorfile.ts                  # 构建脚本入口
├── build-profile.json5            # 产品与模块配置
├── AppScope/
│   ├── app.json5                  # bundleName / 版本 / 标签
│   └── resources/base/
│       ├── element/string.json    # 应用名
│       └── media/app_icon.svg     # 图标（与 web 版同形）
└── entry/
    ├── oh-package.json5
    ├── hvigorfile.ts
    ├── build-profile.json5
    └── src/main/
        ├── module.json5           # 权限声明
        ├── ets/
        │   ├── entryability/EntryAbility.ets   # 入口 + 精确闹钟（后台提醒代理）
        │   └── pages/Index.ets                 # 全屏 ArkWeb + 原生桥
        └── resources/base/
            ├── element/{string,color}.json
            ├── profile/main_pages.json
            └── rawfile/web/       # ← web 产物拷到这里
```

**资源装载方式**：`apps/web/dist` 由 `copy-web.sh` 拷进 `entry/src/main/resources/rawfile/web/`，
页面用 `$rawfile('web/index.html')` 加载。

---

## 二、构建

前置：DevEco Studio（鸿蒙 SDK）、以及仓库根的 `node scripts/build.mjs` 已跑过。

```bash
# 1. 刷新 web 产物并拷进 rawfile
node scripts/build.mjs
bash apps/harmony/copy-web.sh

# 2. 用 hvigor 构建
cd apps/harmony
hvigorw assembleHap --mode module -p product=default -p buildMode=debug
# 或在 DevEco Studio 里直接 Build > Build Hap(s)
```

产物：`entry/build/default/outputs/default/entry-default-signed.hap`

---

## 三、精确闹钟（ADR-005 的平台职责）

页面内的 `setInterval` 会被系统节流：息屏后闹钟延迟、进程被回收后不响。
鸿蒙用 **后台提醒代理**（`reminderAgentManager`）——它是系统级的，
息屏、App 被切走都能按时提醒。

`EntryAbility.ets` 里的三个方法对应三个能力：

| 方法 | 作用 |
|---|---|
| `scheduleAlarms(alarms)` | 登记一组闹钟（每个单元三条：预备 / 开始 / 结束） |
| `cancelAll()` | 取消全部（重建日程时用） |
| `cancel(id)` | 取消单个 |

页面通过 `window.chanxiuAlarm` 调用（`Index.ets` 的 `NativeAlarmProxy`）。

**降级**：用户拒绝通知权限时，`publishReminder` 失败被静默吞掉——
页面内定时器仍在跑，只是息屏后可能延迟。这是没有 native 能力时的正常降级。

---

## 四、权限

| 权限 | 用途 | 何时申请 |
|---|---|---|
| `ohos.permission.INTERNET` | ArkWeb 加载本地资源 | 安装时授予（仅本地资源，无外部请求） |
| `ohos.permission.MICROPHONE` | 手记录音 | 用户点录音时（页面触发系统弹窗） |
| `ohos.permission.NOTIFICATION_CONTROLLER` | 通知 | App 启动时申请一次 |
| `ohos.permission.PUBLISH_AGENT_REMINDER` | 精确闹钟（后台提醒代理） | 同上 |
| `ohos.permission.VIBRATE` | 触感反馈 | 同上 |

**隐私**：应用本体零外部请求——web 产物全在 rawfile 里，不联网。

---

## 五、与其它端的差异

| 项 | 鸿蒙 | Android | iOS | Web |
|---|---|---|---|---|
| 站点来源 | rawfile（`$rawfile`） | assets（WebViewAssetLoader） | Bundle（`loadFileURL`） | http(s) |
| 精确闹钟 | 后台提醒代理 | `AlarmManager.setExactAndAllowWhileIdle` | `UNUserNotificationCenter` | 页面内定时器（会延迟） |
| 亮屏 | 提醒代理自带全屏能力 | `showWhenLocked` + `turnScreenOn` | 通知自带 | 浏览器决定 |
| 录音 | ArkWeb 的 MediaRecorder | WebView 的 MediaRecorder | WKWebView 的 MediaRecorder | MediaRecorder |
| 转写 | ArkWeb 通常无 Web Speech → 文字降级 | 同左 | 视系统版本，可能有 | Chrome 有 / Firefox 无 |

---

## 六、后续

- **原生锁屏闹钟页**：目前提醒代理弹的是系统通知；
  要做成与应用同风格的独立全屏页（`Ability` + 自定义 UI），需再做一份页面资源
- **常驻任务**：`continuousTask` 保活（息屏长坐时更稳）
- **正式签名**：`build-profile.json5` 的 `signingConfigs` 目前为空，需用 DevEco 的自动签名
