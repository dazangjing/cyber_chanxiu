import { AbilityConstant, UIAbility, Want, ConfigurationConstant } from '@kit.AbilityKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { window, display } from '@kit.ArkUI';
import { webview } from '@kit.ArkWeb';
import { reminderAgentManager } from '@kit.BackgroundTasksKit';
import { notificationManager } from '@kit.NotificationKit';
import { vibrator } from '@kit.SensorServiceKit';

const TAG = 'Chanxiu';
const DOMAIN = 'appassets.androidx.app';

/**
 * 禅修 · 鸿蒙OS 壳
 *
 * 对应 ADR-005：壳只做三件事——精确闹钟、锁屏亮屏、权限。
 * 业务逻辑全在页面（同一份 apps/web/dist 构建产物）。
 *
 * 精确闹钟：鸿蒙用「后台提醒代理」(reminderAgentManager)，
 * 它是系统级的，息屏、App 被切走都能按时提醒。
 */
export interface SafeAreaInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export class AbilityHolder {
  private static instance: EntryAbility | null = null;

  static set(ability: EntryAbility): void {
    AbilityHolder.instance = ability;
  }

  static get(): EntryAbility | null {
    return AbilityHolder.instance;
  }
}

export default class EntryAbility extends UIAbility {
  private webviewController: webview.WebviewController = new webview.WebviewController();

  /** 状态栏是否用深色图标（浅色背景） */
  private barIsDark: boolean = false;
  /** 状态栏/导航栏底色（随主题换） */
  private barColor: string = '#012B36';

  onCreate(want: Want, launchParam: AbilityConstant.LaunchParam): void {
    AbilityHolder.set(this);
    hilog.info(0x0000, TAG, 'onCreate');
  }

  onWindowStageCreate(windowStage: window.WindowStage): void {
    windowStage.loadContent('pages/Index', (err) => {
      if (err.code) {
        hilog.error(0x0000, TAG, 'loadContent failed: %{public}s', JSON.stringify(err));
        return;
      }
      // 系统条先套上主题底色，避免启动瞬间出现白底/白图标
      this.applyBarAppearance();
      // 申请通知权限（精确提醒的前提）
      this.requestNotificationPermission();
    });
  }

  onDestroy(): void {
    hilog.info(0x0000, TAG, 'onDestroy');
  }

  onForeground(): void {
    hilog.info(0x0000, TAG, 'onForeground');
  }

  onBackground(): void {
    hilog.info(0x0000, TAG, 'onBackground');
  }

  /**
   * 申请通知权限。
   *
   * 用户拒绝也不阻断：页面内定时器仍在跑，只是息屏后可能延迟。
   */
  private async requestNotificationPermission(): Promise<void> {
    try {
      await notificationManager.requestEnableNotification(this.context);
    } catch (e) {
      hilog.error(0x0000, TAG, 'request notification permission failed: %{public}s', JSON.stringify(e));
    }
  }

  /**
   * 登记一组精确闹钟。
   *
   * @param alarms 每项 { id, at, title, body, sound }
   * @returns 登记条数
   */
  async scheduleAlarms(alarms: Array<Record<string, Object>>): Promise<number> {
    let n = 0;
    for (const item of alarms) {
      const id = item['id'] as string;
      const at = item['at'] as number;
      const title = (item['title'] as string) ?? '禅修';
      const body = (item['body'] as string) ?? '';
      const sound = (item['sound'] as boolean) ?? true;

      const reminderRequest: reminderAgentManager.ReminderRequestCalendar = {
        reminderType: reminderAgentManager.ReminderType.REMINDER_TYPE_CALENDAR,
        dateTime: {
          year: new Date(at).getFullYear(),
          month: new Date(at).getMonth() + 1,
          day: new Date(at).getDate(),
          hour: new Date(at).getHours(),
          minute: new Date(at).getMinutes(),
          second: new Date(at).getSeconds(),
        },
        title: title,
        content: body,
        notificationId: 1000,
        slotType: notificationManager.SlotType.SOCIAL_COMMUNICATION,
        wantAgent: {
          pkgName: 'com.chanxiu.app',
          abilityName: 'EntryAbility',
        },
        maxScreenWantAgent: {
          pkgName: 'com.chanxiu.app',
          abilityName: 'EntryAbility',
        },
        actionButton: sound
          ? [{
            title: '知道了',
            type: reminderAgentManager.ActionButtonType.ACTION_BUTTON_TYPE_CLOSE,
          }]
          : [],
        snoozeTimes: 0,
      };

      try {
        await reminderAgentManager.publishReminder(reminderRequest);
        n++;
      } catch (e) {
        hilog.error(0x0000, TAG, 'publishReminder failed: %{public}s', JSON.stringify(e));
      }
    }
    return n;
  }

