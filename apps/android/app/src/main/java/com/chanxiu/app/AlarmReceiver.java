package com.chanxiu.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/**
 * 闹钟广播接收器
 *
 * 收到系统闹钟广播 → 发一条通知（点按进 App）。
 *
 * 通知不自动消失（禅修中可能正在忙），
 * 用户点按即进入 App，页面里再播法器音与旁白。
 */
public class AlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (intent == null) return;
        String id = intent.getStringExtra("id");
        if (id == null) {
            // action 形如 com.chanxiu.app.ALARM:<id>
            String act = intent.getAction();
            if (act == null) return;
            int i = act.lastIndexOf(':');
            id = i >= 0 ? act.substring(i + 1) : null;
        }
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        boolean sound = intent.getBooleanExtra("sound", true);
        if (id == null) return;

        // 点按通知 → 打开 MainActivity
        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NEW_TASK);
        open.putExtra("alarm", id);
        int flags = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        } else {
            flags = PendingIntent.FLAG_UPDATE_CURRENT;
        }
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, flags);

        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            b = new Notification.Builder(ctx, "chanxiu_alarm");
        } else {
            b = new Notification.Builder(ctx);
            b.setPriority(Notification.PRIORITY_HIGH);
        }
        b.setContentTitle(title != null ? title : "禅修")
                .setContentText(body != null ? body : "")
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setOngoing(false);
        if (!sound) {
            // 预备闹钟：静默（不响铃），但仍亮屏
            b.setDefaults(0);
        }

        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null) {
            nm.notify(ExactAlarmService.notificationId(id), b.build());
        }
    }
}
