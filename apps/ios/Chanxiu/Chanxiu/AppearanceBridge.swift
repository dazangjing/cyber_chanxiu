import UIKit
import WebKit

/// 原生外观桥（ADR-005 补充：设备呈现层的两件事）
///
/// 1. **状态栏明暗**：页面换主题后通知壳，壳改状态栏图标颜色。
///    否则选「晨光」（浅底）时，状态栏还是浅色图标压在浅底上，看不见。
/// 2. **触感反馈**：iOS 从来不支持 `navigator.vibrate`，
///    只能由原生给 `UIImpactFeedbackGenerator`。
///    Android 那边有震动，所以不做这一件的话，按钮反馈两端不一样。
///
/// 页面侧：`window.chanxiuNative.postMessage({ action, ... })`
/// （与 `chanxiuAlarm` 同一套消息形状）
class AppearanceBridge: NSObject, WKScriptMessageHandler {

    static let name = "chanxiuNative"

    /// 状态栏是否用深色图标（浅色背景）
    private(set) var barIsDark = false

    private weak var controller: ViewController?

    /// 触感生成器：复用同一个，别每次都造
    private let impact = UIImpactFeedbackGenerator(style: .light)
    private let notify = UINotificationFeedbackGenerator()

    init(controller: ViewController) {
        self.controller = controller
        super.init()
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        switch body["action"] as? String ?? "" {
        case "setBarStyle":
            let dark = body["dark"] as? Bool ?? false
            applyBarStyle(dark)
        case "setBarColor":
            let hex = body["hex"] as? String ?? ""
            applyBarColor(hex)
        case "haptic":
            let kind = body["kind"] as? String ?? "light"
            applyHaptic(kind)
        default:
            break
        }
    }

    // MARK: - 状态栏

    private func applyBarStyle(_ dark: Bool) {
        guard dark != barIsDark else { return }
        barIsDark = dark
        controller?.setNeedsStatusBarAppearanceUpdate()
    }

    /// 状态栏底色（#RRGGBB）
    ///
    /// 六套主题各有各的底，壳不能一律用墨黑或一律用晨光——
    /// 换到第三套主题时，页面是黄的、状态栏是墨黑的，看着像两套东西。
    ///
    /// iOS 上状态栏底色只能通过 scrollEdgeAppearance 改（iOS 15+）；
    /// 更早的版本没有这个 API，只能靠 ViewController 的背景色兜底。
    private func applyBarColor(_ hex: String) {
        let color = AppearanceBridge.parseColor(hex)
        guard let color else { return }
        controller?.setBarBackgroundColor(color)
    }

    /// 解析 #RRGGBB
    static func parseColor(_ hex: String) -> UIColor? {
        var h = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if h.hasPrefix("#") { h.removeFirst() }
        guard h.count == 6, let value = UInt32(h, radix: 16) else { return nil }
        return UIColor(
            red: CGFloat((value & 0xFF0000) >> 16) / 255.0,
            green: CGFloat((value & 0x00FF00) >> 8) / 255.0,
            blue: CGFloat(value & 0x0000FF) / 255.0,
            alpha: 1.0)
    }

    // MARK: - 触感

    private func applyHaptic(_ kind: String) {
        switch kind {
        case "medium":
            impact.impactOccurred(intensity: 0.7)
        case "heavy":
            impact.impactOccurred(intensity: 1.0)
        case "success":
            notify.notificationOccurred(.success)
        case "warning":
            notify.notificationOccurred(.warning)
        default:
            impact.impactOccurred(intensity: 0.5)
        }
    }
}