  /**
   * 取消全部已登记的闹钟。
   */
  async cancelAll(): Promise<void> {
    try {
      const reminders = await reminderAgentManager.getAllValidReminders();
      for (const r of reminders) {
        await reminderAgentManager.cancelReminder(r.reminderId);
      }
    } catch (e) {
      hilog.error(0x0000, TAG, 'cancelReminder failed: %{public}s', JSON.stringify(e));
    }
  }

  /**
   * 取消单个闹钟。
   */
  async cancel(id: string): Promise<void> {
    try {
      const reminders = await reminderAgentManager.getAllValidReminders();
      for (const r of reminders) {
        await reminderAgentManager.cancelReminder(r.reminderId);
      }
    } catch (e) {
      hilog.error(0x0000, TAG, 'cancelReminder failed: %{public}s', JSON.stringify(e));
    }
  }

  /**
   * 系统避让区（状态栏 + 导航条 + 挖孔）
   *
   * ArkWeb 里 env(safe-area-inset-*) 的支持随版本而异，
   * 这里用系统 API 拿真实值，页面按 CSS 变量接收。
   */
  async getSafeAreaInsets(): Promise<SafeAreaInsets> {
    try {
      const win = await window.getLastWindow(this.context);
      const area = await win.getWindowAvoidArea(window.AvoidAreaType.TYPE_SYSTEM);
      // 避让区是物理像素，页面用的是 CSS 像素（vp），要按屏幕密度换算，
      // 否则注入的安全区会被放大三四倍，把整个页面顶下去。
      const density = display.getDefaultDisplaySync().densityPixels;
      const scale = density > 0 ? density : 1;
      return {
        top: area.topRect.height / scale,
        bottom: area.bottomRect.height / scale,
        left: area.leftRect.width / scale,
        right: area.rightRect.width / scale,
      };
    } catch (e) {
      hilog.error(0x0000, TAG, 'getSafeAreaInsets failed: %{public}s', JSON.stringify(e));
      return { top: 0, bottom: 0, left: 0, right: 0 };
    }
  }

  /**
   * 状态栏明暗（ADR-005 补充：设备呈现层）
   *
   * 页面换了主题后由页面调用。浅色主题用深色图标，
   * 否则深色图标压在浅色状态栏上，看不见。
   */
  setBarStyle(dark: boolean): void {
    if (dark === this.barIsDark) {
      return;
    }
    this.barIsDark = dark;
    this.applyBarAppearance();
  }

  /**
   * 状态栏/导航栏的底色（#RRGGBB）
   *
   * 六套主题各有各的底，壳不能一律用墨黑或一律用晨光——
   * 换到第三套主题时，页面是黄的、系统条是墨黑的，看着像两套东西。
   */
  setBarColor(hex: string): void {
    if (!hex) {
      return;
    }
    this.barColor = hex;
    this.applyBarAppearance();
  }

  /** 把当前的主题底色与图标明暗套到系统条上 */
  private applyBarAppearance(): void {
    const dark = this.barIsDark;
    const bg = this.barColor || '#012B36';
    const fg = dark ? '#17150F' : '#F2EDE3';
    try {
      window.getLastWindow(this.context).then((win: window.Window) => {
        // 全屏铺满，避让区交给页面用 --sa-* 处理，避免底部留出白色系统条
        win.setWindowLayoutFullScreen(true).catch((e: BusinessError) => {
          hilog.error(0x0000, TAG, 'setWindowLayoutFullScreen failed: %{public}s', e.message);
        });
        win.setWindowSystemBarProperties({
          statusBarColor: bg,
          statusBarContentColor: fg,
          isStatusBarLightIcon: !dark,
          navigationBarColor: bg,
          navigationBarContentColor: fg,
          isNavigationBarLightIcon: !dark,
        });
      }).catch((e: BusinessError) => {
        hilog.error(0x0000, TAG, 'applyBarAppearance failed: %{public}s', e.message);
      });
    } catch (e) {
      hilog.error(0x0000, TAG, 'applyBarAppearance failed: %{public}s', JSON.stringify(e));
    }
  }

  /**
   * 触感反馈（ADR-005 补充：设备呈现层）
   *
   * ArkWeb 里没有 navigator.vibrate，得由原生给。
   * 强度分级与其它端对齐：轻、中、重、成功/警告各一组。
   */
  haptic(kind: string): void {
    try {
      const intensity = kind === 'heavy' ? 100
        : kind === 'medium' ? 70
          : kind === 'light' ? 40 : 60;
      const count = (kind === 'heavy' || kind === 'success' || kind === 'warning') ? 2 : 1;
      vibrator.startVibration({
        type: 'preset',
        effectId: 'haptic.clock.timer',
        count: count,
        intensity: intensity,
      }, {
        id: 0,
        usage: 'alarm',
      }).catch((e: BusinessError) => {
        hilog.error(0x0000, TAG, 'haptic failed: %{public}s', e.message);
      });
    } catch (e) {
      hilog.error(0x0000, TAG, 'haptic failed: %{public}s', JSON.stringify(e));
    }
  }
}
