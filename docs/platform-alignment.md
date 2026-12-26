# 跨端功能对齐

> 2026-12-25 起维护。五端（Web／安卓／iOS／桌面／鸿蒙）**载同一份 web 产物**，
> 故「功能一致」的守门不在编译，而在**原生桥**与**契约**。

## 一、为什么五端会不一致

五端全部装载 `apps/web/dist` 这一份产物：

| 端 | 载体 | 产物来源 |
|---|---|---|
| Web | 静态托管 | `apps/web/dist` |
| 安卓 | WebView（`WebViewAssetLoader`） | `apps/android/app/src/main/assets/web/` |
| iOS | WKWebView | 「Copy Web App」构建阶段从 `apps/web/dist` 拷入工程 |
| 桌面 | Electron | 发行包内 `Resources/app/web/dist`（开发时回退仓库根） |
| 鸿蒙 | ArkWeb | `apps/harmony/entry/src/main/resources/rawfile/web/` |

故 **web 层改一次，五端同时生效**。真正会漂移的只有两处：

1. **原生桥**——某端多了一个桥、某端少了一个，能力就对不齐；
2. **原生实现**——同一个桥，各端参数各写一份，改一处就散。

这两处由 `scripts/contract.mjs` 的「跨端一致」系列契约守着。

## 二、原生桥总表

| 桥 | 职责 | Web | 安卓 | iOS | 桌面 | 鸿蒙 |
|---|---|---|---|---|---|---|
| `chanxiuAlarm` | 精确闹钟（息屏仍响） | ✓ | ✓ | ✓ | — | ✓ |
| `chanxiuNative` | 状态栏明暗／底色、触感 | ✓ | ✓ | ✓ | — | ✓ |
| `chanxiuTts` | 仪轨开始时念出其名 | ✓ | ✓ | ✓ | ✓ | ✓ |

**桌面端无前两个桥是有意的**：桌面窗口常驻，不需要精确闹钟；触感由系统自己管。
但 `chanxiuTts` 必须有——「念出声」是核心体验，不能因为是桌面就哑掉。

### 桥的两种注入形态

| 端 | 注入方式 | 页面看到的 |
|---|---|---|
| 安卓／鸿蒙 | `addJavascriptInterface`／`registerJavaScriptProxy` | `window.chanxiuTts`（对象上有方法） |
| iOS | `WKScriptMessageHandler` | `window.webkit.messageHandlers.chanxiuTts`（`postMessage`） |
| 桌面 | `contextBridge.exposeInMainWorld` | `window.chanxiuTts`（对象上有方法） |

页面侧的统一入口是 `apps/web/src/native-tts.ts`：**两种形态都要认**，
否则 iOS 上语音桥会整个失灵（此坑已在 `native-alarm.ts` 踩过一次）。

## 三、语音：念诵节奏四端同参

「每一支香开始时念一声它的名字」——念的是**唱诵**，不是朗读。
唱诵 = 慢一线（语速 ×0.85）＋ 句读留白（`,` 拖一拍，句末留一息）。

| 端 | 实现 | 语速 | 音高 | 句读留白 |
|---|---|---|---|---|
| 安卓 | `TextToSpeech` | ×0.85 | —（安卓调音高不稳） | `，` → `，，`；句末 → `　` |
| iOS | `AVSpeechSynthesizer` | ×0.85 | 0.85 | 同上 |
| 鸿蒙 | Core Speech Kit | ×0.85 | 0.85 | 同上 |
| 桌面 | 系统 `say` | ×0.85（175wpm×0.85≈149） | — | 同上 |

**四端参数必须一致**，否则「换个端念法就变了」——用户会以为换了个应用。
契约项：**「跨端一致：念诵节奏（语速 ×0.85、句读留白）四端同参」**。

### 三档引擎

设置页「声音」可择：

| 引擎 | 走哪条路 | 联网 |
|---|---|---|
| 本地·禅诵（默认） | 原生 TTS 桥 | 否 |
| 系统语音 | 浏览器 `speechSynthesis` | 否 |
| 远程服务 | OpenAI 兼容 `/audio/speech` | 是 |

远程不通时**自动退回本地**——宁可念得糙些，不可不出声。

## 四、各端能力差异一览（有意为之）

| 能力 | 缺哪端 | 原因 |
|---|---|---|
| 精确闹钟 | 桌面 | 窗口常驻，不需要 |
| 触感反馈 | 桌面 | 系统自己管 |
| 实时语音转写 | 全部 | 浏览器无统一实现；转写走远程服务 |

录音（MediaRecorder）与本地存储（IndexedDB）是**运行时探测**（见 `packages/platform/web`），
不是按端区分——鸿蒙已申请 `ohos.permission.MICROPHONE`，录音可用。

## 五、改原生功能时必做

1. **改签名** → 同步改 `apps/web/src/native-tts.ts` ＋ 各端实现；
2. **加桥** → 在 `scripts/contract.mjs` 的「跨端一致」段加一条守卫；
3. **改参数** → 四个端的常量一起改（契约会核对）；
4. **跑契约** → `node scripts/contract.mjs`（应 102/102）。

### 此坑已踩，勿复

- **iOS 桥的形态不同**：`WKScriptMessageHandler` 注入的是
  `window.webkit.messageHandlers.X`，**不是** `window.X`。
  忘了这条，iOS 上的桥等于没接。
- **安卓 `addJavascriptInterface` 的方法必须加 `@JavascriptInterface`**（API 17+），
  否则 WebView 调不到。
- **iOS 的 pbxproj 是手写的**（非文件系统同步组）：
  新增 `.swift` 文件必须同时加 `PBXFileReference` ＋ `PBXBuildFile`
  ＋ 进 `PBXSourcesBuildPhase`，**漏改则文件不参与编译**。
- **安卓 TTS 初始化是异步的**：首次 `speak()` 时引擎还没就绪，
  直接丢掉就「第一支香永远念不出来」——要攒着，就绪后补念。
- **桌面 preload 用 `contextBridge`**：暴露的对象在隔离世界里，
  页面拿不到 `require`；主进程才有 `child_process`，`say` 须由主进程调。
