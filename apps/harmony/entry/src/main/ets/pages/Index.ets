import { webview } from '@kit.ArkWeb';
import { BusinessError } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { textToSpeech } from '@kit.CoreSpeechKit';
import EntryAbility, { AbilityHolder, SafeAreaInsets } from '../entryability/EntryAbility';

const LOCAL_ORIGIN = 'https://appassets.local/';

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
  private jsBridge: NativeAlarmProxy | null = null;
  /** 页面侧回调原生（状态栏明暗 + 触感）的通道 */
  private appearanceBridge: NativeAppearanceProxy | null = null;
  /** 页面侧回调原生（语音播报）的通道 */
  private ttsBridge: NativeTtsProxy | null = null;
  /** 原生 Ability：安全区与闹钟都要用它 */
  private ability: EntryAbility | null = null;
  private bridgesRegistered: boolean = false;

  aboutToAppear(): void {
    const ability = AbilityHolder.get();
    this.ability = ability;
    this.jsBridge = new NativeAlarmProxy(ability);
    this.appearanceBridge = new NativeAppearanceProxy(ability);
    this.ttsBridge = new NativeTtsProxy();
  }

  build() {
    Column() {
      Web({ src: LOCAL_ORIGIN + 'web/index.html', controller: this.controller })
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .onInterceptRequest((event: OnInterceptRequestEvent) => this.loadLocalAsset(event))
        .onContextMenuShow(() => true)
        .onConsole((event: OnConsoleEvent) => {
          const msg = event.message.getMessage();
          const line = event.message.getLineNumber();
          const src = event.message.getSourceId();
          hilog.info(0x0000, 'Chanxiu', 'web console [%{public}s:%{public}d] %{public}s',
            src, line, msg);
          return false;
        })
        .onPageEnd(() => {
          hilog.info(0x0000, 'Chanxiu', 'page end');
          this.onPageLoaded();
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
   * 页面加载完成：注册原生桥并注入安全区。
   *
   * registerJavaScriptProxy 必须在 Web 组件关联之后调用，且注册后要 refresh
   * 才对当前页面生效；用标志位避免 refresh 触发 onPageEnd 造成死循环。
   */
  private onPageLoaded(): void {
    if (!this.bridgesRegistered) {
      this.bridgesRegistered = true;
      this.registerBridges();
      this.controller.refresh();
      return;
    }
    this.injectSafeAreaInsets();
    this.injectTouchGuards();
  }

  /**
   * 关掉 ArkWeb 的长按选中/系统文本菜单。
   *
   * 页面的「长按 3 秒停止」挂在 pointerdown 上，系统长按选中会打断它，
   * 还会弹出复制粘贴菜单。这里只禁掉文字选中，输入框仍然可选。
   */
  private injectTouchGuards(): void {
    const js = "(function(){if(document.getElementById('cx-touch-guard'))return;" +
      "var s=document.createElement('style');s.id='cx-touch-guard';" +
      "s.textContent='html,body{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}" +
      "input,textarea,[contenteditable]{-webkit-user-select:text;user-select:text}';" +
      "document.head.appendChild(s);})();";
    this.controller.runJavaScript(js).catch((e: BusinessError) => {
      hilog.error(0x0000, 'Chanxiu', 'touch guard inject failed: %{public}s', e.message);
    });
  }

  /**
   * 把 rawfile 里的 web 产物当成 https 站点供给 ArkWeb。
   *
   * 直接用 $rawfile 加载时，ES module 会因为 scheme/MIME 不可用而整段不执行，
   * 页面只剩静态壳子。这里用自定义域名拦截，按扩展名给出正确 MIME。
   */
  private loadLocalAsset(event: OnInterceptRequestEvent): WebResourceResponse | null {
    const url = event.request.getRequestUrl();
    if (!url.startsWith(LOCAL_ORIGIN)) {
      return null;
    }
    let path = url.substring(LOCAL_ORIGIN.length);
    const query = path.indexOf('?');
    if (query >= 0) {
      path = path.substring(0, query);
    }
    const hash = path.indexOf('#');
    if (hash >= 0) {
      path = path.substring(0, hash);
    }
    path = decodeURIComponent(path);
    if (path.length === 0 || path.indexOf('..') >= 0) {
      return null;
    }
    try {
      const content = getContext(this).resourceManager.getRawFileContentSync(path);
      const mime = mimeOf(path);
      const response = new WebResourceResponse();
      response.setResponseCode(200);
      response.setReasonMessage('OK');
      response.setResponseMimeType(mime);
      response.setResponseHeader([
        { headerKey: 'Content-Type', headerValue: mime },
        { headerKey: 'Cache-Control', headerValue: 'no-cache, no-store, must-revalidate' },
      ]);
      if (mime.startsWith('text/') || mime.endsWith('javascript') || mime.endsWith('json')) {
        response.setResponseEncoding('utf-8');
      }
      response.setResponseData(content.buffer as ArrayBuffer);
      response.setResponseIsReady(true);
      return response;
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'loadLocalAsset failed: %{public}s (%{public}s)',
        JSON.stringify(e), path);
      const missing = new WebResourceResponse();
      missing.setResponseCode(404);
      missing.setReasonMessage('Not Found');
      missing.setResponseMimeType('text/plain');
      missing.setResponseEncoding('utf-8');
      missing.setResponseData('not found');
      missing.setResponseIsReady(true);
      return missing;
    }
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
    this.ability.getSafeAreaInsets().then((insets: SafeAreaInsets) => {
      const js = "(function(){var e=document.documentElement;if(!e)return;" +
        "e.style.setProperty('--sa-top','" + insets.top + "px');" +
        "e.style.setProperty('--sa-bottom','" + insets.bottom + "px');" +
        "e.style.setProperty('--sa-left','" + insets.left + "px');" +
        "e.style.setProperty('--sa-right','" + insets.right + "px');" +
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
      this.controller.registerJavaScriptProxy(alarm, 'chanxiuAlarm',
        ['supported', 'scheduleAlarms', 'cancelAll', 'cancel']);
      hilog.info(0x0000, 'Chanxiu', 'alarm bridge registered');
    }
    const appearance = this.appearanceBridge;
    if (appearance !== null) {
      this.controller.registerJavaScriptProxy(appearance, 'chanxiuNative',
        ['setBarStyle', 'setBarColor', 'haptic']);
      hilog.info(0x0000, 'Chanxiu', 'appearance bridge registered');
    }
    const tts = this.ttsBridge;
    if (tts !== null) {
      this.controller.registerJavaScriptProxy(tts, 'chanxiuTts',
        ['speak', 'stop']);
      hilog.info(0x0000, 'Chanxiu', 'tts bridge registered');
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
  private ability: EntryAbility | null = null;
  private bridgesRegistered: boolean = false;

  constructor(ability: EntryAbility | null) {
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
    const ability = this.ability;
    if (ability === null) return 0;
    const list = toAlarmList(alarms);
    if (list.length === 0) return 0;
    try {
      return await ability.scheduleAlarms(list);
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'scheduleAlarms failed: %{public}s', JSON.stringify(e));
      return 0;
    }
  }

  /** 取消全部 */
  async cancelAll(): Promise<void> {
    const ability = this.ability;
    if (ability === null) return;
    try {
      await ability.cancelAll();
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'cancelAll failed: %{public}s', JSON.stringify(e));
    }
  }

  /** 取消单个 */
  async cancel(id: string): Promise<void> {
    const ability = this.ability;
    if (ability === null) return;
    try {
      await ability.cancel(id);
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'cancel failed: %{public}s', JSON.stringify(e));
    }
  }
}

/**
 * 原生语音播报：暴露 window.chanxiuTts
 *
 * 页面里的 speechSynthesis 在 ArkWeb 上不保证可用；
 * 用系统 TTS 引擎念出仪轨名字，熄屏/锁屏下的闹钟也能听见。
 */
class NativeTtsProxy {
  private engine: textToSpeech.TextToSpeechEngine | null = null;
  private creating: Promise<textToSpeech.TextToSpeechEngine> | null = null;

  private ensureEngine(): Promise<textToSpeech.TextToSpeechEngine> {
    const ready = this.engine;
    if (ready !== null) return Promise.resolve(ready);
    const pending = this.creating;
    if (pending !== null) return pending;
    // 优选本地离线推理；本机未装离线音色时退回在线引擎
    const p = this.createEngine(0).catch(() => this.createEngine(1))
      .then((engine) => {
        this.engine = engine;
        this.creating = null;
        const listener: textToSpeech.SpeakListener = {
          onStart: (requestId: string, response: textToSpeech.StartResponse) => {
            hilog.info(0x0000, 'Chanxiu', 'tts start %{public}s', requestId);
          },
          onComplete: (requestId: string, response: textToSpeech.CompleteResponse) => {
            hilog.info(0x0000, 'Chanxiu', 'tts complete %{public}s', requestId);
          },
          onStop: (requestId: string, response: textToSpeech.StopResponse) => {
            hilog.info(0x0000, 'Chanxiu', 'tts stop %{public}s', requestId);
          },
          onError: (requestId: string, errorCode: number, errorMessage: string) => {
            hilog.error(0x0000, 'Chanxiu', 'tts error %{public}s %{public}d %{public}s',
              requestId, errorCode, errorMessage);
          },
        };
        try {
          engine.setListener(listener);
        } catch (e) {
          hilog.error(0x0000, 'Chanxiu', 'tts setListener failed: %{public}s', JSON.stringify(e));
        }
        return engine;
      }).catch((e: BusinessError) => {
        this.creating = null;
        hilog.error(0x0000, 'Chanxiu', 'tts engine failed: %{public}s', e.message);
        throw new Error(e.message);
      });
    this.creating = p;
    return p;
  }

  private createEngine(online: number): Promise<textToSpeech.TextToSpeechEngine> {
    const extra: Record<string, Object> = {
      'style': 'interaction-broadcast',
      'locate': 'CN',
      'name': 'chanxiu',
    };
    // 13 = 中文·聆小珊，本机已装；0 之类的旧编号在本机无音色，会「播完没声」
    const params: textToSpeech.CreateEngineParams = {
      language: 'zh-CN',
      person: 13,
      online: online,
      extraParams: extra,
    };
    return textToSpeech.createEngine(params);
  }

  /** 播报一句；rate 为语速（0.6–1.4），chant 为仪轨唱诵节奏 */
  speak(text: string, rate: number, chant: boolean): void {
    if (text.length === 0) return;
    // 唱诵：低半度、慢一线，句读之间留白，像维那起腔
    const spoken = chant ? chantText(text) : text;
    const speed = rate > 0 ? (chant ? rate * 0.85 : rate) : 0.85;
    const pitch = chant ? 0.85 : 1;
    this.ensureEngine().then((engine) => {
      const extra: Record<string, Object> = {
        'speed': speed,
        'volume': 1,
        'pitch': pitch,
        'languageContext': 'zh-CN',
      };
      const params: textToSpeech.SpeakParams = {
        requestId: `${Date.now()}`,
        extraParams: extra,
      };
      try {
        hilog.info(0x0000, 'Chanxiu', 'tts speak: %{public}s', spoken);
        engine.speak(spoken, params);
      } catch (e) {
        hilog.error(0x0000, 'Chanxiu', 'tts speak failed: %{public}s', JSON.stringify(e));
      }
    }).catch(() => {
      /* 引擎不可用：静默 */
    });
  }

  /** 停掉当前播报 */
  stop(): void {
    const engine = this.engine;
    if (engine === null) return;
    try {
      engine.stop();
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'tts stop failed: %{public}s', JSON.stringify(e));
    }
  }
}

/** 唱诵节奏：句读处拉开留白，语尾稍拖 */
function chantText(text: string): string {
  return '　' + text
    .replace(/，/g, '，，')
    .replace(/、/g, '、')
    .replace(/。/g, '。　')
    .replace(/！/g, '！　')
    .replace(/？/g, '？　');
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
  private ability: EntryAbility | null = null;
  private bridgesRegistered: boolean = false;

  constructor(ability: EntryAbility | null) {
    this.ability = ability;
  }

  /** 浅色背景 → 系统条用深色图标 */
  setBarStyle(dark: boolean): void {
    const ability = this.ability;
    if (ability === null) return;
    try {
      ability.setBarStyle(dark);
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'setBarStyle failed: %{public}s', JSON.stringify(e));
    }
  }

  /** 状态栏/导航栏底色（#RRGGBB），随主题换 */
  setBarColor(hex: string): void {
    const ability = this.ability;
    if (ability === null) return;
    try {
      ability.setBarColor(hex);
    } catch (e) {
      hilog.error(0x0000, 'Chanxiu', 'setBarColor failed: %{public}s', JSON.stringify(e));
    }
  }

  /** 触感反馈 */
  haptic(kind: string): void {
    const ability = this.ability;
    if (ability === null) return;
    try {
      ability.haptic(kind);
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

/** 按扩展名给出 web 资源的 MIME 类型 */
function mimeOf(path: string): string {
  const dot = path.lastIndexOf('.');
  const ext = dot >= 0 ? path.substring(dot + 1).toLowerCase() : '';
  switch (ext) {
    case 'html':
      return 'text/html';
    case 'js':
    case 'mjs':
      return 'text/javascript';
    case 'css':
      return 'text/css';
    case 'json':
    case 'webmanifest':
      return 'application/json';
    case 'svg':
      return 'image/svg+xml';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'ico':
      return 'image/x-icon';
    case 'woff':
      return 'font/woff';
    case 'woff2':
      return 'font/woff2';
    case 'ttf':
      return 'font/ttf';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'm4a':
      return 'audio/mp4';
    case 'txt':
      return 'text/plain';
    default:
      return 'application/octet-stream';
  }
}
