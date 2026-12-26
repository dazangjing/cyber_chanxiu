import UIKit
import WebKit

/// 最薄壳：全屏 WKWebView 装载 apps/web/dist 构建产物。
/// 业务逻辑全部在页面内（ADR-005），壳不做任何 JS 桥接。
class ViewController: UIViewController, WKUIDelegate, WKNavigationDelegate {

    private var webView: WKWebView!

    /// 精确闹钟桥（ADR-005：平台壳只做三件事，精确闹钟是其中之一）
    private let alarmBridge = AlarmBridge()

    /// 原生外观桥（状态栏明暗 + 触感）
    private var appearance: AppearanceBridge?
    /// 原生语音桥（仪轨开始时念出其名）
    private var tts: TtsBridge?
    /// 状态栏/导航栏底色（随主题换）
    private var barBackgroundColor: UIColor = ViewController.bgColor

    /// #012B36 —— 与 Web 端 --bg-1 / theme-color 一致，避免启动白闪
    /// （墨夜：深青墨夜。改主题色时三处必须同步：styles.css、themes.xml、这里）
    private static let bgColor = UIColor(red: 1.0 / 255.0, green: 43.0 / 255.0, blue: 54.0 / 255.0, alpha: 1.0)

    override func loadView() {
        let v = UIView()
        v.backgroundColor = Self.bgColor
        self.view = v
    }

    override func viewDidLoad() {
        super.viewDidLoad()

        let configuration = WKWebViewConfiguration()
        configuration.preferences.javaScriptEnabled = true

        // 注入原生闹钟桥：window.chanxiuAlarm
        let userContent = WKUserContentController()
        userContent.add(alarmBridge, name: AlarmBridge.name)
        // 注入原生外观桥：window.chanxiuNative（状态栏明暗 + 触感）
        let appearance = AppearanceBridge(controller: self)
        userContent.add(appearance, name: AppearanceBridge.name)
        self.appearance = appearance
        // 注入原生语音桥：window.chanxiuTts（仪轨开始时念出其名）
        // WKWebView 的 speechSynthesis 在 iOS 上不可靠（音色常为空，念了没声），
        // 故由 AVSpeechSynthesizer 出声（与安卓、鸿蒙同一套签名与念诵节奏）。
        let tts = TtsBridge()
        userContent.add(tts, name: TtsBridge.name)
        self.tts = tts
        configuration.userContentController = userContent

        // 请求通知权限（息屏也能响的前提）
        alarmBridge.requestAuthorization()

        webView = WKWebView(frame: view.bounds, configuration: configuration)
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.backgroundColor = Self.bgColor
        view.addSubview(webView)

        // 把系统安全区告诉页面。
        //
        // WKWebView 虽然支持 env(safe-area-inset-*)，但取到的值有时不准
        // （横屏、非全屏、键盘弹出时）。页面把安全区统一收敛到 --sa-* 四个
        // CSS 变量上，原生用 inline style 覆盖最准。
        injectSafeAreaInsets()

        // web/ 由 target 的 "Copy Web App"（Run Script）构建阶段从 apps/web/dist 拷贝而来
        guard let url = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "web") else {
            showMissingWebResource()
            return
        }
        webView.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
    }

    /// 把当前安全区写进页面的 CSS 变量
    private func injectSafeAreaInsets() {
        guard let window = view.window else { return }
        let insets = window.safeAreaInsets
        let js = """
        (function () {
          var el = document.documentElement;
          if (!el) return;
          el.style.setProperty('--sa-top', '\(insets.top)px');
          el.style.setProperty('--sa-bottom', '\(insets.bottom)px');
          el.style.setProperty('--sa-left', '\(insets.left)px');
          el.style.setProperty('--sa-right', '\(insets.right)px');
        })();
        """
        // 页面还没加载完时执行会无效，忽略即可：
        // 页面加载完（didFinish）会再调一次。
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        // 转屏、键盘弹出都会改安全区
        injectSafeAreaInsets()
    }

    // MARK: - 状态栏（跟着页面主题走）

    /// 浅色主题（晨光）用深色图标，深色主题（墨夜/夜修）用浅色图标。
    /// 页面通过 AppearanceBridge 通知；这里只读状态。
    override var preferredStatusBarStyle: UIStatusBarStyle {
        appearance?.barIsDark == true ? .darkContent : .lightContent
    }

    /// 状态栏/导航栏的底色：随主题换。
    ///
    /// 六套主题各有各的底，壳不能一律用墨黑或一律用晨光——
    /// 换到第三套主题时，页面是黄的、状态栏是墨黑的，看着像两套东西。
    func setBarBackgroundColor(_ color: UIColor) {
        barBackgroundColor = color
        view.backgroundColor = color
        webView.backgroundColor = color
        // iOS 15+：状态栏底色走 scrollEdgeAppearance
        if #available(iOS 15.0, *) {
            let appearance = UINavigationBarAppearance()
            appearance.configureWithOpaqueBackground()
            appearance.backgroundColor = color
            appearance.shadowColor = .clear
            self.navigationController?.navigationBar.standardAppearance = appearance
            self.navigationController?.navigationBar.scrollEdgeAppearance = appearance
        }
        setNeedsStatusBarAppearanceUpdate()
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // 页面加载完再注入安全区：之前注入时机太早，document 还不存在
        injectSafeAreaInsets()
    }

    // MARK: - WKUIDelegate（页面 alert / confirm 弹窗）

    func webView(_ webView: WKWebView,
                 runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "确定", style: .default, handler: { _ in
            completionHandler()
        }))
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView,
                 runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "取消", style: .cancel, handler: { _ in
            completionHandler(false)
        }))
        alert.addAction(UIAlertAction(title: "确定", style: .default, handler: { _ in
            completionHandler(true)
        }))
        present(alert, animated: true)
    }

    // MARK: - 兜底：资源缺失时给出可读提示，而不是黑屏无反馈

    private func showMissingWebResource() {
        let label = UILabel()
        label.text = "未找到 web/index.html\n请先在仓库根目录运行 `npm run build` 生成 apps/web/dist，再重新 Build。"
        label.textColor = .white
        label.numberOfLines = 0
        label.textAlignment = .center
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)
        NSLayoutConstraint.activate([
            label.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            label.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            label.leadingAnchor.constraint(greaterThanOrEqualTo: view.leadingAnchor, constant: 24),
            label.trailingAnchor.constraint(lessThanOrEqualTo: view.trailingAnchor, constant: -24),
        ])
    }
}
