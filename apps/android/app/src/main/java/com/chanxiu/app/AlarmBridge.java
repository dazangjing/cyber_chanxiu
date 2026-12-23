package com.chanxiu.app;

import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 精确闹钟的 JS 桥（ADR-005：平台壳只做三件事，精确闹钟是其中之一）
 *
 * 页面通过 {@code window.chanxiuAlarm} 调用：
 *   scheduleAlarms(jsonArray)  登记一组闹钟
 *   cancelAll()                 取消全部（重建日程时用）
 *   supported()                 是否具备精确闹钟能力
 *
 * 只暴露「登记 / 取消 / 询问」三件事，不给页面别的能力。
 */
public class AlarmBridge {

    private final ExactAlarmService service;

    public AlarmBridge(ExactAlarmService service) {
        this.service = service;
    }

    /** 是否支持精确闹钟（Android 12+ 需用户授权 SCHEDULE_EXACT_ALARM） */
    @JavascriptInterface
    public boolean supported() {
        android.app.AlarmManager am =
                (android.app.AlarmManager) service.getContext()
                        .getSystemService(android.content.Context.ALARM_SERVICE);
        if (am == null) return false;
        if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.S) return true;
        return am.canScheduleExactAlarms();
    }

    /**
     * 登记一组闹钟。
     *
     * 页面传的是 JSON 数组字符串，每项形如
     * { "id":"...","at":1699999999999,"title":"...","body":"...","sound":true }
     *
     * @return 实际登记的条数
     */
    @JavascriptInterface
    public int scheduleAlarms(String jsonArray) {
        int n = 0;
        try {
            JSONArray arr = new JSONArray(jsonArray);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                String id = o.getString("id");
                long at = o.getLong("at");
                String title = o.optString("title", "禅修");
                String body = o.optString("body", "");
                boolean sound = o.optBoolean("sound", true);
                service.schedule(id, at, title, body, sound);
                service.track(id);
                n++;
            }
        } catch (Exception e) {
            // 解析失败：静默（页面层有降级，不该因此崩）
        }
        return n;
    }

    /** 兼容：页面也可能传单个对象 */
    @JavascriptInterface
    public int scheduleAlarm(String jsonObject) {
        try {
            JSONArray one = new JSONArray();
            one.put(new JSONObject(jsonObject));
            return scheduleAlarms(one.toString());
        } catch (Exception e) {
            return 0;
        }
    }

    /** 取消全部已登记的闹钟 */
    @JavascriptInterface
    public void cancelAll() {
        service.cancelAll();
    }

    /** 取消单个闹钟 */
    @JavascriptInterface
    public void cancel(String id) {
        if (id == null || id.isEmpty()) return;
        service.cancel(id);
    }
}
