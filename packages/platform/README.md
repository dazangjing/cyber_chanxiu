# 平台能力实现说明（Android / iOS / 桌面）

> 对应 ADR-007：逻辑在 `packages/core`，能力在 `packages/platform`。
> 四端行为必须一致，本文件说明各端如何实现同一份契约。

---

## 能力契约

```ts
// packages/core/src/types.ts
interface AudioRecorder {
  readonly supported: boolean
  start(): Promise<void>
  stop(): Promise<RecordedAudio>   // { blob, durationMs, mime }
  cancel(): void
  onLevel?(cb: (level: number) => void): void
}

interface Transcriber {
  readonly supported: boolean
  readonly realtime: boolean
  start(): Promise<void>
  stop(): Promise<TranscriptionResult>   // { text, ok, reason? }
  cancel(): void
  onPartial?(cb: (text: string) => void): void
}

interface BlobStore {
  put(id: string, blob: Blob): Promise<void>
  get(id: string): Promise<Blob | null>
  remove(id: string): Promise<void>
  list(): Promise<string[]>
  usage(): Promise<number>
}
```

**降级规则由 core 统一处理**，各端只需如实上报 `supported`：

| 情况 | core 的行为 |
|---|---|
| `recorder.supported === false` | 只显示文字输入，给一句说明 |
| `transcriber.supported === false` | 录音照常保存，转写留空 |
| 转写运行时失败 | `transcriptStatus = 'failed'`，界面只标「未转写」 |
| 录音权限被拒 | 静默回到空闲，不弹错误 |

**绝不向用户暴露技术错误信息**（MediaRecorder / SpeechRecognition / 异常栈）。

---

## Web 端

见 `packages/platform/web/index.ts`。要点：

- 录音：`MediaRecorder` + `getUserMedia`，格式按浏览器支持度择优（opus/webm/mp4/ogg）
- 转写：`SpeechRecognition`（Chrome/Edge 需联网；Safari 部分支持；Firefox 无）
- 存储：`IndexedDB`（`chanxiu-audio` 库）

```ts
const caps = detectCapabilities()
// { canRecord, canTranscribeRealtime, canStoreAudio, textOnly }
```

---

## Android 端

### 录音

```kotlin
class AndroidAudioRecorder(private val ctx: Context) : AudioRecorder {
    private var recorder: MediaRecorder? = null
    private var startedAt = 0L

    override val supported: Boolean =
        ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_MICROPHONE)

    override suspend fun start() {
        val rec = MediaRecorder(ctx)
        rec.setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION)
        rec.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        rec.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        rec.setAudioSamplingRate(44100)
        rec.setAudioEncodingBitRate(96000)
        rec.setOutputFile(File(cacheDir, "rec.m4a").absolutePath)
        rec.prepare()
        rec.start()
        recorder = rec
        startedAt = System.currentTimeMillis()
    }

    override suspend fun stop(): RecordedAudio {
        val rec = recorder ?: throw IllegalStateException("未在录音")
        rec.stop()
        rec.release()
        recorder = null
        val file = File(cacheDir, "rec.m4a")
        return RecordedAudio(
            blob = file.readBytes().toBlob("audio/mp4"),
            durationMs = System.currentTimeMillis() - startedAt,
            mime = "audio/mp4",
        )
    }
}
```

### 转写

```kotlin
class AndroidTranscriber(private val ctx: Context) : Transcriber {
    private var recognizer: SpeechRecognizer? = null
    private val buffer = StringBuilder()

    override val supported: Boolean =
        SpeechRecognizer.isRecognitionAvailable(ctx)

    override val realtime: Boolean = true

    override suspend fun start() {
        val r = SpeechRecognizer.createSpeechRecognizer(ctx)
        r.setRecognitionListener(object : RecognitionListener {
            override fun onPartialResults(pb: Bundle?) {
                val t = pb?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                if (t != null) onPartial?.invoke(t)
            }
            override fun onResults(pb: Bundle?) {
                val t = pb?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                if (t != null) buffer.append(t)
            }
            // onError：记为失败，不打扰
        })
        r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN")
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        })
        recognizer = r
    }
}
```

> **注意**：`SpeechRecognizer` 在部分设备上依赖网络（Google 服务）。离线设备上 `onError` 会触发，
> core 会记为 `failed`，界面显示「未转写」，录音仍保存。

### 音频存储

用应用私有目录：

```kotlin
class FileBlobStore(private val dir: File) : BlobStore {
    override suspend fun put(id: String, blob: Blob) {
        File(dir, "$id.m4a").writeBytes(blob.toByteArray())
    }
    override suspend fun get(id: String): Blob? {
        val f = File(dir, "$id.m4a")
        return if (f.exists()) f.readBytes().toBlob("audio/mp4") else null
    }
    // ...
}
```

