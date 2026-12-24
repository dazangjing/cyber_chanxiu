# 禅修 App

> 把《禅七仪规》拆成原子法仪单元，装配成可执行的作息闹钟，并让执行者始终有话可说。

设计文档：[`chanxiu-app-design.md`](chanxiu-app-design.md)

---

## 快速开始

```bash
# 全量检查（测试 + 构建 + 冒烟 + 契约）
node scripts/check.mjs

# 本地预览
node scripts/serve.mjs     # http://127.0.0.1:4173

# 构建各端构件（Web + 桌面）
bash scripts/build.sh

# 重新装配内置人物 Skill 库（改了人物库才需要；产物已入库）
node scripts/build-skills.mjs

# 核对点评引文是否逐字（回查人物库行号）
node scripts/review-audit.mjs --check

# 清理构建产物
bash scripts/clean.sh
```

分端构建与清理的完整说明见[手动构建与清理](#手动构建与清理)。

**构建链踩过的坑（已在 `scripts/build.sh` 里修好）**

| 坑 | 现象 | 现在的做法 |
|---|---|---|
| Gradle 版本取错 | glob 先命中旧版，报 `Unsupported class file major version` | 多个候选时按版本取最新 |
| JDK 太新 | 跑在 JDK 27 上，Gradle 编译 build script 失败 | 自动选 JDK 21/17/24 |
| 沙箱禁写 `~/.gradle` | `Failed to load native library`（native 库要解压到只读目录） | `GRADLE_USER_HOME` 落到可写处，依赖缓存软链过去 |
| `~/.android` 不可写 | `Unable to create debug keystore` | 在工具缓存里生成 keystore，用 `-Pchanxiu.debugKeystore` 传入 |
| 离线缓存缺版本 | `--offline` 找不到 AGP 9.5.3 | 先离线，失败自动联网补一次 |
| bash 3.2 空数组 | `set -u` 下展开空数组报 unbound variable | 非空才追加参数 |
| Xcode 未被选中 | `xcodebuild` 指向 Command Line Tools | 脚本直接用 `/Applications/Xcode.app` |

**iOS 工程的两个真实缺陷（此前从未编译过，README 记为「本机无 Xcode」）**

1. `project.pbxproj` 的 `objectVersion` 是 `<integer>`，Xcode 15+ 要求 `<string>` —— 工程打不开
2. `AlarmBridge.swift` 在磁盘上但没加入 target 的编译源 —— 编译报 `cannot find 'AlarmBridge' in scope`
3. 附带修了闹钟桥的协议错配：Web 侧 `postMessage` 没带 `seq`，iOS 侧却用了 iOS 14 的 `replyHandler`
   （页面等的是 `window.__chanxiuAlarmReply(seq, value)`）—— 现在两边对齐

**无需安装任何依赖。** 工程零运行时依赖、零构建依赖。

---

## 技术选型

| 项 | 选择 | 理由 |
|---|---|---|
| 语言 | TypeScript（原生类型剥离） | Node 22.6+ 的 `--experimental-strip-types`，零编译步骤 |
| 模块 | ESM | 标准 |
| 测试 | `node:test` + `node:assert` | Node 内置 |
| 依赖 | **零** | 离线可构建、无供应链风险、可审计 |
| 构建 | `node:module.stripTypeScriptTypes` | 官方 API，无需 tsc |
| 音频 | 自研合成内核 | 零采样文件、可参数化、跨端一致 |
| 存储 | 抽象接口 + localStorage | 核心不绑平台 |

---

## 目录

```
chanxiu/
├── packages/
│   ├── core/                    领域内核（零依赖，纯逻辑）
│   │   ├── src/
│   │   │   ├── types.ts         全部类型定义（含平台能力契约）
│   │   │   ├── units/           120 个仪轨单元（6 类）
│   │   │   │   ├── factory.ts   单元工厂
│   │   │   │   ├── clock.ts     时钟类 18
│   │   │   │   ├── board.ts     香板类 22
│   │   │   │   ├── rise.ts      起止类 26
│   │   │   │   ├── ritual.ts    仪轨类 24
│   │   │   │   ├── collective.ts 集体类 16
│   │   │   │   └── life.ts      生活类 14
│   │   │   ├── profiles/        堂规（山门 / 家庭）
│   │   │   ├── scheduler.ts     编排引擎
│   │   │   ├── narrator.ts      旁白生成
│   │   │   ├── session.ts       会话状态机
│   │   │   ├── assessment.ts    静默评估（依经典标准）
│   │   │   ├── history.ts       历史存储与趋势
│   │   │   ├── notes.ts         禅修手记（自述 + 录音元数据）
│   │   │   ├── review.ts        心得点评（阿藏路由 + 三段式点评）
│   │   │   ├── review-llm.ts    点评的送出与收回（prompt / 解析 / 委托书）
│   │   │   ├── data/            人物点评语料快照（逐字索引，不转载正文）
│   │   │   ├── silence.ts       静音策略
│   │   │   └── audio/           音效参数表 + WebAudio 引擎
│   │   └── test/                核心测试
│   ├── platform/                平台能力实现（各端一份，降级逻辑在 core）
│   │   ├── shared/index.ts      能力契约与空实现
│   │   ├── web/index.ts         Web 端：录音 + 转写 + IndexedDB
│   │   └── README.md            Android / iOS / 桌面端实现说明
│   └── ui/                      界面状态派生（纯函数）
│       ├── src/screens.ts       界面派生
│       ├── src/analysis.ts      分析汇总（计数与均值）
│       ├── src/history.ts       历史与趋势派生
│       ├── src/notes.ts         手记面板派生
│       ├── src/review.ts        点评面板与功夫账派生
│       └── test/                界面测试
├── apps/
│   ├── web/                     PWA（主战场）
│   │   ├── index.html
│   │   ├── styles.css           深色主题
│   │   ├── manifest.webmanifest
│   │   ├── icon.svg
│   │   └── src/                 main.ts（编排）/ notes-domain.ts（手记+录音）
│   │                            session-driver.ts（会话）
│   │                            detail-view.ts（详情）/ store.ts / sw.ts
│   │                            review-domain.ts（心得点评 + 功夫账）
│   │                            settings-view.ts（设置页）/ settings-domain.ts
│   │                            skill-loader.ts（内置人物 Skill 库，按需加载）
│   │   └── skills/               内置人物 Skill 库（figures.json，由脚本装配）
│   ├── android/                 Android 壳（Gradle 工程，WebView + WebViewAssetLoader）
│   ├── ios/                     iOS 壳（Xcode 工程源，WKWebView）
│   └── desktop/                 桌面壳（Electron，app:// scheme 加载同一份产物）
├── version                     版本号（唯一真源，构建脚本都读它）
├── docs/
│   ├── ARCHITECTURE.md          架构设计指南（依赖规则 / 错误处理 / 测试分层）
│   ├── design/ui-redesign.md    界面重构设计说明（晨光/夜修双主题、香色系统、RSI 记录）
│   ├── adr/                     架构决策记录（8 篇）
│   ├── units-audit.md           120 单元 × 原书逐字核对工作表
│   ├── units-audit.json         核对结果（机器可读）
│   └── review-figures-audit.md  人物点评引文 × 原书逐字核对
├── scripts/
│   ├── build.sh                 手动构建（分端产出构件）
│   ├── clean.sh                 手动清理（删产物，不碰源码）
│   ├── build.mjs                构建（剥离类型 + 路径重写）
│   ├── build-skills.mjs         把人物 Skill 库装配进产物（skills/figures.json）
│   ├── review-audit.mjs         点评引文逐字核对（回查原书行号）
│   ├── fake-llm.mjs             假模型服务（本地演示深评链路用）
│   ├── check.mjs                全量检查
│   ├── smoke.mjs                浏览器冒烟测试
│   ├── contract.mjs             契约校验
│   ├── units-audit.mjs          单元 × 原书逐字核对
│   ├── release.mjs              release 发行包（zip + sha256，纯 Node）
│   ├── sync-version.mjs         把 version 文件的版本同步到 package.json 等处
│   ├── shots.mjs                界面截图（无头 Chrome）
│   └── serve.mjs                本地服务器
├── chanxiu-app-design.md        完整设计方案
└── chantangyigui.md             《禅七仪规》Markdown 版（素材来源）
```

---

## 分层原则

```
apps/*  ──依赖──>  packages/platform  ──依赖──>  packages/core
              ──依赖──>  packages/ui  ──依赖──>  packages/core
```

- **`packages/core`** 不碰任何 DOM / 平台 API，只做纯逻辑：编排、旁白、状态机、评估、历史、手记、音效参数
- **`packages/platform`** 各端实现同一份能力契约（录音 / 转写 / 二进制存储），降级逻辑统一在 core
- **`packages/ui`** 只做「从状态派生出界面数据」的纯函数，可在 Node 中测试
- **`apps/web`** 是唯一持有 DOM 的地方
- 平台壳只负责：精确闹钟、原生通知、音频会话

**契约校验第 38 项**断言 core 不含任何平台 API —— 这条线不能破。
另有 4 项断言架构不变式（依赖单向、无上帝文件、状态单一持有），
让写在 `docs/ARCHITECTURE.md` 里的约定不会随时间腐化。
**契约校验第 13 项**断言每个单元的口令要么在原书引号语句中逐字可查、要么显式登记为模板句（核对口径见 `scripts/units-audit.mjs` 与 `docs/units-audit.md`）。

---

## 核心设计

### 1. 原子法仪单元（GRU）

一次最小的、有明确角色、有明确起止信号、有明确法器音的协作动作。

```ts
{
  id: 'RSE.CALL_START',
  name: '维那喊起',
  roles: [
    { role: '维那', action: '喊起', utterance: '某某支香，打起精神来。' },
    { role: '众', action: '香板头点地' },
  ],
  signals: { start: { audio: 'board_soft' }, end: { audio: 'board_soft' } },
  duration: { nominal: 15, min: 9, max: 23 },
  variants: { lay: { ... } },
  compressible: false,
}
```

**120 个单元，六大类**：时钟 18 / 香板 22 / 起止 26 / 仪轨 24 / 集体 16 / 生活 14。

每个单元至少有两个变体：`monastic`（全）、`lay`（家庭简）、`silent`（默）。

### 2. 堂规 Profile = 组合能力

```ts
{
  overrides: [
    { target: 'LIF.SIT_ZAZEN', enabled: false },
    { target: 'RIT.WALK_CIRCLE', variant: 'lay' },
  ],
  roleMap: { 维那: '维那' },
  defaults: { compressionAllowed: 0.45 },
}
```

寺院改一处，所有用该 profile 的会话立刻生效。

### 3. 闹钟 = 状态机事件

不是「时间到了响一下」，而是「状态即将转移的预告」：

```
IDLE ──(T-3min 预备音)──> ARMED ──(法器音)──> ACTIVE ──(归位音)──> SETTLE ──> ARMED
```

每个单元三条闹钟：**预备 / 开始 / 结束**。

### 4. 声音的身份编码

用户**闭眼也知道该做什么**：

| 意图 | 音效 | 心理预期 |
|---|---|---|
| 该起 | 木鱼（干脆、向上） | 起身 |
| 该止 | 磬（悠长、渐隐） | 定住 |
| 该等 | 钟（低沉、绵长） | 还有多久 |
| 该注意 | 梆（硬、短促） | 收摄 |
| 该做 | 鱼板（金属、锐） | 转换 |

木鱼与板靠**中心频率**（180 vs 620 Hz）区分，不是靠音量。
磬带 3.5 秒尾巴——听到时已过一秒，能安心放下手机。

### 5. 恢复不补播

中断、恢复、跳过都只保留位置，**不产生「您错过了 N 个提醒」**。
这是刻意的产品决策，见 `ADR-003`。

### 6. 启动即静音

```ts
silentSessionConfig() // { category: 'playback', silent: true, mixWithOthers: false, duckOthers: false }
```

10 类通道被明令禁止，唯一允许的信息出口是 `chan_unit` 闹钟通道。
可审计、可测试，见 `packages/core/src/silence.ts`。

### 7. 依经典标准的静默评估

每次禅修结束自动生成一份评估，**静默写入历史页**，不推送、不弹窗、不与他���比较。

六个维度全部取自可观测数据，各有经典出处：

| 维度 | 经典依据 | 观测来源 |
|---|---|---|
| 不落昏沉 | 《童蒙止观》「不落昏沉，不落掉举」 | 警策数、下位数 |
| 不掉举 | 《摩诃止观》「太松则掉举难伏」 | 坐中被打断次数、动静配比 |
| 行住坐卧 | 《禅七仪规》「全在一双眼睛收得好」 | 静 / 行 时长配比 |
| 如法而行 | 《禅七仪规》「钟板参差者……罚」 | 各单元时长偏差 |
| 警策当机 | 《禅七仪规》「警策昏沉……令彼下位」 | 警策是否落在静坐之中 |
| 不断 | 《禅七仪规》「三交三接」 | 完成单元 / 计划单元 |

**不给百分比分数，只给等第**（上 / 中 / 下 / 未）——
百分比会诱导刷分，与禅修相悖。详见 [ADR-006](docs/adr/ADR-006.md)。

### 8. 历史与趋势

- 每次禅修写入一条历史（本地存储，上限 500 条）
- 少于 3 次不画趋势——样本不足时趋势无意义
- 趋势只看自己，无排行榜、无平均分、无「比上次好/差」

### 9. 禅修手记：自述 + 录音

历史页提供「记一笔」，记四类文字（感受 / 困惑 / 问题 / 体验）与自评（1~5），
可另加录音。

**三层降级，任何一层失效都不阻塞记录**：

```
① 文字输入        ← 始终可用，永远是兜底
② 录音存档        ← MediaRecorder / AVAudioRecorder
③ 语音转文字      ← SpeechRecognition / SFSpeechRecognizer / AndroidSpeechRecognizer
```

**自述与系统评估并列**，不合成总分：
「自己的话」是用户自述，「系统观测」是依《止观》标准从仪轨数据推得，
两节性质不同、独立呈现。自评分不进入趋势曲线。

详见 [ADR-007](docs/adr/ADR-007.md)。

### 10. 禅修心得点评：阿藏路由的离线复刻

记完心得，可请一位佛菩萨／禅宗祖师点评——**指出不足和有问题的地方、给出解决办法、指出优秀的地方**。

**选人照阿藏的判据**（「法门对口优先于提及量」）：
从手记四类文字与录音转写里识别主题（用户说口语「犯困」，语料用术语「昏沉」，中间过一张同义表），
困惑与问题两栏权重更高；仪轨观测到的现象（警策、坐中被打断、准点偏差）一并参与匹配。
一位主答，列一至两位备选，各给一句命中线索。

**三段并列，不合成总分**：

| 段 | 内容 | 口径 |
|---|---|---|
| 有问题的地方 | 人物材料的「指症」原话 + 本次观测到的事实 | 只陈述现象，不下评价词 |
| 怎么办 | 人物材料的「下手处」原话，每条附一个能做的动作 | 一条能带走 |
| 做得好的地方 | 自述里确实做过的事 + 人物的肯定 | 只认具体动作 |

材料没覆盖的，明说「未及」，不下断语；引语逐字索引、带出处，不转载正文
（核对结果见 [`docs/review-figures-audit.md`](docs/review-figures-audit.md)）。

**两段式**：
App 内置的离线初评之外，可一键生成「委托书」，把本次记录交给装有阿藏 Skill 的 AI 做深评
（人物亲自开口、追问、圆桌）。

**Skill 装进 App**：
`buddhist_figures_skill` 全量装配进 Web 产物（`skills/figures.json`，约 3.2MB）：
阿藏的路由规则 + 130 位人物各自的 `SKILL.md` 全文，按需加载、之后常驻内存。
装配由 `node scripts/build-skills.mjs` 生成，产物入库，源库不在也能构建。

**可配 endpoint**：
「设置」页可填 OpenAI 兼容服务（本地 Ollama / LM Studio、云端服务、自建网关皆可）：
填了之后，点「请他深评」会把这一次的手记 + 阿藏规则 + 选中人物的材料发给该服务，
由模型按人物自己的材料与口吻作答。**App 不预置任何地址**，
不填就不发；请求只在点了按钮之后才发出，地址与密钥只存在本机。

浏览器会拦跨源请求：本地服务一般默认放行，自建网关须配 CORS（设置页有提示）。
没装模型也能看链路走不走得通：`node scripts/fake-llm.mjs` 起一个假服务，
在设置页填 `http://127.0.0.1:4174/v1` 即可。

**引文逐字**：
离线初评的每条引文都由 `node scripts/review-audit.mjs` 回查人物库行号，
核对报告见 [`docs/review-figures-audit.md`](docs/review-figures-audit.md)（当前 **427/427** 逐字命中，30 位人物）。

语料分三层：事实（`packages/core/src/data/review-quotes.json`，逐条原话）、
展示与路由元数据（`scripts/build-review-figures.mjs` 里的 `FIGURES` / `TOPIC_MAP`，手工维护）、
生成物（`packages/core/src/data/review-figures.ts`，给运行时用的索引）。
改路由行为只动 `TOPIC_MAP`，不动引文；改引文后跑 `node scripts/build-review-figures.mjs` 重新生成。

**功夫账（日积月累）**：
写了几篇、记过几天、连续几天、反复出现的题目、上次留下的一件事（可勾掉）。
只记自己的事，不与谁比、不打分。

详见 [ADR-008](docs/adr/ADR-008.md)。

---

## 手动构建与清理

两个脚本，覆盖「从源码到可安装构件」与「把产物收干净」。

### 版本号：唯一真源是根目录的 `version` 文件

```
version          # 一行文本：0.1.1
```

改版本号只改这一个文件。构建脚本读它，然后注入到各处：

| 位置 | 怎么来的 |
|---|---|
| 发行包文件名 | `chanxiu-web-<版本>.zip` 等，直接用 |
| `package.json` 的 `version` | `scripts/sync-version.mjs` 同步（npm 元数据跟着真源走） |
| Android `versionName` | 构建时 `-Pchanxiu.version=<版本>` 传给 Gradle；直接用 IDE 打开时 Gradle 自己读 `version` 文件 |
| iOS `CFBundleShortVersionString` | 构建时写进 `Info.plist`，**构建完还原**（不让仓库被动态产物弄脏） |
| 桌面 `preload.js` 的版本标记 / `package.json` | 组装 `.app` 时注入 |

`scripts/check.mjs` 会把 package.json、桌面端、Info.plist 同步到 `version` 文件的值，
并由契约守住「五处一致」。这样不会出现「version 文件改了、包名里的没改」的分裂。

### 构建：`scripts/build.sh`

```bash
bash scripts/build.sh              # 默认：全量检查 + Web + 桌面
bash scripts/build.sh all          # 全量检查 + Web + 桌面 + Android（三端全做）
bash scripts/build.sh check        # 只跑全量检查，不产出构件
bash scripts/build.sh web          # 只做 Web（PWA 发行包）
bash scripts/build.sh desktop      # 只做桌面（禅修.app zip）
bash scripts/build.sh android      # 只做 Android（debug APK）
```

| 目标 | 做什么 | 产物 |
|---|---|---|
| `check` | 测试 → 构建 → 冒烟 → 契约 | 无（只验收） |
| `web` | 先跑全量检查，再装配发行包 | `release/chanxiu-web-<版本>.zip` + `.sha256` |
| `desktop` | 刷新 web 产物 → 组装 `.app` → **打包后冒烟** | `release/chanxiu-desktop-<版本>-darwin-arm64.zip` + `.sha256` |
| `android` | Gradle 装配 debug APK | `release/chanxiu-android-<版本>-debug.apk` + `.sha256` |
| `all` | 检查 + **三端全做** | 上面三个 |

**桌面端的额外依赖**：`/tmp/chanxiu-tools/electron.zip`（v45.6.0 darwin-arm64，约 115MB）。

```bash
curl -L -o /tmp/chanxiu-tools/electron.zip \
  https://github.com/electron/electron/releases/download/v45.6.0/electron-v45.6.0-darwin-arm64.zip
```

缺了会明确报错并给出下载地址，不会静默跳过。

**Android 端的依赖**：本机 JDK 17+ 与 Android SDK（`apps/android/local.properties` 里指定 `sdk.dir`）。
Gradle 按以下顺序找，**任一可用即可**：

1. 本机 PATH 上的 `gradle`
2. `/tmp/chanxiu-tools/gradle-*/bin/gradle`（已下载的发行版）
3. `apps/android/gradlew`（首次需联网下载发行版，可能因 SSL 握手失败）

依赖缓存齐备时用 `--offline` 构建，不受网络影响。
三种都不可用时**明确报错并给出解法**，不静默跳过。

**桌面冒烟在打包之后跑**：会真的启动 `.app`、逐个点导航标签、确认每个界面都切得动，
再把结果写进 zip 旁的日志。冒烟不过就不算构建成功。

### 清理：`scripts/clean.sh`

```bash
bash scripts/clean.sh              # 清理构建产物（安全：都能重建）
bash scripts/clean.sh --dist-only  # 只清 web 构建产物（最小动作）
bash scripts/clean.sh --all        # 连发行包、桌面 stage、工具缓存一起清
bash scripts/clean.sh --dry-run    # 只列出会删什么，不真删
```

清掉的东西：

| 路径 | 内容 | 默认清 | `--all` 清 |
|---|---|---|---|
| `apps/web/dist` | web 构建产物 | ✅ | ✅ |
| `apps/android/app/build` | Gradle 构建产物 | ✅ | ✅ |
| `apps/android/.gradle` | Gradle 本地缓存 | ✅ | ✅ |
| `apps/ios/build` | iOS 构建产物 | ✅ | ✅ |
| `release/*.zip` | 发行包 | ✅ | ✅ |
| `release/chanxiu-web-*/` | Web 装配目录 | ✅ | ✅ |
| `release/禅修.app` | 解包的 `.app` | ✅ | ✅ |
| `/tmp/chanxiu-tools/desktop-stage` | 桌面打包 stage | ❌ | ✅ |
| `/tmp/chanxiu-tools/electron.zip` | Electron 运行时缓存 | ❌ | ✅ |
| `/tmp/chanxiu-smoke*` | 桌面冒烟标记与结果 | ❌ | ✅ |

**永不删**：源码、`release/*.sha256`（校验和很小，留着便于比对历史包）、
以及 `--all` 之外的 Electron 缓存（115MB 下载不易）。

先跑 `--dry-run` 看一眼要删什么，再执行——这是删东西的规矩。

### 一次完整的重来

```bash
bash scripts/clean.sh --all      # 清干净
bash scripts/build.sh             # 重新构建 + 验收
```

---

## 检查与验收

```bash
node scripts/check.mjs
```

| 环节 | 内容 | 当前 |
|---|---|---|
| 测试 | 364 个用例 | ✅ 全通过 |
| 构建 | 57 个模块 -> `apps/web/dist` | ✅ |
| 冒烟 | 32 项（入口加载、八界面、设置流程、手记面板、点评面板、深评替换、功夫账、计划页、参考资料） | ✅ 全通过 |
| 截图 | 14 屏 × 三套主题 = 42 张（`node scripts/shots.mjs --theme=ink\|dawn\|night`） | ✅ 逐屏审过 |
| 契约 | 96 项（业务承诺 62 + 架构不变式 11 + 设计系统 6 + 语料 3 + 主题 4 + 图标 3 + 跨端一致 5 + 版本号 2） | ✅ 全通过 |

**契约校验**是"做没做到"的硬标准，与单元测试互补：
单元测试验证逻辑，契约验证承诺。

其中 10 项专测「静默评估」与「禅修手记」的承诺——不给分数、不用评价词、
不含推送字段、维度皆可观测、趋势无他人比较、手记降级不阻塞、能力契约与实现分离。

---

## 跨端差异（实测对照）

五端**跑同一份 `apps/web/dist` 产物**，业务逻辑完全一致。差异只在壳层：

| 项 | Web (PWA) | Android | iOS | 桌面 (Electron) | 鸿蒙 |
|---|---|---|---|---|---|
| 站点来源 | http(s) 静态服务器 | `WebViewAssetLoader` → https origin | `loadFileURL` → file:// | `app://` 自定义 scheme | `$rawfile('web/…')` |
| 离线 | Service Worker（`sw.js` 在站点根目录，作用域覆盖全应用） | 同左（https origin 支持 SW） | **天然可用**：资源全在 `.app` 包内，不用 SW | **天然可用**：资源全在 `.app` 包内，不用 SW | **天然可用**：资源全在 rawfile 内 |
| 录音 | MediaRecorder | MediaRecorder（WebView 内） | MediaRecorder（WKWebView 内） | MediaRecorder（Chromium） | MediaRecorder（ArkWeb 内） |
| 语音转写 | Chrome 需联网 / Firefox 无 | WebView 无 Web Speech → 文字降级 | WKWebView 无 Web Speech → 文字降级 | Chromium Web Speech（同 Chrome） | ArkWeb 无 Web Speech → 文字降级 |
| 存储 | localStorage + IndexedDB | 同左 | 同左 | 同左 | 同左 |
| 熄屏闹钟 | 浏览器决定 | `showWhenLocked` + `turnScreenOn` + WebView 常亮 | 本地通知 + 音频会话 | 窗口常驻 | 后台提醒代理 |
| 屏幕常亮 | Wake Lock（禅修期间） | 同左 | 同左 | 同左 | 同左 |
| 触感反馈 | `navigator.vibrate`（桌面无此能力） | **原生 Vibrator**（`AppearanceBridge`） | **原生 UIImpactFeedbackGenerator**（iOS 无 `vibrate` API） | 无（桌面无振动器） | **原生 vibrator** |
| 状态栏明暗 | 无系统条 | 随主题切换（图标 + 底色） | 随主题切换（`preferredStatusBarStyle`） | 无系统条 | 随主题切换（`setWindowSystemBarProperties`） |
| 安全区 | `env(safe-area-inset-*)` | `WindowInsets` + 挖孔，原生注入 `--sa-*` | `safeAreaInsets`，原生注入 `--sa-*` | 无 | `getWindowAvoidArea`，原生注入 `--sa-*` |
| 后台计时 | 被节流 | 被节流（后续接 AlarmManager） | 被节流（本地通知） | 被节流（后续接主进程定时） | 被节流 |
| 外部请求 | 无（除非用户自填了点评服务） | 仅用户自填的点评服务（应用本体零请求；`INTERNET` 权限仅供该服务所用） | 无 | 无（`app://` 只映射本地文件） | 无 |
| 本机构建 | 零依赖 | JDK 17+（21 最稳）+ Android SDK + Gradle ≥9.6 | 完整 Xcode（`xcode-select` 没指向也没关系，脚本会自己找） | Electron | 需 DevEco 的 hvigor |

**「同一功能不同表现」的防线**（`scripts/contract.mjs` 守着，93 项）：

1. **五端壳的 web 产物同源** —— 入口路径一致
2. **五端底色与主题一致** —— 统一取 `styles.css` 的 `--bg-1`（含鸿蒙两处、桌面、桌面系统条）
3. **安全区四边都处理** —— 收敛到 `--sa-*` 四个 CSS 变量，`env()` 兜底，原生可覆盖
4. **原生外观桥四端都在** —— 状态栏明暗与触感反馈的实现路径统一
5. **各端闹钟桥都真的注册了** —— 曾在鸿蒙上声明了却从未注册，息屏闹钟不响
6. **熄屏闹钟与离线能力具备必要条件** —— 安卓亮屏属性、SW 根目录注册

---

## 移动端适配

手机竖屏（390px）下已实测通过的项：

| 项 | 做法 |
|---|---|
| 导航栏 | 七个标签放不下时**导航自身横向滚动**（不再撑破页面、把「开示」挤出屏幕） |
| 触控目标 | 按钮、标签、自评分、活动选择等命中区 **≥44×44**（Apple HIG / Material 建议值） |
| 屏幕常亮 | 禅修期间申请 **Wake Lock**，屏幕不熄灭；切后台自动释放、回前台自动重申请 |
| 触感反馈 | 点按轻震、闹钟到点轻震、长按停止重震（iOS 不支持则静默） |
| 锁屏亮屏 | Android Activity 带 `showWhenLocked` + `turnScreenOn` |
| iOS PWA | `apple-mobile-web-app-capable` 等标签 + `apple-touch-icon`，加到主屏后全屏运行 |
| 主题色 | 三端底色统一取 `styles.css` 的 `--bg-1`，装到手机上不闪旧色 |

**已知限制**（需 native 支持，页面层解决不了）：

- 息屏后网页定时器被系统节流，闹钟会延迟——精确闹钟要靠
  `AlarmManager`（Android）/ `UNUserNotificationCenter`（iOS）
- 进程被回收后闹钟不响——需独立原生 Activity 或后台服务
- Android WebView 无 Web Speech → 手记走文字降级（core 已处理）

---

## 发行包

| 端 | 构建命令 | 产物 |
|---|---|---|
| Web（PWA） | `bash scripts/build.sh web` | `release/chanxiu-web-<版本>.zip`（含 `RELEASE.md`、`SHA256SUMS.txt`） |
| Android | `bash scripts/build.sh android` | `release/chanxiu-android-<版本>-debug.apk` |
| 桌面（Electron，macOS/Win/Linux） | `bash scripts/build.sh desktop` | `release/chanxiu-desktop-<版本>-<平台>-<架构>.zip` |
| 鸿蒙OS | `bash scripts/build.sh harmony` | `entry-default-signed.hap`（需 DevEco 的 hvigor） |
| iOS | Xcode 打开 `apps/ios/Chanxiu/Chanxiu.xcodeproj` | 需本机 Xcode 签名 |

> 底层命令：`node scripts/release.mjs` / `bash scripts/desktop-release.sh` /
> `./gradlew :app:assembleDebug`。`build.sh` 只是把它们串起来并统一报错与产物汇报。

### 发布至 GitHub Releases

```bash
bash scripts/build.sh all          # 出各端发行包（入 release/）
node scripts/publish-release.mjs    # 上传为 Release（tag 取 version 文件 → v<版本>）
```

- **令牌**：环境变量 `GITHUB_TOKEN`／`GH_TOKEN`；缺则依次取 `gh auth token`、
  **git 凭据助手**（`git credential fill`）、`keys/github-release-token.txt`、
  `~/.github-token`。
  ⚠ 须具本仓库之 **Contents: Read and write**（细粒度 PAT 须单独授权此仓库 ——
  授权于 `sutra-web` 者不可用于此：实测其对本仓库之 PATCH 返 403
  「Resource not accessible by personal access token」）。
- **同名资产跳过**（重复上传会 422），故可反复运行、补传缺件；`--force` 则先删后传
  （同名资产内容有变时用之）。
- ⚠ **`uploads.github.com` 在部分国内 DNS 下返 NXDOMAIN**（`api.github.com` 偶尔亦然）——
  脚本自带 **lookup 兜底**（系统解析失败即改用预置 IP，TLS 仍校验），故不依赖 hosts；
  **API 与上传皆走 `https.request`**，不走 `fetch`（后者无自定义 lookup 之途）。
  该 HTTP 层已抽为共用模块 `scripts/github-api.mjs`（发布元数据之生成器亦用之，
  免兜底之实现两处相左）。
- 发布后**自动交付发布站**（`dazangjing/yuezang-site`）：生成
  `chanxiu_v<版本>.json` → 交站点生成 Markdown／HTML 之发行说明。
  失败不阻断发布，可事后手动补跑：
  ```bash
  node scripts/release-meta.mjs --version <版本>          # 出 release json
  cd ../yuezang-site && node sync-release.mjs --meta ../cyber_chanxiu/release/chanxiu_v<版本>.json
  ```

### 发布元数据（release json）—— 与发布站之接口

**发布站与本工程之接口唯 release json 一档** —— 站点不反查本工程之内部资料，
一切事实由该 json 陈述。

```bash
node scripts/release-meta.mjs            # 生成 release/chanxiu_v<版本>.json
node scripts/release-meta.mjs --dry-run  # 只看摘要，不写档
```

- **契约**：`yuezang-site/schemas/release-v1.schema.json`
  （JSON Schema 2020-12；字段名取业界标准：schema.org `SoftwareApplication`／
  Apple App Store Connect／Google Play／SPDX 2.3／CycloneDX）；
  ⚠ **增删字段须升契约之次版本号**（`1.x.0`）。
- **文案真源**：`docs/release-meta.zh-CN.json`（改文案只改此档）。
- **统计类数据自 `docs/units-audit.json` 实算** —— 仪轨单元数（120）、
  章节数、语录条数；不预存、不抄录。
- **所陈**：项目基本介绍、应用截图七帧、安装包（下载地址与 SHA-256，
  取自 GitHub 资产之 `digest`）、下载渠道（GitHub／发布页）、
  本次更新之清单（取 git 提交标题）、《禅七仪规》仪轨单元概要、
  版权声明、开发者声明、官网／微信公共号／GitHub 等项目信息。

### 上架素材（logo、应用截图、描述）

```bash
node scripts/publish-materials.mjs   # 生成图标与截图（publish/assets/）
node scripts/publish-release.mjs     # 连同素材一并上传为 Release 资产
```

- 参照 `yuezangjing`（阅藏）之发布要求备齐：
  **应用图标** 1024×1024／512×512（`icon-1024.png`／`icon-512.png`）、
  **鸿蒙分层图标**之前景（透明底）与背景（满幅纯色）各 1024×1024
  （AGC 须分别上传，不可传扁平合成图）、
  **应用截图** 1080×1920 × 7（首页／禅修中／日程／计划／仪轨／历史／设置）。
- **上架文案**：Android（Google Play）与鸿蒙（AppGallery）两平台，
  中／英双语，含完整描述、关键词、内容分级、数据安全、审核备注与上传指引 ——
  皆在 `publish/android/`、`publish/harmony/`（详见 `publish/README.md`）。
- 素材之真源在 `publish/`（入库）；发布时复制入 `release/` 再上传，
  故 Release 之资产名为 `chanxiu-icon-*.png`、`chanxiu-screenshot-*.png`、
  `chanxiu-listing-*.md`、`chanxiu-upload-guide-*.md`，
  另有 `chanxiu-store-materials-<版本>.json`（素材清单，含各件 SHA-256）。
- 发布页 <https://www.yuezangjing.com/chanxiu.html> 之图标与截图即取自该 Release。
  ⚠ **站点之骨架** —— `index.html` 为**落地首页**（阅藏与禅修两项目之 LOGO 与
  概要、开发者与联系、开源运作模式、欢迎加入）；禅修之**项目页**为 `chanxiu.html`，
  阅藏之项目页为 `yuezang.html`。
  ⚠ **一级菜单 = 首页 ＋ 本页正文各栏目** —— 法定页（隐私政策／许可与授权）
  与另一项目之链接**移至页脚**。

- Web 包：纯 Node 实现 zip（条目排序 + 固定时间戳，可复现）；发布前自动跑全量检查，
  打包后读回 zip 逐条 inflate + CRC32 + 逐文件 sha256 复核。
  部署与 PWA 安装说明见包内 `RELEASE.md`（任何静态服务器均可，需 http(s)）。
- Android 包：debug 签名（开发/自装）；`adb install` 即可。
  声明 `INTERNET` 权限，**仅供用户自填之点评服务（深评）所用** —— 应用本体零外部请求，
  不填该服务则一处不出（此权限之实际用途另见 `publish/android/UPLOAD.md`）。
- 桌面包：官方 Electron 运行时 + 壳 + 同一份 web 产物；解压即 `禅修.app`。
  打包内含隐藏窗口冒烟（页面加载 + boot 渲染断言）。
  注意：冒烟以 `env -u ELECTRON_RUN_AS_NODE` 启动——shell 里若设了该变量，
  Electron 会被迫跑成纯 Node，窗口与渲染全部失效（症状：104ms 静默退出）。
- 每个产物旁都有同名 `.sha256` 校验和文件。
- iOS：工程源在 `apps/ios/`（本机无 Xcode，不在此环境构建）。

---

## 架构决策记录

见 [`docs/adr/`](docs/adr/)：

| 编号 | 决策 |
|---|---|
| ADR-001 | 零依赖、零编译：Node 原生类型剥离 |
| ADR-002 | 仪轨是数据不是文本：单元 + Profile 两层组合 |
| ADR-003 | 恢复不补播：把「不打扰」做成技术承诺 |
| ADR-004 | 声音身份编码：用中心频率而非音量区分法器 |
| ADR-005 | 平台壳只做三件事：精确闹钟、原生通知、音频会话 |
| ADR-006 | 依经典标准的静默评估：等第而非分数，只记不比 |
| ADR-007 | 禅修手记：跨端一致的能力契约与纯降级 |
| ADR-008 | 禅修心得点评：阿藏路由的离线复刻与深评委托 |

---

## 现状与下一步

### 已完成

- ✅ 120 个仪轨单元（三种变体，已与原书逐字核对，见 [`docs/units-audit.md`](docs/units-audit.md)）
- ✅ 编排引擎：展开 / override / 压缩 / 可用时段 / 降级
- ✅ 旁白生成：13 个执事人格，原文直取
- ✅ 会话状态机：8 状态、3 级中断、恢复不补播
- ✅ 音效：16 种参数化合成 + 语义编码
- ✅ 静音策略：可审计的白名单与禁止清单
- ✅ PWA：八界面（首页/日程/计划/仪轨/历史/分析/参考/设置）+ 熄屏全屏闹钟 + 紧急停止
- ✅ 首次打开直接进首页，不设门槛：想坐禅就点「开始」；模式/天数/旁白在设置里随时改
- ✅ 仪轨释义：120 个仪轨单元、48 条动作细节逐条讲清「为何如此、要达到什么效果」；
  依据分「原书自陈 / 禅门通说 / 今用解读」三级，引文逐字回《禅七仪规》机检（`scripts/why-audit.mjs`）
- ✅ 六套主题，各有所指：晨光（宣纸冷白）／墨夜（深青墨夜，默认）／夜修（夜空深水）／
  黄檗（寺院土墙）／汝窑（宋瓷天青）／枯木（枯山水木石）；设置页带色样卡片，
  原生状态栏底色随主题换
- ✅ 界面重构：**墨夜（默认，深青墨夜 #012B36）/ 晨光 / 夜修** 三套主题，设置页可切换；
      香色系统（早/午/晚/养息各有其色）；
      签名元素「香轮」；卡片化分组；按钮分级；键盘焦点可见；减弱动效可关
      （设计说明与 RSI 记录见 [`docs/design/ui-redesign.md`](docs/design/ui-redesign.md)）
- ✅ 禅修历史：本地存储、上限 500 条、按时间倒序
- ✅ 一日作息：禅七日程模板（11 支香 + 三餐、吃茶、休息、安息），依《禅七仪规》七
- ✅ 仪轨动作细节：行香、坐香、止静、养息、卧睡的动作要领（逐条注明出处）+ 标准图
- ✅ 参考资料：经文 / 语录 / 境界三类，只索引首句与出处
- ✅ 静默评估：六维依经典标准、等第评级、只记不比
- ✅ 趋势视图：五项指标折线 + 统计摘要（≥3 次方成立）
- ✅ 禅修手记：四类文字 + 1–5 自评 + 录音，三层降级
- ✅ 禅修心得点评：阿藏式选人 + 三段式点评（问题 / 办法 / 好的地方）+ 材料未及 + 下次注意
- ✅ 点评语料：**30 位人物 / 427 条原话**（逐字索引自人物 Skill 库：佛 / 菩萨 / 经论家 / 祖师），
      每人三种语气齐全；逐字核对见 [`docs/review-figures-audit.md`](docs/review-figures-audit.md)
- ✅ 人物 Skill 库装进 App：阿藏路由 + 130 位人物 SKILL.md 全文，随产物分发、按需加载
- ✅ 设置页：可配 OpenAI 兼容 endpoint（不预置任何地址；不填就不出网）
- ✅ 点评深评：把阿藏规则 + 选中人物材料 + 本次手记发给自配服务，由模型按人物口吻作答
- ✅ 功夫账：篇数 / 天数 / 连续天数 / 反复出现的题目 / 上次留下的事（可勾掉）
- ✅ 跨端能力契约：逻辑在 core，各端只实现录音/转写/存储
- ✅ 多端壳实装：**Android**（Gradle，可构建 debug APK）、**桌面**（Electron，可构建并冒烟）、**iOS**（Xcode 工程源，可构建模拟器 .app）、**鸿蒙OS**（ArkWeb 工程源 + 后台提醒代理精确闹钟，本机无 DevEco 未编译）
- ✅ 四端发行包一次产出：`bash scripts/build.sh all` → Web zip / 桌面 app zip / Android APK / iOS 模拟器 zip
- ✅ 跨端精确闹钟：Android `AlarmManager` / iOS `UNUserNotificationCenter` / 鸿蒙后台提醒代理；Web 降级为页面内定时器

### 下一步

1. **三端壳的 native 能力**：精确后台闹钟（`AlarmManager`/`UNUserNotificationCenter`/主进程定时）、
   锁屏全屏闹钟页、音频会话独占（见各端 README「后续」）
2. **iOS 实机编译**：本机无 Xcode；工程源已备好，`open apps/ios/Chanxiu/Chanxiu.xcodeproj`
   选 Team 签名后即可构建
3. ~~**开示内容接入**~~：✅ 已完成——虚云禅七开示 14 节、参禅要旨 6 篇、
   一诚法语 5 篇，共 25 条；**只索引首句与出处，不转载正文**，
   契约逐条校验摘句「逐字出自原书」
4. **家庭同步**：WebRTC + 无服务器信令
5. **音效精修**：请 5 人以上盲听校准法器音的可辨识度
6. **评估口径校准**：等第阈值（当前「上/中/下」的切分点）需真实数据校准
7. **ASR 服务端转写**：当前只有设备端转写（Web 需联网、Firefox 不支持），
   可扩展 `packages/platform` 的服务端实现，接口不变
8. **点评语料扩容**：离线初评现收 10 位人物（49 条引文，逐字核对）；
   内置 Skill 库已全量 130 位，接了 endpoint 后冷门人物也能路由——
   下一步把冷门人物的原话也沉淀成离线语料
9. **深评的流式呈现**：当前一次性返回；可改为逐段出字，长回答体验更好

---

*许可证与版权：《禅七仪规》原文引用属可引用范围；虚云、一诚法语段落需取得授权或仅索引不全文。*
