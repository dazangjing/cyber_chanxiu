import UIKit
import UserNotifications
import WebKit

/// 精确闹钟桥（ADR-005：平台壳只做三件事，精确闹钟是其中之一）
///
/// iOS 的做法：用 `UNUserNotificationCenter` 的本地通知。
/// 息屏、App 被切走、甚至 App 被杀，iOS 都会按点弹出通知——
/// 这是 iOS 给 App 的能力，比页面内定时器可靠得多。
///
/// 页面通过 `window.chanxiuAlarm` 调用：
///   supported()              是否具备精确闹钟能力（恒为 true）
///   scheduleAlarms(json)     登记一组闹钟
///   cancelAll()              取消全部
///   cancel(id)               取消单个
class AlarmBridge: NSObject, WKScriptMessageHandler {

    /// JS 侧的对象名
    static let name = "chanxiuAlarm"

    private let center = UNUserNotificationCenter.current()
    private var ids: [String] = []

    /// 请求通知权限（App 启动时调一次）
    func requestAuthorization() {
        center.requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            // 用户拒绝也不阻断：页面内定时器仍在跑，只是息屏后可能延迟
            _ = granted
        }
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        let action = body["action"] as? String ?? ""

        switch action {
        case "supported":
            reply(message, ["supported": true])
        case "scheduleAlarms":
            let list = body["alarms"] as? [[String: Any]] ?? []
            reply(message, ["count": schedule(list)])
        case "cancelAll":
            cancelAll()
            reply(message, ["ok": true])
        case "cancel":
            if let id = body["id"] as? String { cancel(id: id) }
            reply(message, ["ok": true])
        default:
            reply(message, ["ok": false])
        }
    }

    private func reply(_ message: WKScriptMessage, _ value: [String: Any]) {
        // 页面侧用序号关联请求与结果（见 apps/web/src/native-alarm.ts）：
        // 原生把结果回给 window.__chanxiuAlarmReply(seq, value)。
        guard
            let body = message.body as? [String: Any],
            let seq = body["seq"] as? Int
        else { return }
        guard
            JSONSerialization.isValidJSONObject(value),
            let data = try? JSONSerialization.data(withJSONObject: value),
            let json = String(data: data, encoding: .utf8)
        else { return }
        let js = "window.__chanxiuAlarmReply(\(seq), \(json));"
        message.webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    // MARK: - 闹钟登记

    /// 登记一组闹钟，返回条数
    func schedule(_ list: [[String: Any]]) -> Int {
        var n = 0
        for item in list {
            guard let id = item["id"] as? String,
                  let at = item["at"] as? Double else { continue }

            let content = UNMutableNotificationContent()
            content.title = item["title"] as? String ?? "禅修"
            content.body = item["body"] as? String ?? ""
            // 预备闹钟静默（不响铃），开始/结束带默认音
            let sound = (item["sound"] as? Bool) ?? true
            if sound {
                content.sound = .default
            }

            let interval = max(0.5, (at / 1000.0) - Date().timeIntervalSince1970)
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false)
            let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)

            // 同 id 先取消，避免叠加
            center.removePendingNotificationRequests(withIdentifiers: [id])
            center.add(request, withCompletionHandler: nil)
            ids.append(id)
            n += 1
        }
        return n
    }

    /// 取消全部
    func cancelAll() {
        center.removeAllPendingNotificationRequests()
        ids.removeAll()
    }

    /// 取消单个
    func cancel(id: String) {
        center.removePendingNotificationRequests(withIdentifiers: [id])
        ids.removeAll { $0 == id }
    }
}
