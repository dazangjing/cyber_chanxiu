package com.chanxiu.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;

/**
 * 禅修 Android 壳（版本号见仓库根的 version 文件）
 *
 * 原则（ADR-005）：壳只做宿主与权限，业务逻辑全在页面（同一份 web 构建产物）。
 * 页面内平台能力层走 WebView 的 Web 实现（MediaRecorder 录音 / IndexedDB 存储）；
 * 无 INTERNET 权限，任何外部请求在系统层即被拒绝。
 *
 * 站点经 WebViewAssetLoader 以 https origin 呈现（ES 模块在 file:// 下被 CORS 阻止）；
 * 1.12+ 新 API：addPathHandler + AssetsPathHandler + shouldInterceptRequest。
 */
public class MainActivity extends Activity {

    private static final int REQ_MIC = 1;
    private static final String DOMAIN = "appassets.androidx.app";
    private static final String URL = "https://" + DOMAIN + "/web/index.html";

    private WebView webView;
    private ExactAlarmService alarms;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        setContentView(webView);
        webView.setBackgroundColor(0xFF012B36);

        // 熄屏全屏闹钟：屏幕常亮，闹钟层才看得见（桌面端窗口常驻，等价效果）
        webView.setKeepScreenOn(true);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        // assets 走 https 源：ES 模块 / 服务工作者需要真实 origin
        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .setDomain(DOMAIN)
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // 纵深防御：即使有代码尝试外链也不放行
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                // 页面加载完再注入一次安全区（加载前 document 还不存在）
                injectSafeAreaInsets();
            }
        });
        // 精确闹钟桥（ADR-005：壳只做三件事——精确闹钟是其中之一）
        alarms = new ExactAlarmService(this);
        webView.addJavascriptInterface(new AlarmBridge(alarms), "chanxiuAlarm");
        // 原生外观桥（状态栏明暗 + 触感）
        webView.addJavascriptInterface(new AppearanceBridge(this, getWindow()), "chanxiuNative");
        // 原生语音桥（仪轨开始时念出其名）—— WebView 的 speechSynthesis 在
        // 安卓上多半没音色（念了没声），故由原生 TextToSpeech 出声。
        webView.addJavascriptInterface(new TtsBridge(this), "chanxiuTts");

        // 注册安全区监听（页面加载完后还会再注入一次）
        injectSafeAreaInsets();

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                // 只授予麦克风；页面申请时若系统权限未给则拒绝（走页面降级）
                String[] requested = request.getResources();
                String[] grant = new String[requested.length];
                int n = 0;
                for (String r : requested) {
                    if (r.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                            && checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                                == PackageManager.PERMISSION_GRANTED) {
                        grant[n++] = r;
                    }
                }
                if (n > 0) {
                    request.grant(java.util.Arrays.copyOf(grant, n));
                } else {
                    request.deny();
                }
            }
        });

        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
        }

        webView.loadUrl(URL);
    }

    /**
     * 把系统安全区告诉页面。
     *
     * Android 的 WebView 里 env(safe-area-inset-*) 只在 API 29+ 且全屏时才有值，
     * 其它情况一律是 0——刘海/导航栏会顶到内容。
     * 页面把安全区统一收敛到 --sa-* 四个 CSS 变量上，原生用 inline style 覆盖最准。
     */
    private void injectSafeAreaInsets() {
        if (webView == null) {
            return;
        }
        webView.setOnApplyWindowInsetsListener((v, insets) -> {
            int top = 0;
            int bottom = 0;
            int left = 0;
            int right = 0;
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                android.graphics.Insets bars = insets.getInsets(
                        android.view.WindowInsets.Type.systemBars()
                                | android.view.WindowInsets.Type.displayCutout());
                top = bars.top;
                bottom = bars.bottom;
                left = bars.left;
                right = bars.right;
            } else {
                top = insets.getSystemWindowInsetTop();
                bottom = insets.getSystemWindowInsetBottom();
                left = insets.getSystemWindowInsetLeft();
                right = insets.getSystemWindowInsetRight();
            }
            final String js = "(function(){var e=document.documentElement;if(!e)return;"
                    + "e.style.setProperty('--sa-top','" + top + "px');"
                    + "e.style.setProperty('--sa-bottom','" + bottom + "px');"
                    + "e.style.setProperty('--sa-left','" + left + "px');"
                    + "e.style.setProperty('--sa-right','" + right + "px');"
                    + "})();";
            v.post(() -> webView.evaluateJavascript(js, null));
            return insets;
        });
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
