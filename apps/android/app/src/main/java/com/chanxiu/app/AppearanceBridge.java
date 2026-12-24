package com.chanxiu.app;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;

/**
 * 原生外观桥（ADR-005 补充：设备呈现层的两件事）
 *
 * 1. <b>状态栏/导航栏明暗</b>：页面换主题后通知壳，壳改系统条图标颜色。
 *    否则选「晨光」（浅底）时，系统条还是浅色图标压在浅底上，看不见。
 * 2. <b>触感反馈</b>：Android 有震动，但 WebView 里的 navigator.vibrate
 *    需要 VIBRATE 权限且行为不稳；这里直接给 Vibrator。
 *
 * 页面侧：window.chanxiuNative（与 chanxiuAlarm 同一套形状）
 */
public class AppearanceBridge {

    private final Context ctx;
    private final Window window;
    private boolean barIsDark = false;
    /** 是否已经收到过主题底色（收到后就不再用兜底色） */
    private boolean barColorSet = false;

    public AppearanceBridge(Context ctx, Window window) {
        this.ctx = ctx.getApplicationContext();
        this.window = window;
    }

    /** 浅色背景 → 系统条用深色图标 */
    @JavascriptInterface
    public void setBarStyle(boolean dark) {
        if (dark == barIsDark) {
            return;
        }
        barIsDark = dark;
        runOnUi(() -> {
            View decor = window.getDecorView();
            // 背景色也要跟着换：Android 15 以下系统条有独立底色，
            // 不换的话浅色主题下是「深色图标 + 墨黑底」，一样看不见。
            // Android 15+ 是 edge-to-edge，系统条透明，这行自然无效。
            // 底色由 setBarColor 按主题给；这里只在还没收到过底色时兜底
            if (!barColorSet) {
                int bg = dark ? 0xFF012B36 : 0xFFEEF3F6;
                try {
                    window.setStatusBarColor(bg);
                    window.setNavigationBarColor(bg);
                } catch (Exception e) {
                    // Android 15+ 上这两个方法被废弃，忽略即可
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                // Android 11+：用 WindowInsetsController
                WindowInsetsController c = window.getInsetsController();
                if (c == null) {
                    return;
                }
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(dark ? mask : 0, mask);
            } else {
                // Android 10 及以下：旧标志位
                int flags = decor.getSystemUiVisibility();
                if (dark) {
                    flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                            | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                } else {
                    flags &= ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                            | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                }
                decor.setSystemUiVisibility(flags);
            }
        });
    }

    /**
     * 状态栏/导航栏的底色（#RRGGBB）。
     *
     * 六套主题各有各的底，原生壳不能一律用墨黑或一律用晨光——
     * 换到第三套主题时，页面是黄的、系统条是蓝的，看着像两套东西。
     */
    @JavascriptInterface
    public void setBarColor(String hex) {
        if (hex == null) {
            return;
        }
        int color = parseColor(hex);
        if (color == 0) {
            return;
        }
        barColorSet = true;
        runOnUi(() -> {
            try {
                window.setStatusBarColor(color);
                window.setNavigationBarColor(color);
            } catch (Exception e) {
                // Android 15+ 上这两个方法被废弃，忽略即可
            }
        });
    }

    /** 解析 #RRGGBB；不合法返回 0 */
    private int parseColor(String hex) {
        try {
            String h = hex.trim();
            if (h.startsWith("#")) {
                h = h.substring(1);
            }
            if (h.length() != 6) {
                return 0;
            }
            return 0xFF000000 | Integer.parseInt(h, 16);
        } catch (Exception e) {
            return 0;
        }
    }

    /** 触感反馈 */
    @JavascriptInterface
    public void haptic(String kind) {
        long[] pattern;
        switch (kind == null ? "light" : kind) {
            case "medium":
                pattern = new long[]{0, 18};
                break;
            case "heavy":
                pattern = new long[]{0, 60, 40, 60};
                break;
            case "success":
                pattern = new long[]{0, 12, 60, 18};
                break;
            case "warning":
                pattern = new long[]{0, 30, 60, 30};
                break;
            default:
                pattern = new long[]{0, 10};
                break;
        }
        vibrate(pattern);
    }

    private void vibrate(long[] pattern) {
        try {
            Vibrator v = vibrator();
            if (v == null || !v.hasVibrator()) {
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createWaveform(pattern, -1));
            } else {
                v.vibrate(pattern, -1);
            }
        } catch (Exception e) {
            // 触感失败不该影响任何功能
        }
    }

    @SuppressWarnings("deprecation")
    private Vibrator vibrator() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager m =
                    (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return m == null ? null : m.getDefaultVibrator();
        }
        return (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
    }

    private void runOnUi(Runnable r) {
        if (window == null) {
            return;
        }
        window.getDecorView().post(r);
    }
}
