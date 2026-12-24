import { webview } from '@kit.ArkWeb';
import { common } from '@kit.AbilityKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { window } from '@kit.ArkUI';

/**
 * 禅修主页面：全屏 ArkWeb 装载 apps/web/dist 构建产物
 *
 * 与 Web/Android/iOS 同一份产物，行为一致。
 * 资源经 WebviewAssetManager 从 rawfile 读取。
 */
@Entry
@Component
struct Index {
  controller: webview.WebviewController = new webview.WebviewController();
  /** 页面侧回调原生（精确闹钟）的通道 */
  private jsBridge: JavaScriptProxy | null = null;
  /** 页面侧回调原生（状态栏明暗 + 触感）的通道 */
  private appearanceBridge: JavaScriptProxy | null = null;
  /** 原生 Ability：安全区与闹钟都要用它 */
  private ability: ESObject = null;

  aboutToAppear(): void {
    // 拿到 Ability：闹钟与状态栏都要用它
    const ctx = getContext(this) as common.UIAbilityContext;
    const ability = ctx.ability as ESObject;
    this.ability = ability;
    this.jsBridge = new NativeAlarmProxy(ability);
    this.appearanceBridge = new NativeAppearanceProxy(ability);
  }

  build() {
    Column() {
      Web({ src: $rawfile('web/index.html'), controller: this.controller })
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .onPageEnd(() => {
          hilog.info(0x0000, 'Chanxiu', 'page end');
          this.registerBridges();
        })
        .width('100%')
        .height('100%')
        .backgroundColor('#012B36')
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#012B36')
  }

  /**
   * 把系统安全区告诉页面。
   *
   * ArkWeb 里 env(safe-area-inset-*) 的支持情况随版本而异，取不到时
   * 挖孔/导航条会顶到内容。页面把安全区统一收敛到 --sa-* 四个 CSS 变量上，
   * 原生用系统 API 拿到真实避让区后用 inline style 覆盖。
   */
  private injectSafeAreaInsets(): void {
    if (!this.controller || this.ability === null) {
      return;
    }
    this.ability.getSafeAreaInsets().then((insets: Record<string, number>) => {
      const js = "(function(){var e=document.documentElement;if(!e)return;" +
        "e.style.setProperty('--sa-top','" + insets['top'] + "px');" +
        "e.style.setProperty('--sa-bottom','" + insets['bottom'] + "px');" +
        "e.style.setProperty('--sa-left','" + insets['left'] + "px');" +
        "e.style.setProperty('--sa-right','" + insets['right'] + "px');" +
        "})();";
      this.controller.runJavaScript(js).catch((e: BusinessError) => {
        hilog.info(0x0000, 'Chanxiu', 'safe area inject skipped: %{public}s', e.message);
      });
    }).catch((e: BusinessError) => {
      hilog.error(0x0000, 'Chanxiu', 'getSafeAreaInsets failed: %{public}s', e.message);
    });
  }

  /**
   * 把原生能力挂到页面上。
   *
   * 必须在页面加载完之后注册，否则页面里 window.chanxiuAlarm 还不存在。
   * （此前这里什么都没做——闹钟桥在鸿蒙上从未接上，息屏闹钟不响。）
   */
  private registerBridges(): void {
    const alarm = this.jsBridge;
    if (alarm !== null) {
      this.controller.registerJavaScriptProxy(alarm, 'chanxiuAlarm');
      hilog.info(0x0000, 'Chanxiu', 'alarm bridge registered');
    }
    const appearance = this.appearanceBridge;
    if (appearance !== null) {
      this.controller.registerJavaScriptProxy(appearance, 'chanxiuNative');
      hilog.info(0x0000, 'Chanxiu', 'appearance bridge registered');
    }
    this.injectSafeAreaInsets();
  }
}

/**
 * 原生能力代理：注入到页面，暴露 window.chanxiuAlarm
 *
 * 只给三件事（ADR-005）：登记、取消、询问。
 */
class NativeAlarmProxy {
  private ability: ESObject = null;

  constructor(ability: ESObject) {
    this.ability = ability;
  }

  /** 是否具备精确闹钟能力 */
  supported(): boolean {
    return true;
  }

  /**
   * 登记一组闹钟。
   *
   * 页面侧的桥在 Android 形态下会传 JSON 字符串，鸿蒙形态下会传数组——
   * 两种都收下，不然有一端登记不上。
   */
  async scheduleAlarms(alarms: Object): Promise<number> {
    if (!this.ability) return 0;
    const list = toAlarmList(alarms);
    if (list.length === 0) return 0;
    try {
      return await this.ability.scheduleAlarms(list);
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'scheduleAlarms failed: %{public}s', JSON.stringify(e));
      return 0;
    }
  }

  /** 取消全部 */
  async cancelAll(): Promise<void> {
    if (!this.ability) return;
    try {
      await this.ability.cancelAll();
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'cancelAll failed: %{public}s', JSON.stringify(e));
    }
  }

  /** 取消单个 */
  async cancel(id: string): Promise<void> {
    if (!this.ability) return;
    try {
      await this.ability.cancel(id);
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'cancel failed: %{public}s', JSON.stringify(e));
    }
  }
}

/**
 * 原生外观代理：注入到页面，暴露 window.chanxiuNative
 *
 * 两件设备呈现层的事（ADR-005 补充）：
 *   1. 状态栏明暗——页面换了主题，系统条要跟着换，
 *      否则浅色页面上压着浅色图标，看不见。
 *   2. 触感反馈——ArkWeb 里没有 navigator.vibrate，得由原生给。
 */
class NativeAppearanceProxy {
  private ability: ESObject = null;

  constructor(ability: ESObject) {
    this.ability = ability;
  }

  /** 浅色背景 → 系统条用深色图标 */
  setBarStyle(dark: boolean): void {
    if (!this.ability) return;
    try {
      this.ability.setBarStyle(dark);
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'setBarStyle failed: %{public}s', JSON.stringify(e));
    }
  }

  /** 状态栏/导航栏底色（#RRGGBB），随主题换 */
  setBarColor(hex: string): void {
    if (!this.ability) return;
    try {
      this.ability.setBarColor(hex);
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'setBarColor failed: %{public}s', JSON.stringify(e));
    }
  }

  /** 触感反馈 */
  haptic(kind: string): void {
    if (!this.ability) return;
    try {
      this.ability.haptic(kind);
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'haptic failed: %{public}s', JSON.stringify(e));
    }
  }
}

/** 把页面传来的闹钟参数统一成数组 */
function toAlarmList(alarms: Object): Array<Record<string, Object>> {
  if (alarms === null || alarms === undefined) {
    return [];
  }
  try {
    if (typeof alarms === 'string') {
      const parsed = JSON.parse(alarms as string) as Array<Record<string, Object>>;
      return Array.isArray(parsed) ? parsed : [];
    }
    if (Array.isArray(alarms)) {
      return alarms as Array<Record<string, Object>>;
    }
  } catch (e) {
    hilog.error(0x0000, 'Chanxiu', 'parse alarms failed: %{public}s', JSON.stringify(e));
  }
  return [];
}
