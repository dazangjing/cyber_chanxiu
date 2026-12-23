# 禅修 · iOS 壳（最薄 WebView 宿主）

> 对应 ADR-005：逻辑在 `packages/core`，页面能力在 `packages/platform/web`（WKWebView 同源可用），
> 壳只负责 **WebView 宿主 + 权限 + 音频会话**，不做任何 JS 桥接。

v0.1.0 的壳就是一个全屏 `WKWebView`，装载 `apps/web/dist` 构建产物——
**与 Web 版是同一份产物**，行为一致。

---

## 一、工程结构

```
apps/ios/
├── README.md
└── Chanxiu/
    ├── Chanxiu.xcodeproj/
    │   └── project.pbxproj        # 单 target；含 "Copy Web App" Run Script 构建阶段
    └── Chanxiu/
        ├── AppDelegate.swift      # 建窗 + AVAudioSession(.playback)
        ├── ViewController.swift   # 全屏 WKWebView + alert/confirm + 状态栏
        ├── Info.plist             # 麦克风用途、深色 UI、竖屏等
        └── Assets.xcassets/       # AppIcon（空尺寸声明，无 PNG）+ AccentColor（默认）
```

**资源装载方式**：不在 pbxproj 里逐个引用 dist 文件，而是 target 的
`Copy Web App`（`PBXShellScriptBuildPhase`）构建阶段在每次构建时执行：

```sh
rm -rf "${TARGET_BUILD_DIR}/${PRODUCT_NAME}.app/web"
cp -R "${SRCROOT}/../../web/dist" "${TARGET_BUILD_DIR}/${PRODUCT_NAME}.app/web"
```

`SRCROOT` 是 `apps/ios/Chanxiu`，往上两级即 `apps/`，因此拷贝源为 `apps/web/dist`。
页面由 `ViewController` 用
`Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web")`
+ `loadFileURL:allowingReadAccessTo:`（其父目录 `web/`）加载，纯本地 file://，无网络。

---

## 二、打开与构建

1. **先构建 Web 产物**（仓库根目录）：

   ```sh
   npm run build        # 产出 apps/web/dist/
   ```

2. **用 Xcode 打开工程**：`apps/ios/Chanxiu/Chanxiu.xcodeproj`
   （Xcode 14+；工程为 objectVersion 54 格式）。

3. **签名**：选中 target `Chanxiu` → *Signing & Capabilities* →
   *Team* 选自己的 Apple ID（个人免费 Team 即可真机运行；
   设备端首次需 *设置 ▸ 隐私与安全性 ▸ 开发者模式* 打开）。
   无需任何 Capability（无后台模式、无推送）。

4. **构建与运行**：选择设备或模拟器 → *Product ▸ Build*（⌘B）→ *Product ▸ Run*（⌘R）。

> 工程以 XML plist 格式书写 `project.pbxproj`（便于脚本校验与 diff），
> Xcode 正常读取，首次保存时会自动规范化为 Xcode 默认的 ASCII plist 格式。
> `ENABLE_USER_SCRIPT_SANDBOXING = NO` 已显式设置，保证拷贝脚本
> 在 Xcode 15+ 的脚本沙箱下也能读取工程目录之外的 `apps/web/dist`。

---

## 三、功能与降级说明

### 与 Web 版一致的部分

- 计时、120 单元编排、旁白、音效参数：全部在页面内（`packages/core` / `packages/platform/web`）。
- 录音：页面用 `MediaRecorder` + `getUserMedia`（WKWebView 支持）。
  麦克风权限在**用户点页面录音按钮时**由系统弹窗（`Info.plist` 已声明
  `NSMicrophoneUsageDescription`），壳不主动请求；被拒则页面静默降级为文字输入（core 统一处理）。
- 音频会话：壳在启动时设置 `AVAudioSession` 为 `.playback` 并激活——
  计时/钟板声**不受静音开关影响**（冥想场景通常开着静音）。
- 音频存储：页面侧 IndexedDB（`chanxiu-audio` 库），数据只在设备本地。

### v0.1.0 的降级（有意为之）

| 能力 | 状态 | 说明 |
|---|---|---|
| 后台闹钟 | ❌ 无 | `Info.plist` 未声明 `UIBackgroundModes`。锁屏/后台时页面被系统冻结，计时暂停；回前台时由 core 的时间对齐逻辑自动校正（以墙钟时间重算剩余时长与单元进度），不会错乱，但锁屏期间不会响铃。后续版本按附录接入 `UNUserNotificationCenter` 本地通知。 |
| 语音转写 | ⚠️ 部分 | 依赖 WKWebView 对 Web Speech API（`SpeechRecognition`）的支持情况，随 iOS 版本变化、不可依赖。不支持时页面如实上报 `transcriber.supported = false`：录音照常保存，转写留空，界面显示文字输入（core 统一降级规则，见 `packages/platform/README.md`）。 |
| 全屏锁屏闹钟层 | ⚠️ 仅前台 | 页面的 `#alarm-layer` 在前台可见；锁屏期间不显示（无后台运行）。 |

### 隐私

- 无任何网络请求（dist 为纯静态本地资源；ATS 中仅保留 `NSAllowsLocalNetworking` 一项，无实际作用，无害）。
- 全部数据（手记、录音）只存在设备本地（IndexedDB）。
- 唯一权限：麦克风（且仅在用户触发录音时请求）。

---

## 四、验证清单