### 权限

```xml
<uses-permission android:name="android.permission.RECORD_AUDIO" />
```

**申请时机**：用户在档案页点「开始录音」时才申请（不在启动时）。
被拒 → 静默回到空闲态，文字输入照常可用。

---

## iOS 端

### 录音

```swift
class IosAudioRecorder: NSObject, AudioRecorder {
    private var recorder: AVAudioRecorder?
    private var startedAt: Date?

    var supported: Bool {
        AVAudioSession.sharedInstance().recordPermission == .granted
    }

    func start() async throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .default)
        try session.setActive(true)

        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent("rec-\(UUID().uuidString).m4a")
        let settings: [String: Any] = [
            AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
            AVSampleRateKey: 44100,
            AVNumberOfChannelsKey: 1,
            AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue,
        ]
        let rec = try AVAudioRecorder(url: url, settings: settings)
        rec.record()
        recorder = rec
        startedAt = Date()
    }

    func stop() async throws -> RecordedAudio {
        guard let rec = recorder else { throw PlatformError.notRecording }
        rec.stop()
        recorder = nil
        let url = rec.url
        let data = try Data(contentsOf: url)
        return RecordedAudio(
            blob: Blob(data: data, mime: "audio/mp4"),
            durationMs: Int(Date().timeIntervalSince(startedAt ?? Date()) * 1000),
            mime: "audio/mp4"
        )
    }
}
```

### 转写

```swift
class IosTranscriber: NSObject, Transcriber {
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "zh-CN"))

    var supported: Bool {
        SFSpeechRecognizer.authorizationStatus() == .authorized
    }

    var realtime: Bool { true }

    func start() async throws {
        let request = SFSpeechURLRecognitionRequest()
        // 实时结果
        var task: SFSpeechRecognitionTask?
        task = recognizer?.recognitionTask(with: request) { result, error in
            if let r = result, r.isFinal { self.finalText = r.bestTranscription.formattedString }
            // error: 记为失败，不打扰
        }
    }
}
```

**权限**（`Info.plist`）：

```xml
<key>NSMicrophoneUsageDescription</key>
<string>用于录下本次禅修的自述。</string>
<key>NSSpeechRecognitionUsageDescription</key>
<string>用于把录音转成文字。</string>
```

---

## 桌面端（Electron）

直接复用 Web 实现（`packages/platform/web`），因为 Electron 内含 Chromium：

```javascript
const { WebAudioRecorder, WebTranscriber, IndexedDbBlobStore } = require('./packages/platform/web/index.js')
```

差别只有两点：

1. **音频存 IndexedDB**（同 Web），但也可改为存用户目录下的文件
2. **转写仍用 `SpeechRecognition`** —— Chromium 的该 API 在桌面端通常不可用，
   因此桌面端 `canTranscribeRealtime` 一般为 `false`，
   界面会显示「此设备不支持语音转文字，录音会照常保存。」

若需桌面端转写，可扩展 `packages/platform/desktop`，
用本地 whisper.cpp 或调用 ASR 服务——接口不变，core 无需改动。

---

## 鸿蒙OS（ArkWeb）

- **壳**：`apps/harmony/`（ArkWeb 宿主），装载同一份 `apps/web/dist`
- **精确闹钟**：后台提醒代理 `reminderAgentManager.publishReminder`——系统级，息屏可唤
- **JS 桥**：`Index.ets` 的 `NativeAlarmProxy` → `window.chanxiuAlarm`
- **权限**：通知、后台提醒代理、麦克风、振动
- **降级**：通知权限被拒时 `publishReminder` 静默失败，页面内定时器继续

各端的精确闹钟实现：

| 端 | 机制 | 息屏可唤 |
|---|---|---|
| Android | `AlarmManager.setExactAndAllowWhileIdle` | ✅ |
| iOS | `UNUserNotificationCenter` 本地通知 | ✅ |
| 鸿蒙 | 后台提醒代理 | ✅ |
| Web | 页面内定时器 | ❌（浏览器限制） |

---

## 跨端一致性检查清单

- [ ] 四端的 `supported` 判定逻辑一致（无麦 → false）
- [ ] 转写失败时四端都记为 `failed`，界面都显示「未转写」
- [ ] 录音超 10MB 时四端都拒绝保存（core 校验）
- [ ] 手记的 JSON 格式四端互通（`chanxiu.notes` v1.0）
- [ ] 降级提示文案由 core 的 `capabilityNotice` 统一生成，四端完全相同
