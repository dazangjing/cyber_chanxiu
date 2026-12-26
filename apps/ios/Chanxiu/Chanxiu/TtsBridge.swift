import AVFoundation
import Foundation
import WebKit

/// 原生语音桥（仪轨开始时念出其名）
///
/// 页面侧：`window.webkit.messageHandlers.chanxiuTts`
/// （与 `chanxiuAlarm`／`chanxiuNative` 同一套消息形状）。
///
/// **为何要原生**：WKWebView 里的 `speechSynthesis` 在 iOS 上不可靠
/// （音色列表常为空，念了没声），而「每一支香开始时念一声它的名字」
/// 是核心体验。故须由 `AVSpeechSynthesizer` 出声。
///
/// **念诵节奏（chant）**：慢一线（语速 ×0.85）、低半度（音高 0.85）、
/// 句读处留白 —— 与安卓、鸿蒙同一套规则。
class TtsBridge: NSObject, WKScriptMessageHandler {

    static let name = "chanxiuTts"

    /// 念诵时语速再乘的系数（与安卓、鸿蒙同一值）
    private static let chantRate = 0.85
    /// 念诵时音高（与鸿蒙同一值）
    private static let chantPitch = 0.85
    /// 语速倍率（页面给的 0.7 / 0.85 / 1 / 1.15）→ AVSpeechUtterance 的刻度
    private static let baseRate = 0.5

    private let synthesizer = AVSpeechSynthesizer()

    /// 念诵的语速（页面设定 × 唱诵系数）
    private var rate: Float = 0.5

    override init() {
        super.init()
        // 静音开关与音频会话：坐香时不该有别的声音打断
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        try? AVAudioSession.sharedInstance().setActive(true)
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        switch body["action"] as? String ?? "" {
        case "speak":
            let text = body["text"] as? String ?? ""
            let r = (body["rate"] as? Double) ?? 1.0
            let chant = (body["chant"] as? Bool) ?? false
            speak(text, rate: r, chant: chant)
        case "stop":
            stop()
        default:
            break
        }
    }

    // MARK: - 念诵

    /// 念一句
    ///
    /// - Parameters:
    ///   - text: 要念的文本
    ///   - rate: 语速倍率（页面给的设定值）
    ///   - chant: 是否为唱诵节奏（慢一线、低半度、句读留白）
    func speak(_ text: String, rate: Double, chant: Bool) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return }

        let spoken = chant ? TtsBridge.chantText(trimmed) : trimmed
        self.rate = Float(max(0.1, rate)) * (chant ? Float(TtsBridge.chantRate) : 1.0)

        // 已有在念的，先停——两支香的名字叠着念，听着是乱的
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
        }

        let utterance = AVSpeechUtterance(string: spoken)
        utterance.voice = TtsBridge.zhVoice()
        // AVSpeechUtterance 的 rate 刻度是 0…1（0.5 为「正常」）
        utterance.rate = min(1.0, max(0.0, TtsBridge.baseRate * self.rate))
        utterance.pitchMultiplier = chant ? Float(TtsBridge.chantPitch) : 1.0
        utterance.volume = 1.0
        utterance.preUtteranceDelay = 0
        synthesizer.speak(utterance)
    }

    /// 停掉当前播报
    func stop() {
        if synthesizer.isSpeaking {
            synthesizer.stopSpeaking(at: .immediate)
        }
    }

    /// 中文音色（优先 enhanced/premium，其次 default；都没有则 nil＝系统默认）
    private static func zhVoice() -> AVSpeechSynthesisVoice? {
        let candidates = [
            AVSpeechSynthesisVoice(language: "zh-CN"),
            AVSpeechSynthesisVoice(language: "zh-Hans-CN"),
            AVSpeechSynthesisVoice(language: "zh-TW"),
        ].compactMap { $0 }
        // 有多个中文音色时取最高品质（Premium > Enhanced > Default）
        for quality in [
            AVSpeechSynthesisVoiceQuality.premium,
            .enhanced,
            .default,
        ] {
            for voice in candidates where voice.quality == quality {
                return voice
            }
        }
        return candidates.first
    }

    /// 唱诵节奏：句读处拉开留白，语尾稍拖
    ///
    /// 与安卓、鸿蒙之 `chantText` 同一套规则。
    static func chantText(_ text: String) -> String {
        var out = "　"
        for ch in text {
            out.append(ch)
            switch ch {
            case "，":
                out.append("，")
            case "。", "！", "？":
                out.append("　")
            default:
                break
            }
        }
        return out
    }
}