- [ ] 构建日志中 `Copy Web App` 阶段成功，产物 `Chanxiu.app/web/index.html` 存在
- [ ] 首页正常渲染，背景 #0D0B09，竖屏锁定，状态栏浅色文字
- [ ] 点录音 → 系统弹出麦克风权限框（文案「用于禅修手记的录音。」）→ 授权后录音正常
- [ ] 开静音开关，计时到点时钟板声仍可听
- [ ] 锁屏 30 秒再回前台：计时自动对齐到正确剩余时间
- [ ] 删除 `apps/web/dist` 后构建：页面显示「未找到 web/index.html」提示（兜底生效）

---

## 附录 · 后续 native 能力接入

> 以下为仍有效的 Swift 实现方案（摘自原 README / ADR-005），v0.1.0 壳未包含，
> 供后续版本接入后台闹钟、全屏闹钟时参考。
> 录音 / 转写 / BlobStore 的 iOS native 实现示例见
> [`packages/platform/README.md`](../../packages/platform/README.md) 的「iOS 端」一节
> （`AVAudioRecorder` 录音、`SFSpeechRecognizer` 转写，以及 `NSMicrophoneUsageDescription` /
> `NSSpeechRecognitionUsageDescription` 两个权限声明）。

### A. 系统本地通知（后台闹钟主路径，推荐）

`UNUserNotificationCenter` 本地通知可在锁屏上准时弹出，**无需 App 在后台运行**。

```swift
// ChanNotifications.swift
import UserNotifications

enum ChanNotifications {

    /// 登记一个单元闹钟
    static func scheduleUnit(_ unit: PendingUnit) {
        let content = UNMutableNotificationContent()

        // 标题 = 下一个阶段任务
        content.title = unit.name                       // 「起香·报钟」
        // 副标题 = 你的角色 + 动作
        content.body = "\(unit.myRole)：\(unit.myAction)"  // 「众：香板头点地」

        content.categoryIdentifier = "CHAN_UNIT"
        content.interruptionLevel = .passive   // 静音横幅，不打断
        content.sound = nil                     // 声音由音频会话自行播放
        content.userInfo = ["unitId": unit.id]

        let interval = unit.startAt.timeIntervalSinceNow
        let trigger = UNTimeIntervalNotificationTrigger(
            timeInterval: max(1, interval),
            repeats: false
        )

        let request = UNNotificationRequest(
            identifier: "chan-\(unit.id)",
            content: content,
            trigger: trigger
        )
        UNUserNotificationCenter.current().add(request)
    }

    /// 同一 identifier 会替换旧通知 —— 用于「滚动播报」下一个任务
    static func replace(_ unit: PendingUnit) {
        scheduleUnit(unit)
    }

    /// 取消全部（紧急停止时）
    static func cancelAll() {
        UNUserNotificationCenter.current()
            .removeAllPendingNotificationRequests()
    }
}
```

**滚动播报**（熄屏时也能看到「下一个阶段任务」）：

```
T-3min  通知A：「晚四支香 · 众 · 香板头点地」
T-0     通知B（替换A）：「行起来 · 众 · 起行香」
T+30s   通知C（替换B）：「监香至门外打叫香三阵」
```

`UNUserNotificationCenter` 用同一 `identifier` 再次 `add` 即为替换。

### B. 后台音频会话（可选，全屏闹钟体验）

若要「锁屏上直接全屏亮起 + 自己播放法器音」，需要保持后台执行（需在
`Info.plist` 声明 `UIBackgroundModes = [audio]`）：

```swift
// ChanAudioSession.swift
import AVFAudio

enum ChanAudioSession {

    static func engage() {
        let session = AVAudioSession.sharedInstance()
        // playback：独占，不与其它 App 混音
        try? session.setCategory(.playback, mode: .default, options: [])
        try? session.setActive(true)
    }

    /// 保持后台活跃：播放极低音量循环
    static func keepAlive(_ player: AVAudioPlayer) {
        player.numberOfLoops = -1
        player.volume = 0.0001
        player.play()
    }

    static func hardMute() {
        try? AVAudioSession.sharedInstance().setActive(false)
    }
}
```

> ⚠️ **审核提示**：App Store 对「仅为保持闹钟而后台播放」有审核风险。
> 缓解方案：
> - 全屏闹钟做成**可选开关**（默认关闭）
> - 主路径用方案 A（系统通知）
> - 申请时说明用途为「宗教修行计时」

### C. 通知权限请求时机

```swift
// 权限只在用户点「开始第一日禅修」时请求，不在首次启动时请求
func requestNotificationPermission() {
    UNUserNotificationCenter.current()
        .requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            // granted == false 时不重复请求
        }
}
```

**理由**：用户在设置阶段还没有任何待办，此时弹权限框没有上下文，
成功率低且显得冒犯。放在「确认日程」之后，请求转化率最高。

### D. 与 Android 的差异（沿用原 README 结论）

| 能力 | Android | iOS |
|---|---|---|
| 精确闹钟 | ✅ `setExactAndAllowWhileIdle`（< 1s） | ⚠️ 系统通知级精度（秒级） |
| 全屏锁屏闹钟 | ✅ 独立 Activity | ⚠️ 需后台音频 + 可选开关 |
| 息屏唤醒 | ✅ 完全可靠 | ✅ 系统通知可靠 |
| 通知静音控制 | ✅ `IMPORTANCE_LOW` + `sound=null` | ✅ `interruptionLevel = .passive` |
| 紧急停止 | ✅ 硬件键长按 | ⚠️ 需界面手势（电源键双击会截屏） |

**iOS 上的紧急停止**：
- 主方案：界面长按 3 秒
- 备选：`VolumeUp` 键连续按压（通过 `MPVolumeView` 劫持音量按钮事件）
