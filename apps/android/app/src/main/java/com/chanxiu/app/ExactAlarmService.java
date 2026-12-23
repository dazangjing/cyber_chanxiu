package com.chanxiu.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;

/**
 * 精确闹钟服务（ADR-005 的平台职责）
 *
 * 页面内的 setInterval 会被系统节流：熄屏后闹钟延迟、进程回收后不响。
 * 交给 AlarmManager.setExactAndAllowWhileIdle，误差 &lt;1s。
 *
 * 三级闹钟（预备 / 开始 / 结束）各自登记：
 *   - 预备：静默（soft）——只亮屏，不响铃
 *   - 开始：法器音
 *   - 结束：归位音
 *
 * 权限：SCHEDULE_EXACT_ALARM（Android 12+ 需用户在系统设置里授予；
 * 未授予时退化为 setWindow/setAndAllowWhileIdle，不会崩）。
 */
public class ExactAlarmService {

    /** 通知渠道 id */
    private static final String CHANNEL_ID = "chanxiu_alarm";
    /** 通知 id 基址（每条闹钟一个） */
    private static final int NOTIF_BASE = 1000;
    /** 广播 action */
    private static final String ACTION_ALARM = "com.chanxiu.app.ALARM";

    private final Context ctx;

    public ExactAlarmService(Context ctx) {
        this.ctx = ctx;
        createChannel();
    }

    /** 供桥接层查询系统服务 */
    public Context getContext() {
        return ctx;
    }

    /** 建通知渠道（Android 8+ 必须） */
    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID, "禅修闹钟", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("香前预备、单元开始与结束的时刻提醒");
        ch.enableVibration(true);
        nm.createNotificationChannel(ch);
    }

    /**
     * 登记一个闹钟。
     *
     * @param id      闹钟 id（同一 id 覆盖旧闹钟）
     * @param at      触发时刻（毫秒，墙钟时间）
     * @param title   通知标题
     * @param body    通知正文
     * @param sound   是否带法器音（预备闹钟为 false）
     */
    public void schedule(String id, long at, String title, String body, boolean sound) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am == null) return;

        Intent intent = new Intent(ctx, AlarmReceiver.class);
        intent.setAction(ACTION_ALARM + ':' + id);
        intent.putExtra("id", id);
        intent.putExtra("title", title);
        intent.putExtra("body", body);
        intent.putExtra("sound", sound);

        int flags = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        } else {
            flags = PendingIntent.FLAG_UPDATE_CURRENT;
        }
        // 唯一 requestCode：不同闹钟各自独立
        PendingIntent pi = PendingIntent.getBroadcast(ctx, hash(id), intent, flags);

        // 先取消同 id 的旧闹钟，避免叠加
        am.cancel(pi);

        try {
            if (canScheduleExact(am)) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            } else {
                // 没有精确闹钟权限：退化为允许但可延迟，不崩
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
        } catch (SecurityException e) {
            // Android 12+ 未授予 SCHEDULE_EXACT_ALARM 时会抛
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    /** 是否能精确闹钟（Android 12+ 需用户授权） */
    private boolean canScheduleExact(AlarmManager am) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        return am.canScheduleExactAlarms();
    }

    /** 取消一个闹钟 */
    public void cancel(String id) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent pi = pendingIntent(id);
        am.cancel(pi);
    }

    /** 取消全部（重建日程时用） */
    public void cancelAll() {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am == null) return;
        // 无法枚举 PendingIntent；用记录过的 id 逐个取消
        for (String id : lastIds) cancel(id);
        lastIds.clear();
    }

    /** 登记过的 id（用于 cancelAll） */
    private final java.util.Set<String> lastIds = new java.util.HashSet<>();

    private PendingIntent pendingIntent(String id) {
        Intent intent = new Intent(ctx, AlarmReceiver.class);
        intent.setAction(ACTION_ALARM + ':' + id);
        int flags = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        } else {
            flags = PendingIntent.FLAG_UPDATE_CURRENT;
        }
        return PendingIntent.getBroadcast(ctx, hash(id), intent, flags);
    }

    /** 记下已登记的 id */
    public void track(String id) {
        lastIds.add(id);
    }

    /** 字符串 → 稳定的 int（用于 requestCode） */
    private static int hash(String s) {
        int h = 0;
        for (int i = 0; i < s.length(); i++) {
            h = (h * 31 + s.charAt(i)) & 0x7fffffff;
        }
        return h;
    }

    /** 通知 id（稳定） */
    public static int notificationId(String id) {
        return NOTIF_BASE + (hash(id) % 100000);
    }
}
