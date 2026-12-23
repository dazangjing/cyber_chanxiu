import UIKit
import AVFAudio

@main
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        configureAudioSession()

        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = ViewController()
        window.makeKeyAndVisible()
        self.window = window
        return true
    }

    /// ADR-005：壳负责音频会话。
    /// .playback：计时与钟板声不受静音开关影响，不与其它 App 音频互斥打断。
    /// 页面内 getUserMedia 录音时由 WKWebView（Web 进程）自行切换会话类别；
    /// 麦克风权限在用户点页面录音按钮时由系统弹窗（Info.plist 已声明用途），壳不主动请求。
    private func configureAudioSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.playback, mode: .default, options: [])
        try? session.setActive(true)
    }
}
