# 禅修 App 完整设计方案

> 版本 v1.0　|　2026-12-01
> 依据：《禅七仪规》（释一诚编著，宗教文化出版社，2010）

---

## 目录

- [第一部分 · 产品设计](#第一部分--产品设计)
  - [一、产品定位](#一产品定位)
  - [二、核心概念模型](#二核心概念模型)
  - [三、四大需求落地](#三四大需求落地)
- [第二部分 · 详细实现规格](#第二部分--详细实现规格)
  - [四、120 个仪轨单元完整拆解清单](#四120-个仪轨单元完整拆解清单)
  - [五、法器音效合成参数表](#五法器音效合成参数表)
  - [六、旁白脚本语料模板](#六旁白脚本语料模板)
  - [七、编排引擎](#七编排引擎scheduler)
  - [八、熄屏全屏闹钟实现](#八熄屏全屏闹钟实现)
  - [九、静音策略落地](#九静音策略需求-8落地)
  - [十、中断与恢复状态机](#十中断与恢复的完整状态机)
  - [十一、数据模型完整版](#十一数据模型完整版)
  - [十二、界面结构](#十二界面结构)
  - [十三、测试策略](#十三测试策略)
  - [十四、风险与对策](#十四风险与对策)
  - [十五、M1 交付物清单](#十五m1-交付物清单4-周)

---

# 第一部分 · 产品设计

## 一、产品定位

**名称：禅修**

> **把《禅七仪规》拆成原子法仪单元，装配成可执行的作息闹钟，并让执行者始终有话可说。**

设计立意取「**枯木龙吟**」——不惊不扰而自有照用。本 App 不催促、不评价、不打扰，
只在法器音响起时提示该做什么；其余时候，安心坐住便是。

核心洞察：仪轨不是文章，是**状态机的转移函数**。禅堂里"维那喊起字—当值敲木鱼—监香卓香板"是三个角色协同的一次状态转移。把这些转移抽出来，才能既适配不同寺院，又适配家庭。

### 设计三原则

| 原则 | 含义 | 对应需求 |
|---|---|---|
| **仪轨是数据** | 单元可组合、可改、可继承 | 需求 1 |
| **闹钟即状态机** | 听到磬就知道该止，听到木鱼就知道该起，无需看屏 | 需求 2 |
| **不打扰** | 启动即静音，中断不补播 | 需求 5 / 8 |

---

## 二、核心概念模型

### 2.1 三层结构

```
仪轨库 (Ritual Library)     ← 来自《禅七仪规》的原子单元，寺院可编辑
    ↓ 装配
日程模板 (Schedule Profile)  ← 某个寺院的作息表 + 禅七编排
    ↓ 运行时
执行会话 (Session)          ← 一次真实禅修的动态推进
```

### 2.2 原子法仪单元（Granular Ritual Unit, GRU）

**定义：一次最小的、有明确角色、有明确起止信号、有明确法器音的协作动作。**

```json
{
  "id": "GRU.CALL_RISE",
  "name": "起香·报钟",
  "chapter": "五 禅七廿四支香",
  "roles": [
    { "role": "维那", "action": "喊：某某支香，打起精神来", "speech": "wake" },
    { "role": "当值", "action": "敲木鱼二下起香", "audio": "woodfish_2" },
    { "role": "众",   "action": "香板头点地", "speech": "answer_quiet" }
  ],
  "preconditions": ["坐姿已就", "香板在手"],
  "signals": {
    "start": { "audio": "board_1", "vibration": 200 },
    "end":   { "audio": "woodfish_2", "utterance": "起" }
  },
  "duration": { "nominal": 90, "min": 60, "max": 180, "unit": "second" },
  "variants": {
    "lay": { "duration": 45, "roles": ["维那"], "note": "家庭简化：仅口头起香" },
    "silent": { "duration": 30, "note": "全程无声，仅屏幕提示" }
  },
  "tags": ["起香", "木鱼", "集体"],
  "editable_by": ["寺院", "个人"]
}
```

**粒度基准（约 120 个单元，分六类）：**

| 类别 | 数量 | 示例 |
|---|---|---|
| 时钟类（引磬/钟/板） | 18 | `引磬三下` `打抽解` `敲二板一钟` |
| 香板类（香板/板椎） | 22 | `卓香板` `扬板` `巡香` `敲格子` |
| 起止类（起香/止静） | 26 | `打起精神来` `行起来` `放腿下位` |
| 仪轨类（进堂/出堂/问讯） | 24 | `两脚齐砖缝` `抽衣脱袍` `回堂` |
| 集体类（普礼/请起） | 16 | `三拜` `普礼一拜` `大众同起` |
| 生活类（斋食/盥洗/行脚） | 14 | `吃早粥` `行脚` `打坐` |

> **每单元至少有两个"变体"**（`lay` 简 / `monastic` 全 / `silent` 默）——这是家庭模式的基础。

### 2.3 角色模型

**九执事 + 家庭模式映射：**

| 执事 | 职责 | 家庭映射 | 旁白人格 |
|---|---|---|---|
| 维那 | 调度、喊口令、报时 | 主修者 / 领众 | 沉稳、简断、略带古意 |
| 监香 | 巡察、警策、下位 | 自察者（副屏） | 冷峻、点到为止 |
| 监值 | 关门、放帘、开关灯 | 环境角色 | 几乎没有语言 |
| 当值 | 敲板木鱼、报钟 | 执行者 | 只发声不发言 |
| 散香师 | 供茶供食、收杯子 | 照料者 | 无 |
| 护七 | 供具、递物 | 家务 | 无 |
| 香灯 | 点香、供灯 | 无 | 无 |
| 司水 | 供水 | 无 | 无 |
| 夜巡 | 巡夜、报更 | 睡眠监测 | 低频 |
| **和尚/班首** | 开示、考功 | 导师（可选） | 温和、答疑 |

**旁白人格（Narration Persona）——这是产品的灵魂，不只是"提示音"：**

```
维那（主调度）
  此刻：晚四支香。众香板头点地，维那喊——
  「行起来。」众起行香，监香至门外打叫香三阵，末尾一下。

  → 说话方式：先报状态，再喊口令，再给动作。不解释为什么。
  → 语速：慢。句间留白 1.2s。
  → 情绪：像敲钟的人，不像客服。

监香（冷眼）
  → 只在被警策时说：「坐。」
  → 平时静默。这是刻意的——监香越少开口，权威越重。

和尚/班首（可选开示）
  → 只在开示时段说话。内容来自《虚云老和尚法语》《一诚长老法语》原文，
    按开示单元切分到对应时段。
```

**语言规则：**

- 全部使用**原文词汇**（香板、木鱼、抽解、卓香板、扬板、行起来、放腿下位）
- 不用"请闭上眼睛""深呼吸"这类现代心灵鸡汤话术
- 维那的引号内容**逐字取自仪轨原文**，仅在人称上做单/多众适配
- 开示内容直接引用虚云、一诚法语原段

### 2.4 闹钟 = 状态机事件

**核心：闹钟不是"时间到了响一下"，而是"状态即将转移的预告"。**

```
                 ┌─────────────┐
                 │  IDLE 静坐  │
                 └──────┬──────┘
                        │ alarm(引磬_3, T-3min)
                        ▼
              ┌─────────────────────┐
              │ ARMED 预备（提前3分钟）│
              │ 屏幕: 下一个单元 + 角色分工
              └──────┬──────────────┘
                     │ alarm(woodfish_2) ← 单元开始
                     ▼
              ┌─────────────────────┐
              │ ACTIVE 执行中        │
              │ 屏幕: 当前单元 + 进度 │
              │ 音频: 法器音轨        │
              └──────┬──────────────┘
                     │ 完成信号 (utterance)
                     ▼
              ┌─────────────────────┐
              │ SETTLE 归位（15秒）   │
              │ 屏幕: 下一个单元预告  │
              └──────┬──────────────┘
                     │ alarm(下一单元预告音)
                     ▼
                  回到 ARMED
```

**法器音效映射表：**

| 触发事件 | 音效 | 合成方式 |
|---|---|---|
| 引磬（开静/止静/请起） | 磬音 | FM 合成，基频 880Hz + 3.5s 衰减，金属泛音 |
| 木鱼（起香/催板） | 木鱼声 | 短促噪声 + 150Hz 带通，60ms |
| 鱼板/云板（打抽解） | 板声 | 方波脉冲 1.2kHz，40ms × 2 |
| 钟（报钟/二板一钟） | 钟声 | 3 个失谐正弦（220/444/887Hz），4s 衰减 |
| 香板（卓板/扬板） | 木板叩击 | 短噪声 + 600Hz 共振，80ms |
| 板椎（敲格子） | 硬木敲击 | 窄带噪声 1.8kHz，30ms |
| 梆（开晚殿/煞尾） | 梆子 | 2 个方波脉冲 800Hz，间隔 180ms |
| 叫香（维那套打三下） | 板 + 间隔 | 云板 ×3，间隔 700ms |
| 报更/夜巡 | 远钟 | 低频（110Hz）长衰减，8s |

> 音频全部**本地合成**（WebAudio / AVAudioEngine），零体积、零延迟、可参数化。不用采样文件。

---

## 三、四大需求落地

### 3.1 需求 1：仪轨切分 + 即时组合

**三层组合机制：**

```
【原子单元】GRU.CALL_RISE = {维那喊, 当值敲木鱼×2, 众点香板}
      ↓ 组合
【仪式块】RITUAL.MORNING_WAKE = [GRU.STRIKE_FOUR_BOARDS, GRU.CLOTH, GRU.WALK_CIRCLE, ...]
      ↓ 排布
【日程表】SCHEDULE.TEMPLE_X = { 04:30 起床, 04:45 起香, ..., 21:30 放参 }
```

**组合的三种操作（用户/寺院主可做）：**

1. **拖拽装配**：左侧单元库 → 右侧时间轴，拖入即成为一段
2. **规则化派生**：填「禅七天数 N + 每日支香数 + 堂规模板」，自动生成编排
3. **约束求解**：声明约束（"每支香之间至少休息 10 分钟"、"行香必须成对"、"警策不可连续超过 3 次"），自动求解冲突

**即时组合的关键设计——「堂规 Profile」对象：**

```json
{
  "name": "云门寺堂规",
  "overrides": [
    { "target": "GRU.CALL_RISE", "variant": "lay", "duration": { "nominal": 60 } },
    { "target": "GRU.STRIKE_FOUR_BOARDS", "enabled": false },
    { "target": "GRU.WARNING", "max_consecutive": 2 }
  ],
  "roles_mapping": { "维那": "主修者", "监香": "副屏" },
  "custom_units": []
}
```

寺院改一处，全平台所有用该 profile 的会话立刻生效（profile 下发，单元库本地缓存 + 版本号增量同步）。

### 3.2 需求 2：按天数与作息生成闹钟 + 法器音

**编排算法（`scheduler.ts`）：**

```
输入：
  - 禅七天数 N（1/3/7/10/百日）
  - 每日支香布局（早课→早板→早四支→…→晚十支）
  - 每支香的钟点偏移、时长、间隔
  - 堂规 profile（含 override）
  - 用户可用时段约束（上班/带娃/通勤）
  - 家庭模式的合并规则

输出：
  - 每个 GRU 的绝对时间 + 前后缓冲 + 音轨 + 角色分工 + 旁白文本
```

**示例（家庭 3 日禅，含 24 支香）——**

第 1 日自动编排结果：

| 时间 | 单元 | 音频 | 角色 | 旁白 |
|---|---|---|---|---|
| 05:00 | `STRIKE_FOUR_BOARDS` | 梆 ×2 | 当值 | 「四板。」 |
| 05:03 | `SIT_PAD_LEGS` | 木鱼 ×1 | 众 | 「众收蒲团，坐。」 |
| 05:05 | `WASH` | 水声 | 护七 | 「盥洗。」 |
| 05:10 | `CALL_RISE` | 木鱼 ×2 | 维那 | 「早课香，打起精神来。」 |
| 05:12 | `WALK_CIRCLE` | 脚步 | 众 | 「行起来。」 |
| 05:30 | `SIT_SILENCE` | 磬 ×1（结束） | 监香 | 「止。」 |

**关键：闹钟是"预告"不是"提醒"**

- 每个单元提前 **3 分钟**响一次"预备音"（较轻），显示下一个单元 + 你的角色
- 正式开始响**法器音**（对应单元的起止信号）
- 结束响**归位音**（磬/木鱼），并显示下一个单元

**法器音的语义映射**（与仪轨一致）：

- 听到 **磬** → 该起或该止（开静/止静）
- 听到 **木鱼** → 该起香/催板
- 听到 **梆** → 开晚殿、煞尾
- 听到 **钟** → 报钟、二板一钟
- 听到 **板** → 扬板、催板
- 听到 **云板三下** → 叫香

用户在 3 分钟预备期里**听到什么声音，就知道该做什么**——这是仪轨原生的信息设计，天然适配音频。

### 3.3 需求 3：家庭机动性

**家庭禅修的核心矛盾：** 多人作息不同、空间不固定、随时被打断（孩子/电话/工作）。

**解法：「不变量 + 可中断」原则**

| 维度 | 不变量（必须保留） | 可变量（自由） |
|---|---|---|
| 单元序列 | 每个支香的"起香→行香→坐香→止静"骨架 | 单元的具体时长（可压缩 40%） |
| 信号 | 起止必须由法器音标记 | 声音样式（可静音/换音色） |
| 角色 | 维那角色必须有人承担（可轮值） | 谁来当维那 |
| 静默时长 | 坐香总时长可缩，但不少于设定下限 | 缩短幅度 |

**三个模式：**

1. **刚性模式**：寺院同款，完整仪轨，不允许中断
2. **家庭模式**：`lay` 变体自动启用，单元时长相位可压缩，支持"暂停→恢复"
3. **碎片模式**：只跑核心 6 单元（起香→行香→坐香→止静→行香→止静），适配通勤/午休

**家庭角色轮值：**

```
「今晚维那：小林 / 明晚维那：我」
→ 自动排入日程，闹钟响时显示轮值人
→ 家庭共享日历同步（PWA + WebRTC）
```

**中断恢复的核心数据结构：**

```ts
Session {
  planId: string
  cursor: { unitIndex, phase, elapsedInUnit }
  pending: Queue<UnitEvent>   // 待播报的事件
  audioState: { playing, pausedAt, remaining }
}
```

**恢复时不做"补播"**——不做「您错过了 3 个提醒」这种信息轰炸。恢复后直接：

- 屏幕显示：「恢复。从『坐香·第 2/3 段』继续。」
- 播一次归位音，然后进入当前单元

### 3.4 需求 4：角色与旁白

详见 [2.3 角色模型](#23-角色模型) 与 [第六章 旁白脚本语料模板](#六旁白脚本语料模板)。

**旁白文本的来源与合成：**

```
1. 仪轨原文（80%）
   直接引用《禅七仪规》原文，如维那喊的每一句口令
   → 原书已有 433 处「维那喊」、190 处「维那云」，天然是脚本

2. 角色模板（15%）
   家庭/个人模式下补足原文没有的部分
   → 用原文词汇重新组装，不引入新语汇

3. 开示原文（5%）
   虚云、一诚法语按段落切分，挂到「开示」单元
```

### 3.5 需求 5：随时停止与恢复 + 突发情况

**三级中断模型：**

| 级别 | 触发 | 行为 |
|---|---|---|
| L1 暂停 | 用户暂停 / 屏幕锁定超时 | 停止计时，保留 cursor，播放极轻的磬声（不是"叮"） |
| L2 打断 | 电话/其他 App 前台 | 静默暂停，保留 cursor，**不发任何通知** |
| L3 紧急 | 长按 3 秒 / 耳机拔插 / 特定手势 | 立即停止全部音频，静音，退到极简屏 |

**紧急通道设计（关键）：**

```
长按屏幕任意处 3 秒
→ 立即：全静音 + 停止计时 + 屏幕转为纯黑 + 只显示一句「已停」
→ 不会出现"确定要退出吗？"弹窗（紧急时弹窗是负担）
→ 再长按 3 秒恢复
```

**"随时停止"的三重保障：**

1. 硬件键：Android 音量键长按 / iOS 侧边键双击 → 触发 L3
2. 耳机拔出检测 → L2
3. 界面手势：长按 3 秒 → L3，双击暂停

**"恢复"的克制原则：**

- 不列出「您错过了什么」（违反需求 8）
- 只显示当前位置 + 下一个动作
- 恢复时若已跨过多个单元，**从当前应处位置继续**，不追赶

**突发情况（禅堂语境 + 家庭语境）：**

| 情况 | 系统行为 |
|---|---|
| 家属来电/呼入 | L2 静默暂停，结束后来电后自动恢复 |
| 孩子哭闹（家庭模式） | 提供「延后 10 分钟」快捷键，不取消单元，只延后 |
| 身体不适 | 长按 → L3 → 立即结束本次禅修并记录时长（不批评） |
| 断电/杀进程 | 本地持久化 cursor，重启后询问「继续吗」（这是唯一允许的询问） |
| 漏掉了整支香 | 直接跳过，不补播，进度标记为「略过」 |

**断电恢复是唯一允许弹询问的场景**（因为用户完全失去上下文，必须知道状态）。

### 3.6 需求 6：跨手机平台 + 桌面端

**技术选型（关键：能用一套代码就一套）：**

```
┌─────────────────────────────────────────┐
│  共享核心（TypeScript，零平台依赖）        │
│  - ritual library / scheduler / state     │
│  - audio synthesis (WebAudio API)         │
│  - TTS narration (Web Speech / 云端)      │
└─────────────────────────────────────────┘
        │            │            │
   ┌────▼────┐  ┌────▼────┐  ┌────▼────┐
   │ PWA     │  │ iOS     │  │ Android  │
   │ (主战场) │  │ (Capacitor│ │ (Capacitor│
   │          │  │  原生壳) │  │  原生壳)  │
   └─────────┘  └─────────┘  └─────────┘
        │
   ┌────▼────────────────────────────┐
   │ 桌面端（Electron / Tauri）         │
   │ - 复用共享核心                     │
   │ - 后台常驻 + 系统级闹钟            │
   └─────────────────────────────────┘
```

**为什么 PWA 优先：**

- 桌面端（macOS/Windows）PWA 支持系统级通知 + 后台定时器
- 手机 PWA 支持 WebAudio、后台音频（iOS 需配合 PWA 安装 + `playsinline`）
- 一次开发，三端可用

**但 PWA 在后台唤醒不可靠**，所以：

- **Android**：用 Capacitor + 原生 `AlarmManager` + `ForegroundService`（精确闹钟 + 前台服务保活 + 通知渠道设为"无声"）
- **iOS**：用 Capacitor + `UNUserNotificationCenter` 本地通知 + `BGTaskScheduler` + 音频会话（`UIBackgroundModes: audio`）
- **桌面**：Electron + 系统 Notification + `setTimeout` + 系统级 Timer（macOS `UNUserNotificationCenter`，Win 托盘）

**同步方案：**

- 本地优先（SQLite/IndexedDB），断网可用
- 同步：家庭共享用 **WebRTC + 本地 WebSocket 信令**（无需服务器）；跨设备个人数据用 **iCloud/Google Drive 导出 JSON** 或自建轻量后端
- 禅仪库版本：`manifest.json` + `unit-pack-NNN.json` 增量更新，寺院主编辑 → 分享链接（.ritual 文件）→ 其他用户导入

**桌面端的独有价值：**

- 可当"法器"——大屏幕显示当前单元与角色
- 可接音响播放合成音
- 家庭模式时手机当"计时器"，桌面当"看板"

### 3.7 需求 7：熄屏时显示闹钟和下一个阶段任务

**熄屏 = 最高频使用状态**（禅修时手机必须反扣或锁屏）。

**Android 实现：**

```kotlin
// 全屏锁屏 Activity（不依赖系统时钟，而是自绘）
class ChanAlarmActivity : Activity() {
    override fun onCreate() {
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        keyguardManager.requestDismissKeyguard(this, ...)
        // 自绘闹钟界面
    }
}
```

**熄屏闹钟界面（信息极少）：**

```
┌──────────────────────────────┐
│                              │
│         05:10                │
│                              │
│      ▷ 早课香                │
│                              │
│    ┌────────────────┐        │
│    │  你：众        │        │
│    │  起香：敲木鱼  │        │
│    └────────────────┘        │
│                              │
│      ▲ 长按停止               │
│                              │
└──────────────────────────────┘
```

**iOS 实现：**

- 本地通知（`UNCalendarNotificationTrigger` 精确到秒）
- 通知内容 = 下一个单元 + 你的角色（**不用系统默认横幅样式**，用 `UNNotificationContent` + `custom sound`）
- 熄屏时系统锁屏通知即充当闹钟
- 若要"全屏闹钟"体验：`UNUserNotificationCenter` + `UIApplication.shared.isIdleTimerDisabled` + `AVAudioSession` 播放法器音

**桌面端：**

- 系统级通知 + 可选「全屏窗口置顶」
- 熄屏不适用，但**锁屏/最小化**时用系统通知

**关键：熄屏信息必须包含「下一个阶段任务」**

- 通知标题 = 下一个单元名（如「起香·报钟」）
- 副标题 = 你的角色 + 动作（如「众：香板头点地」）
- 这正好对应需求 7 的"闹钟和下一个阶段任务"两者合一

### 3.8 需求 8：启动即静音，不提示任何其他信息

**这是最需要严谨对待的需求。**

**技术实现：**

```
App 启动 (onLaunch)
  ├─ 立即：设置 AudioSession 为 .silent / mute
  ├─ 立即：注册「首次启动前的通知静默」
  ├─ 请求权限时：只请求「闹钟/通知」权限，不请求其他
  ├─ 关闭所有非必要通道：
  │    ✗ 营销推送
  │    ✗ 使用分析回传
  │    ✗ 崩溃上报（可选，本地留存）
  │    ✗ 社交/好友动态
  │    ✗ 系统建议（App 内不做任何"你可能喜欢"）
  └─ 唯一允许发出的声音：法器音（且只在单元边界）
```

**Android 侧：**

```kotlin
// 通知渠道：只建一个，IMPORTANCE=LOW，且 setSound(null, null)
val channel = NotificationChannel(
    "chan_alarm", "禅修闹钟",
    NotificationManager.IMPORTANCE_LOW   // 不弹出、不响铃
).apply {
    setSound(null, null)
    enableVibration(false)
}
```

闹钟用**独立的全屏 Activity**（ChanAlarmActivity）自己控制声音，**不走通知渠道**——这样能做到"通知静默 + 闹钟有声"的分离。

**iOS 侧：**

```swift
// 通知的 sound 用自定义短音效；静默模式由音频会话控制
try? AVAudioSession.sharedInstance().setCategory(.playback, options: [])
```

启动时 `setActive(true)` 接管音频会话，避免与其它 App 抢音频。

**「不提示任何其他信息」的完整清单（必须逐项落实）：**

| 禁止项 | 落实方式 |
|---|---|
| 营销/推广通知 | 无推送服务接入 |
| 成就/徽章 | 不做（可做成静默记录在档案页，不推送） |
| 每日提醒/签到 | 无 |
| 社交动态 | 无账号体系 |
| 系统推荐 | 不接推荐 SDK |
| 分析回传 | 默认本地；用户可导出 |
| 更新提示 | 仅在 App 内档案页显示，不弹窗 |
| 权限请求弹窗 | 只请求通知 + 闹钟，且在用户首次设置日程时才请求 |
| 「您错过了 N 个提醒」 | 主动不实现（需求 5 的克制原则） |

**唯一的信息出口：**

1. 单元边界处的法器音 + 全屏闹钟界面
2. 用户主动打开 App 时的完整界面
3. 禅修结束时的静默结算（写在档案页，不推送）

---

# 第二部分 · 详细实现规格

## 四、120 个仪轨单元完整拆解清单

### 4.1 单元编码规范

```
GRU.<类别>.<序号>.<变体标记>
例：GRU.CLK.STRIKE_FOUR_BOARDS
    GRU.BRD.UP_SB
    GRU.RSE.CALL_START
```

| 前缀 | 类别 | 中文 |
|---|---|---|
| `CLK` | 时钟类 | 引磬、钟、板、云板、梆 |
| `BRD` | 香板类 | 香板、板椎、扬板、催板 |
| `RSE` | 起止类 | 起香、止静、行起来、放腿 |
| `RIT` | 仪轨类 | 进堂、出堂、问讯、巡香 |
| `COL` | 集体类 | 普礼、请起、问讯、结座 |
| `LIF` | 生活类 | 斋食、盥洗、行脚、打坐 |

### 4.2 时钟类（CLK）· 18 个

| # | ID | 名称 | 角色 / 动作 | 结束信号 | 时长(秒) | 变体 |
|---|---|---|---|---|---|---|
| 1 | `CLK.STRIKE_FOUR_BOARDS` | 打四板 | 当值敲板四下，起床信号 | 板 ×4 | 20 | lay: 省略 |
| 2 | `CLK.STRIKE_FIVE_BOARDS` | 打五板 | 当值敲板五下，煞尾 | 板 ×5 | 25 | lay: 省略 |
| 3 | `CLK.STRIKE_THREE_BOARDS` | 打三板 | 敲板三下 | 板 ×3 | 18 | — |
| 4 | `CLK.STRIKE_ONE_BOARD` | 打一下板 | 敲板一下（催） | 板 ×1 | 8 | — |
| 5 | `CLK.DRAW_YU` | 打抽解 | 当值敲鱼板一下，抽解 | 鱼板 ×1 | 10 | — |
| 6 | `CLK.DRAW_YU_TWO` | 打抽解二下 | 鱼板 ×2 | 鱼板 ×2 | 14 | — |
| 7 | `CLK.GONG_INDICATE` | 引磬 | 磬一响，知止 | 磬 ×1 | 30 | — |
| 8 | `CLK.GONG_THREE` | 引磬三下 | 磬三下，请起/开静 | 磬 ×3 | 45 | — |
| 9 | `CLK.GONG_NINE` | 引磬九下 | 磬九下（集众） | 磬 ×9 | 90 | lay: 磬 ×1 |
| 10 | `CLK.BELL_REPORT` | 报钟 | 钟声一遍，报时 | 钟 ×1(长) | 60 | — |
| 11 | `CLK.BELL_THREE` | 三钟 | 钟三下为一组（交三接） | 钟 ×3 | 50 | — |
| 12 | `CLK.TWO_BOARD_ONE_BELL` | 二板一钟 | 报二板一钟（放参） | 钟 ×1 | 55 | — |
| 13 | `CLK.CLOUD_THREE` | 云板三下（叫香） | 维那套打三下叫香 | 板 ×3(间隔) | 40 | — |
| 14 | `CLK.CLOUD_ONE` | 板一下 | 敲一下叫香 | 板 ×1 | 10 | — |
| 15 | `CLK.BANG_DAO` | 梆声 | 开晚殿/煞尾 | 梆 ×2 | 20 | — |
| 16 | `CLK.BANG_NIGHT` | 夜巡梆 | 夜巡梆声 | 梆 ×1 | 15 | lay: 省略 |
| 17 | `CLK.WOODFISH_ONE` | 木鱼一下 | 敲木鱼一下 | 木鱼 ×1 | 8 | — |
| 18 | `CLK.WOODFISH_TWO` | 木鱼二下 | 起香信号 | 木鱼 ×2 | 12 | lay: 木鱼 ×1 |

### 4.3 香板类（BRD）· 22 个

| # | ID | 名称 | 角色 / 动作 | 结束信号 | 时长 | 变体 |
|---|---|---|---|---|---|---|
| 19 | `BRD.UP_SB` | 卓香板 | 众横持香板于白砖 | 板叩 ×1 | 12 | — |
| 20 | `BRD.PLAIN_SB` | 平放香板 | 抚膝平放 | 静音 | 8 | — |
| 21 | `BRD.YANG_BAN` | 扬板 | 举香板至眉 | 板叩 ×1 | 10 | — |
| 22 | `BRD.CUEI_BAN` | 催板 | 敲催板二下 | 板 ×2 | 14 | — |
| 23 | `BRD.STRIKE_GRID` | 敲格子 | 板椎击格一下 | 硬木 ×1 | 8 | — |
| 24 | `BRD.GRID_THREE` | 悦众敲三下 | 门外敲格三下 | 硬木 ×3 | 18 | — |
| 25 | `BRD.SB_TOUCH_GROUND` | 香板点地 | 众头点地 | 静音 | 6 | — |
| 26 | `BRD.SB_DOWN` | 香板放下 | 放香板于地 | 静音 | 6 | — |
| 27 | `BRD.SB_UP_FROM_GROUND` | 举香板 | 板离地 | 板叩 ×1 | 8 | — |
| 28 | `BRD.XUN_XIANG` | 巡香 | 举香板巡行 | 静音 | 180 | lay: 60 |
| 29 | `BRD.BAN_ZHU` | 板椎横持 | 板椎横放膝上 | 静音 | 6 | — |
| 30 | `BRD.BAN_ZHU_HOLD` | 持板椎候 | 板椎在手候命 | 静音 | 60 | — |
| 31 | `BRD.SB_CROSS` | 交叉递香板 | 两手交接香板 | 静音 | 10 | — |
| 32 | `BRD.SB_HANDOVER` | 交香板 | 交于左手 | 静音 | 8 | — |
| 33 | `BRD.SB_ROUND` | 打个圆相 | 香板绕一圆相 | 静音 | 6 | — |
| 34 | `BRD.SB_TO_ALTAR` | 指香桌 | 指向香桌 | 静音 | 5 | — |
| 35 | `BRD.SB_TOUCH_ALTAR` | 抚佛龛 | 抚佛凳二指竖 | 静音 | 5 | — |
| 36 | `BRD.SB_ON_SEAT` | 香板置座 | 放座位后 | 静音 | 6 | — |
| 37 | `BRD.JING_CE` | 警策 | 和尚/班首下香板 | 板叩 ×1 | 10 | — |
| 38 | `BRD.JING_CE_FOLLOW` | 挨后警策 | 警策后回位 | 静音 | 30 | — |
| 39 | `BRD.FAN_CIRCLE` | 绕佛扇形 | 拨开对面站立 | 静音 | 40 | — |
| 40 | `BRD.TWO_HANDS` | 两手分持 | 双手平持香板 | 静音 | 8 | — |

### 4.4 起止类（RSE）· 26 个

| # | ID | 名称 | 角色 / 动作 | 结束信号 | 时长 | 变体 |
|---|---|---|---|---|---|---|
| 41 | `RSE.CALL_START` | 维那喊起 | 维那："某某支香，打起精神来" | 语声 | 15 | lay: 语声（仅主修者） |
| 42 | `RSE.ANSWER_START` | 众答"起" | 众："起——" | 语声 | 8 | lay: 省略 |
| 43 | `RSE.CALL_WALK` | 喊"行起来" | 维那："行起来" | 语声 | 10 | — |
| 44 | `RSE.ANSWER_WALK` | 众起行香 | 众起身 | 静音 | 10 | — |
| 45 | `RSE.STOP_SILENCE` | 止静 | 当值敲木鱼止静 | 木鱼 | 10 | — |
| 46 | `RSE.RELEASE_LEGS` | 放腿下位 | 众人放腿下位 | 静音 | 10 | — |
| 47 | `RSE.SIT_PAD` | 收蒲团坐 | 收蒲团盘腿坐 | 静音 | 30 | lay: 坐垫坐 |
| 48 | `RSE.PAD_UP` | 蒲团归位 | 蒲团归位 | 静音 | 8 | lay: 省略 |
| 49 | `RSE.STAND_DING` | 站丁字步 | 脚站丁字步 | 静音 | 8 | — |
| 50 | `RSE.FRONT_BACK_EIGHT` | 前八后二 | 立定时站位 | 静音 | 6 | — |
| 51 | `RSE.LEGS_CROSSED` | 两脚交叉 | 站立相随 | 静音 | 8 | lay: 省略 |
| 52 | `RSE.BOW_HAND` | 合掌 | 两手垂直合掌 | 静音 | 6 | lay: 省略 |
| 53 | `RSE.TWO_BOWS` | 两拜 | 礼佛两拜 | 静音 | 20 | lay: 一拜 |
| 54 | `RSE.THREE_BOWS` | 三拜 | 礼佛三拜 | 静音 | 30 | lay: 一拜 |
| 55 | `RSE.PROSTRATE` | 顶礼 | 顶礼和尚 | 静音 | 25 | lay: 省略 |
| 56 | `RSE.ONE_BOW_ANSWER` | 一拜问讯 | 拜后问讯 | 静音 | 12 | — |
| 57 | `RSE.ASK_INFORMATION` | 问讯 | 问讯（合掌，原书为手势非口头） | 静音 | 10 | — |
| 58 | `RSE.ANSWER_INFORMATION` | 还礼 | 对方点头还礼 | 静音 | 8 | — |
| 59 | `RSE.SIT_STRAIGHT` | 端身正坐 | 坐身端正 | 静音 | 10 | — |
| 60 | `RSE.HAND_MUDRA` | 弥陀印 | 手捧弥陀印 | 静音 | 8 | lay: 搓手 |
| 61 | `RSE.LEGS_TWO_AND_HALF` | 两把半 | 敷腿两衣角 | 静音 | 10 | lay: 省略 |
| 62 | `RSE.LOWER_HEAD` | 低头 | 低头（不得昂脑） | 静音 | 6 | lay: 省略 |
| 63 | `RSE.RISE_FROM_SEAT` | 从座起 | 起前身 | 静音 | 8 | — |
| 64 | `RSE.SIT_UP_STRAIGHT` | 竖脊 | 脊背直立 | 静音 | 8 | lay: 靠椅 |
| 65 | `RSE.COVER_EYES` | 覆目 | 覆目垂看 | 静音 | 10 | lay: 闭目 |
| 66 | `RSE.WAIT_SIGNAL` | 候命 | 候当值信号 | 静音 | 120 | — |

### 4.5 仪轨类（RIT）· 24 个

| # | ID | 名称 | 角色 / 动作 | 结束信号 | 时长 | 变体 |
|---|---|---|---|---|---|---|
| 67 | `RIT.ENTER_HALL` | 进堂 | 次第而行入堂 | 静音 | 30 | lay: 就座 |
| 68 | `RIT.LEAVE_HALL` | 出堂 | 次第而出 | 静音 | 25 | — |
| 69 | `RIT.RETURN_HALL` | 回堂 | 绕佛回堂 | 静音 | 30 | — |
| 70 | `RIT.SILK_CURTAIN` | 放帘 | 监值放帘 | 木质声 | 10 | — |
| 71 | `RIT.OPEN_CURTAIN` | 挂帘 | 监值挂帘 | 木质声 | 10 | — |
| 72 | `RIT.CLOSE_DOOR` | 关门 | 掩门 | 门声 | 8 | lay: 省略 |
| 73 | `RIT.OPENDOOR` | 开门 | 开门 | 门声 | 8 | lay: 省略 |
| 74 | `RIT.CARRY_PU` | 提蒲团 | 提蒲团随行 | 静音 | 12 | lay: 省略 |
| 75 | `RIT.PICKUP_SB` | 取香板 | 取香板在手 | 静音 | 10 | — |
| 76 | `RIT.HANG_SB` | 挂香板 | 香板挂于壁 | 静音 | 8 | lay: 省略 |
| 77 | `RIT.MOVE_PAD` | 移棕蒲团 | 向上移蒲团 | 静音 | 8 | lay: 省略 |
| 78 | `RIT.ROLL_MAT` | 卷棕垫 | 卷起棕垫 | 静音 | 8 | lay: 省略 |
| 79 | `RIT.ROLL_CURTAIN` | 卷帘子 | 卷起帘子 | 静音 | 10 | lay: 省略 |
| 80 | `RIT.LAMP_OFF` | 放灯 | 放灯下 | 静音 | 8 | lay: 省略 |
| 81 | `RIT.INCENSE_LIGHT` | 点香 | 点三支香 | 静音 | 30 | lay: 一支 |
| 82 | `RIT.BURN_REMAINS` | 香下炉 | 香下炉 | 静音 | 10 | lay: 省略 |
| 83 | `RIT.HANDOVER_TOKEN` | 交牌 | 移交当值牌 | 静音 | 10 | lay: 省略 |
| 84 | `RIT.WALK_CIRCLE` | 走圈子 | 顺圈子行 | 脚步 | 300 | lay: 60 |
| 85 | `RIT.WALK_CIRCLE_TWO` | 走两圈 | 走两个圈子 | 脚步 | 180 | lay: 40 |
| 86 | `RIT.WALK_CIRCLE_FOUR` | 走四圈 | 走四个圈子 | 脚步 | 360 | lay: 80 |
| 87 | `RIT.WALK_CIRCLE_SIX` | 走六圈 | 走六个圈子 | 脚步 | 540 | lay: 120 |
| 88 | `RIT.BACK_TO_BASE` | 归本位 | 归本位站定 | 静音 | 10 | — |
| 89 | `RIT.LEAVE_PLACE` | 下位巡香 | 离位而行 | 静音 | 60 | lay: 省略 |
| 90 | `RIT.EXAMINE_HAIR` | 整衣 | 拂整衣物 | 静音 | 12 | lay: 省略 |

### 4.6 集体类（COL）· 16 个

| # | ID | 名称 | 角色 / 动作 | 结束信号 | 时长 | 变体 |
|---|---|---|---|---|---|---|
| 91 | `COL.ALL_BOW` | 普礼一拜 | 众人同拜 | 静音 | 25 | lay: 点头 |
| 92 | `COL.NO_BOW` | 不拜 | 当值不拜 | 静音 | 5 | lay: 省略 |
| 93 | `COL.INVITE_UP` | 请起 | 维那请众起身（原书：听引磬一下起身） | 磬 ×1 | 10 | — |
| 94 | `COL.FORM_ORDER` | 排班 | 依序站位 | 静音 | 30 | — |
| 95 | `COL.TWO_SIDES` | 分两边 | 分两边站 | 静音 | 12 | lay: 省略 |
| 96 | `COL.SIT_TWO_SIDES` | 两边坐 | 两边挂腿子坐 | 静音 | 15 | — |
| 97 | `COL.ASK_LEAD` | 请班首 | 请首座和尚（原书无此口头句） | 静音 | 12 | lay: 省略 |
| 98 | `COL.PASS_TOKEN` | 递香板 | 传香板 | 静音 | 15 | — |
| 99 | `COL.RECEIVE_TOKEN` | 接香板 | 接香板 | 静音 | 12 | — |
| 100 | `COL.THREE_BOWS_UP` | 上堂三拜 | 顶礼三拜 | 静音 | 30 | lay: 一拜 |
| 101 | `COL.SIT_CLOSE` | 亲近 | 就近而坐 | 静音 | 15 | lay: 省略 |
| 102 | `COL.STAND_BY_ROLE` | 依位 | 各归本位 | 静音 | 20 | — |
| 103 | `COL.WAIT_ORDER` | 候众齐 | 等大众齐 | 静音 | 40 | — |
| 104 | `COL.COUNT_HEAD` | 点数 | 维那点数人数 | 语声 | 20 | lay: 省略 |
| 105 | `COL.ASK_ANSWER` | 请答 | 班首应答（原书无单字应答） | 静音 | 30 | lay: 省略 |
| 106 | `COL.LEAVE_TOGETHER` | 一同出堂 | 众随维那出 | 静音 | 25 | — |

### 4.7 生活类（LIF）· 14 个

| # | ID | 名称 | 角色 / 动作 | 结束信号 | 时长 | 变体 |
|---|---|---|---|---|---|---|
| 107 | `LIF.WASH` | 盥洗 | 洗漱如厕 | 水声 | 120 | lay: 60 |
| 108 | `LIF.MEAL` | 斋食 | 过堂吃饭 | 静音 | 900 | — |
| 109 | `LIF.DRINK_TEA` | 吃茶 | 随缘吃茶 | 静音 | 300 | lay: 120 |
| 110 | `LIF.CUP_WATER` | 斟茶 | 分东西两边斟茶 | 水声 | 120 | lay: 省略 |
| 111 | `LIF.CUP_PICKUP` | 散杯子 | 护七散杯子 | 静音 | 90 | lay: 省略 |
| 112 | `LIF.SNACK` | 吃点 | 吃点心 | 静音 | 240 | lay: 120 |
| 113 | `LIF.COLD_WATER` | 开水 | 冲开水 | 水声 | 180 | lay: 省略 |
| 114 | `LIF.SLEEP` | 睡眠 | 养息 | 静音 | 600 | — |
| 115 | `LIF.WALK_OUT` | 行脚 | 出外行脚 | 脚步 | 1800 | — |
| 116 | `LIF.SIT_ZAZEN` | 坐禅 | 静坐 | 静音 | 1800 | lay: 600 |
| 117 | `LIF.STAND_ZAZEN` | 站禅 | 站立参究 | 静音 | 900 | lay: 省略 |
| 118 | `LIF.WASH_BOWL` | 洗碗 | 收拾碗筷 | 静音 | 180 | lay: 省略 |
| 119 | `LIF.FOLD_ROBE` | 叠被 | 叠好被单 | 静音 | 120 | lay: 省略 |
| 120 | `LIF.SLEEP_IN` | 放参 | 铺棕垫、挂腿坐 | 静音 | 60 | — |

---

## 五、法器音效合成参数表

### 5.1 合成引擎架构

```
AudioEngine
  ├─ VoiceBus     ← 人声旁白（TTS，独立增益）
  ├─ RitualBus    ← 法器音（合成，独立增益）
  └─ AmbienceBus  ← 环境（雨/风/钟余韵）
```

三条总线独立，便于"只听法器不听旁白"的家庭模式。

### 5.2 合成参数

| 音效 ID | 合成方式 | 核心参数 | 包络 | 滤波 | 混响 |
|---|---|---|---|---|---|
| `woodfish` | 带通噪声 + 阻尼正弦 | 中心 180Hz，Q=8 | A 3ms / D 90ms | BP 180Hz | 0.08 |
| `board`（板） | 窄带噪声脉冲 | 中心 620Hz，Q=12 | A 1ms / D 120ms | BP 620Hz | 0.10 |
| `board_soft` | 同上 + 低频体 | 190Hz 基音 | A 2ms / D 180ms | BP 620 + LP | 0.12 |
| `hardwood`（板椎） | 短噪声 | 1.8kHz，Q=20 | A 0.5ms / D 45ms | HP 1.2kHz | 0.05 |
| `fish`（鱼板） | 双脉冲方波 | 1.15kHz + 1.9kHz | A 1ms / D 60ms | — | 0.07 |
| `bell`（钟） | 3 失谐正弦 | 220 / 443 / 887Hz（失谐 ±0.7%） | A 8ms / D 4.2s | — | 0.25 |
| `bell_far` | 同上 + LP | LP 2.5kHz | A 8ms / D 6s | LP | 0.35 |
| `qing`（磬） | FM 金属 | C=880Hz, M=1.414, I=320 | A 6ms / D 3.5s | HP 400 | 0.30 |
| `qing_soft` | FM + 弱化 | I=180 | A 6ms / D 2.6s | HP 400 | 0.30 |
| `bang`（梆） | 双方波脉冲 | 780Hz，间隔 180ms | A 1ms / D 70ms | — | 0.09 |
| `door` | 低频瞬态 + 噪声 | 90Hz + 宽带 | A 2ms / D 260ms | LP 1.2kHz | 0.14 |
| `curtain` | 摩擦噪声 | 2kHz 缓变 | A 80ms / D 500ms | BP 2kHz | 0.12 |
| `water` | 滤波噪声包络 | 随机脉冲 | 多段 A 20ms | BP 1.5kHz | 0.10 |
| `footstep` | 低频冲击 | 70Hz + 噪声 | A 2ms / D 90ms | LP 400 | 0.06 |
| `burn` | 火焰噪声 | 随机 | 长 | BP 800 | — |

### 5.3 声音的"身份编码"（用户无需看屏）

这是设计的核心：**不同的法器音必须能被区分并暗示动作**。

| 意图 | 音效 | 心理预期 |
|---|---|---|
| 该起 | 木鱼（干脆、向上） | 起身 |
| 该止 | 磬（悠长、渐隐） | 定住 |
| 该等 | 钟（低沉、绵长） | 知道还有多久 |
| 该注意 | 梆（硬、短促） | 收摄 |
| 该重复 | 板（干脆、中性） | 计数用 |
| 该做 | 鱼板（金属、锐） | 转换 |

**实现关键：**

- 木鱼与板区分靠 **中心频率（180 vs 620）**，不是音量
- 磬加 3.5s 尾巴，用户听到时已过 1 秒，能安心放下手机
- 钟保留 4s 余韵，让"下一阶段还有多久"有体感

### 5.4 音量与提醒强度分级

```
LEVEL.SOFT     0.25  预备音（T-3min）——"还有 3 分钟"
LEVEL.NORMAL   0.55  单元开始——法器音
LEVEL.ATTN     0.85  重要节点（开静/开示）
LEVEL.STOP     0.00  紧急停止（硬静音）
```

### 5.5 TTS 旁白参数

| 角色 | 语速 | 音调 | 句间留白 | 混响 | 音色倾向 |
|---|---|---|---|---|---|
| 维那 | 0.85 | -2 | 1200ms | 0.15 | 中低、稳 |
| 监香 | 0.80 | -6 | 800ms | 0.20 | 低沉、克制 |
| 当值 | 0.90 | -3 | 600ms | 0.10 | 干脆 |
| 和尚/班首 | 0.80 | 0 | 1500ms | 0.25 | 温厚 |
| 旁白（叙述） | 0.85 | -1 | 1000ms | 0.12 | 中性 |

**TTS 选型（离线优先）：**

- Android：`TextToSpeech` + `synthesizeToFile`（离线引擎）
- iOS：`AVSpeechSynthesizer`（离线）
- Web：`SpeechSynthesis`（离线可用性因浏览器而异）
- 离线不可用时：降级为**纯法器音 + 屏幕文字**，不阻塞流程

---

## 六、旁白脚本语料模板

### 6.1 维那（主调度）——三种句式

```
【T1 报状态 + 喊口令】
{香名}。{前置动作}，维那喊——
「{口令}」
{后续动作}。

【T2 简令（家庭/碎片模式）】
{香名}。
{口令}。

【T3 转场】
{当前单元完成后动作}。{下一个单元预告}。
```

**实例（原文直取）：**

```
T1: 晚四支香。众香板头点地，维那喊——
    「行起来。」
    众起行香，监香至门外打叫香三阵，末尾一下。

T1: 早课香，打起精神来。

T2: 晚四支香。
    起。

T3: 坐香毕。当值敲三板一钟止静，维那归位。
    次为晚六支香。
```

### 6.2 监香（冷眼）——极少开口

```
【警策】
「坐。」

【警策后仍不悔】
「再警策一次。」

【行香时】
（不出声，仅在屏显一行小字：「慢」）
```

**设计意图：监香的权威来自沉默。** 监香一开口，必是大事。

### 6.3 当值（只发声不发言）

```
（无语言，只有法器音）
```

### 6.4 和尚 / 班首（开示）

**内容直接取自《虚云老和尚法语》《一诚长老法语》原文**，按开示时段切分。

```
示例（虚云法语·开示段）：

「禅家无别法，只此一法。若识得这一法，无量庄严。」
```

```
示例（一诚长老法语·开示段）：

「今夜无人能知其去就，故云梦幻泡影耳。」
```

**开示的播放规则：**

- 开示时段 = 静坐时段的前 20% + 末尾 10%
- 一次只念一段，念完留白 3 秒
- 不用背景音乐，不用现代配乐

### 6.5 旁白生成器的三段式

```ts
function narrate(unit, persona, variant): string {
  const src = unit.roles.find(r => r.role === persona)?.utterance
  if (src) {
    // 1. 原文直取（仅人称适配）
    return adaptPronoun(src, variant)
  }
  // 2. 模板拼装（用原文词汇）
  const tmpl = TEMPLATES[persona][unit.category]
  return tmpl
    .replace('{香名}', unit.scentName)
    .replace('{动作}', unit.actionPhrase)
}
```

**人称适配规则：**

| 原文 | monastic（众） | lay（个人） | silent（无旁白） |
|---|---|---|---|
| 众香板头点地 | 众香板头点地 | 香板头点地 | （无） |
| 众起行香 | 众起行香 | 起行香 | （无） |
| 维那喊—— | 维那喊—— | （省略） | （无） |

---

## 七、编排引擎（Scheduler）

### 7.1 输入数据结构

```ts
interface ScheduleInput {
  days: number                    // 禅七天数
  dayPlans: DayPlan[]             // 每日编排
  profile: TempleProfile          // 堂规 override
  availability?: TimeWindow[]     // 家庭可用时段
  compression: number             // 0 ~ 0.6 可压缩比例
  mergePolicy: 'none' | 'family'  // 家庭合并
}

interface DayPlan {
  dayIndex: number
  scents: ScentSlot[]             // 支香
  openings: OpeningSlot[]         // 开示
  meals: MealSlot[]
  rest: RestSlot[]
}

interface ScentSlot {
  name: string                    // 早课香 / 早板香 / 早四支香 ...
  start: TimeOfDay
  length: number                  // 标称时长(秒)
  segments: SegmentPlan[]         // 内部构成
  isResolve: boolean              // 是否小解七
}

interface SegmentPlan {
  unitId: string
  variant?: string
  offset?: number                 // 相对支香开始的偏移
  duration?: number               // 覆盖标称
}
```

### 7.2 排程流程

```
STEP 1  展开单元
        DayPlan.segments → 线性 UnitEvent[]
        注入 variant（profile.override 优先）
        注入 role（profile.roleAssignments）

STEP 2  应用 profile override
        for each unit:
          if override.enabled === false → 跳过
          if override.variant → 替换 variant
          if override.duration → 覆盖
          if override.custom → 替换为自定义单元

STEP 3  计算绝对时间
        cursor = scent.start
        for each event:
          event.start = cursor
          cursor += event.duration + event.gap

STEP 4  压缩（家庭模式）
        if compression > 0:
          只压缩「可压缩单元」：行香、巡香、坐香、候命
          不压缩：起止单元（CLK.*）、起止类（RSE.*）
          压缩后仍需满足 min 约束
        if 超出 availability 窗口 → 顺延或裁剪

STEP 5  冲突检测
        - 同类单元最小间隔（如警策不可连续）
        - 坐香后必须有一次起香（不能坐在死循环）
        - 每日必须有止静
        - 家庭模式：单元不可跨越 availability 边界

STEP 6  生成闹钟
        for each event:
          preAlarm(start - 180s, 'soft', 预告音)
          startAlarm(start, unit.startSignal, 'normal')
          endAlarm(start + duration, unit.endSignal, 'normal')
        合并相邻同强度闹钟（间隔 < 10s）

STEP 7  标注熄屏信息
          title = unit.name
          subtitle = `${roleLabel}：${actionPhrase}`
```

### 7.3 家庭模式的三条压缩规则

```
RULE 1  只压长不压短
        行香 300s → 120s；坐香 1800s → 900s
        起香单元 15s 不动

RULE 2  只压静不压动
        坐香（静）可压至 40%
        行香（动）可压至 60%

RULE 3  保住骨架
        每个支香必须保留：起香 → （行香 → 坐香）* → 止静
        最小骨架 = 4 个单元
```

### 7.4 调度冲突示例

用户设定：家庭模式，3 日禅，可用时段 05:00–07:00 / 21:00–22:00

```
原编排（单日 12 支香，标称 14h20m）
压缩 45% → 7h54m
分配到两个窗口 → 每日 3h54m
结论：无法容纳 12 支香

→ 调度器自动降级：
   检测到 4 支香以上无法容纳 → 切换「精简编排」
   保留：早课香 + 午板香 + 晚四支香 + 晚课香
   提示（仅一次，在设置时）：「按你的时段，已精简为每日 4 支香」
```

### 7.5 可复用的排程伪代码

```ts
function schedule(input: ScheduleInput): SessionPlan {
  let events = expandUnits(input)
  events = applyOverrides(events, input.profile)
  events = resolveVariants(events, input.profile)

  const durations = events.map(e => effectiveDuration(e, input.compression))

  // 冲突求解（简单贪心 + 回溯）
  const fixed = events.filter(e => !isCompressible(e))
  const flexible = events.filter(e => isCompressible(e))

  let cursor = input.dayPlans[0].scents[0].start
  const placed = []
  for (const e of events) {
    if (!isCompressible(e)) {
      placed.push({ ...e, start: cursor })
      cursor += effectiveDuration(e, input.compression) + gapAfter(e)
    } else {
      const d = effectiveDuration(e, input.compression)
      if (violatesAvailability(cursor, cursor + d, input.availability)) {
        const next = nextAvailableStart(cursor, input.availability)
        placed.push({ ...e, start: next })
        cursor = next + d + gapAfter(e)
      } else {
        placed.push({ ...e, start: cursor })
        cursor += d + gapAfter(e)
      }
    }
  }
  return buildPlan(placed, input)
}
```

---

## 八、熄屏全屏闹钟实现

### 8.1 Android

```kotlin
// AndroidManifest.xml
<activity
    android:name=".ChanAlarmActivity"
    android:showOnLockScreen="true"
    android:turnScreenOn="true"
    android:showWhenLocked="true"
    android:excludeFromRecents="true"
    android:launchMode="singleInstance"
    android:taskAffinity=".chan"
    android:configChanges="screenSize|orientation|screenLayout|keyboardHidden"
    android:theme="@style/ChanAlarmTheme" />

<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
<uses-permission android:name="android.permission.USE_FULL_SCREEN_INTENT" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
```

```kotlin
class ChanAlarmActivity : Activity() {

    private var engine: RitualAudioEngine? = null
    private var scheduler: AlarmScheduler? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setShowWhenLocked(true)
        setTurnScreenOn(true)

        if (Build.VERSION.SDK_INT >= 30) {
            setTurnScreenOn(true)
            keyguardManager.requestDismissKeyguard(this, null)
        }

        // 读取当前待执行单元
        val unit = UnitRepository.loadPending(this)
        render(unit)

        // 播放法器音（不依赖通知渠道，自己控制）
        engine = RitualAudioEngine(this)
        engine.play(unit.startSignal.audio, LEVEL.NORMAL)

        // 精确闹钟调度下一个
        scheduler = AlarmScheduler(this)
        scheduler.scheduleNext(unit)
    }

    override fun onDestroy() {
        engine?.release()
        super.onDestroy()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        // 紧急停止：长按任意硬件键 3 秒
        if (event.repeatCount >= 6 && isEmergencyKey(keyCode)) {
            EmergencyStop.trigger(this)
            return true
        }
        return super.onKeyDown(keyCode, event)
    }
}
```

### 8.2 熄屏闹钟界面（Compose）

```kotlin
@Composable
fun ChanAlarmScreen(
    unit: PendingUnit,
    onPause: () -> Unit,
    onStop: () -> Unit,
) {
    Box(
        Modifier
            .fillMaxSize()
            .background(Color.Black)
            .systemGestureExtras()
            .pointerInput(Unit) {
                detectTapGestures(
                    onLongPress = { onStop() },
                    onDoubleTap = { onPause() },
                    onTap = { /* 确认开始 */ }
                )
            }
    ) {
        Column(
            Modifier.align(Alignment.Center),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // 时间
            Text(
                formatClock(unit.startAt),
                fontSize = 64.sp,
                color = Color(0xFFE8E0D0),
                fontFamily = FontFamily.Serif
            )

            Spacer(Modifier.height(32.dp))

            // 下一个阶段任务
            Text(
                unit.name,                     // "起香·报钟"
                fontSize = 28.sp,
                color = Color(0xFFC0B49A)
            )

            Spacer(Modifier.height(16.dp))

            // 角色分工
            Box(
                Modifier
                    .border(1.dp, Color(0xFF4A4236), RoundedCornerShape(6.dp))
                    .padding(horizontal = 28.dp, vertical = 16.dp)
            ) {
                Column {
                    Text("你：${unit.myRole}", fontSize = 20.sp, color = Color(0xFFE8E0D0))
                    Spacer(Modifier.height(6.dp))
                    Text(unit.myAction, fontSize = 16.sp, color = Color(0xFF9A8E78))
                    Spacer(Modifier.height(10.dp))
                    Text("信号：${unit.signalLabel}", fontSize = 14.sp, color = Color(0xFF6B6152))
                }
            }

            Spacer(Modifier.height(48.dp))

            Text("长按停止", fontSize = 13.sp, color = Color(0xFF4A4236))
        }
    }
}
```

**配色（重要）**：全部为低饱和暗色（`#E8E0D0` 米白 / `#C0B49A` 灰褐 / `#4A4236` 深褐），**不使用纯白高亮**——强光会破坏暗环境下的禅修状态，也不刺眼。

### 8.3 iOS

```swift
// 精确到秒的本地通知
func scheduleUnitAlarm(_ unit: PendingUnit) {
    let content = UNMutableNotificationContent()
    content.title = unit.name                     // "起香·报钟"
    content.body = "\(unit.myRole)：\(unit.myAction)"  // "众：香板头点地"
    content.categoryIdentifier = "CHAN_UNIT"
    content.interruptionLevel = .passive          // 静音横幅，仅震动可选
    content.sound = nil                            // 声音由音频会话自行播放
    content.userInfo = ["unitId": unit.id]

    let interval = unit.startAt.timeIntervalSinceNow
    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, interval), repeats: false)
    UNUserNotificationCenter.current().add(
        UNNotificationRequest(identifier: "chan-\(unit.id)", content: content, trigger: trigger)
    )
}
```

**iOS 熄屏全屏：** 需在 App 内用 `AVAudioSession` 持续播放静音音轨以保持后台执行：

```swift
// 保持后台活跃（播放极低音量循环）
let session = AVAudioSession.sharedInstance()
try? session.setCategory(.playback, mode: .default, options: [])
try? session.setActive(true)
```

> ⚠️ 审核提示：App Store 对"仅为保持闹钟而后台播放"有审核风险。缓解方案：使用 `BGTaskScheduler` + `UNUserNotificationCenter` 组合，音频仅在用户明确允许"全屏闹钟"时启用（作为可选功能，默认关闭）。

### 8.4 桌面端（Electron）

```javascript
// main.js
const { Notification, app, BrowserWindow } = require('electron')

function notifyUnit(unit) {
  const n = new Notification({
    title: unit.name,
    body: `${unit.myRole}：${unit.myAction}`,
    silent: true,            // 系统不发声，声音由应用自己播
    timeoutType: 'never',
    actions: [
      { text: '开始', click: () => ipc.emit('unit-start', unit.id) },
      { text: '暂停', click: () => ipc.emit('unit-pause', unit.id) },
    ]
  })
  n.on('click', () => focusUnitWindow())
  n.show()
}
```

**桌面端额外能力：**

- **看板模式**（全屏无边框）：大字显示当前单元、角色、计时环、下一单元
- **法器模式**：窗口只显示一个巨大的磬/木鱼图标 + 倒计时，音响播放合成音
- **家庭中央控制台**：多个成员的手机/桌面同步到同一房间的状态

### 8.5 熄屏时的下一个任务预告（滚动播报）

熄屏锁屏通知通常只能显示 2 行。可用**分阶段更新通知**：

```
T-3min  → 通知A：「晚四支香 · 众 · 香板头点地」
T-0     → 通知B（替换A）：「行起来 · 众 · 起行香」
T+30s   → 通知C（替换B）：「监香至门外打叫香三阵」
```

Android 用 `NotificationManager.notify(sameId, ...)` 更新同一条通知。
iOS 用 `UNUserNotificationCenter` 的 `add` 同 identifier 替换。

---

## 九、静音策略（需求 8）落地

### 9.1 启动即静音

```typescript
// src/core/silence.ts
export async function engageSilence() {
  // 1. 音频会话：只允许本 App 播放
  await AudioSession.request({
    category: 'playback',      // 非 ambient，不与其它 App 混音
    mode: 'default',
    silent: true,              // 初始静音
    duckOthers: true,
  })

  // 2. 关闭一切非必要通知渠道
  await PushChannels.disableAllExcept(['chan_unit'])

  // 3. 通知渠道：静音、低优先级、不震动
  await PushChannels.ensure({
    id: 'chan_unit',
    importance: 'LOW',         // 不横幅弹出
    sound: null,
    vibration: false,
    lights: false,
  })

  // 4. 关闭分析回传
  Analytics.setEnabled(false)   // 默认本地存储

  // 5. 系统级：屏蔽建议与通知（非持久）
  await OS.quietMode(true)      // iOS: Guided Access 提示 / Android: 请求勿扰
}
```

### 9.2 通知权限的最小化时机

```
❌ 首次启动就请求通知权限
✅ 用户点「开始第一日禅修」时才请求

理由：用户在设置阶段还没有任何待办，此时弹权限框没有上下文，
      成功率低且显得冒犯。放在"确认日程"之后，请求转化率最高。
```

### 9.3 唯一允许的信息出口清单（可审计）

```typescript
export const ALLOWED_CHANNELS = [
  {
    id: 'chan_unit',
    kind: 'alarm',
    // 仅在单元边界触发，携带单元信息
    allowed: true,
    sound: 'ritual',            // 法器音
    escalate: false,            // 不升级为重要
  },
]

export const FORBIDDEN = [
  'marketing', 'achievement', 'streak', 'social',
  'recommendation', 'onboarding_nudge', 'daily_reminder',
  'update_notice', 'crash_remote', 'analytics',
]
```

### 9.4 "不提示任何其他信息"的具体界面约束

| 场景 | 禁止 | 允许 |
|---|---|---|
| App 打开 | 首页推送卡片、"今日建议"、"继续上次" | 当前会话状态 |
| 会话中 | 任何横幅、Toast、评分弹窗 | 全屏闹钟界面 |
| 单元执行中 | 屏幕常亮提醒（除非用户开） | 熄屏运行 |
| 禅修结束 | 成就解锁、分享邀请、连续天数 | 静默结算（写入档案页） |
| 长时间未打开 | 回来提醒、签到催促 | 无（打开即见当前状态） |
| 权限被拒 | 反复弹窗 | 一次提示后不再问 |

### 9.5 紧急停止的实现

```typescript
// 长按 3 秒 / 耳机拔出 / 音量键长按
export async function emergencyStop() {
  await AudioEngine.hardMute()          // 增益归零，立即
  await Session.pause('emergency')      // 保留 cursor
  await UI.showMinimalBlack()           // 纯黑 + "已停"
  // 不播任何提示音，不写日志通知，不弹窗
}
```

**"已停"画面：**

```
┌──────────────────────┐
│                      │
│                      │
│                      │
│                      │
│      已 停           │
│                      │
│                      │
│   长按 3 秒恢复      │
│                      │
└──────────────────────┘
```

纯黑背景，灰褐色小字。没有"确定退出吗"，没有"您的进度已保存"。

---

## 十、中断与恢复的完整状态机

### 10.1 状态定义

```typescript
type SessionPhase =
  | 'idle'          // 未开始
  | 'armed'         // 预备期（T-3min 到 T-0）
  | 'active'        // 单元执行中
  | 'settling'      // 归位期（15s）
  | 'paused'        // 用户暂停
  | 'interrupted'   // 系统打断
  | 'emergency'     // 紧急停止
  | 'completed'
```

### 10.2 转移表

| 从 | 事件 | 到 | 行为 |
|---|---|---|---|
| `idle` | 到达首个闹钟 | `armed` | 播放预备音（全屏闹钟界面） |
| `armed` | 到达开始时间 | `active` | 播放法器音，开始计时 |
| `armed` | 用户点"开始" | `active` | 立即开始 |
| `armed` | 用户暂停 | `paused` | 静音 |
| `active` | 到达结束时间 | `settling` | 播放归位音，显示下个单元 |
| `active` | 系统打断 | `interrupted` | 静默暂停，**不发通知** |
| `interrupted` | 打断结束 | `active` | 静默恢复，无提示 |
| `any` | 紧急停止 | `emergency` | 硬静音 + 纯黑 |
| `emergency` | 长按恢复 | `armed` | 恢复归位音 |
| `paused` | 恢复 | `armed` | 恢复当前单元的预备 |
| `settling` | 归位期结束 | `armed` | 下一个单元预备 |
| `any` | 全部单元完成 | `completed` | 静默结算 |

### 10.3 恢复策略（关键：不补播）

```typescript
async function resume() {
  const s = await Session.load()
  const now = Date.now()

  // 找到当前应处位置
  const target = s.plan.units.findLast(u => u.start <= now) ?? s.plan.units[0]

  // 若已跨过多个单元，静默跳过，不提示
  const skipped = s.plan.units.filter(u => u.end < now && u.id !== target.id)
  if (skipped.length > 0) {
    await Session.markSkipped(skipped.map(u => u.id))
    // ❌ 不显示"您错过了 N 个提醒"
    // ✅ 只在结算时显示一行统计
  }

  // 恢复：直接进入目标单元
  await UI.showMinimalBlack()
  await AudioEngine.play(target.startSignal.audio, LEVEL.SOFT)
  await Session.setCursor(target)
  await UI.transitionTo(target)
}
```

**恢复后的显示（极简）：**

```
┌──────────────────────┐
│                      │
│      晚四支香         │
│                      │
│   众：起行香          │
│                      │
│      [继续]           │
│                      │
└──────────────────────┘
```

无"错过提醒"提示，无统计弹窗。

### 10.4 突发情况处理表

| 情况 | 检测 | 行为 | 恢复 |
|---|---|---|---|
| 来电 | `TelephonyCallback` / `CXCallObserver` | L2 静默暂停 | 通话结束自动恢复 |
| 其它 App 前台 | `onPause` (Activity) | L2 静默暂停 | 回到前台自动恢复 |
| 耳机拔出 | `AudioManager` broadcast | L2 | 插回不自动恢复（避免误触） |
| 物理覆盖传感器 | `Sensor.TYPE_PROXIMITY` | 保持运行 | — |
| 闹钟被系统清除 | `BootReceiver` 重排 | — | 重启后恢复 |
| 应用被杀 | 持久化 cursor | — | 冷启动询问一次 |
| 系统低电量 | `ACTION_BATTERY_LOW` | 不提示，仅静默缩短振幅 | — |
| 设备重启 | `BOOT_COMPLETED` | 重排全部闹钟 | — |

**冷启动询问（唯一允许的弹窗）：**

```
┌──────────────────────┐
│                      │
│   继续「三七 · 第二日」？ │
│                      │
│      [继续]  [结束]    │
│                      │
└──────────────────────┘
```

理由：进程被杀是用户完全失去上下文的状态，必须告知。其余情况都不需要。

---

## 十一、数据模型完整版

### 11.1 单元库（版本化）

```typescript
interface RitualLibrary {
  version: string            // "2024.01"
  units: RitualUnit[]
  profiles: TempleProfile[]
  packs: UnitPack[]          // 增量包
}

interface UnitPack {
  version: string
  baseVersion: string
  units: RitualUnit[]        // 新增/覆盖
  removed: string[]
}
```

### 11.2 单元

```typescript
interface RitualUnit {
  id: string
  name: string
  category: 'CLK'|'BRD'|'RSE'|'RIT'|'COL'|'LIF'
  chapter: string
  source: {
    book: '仪规'|'虚云法语'|'一诚法语'
    page?: number
    quote?: string            // 原文引文
  }
  roles: RoleAction[]
  signals: {
    start: Signal
    end: Signal
  }
  duration: { nominal: number; min: number; max: number }
  variants: Record<string, UnitVariant>
  compressible: boolean
  tags: string[]
  locked: boolean             // 寺院锁定
}

interface RoleAction {
  role: RoleId
  action: string              // 动作（原文词汇）
  utterance?: string          // 原话
  audio?: AudioId
  narrate?: 'full'|'terse'|'silent'
}

interface UnitVariant {
  name: string
  roles: RoleAction[]         // 覆盖
  duration: { nominal: number }
  signals?: { start?: Signal; end?: Signal }
  note?: string
}

interface Signal {
  audio?: AudioId
  vibration?: number          // ms
  utterance?: string
  label?: string              // 熄屏显示："木鱼二下"
}
```

### 11.3 堂规 Profile

```typescript
interface TempleProfile {
  id: string
  name: string
  temple?: string
  version: string
  description?: string

  // 覆盖规则
  overrides: UnitOverride[]
  // 角色映射
  roleMap: Partial<Record<RoleId, RoleId>>
  // 自定义单元
  customUnits: RitualUnit[]
  // 全局参数
  defaults: {
    preAlarmSeconds: number       // 预备提前量
    ambientEnabled: boolean       // 环境音（雨/风）
    voiceEnabled: boolean
    narrationLevel: 'full'|'terse'|'silent'
    compressionAllowed: number
  }
}

interface UnitOverride {
  target: string                // unitId
  enabled?: boolean
  variant?: string
  duration?: { nominal?: number; min?: number; max?: number }
  replaceWith?: string         // 换成另一个单元
  maxConsecutive?: number
}
```

### 11.4 会话与日志

```typescript
interface Session {
  id: string
  profileId: string
  libraryVersion: string
  startedAt: number
  endedAt?: number
  status: 'running'|'paused'|'stopped'|'completed'
  cursor: {
    unitIndex: number
    phase: SessionPhase
    enteredAt: number
    elapsedInUnit: number
  }
  completedUnits: string[]
  skippedUnits: string[]
  interruptions: Interruption[]
  // 静默统计
  stats: {
    totalPlanned: number
    totalDone: number
    totalSkipped: number
    sitMinutes: number
    walkMinutes: number
    bellCount: number
  }
}

interface Interruption {
  at: number
  kind: 'L1'|'L2'|'L3'
  reason: string
  resumedAt?: number
}
```

### 11.5 本地存储

```
IndexedDB (Web/PWA) / SQLite (Capacitor)
├── library/          ← 单元库（只读缓存，版本化）
│   ├── manifest.json
│   └── pack-*.json
├── profiles/         ← 堂规
├── sessions/         ← 会话与日志
├── settings/         ← 用户设置
└── export/           ← 导出 .ritual / .json
```

**导出格式（家庭/寺院分享）：**

```json
{
  "format": "chanxiu.ritual",
  "version": "1.0",
  "profile": { },
  "units": [ ],
  "schedule": { },
  "checksum": "sha256:..."
}
```

分享方式：**生成一个短链接或二维码**，另一端扫码导入。无服务器也能用（WebRTC 直连或文件传递）。

---

## 十二、界面结构

### 12.1 四个主界面

```
┌─────────────┬─────────────┬─────────────┬─────────────┐
│  此刻 (Now) │  日程       │  仪轨库     │  档案       │
│             │             │             │             │
│ 当前单元    │  今日时间轴  │  120 单元   │  历史会话   │
│ 角色分工    │  七日概览    │  搜索/筛选  │  统计       │
│ 下一个预告  │  编辑/调序   │  堂规切换   │  导入导出   │
│             │             │             │             │
│ [暂停][停止] │             │             │             │
└─────────────┴─────────────┴─────────────┴─────────────┘
```

### 12.2 "此刻"界面（会话中）

```
┌─────────────────────────────┐
│  晚四支香          第 2/12 支 │
│  ●━━━━━━━━━░░░░░░░░░░░░░░░░  │
│                             │
│         ▷  行起来           │
│                             │
│  你：众                     │
│  香板头点地                 │
│                             │
│  ─────────────────────────  │
│  下一：坐香 · 45分钟         │
│  ─────────────────────────  │
│                             │
│  [暂停]        [长按停止]   │
└─────────────────────────────┘
```

**设计约束：**

- 无数字倒计时（焦虑源），只有**进度条**
- 无"还剩 5 分钟"文字
- "下一"只显示一个，不显示队列
- 无分享、无成就、无历史入口

### 12.3 "日程"界面

```
┌─────────────────────────────┐
│  三七 · 第 2 日    [编辑]    │
├─────────────────────────────┤
│  05:00  ▪ 四板               │
│  05:03  ▪ 收蒲团坐           │
│  05:10  ▪ 起香·早课香    ← 现在 │
│  05:12  ▪ 行香               │
│  05:30  ▪ 坐香 (45分)        │
│  ...                         │
├─────────────────────────────┤
│  第3日  第4日  第5日  ...     │
└─────────────────────────────┘
```

### 12.4 "仪轨库"界面（编辑模式）

```
┌─────────────────────────────┐
│  [搜索  香板/木鱼/引磬…  ]   │
├──────────┬──────────────────┤
│ 分类      │  ⚙ 卓香板         │
│ ○ 时钟 18 │    众：横持香板于  │
│ ● 香板 22 │        白砖       │
│ ○ 起止 26 │    信号：板叩×1   │
│ ○ 仪轨 24 │    时长：12秒      │
│ ○ 集体 16 │    [变体]         │
│ ○ 生活 14 │     · monastic    │
│           │     · lay  6秒    │
│           │     · silent      │
└──────────┴──────────────────┘
```

### 12.5 深色主题（唯一主题）

```
背景    #0D0B09  （近黑，暖调）
卡片    #17140F
主文    #E8E0D0  （米白）
次文    #A89C86
分隔    #2A251D
强调    #8C7A5C  （暗金，仅用于极少数）
危险    #6B3A2A  （暗红，仅紧急停止）
```

**全部为暖调低亮度**，无纯白、无高饱和。夜间使用不刺眼，不破坏暗适应。

---

## 十三、测试策略

### 13.1 关键测试用例

| 类别 | 用例 | 期望 |
|---|---|---|
| 编排 | 3日×12支香×压缩0.45 | 单元总数不变，时长按规则缩减，骨架完整 |
| 编排 | 可用时段仅 2h | 自动降级为精简编排，提示一次 |
| 编排 | profile 禁用某单元 | 该单元及其依赖正确移除 |
| 状态机 | 在 `armed` 阶段杀进程 | 重启后询问一次，恢复到 `armed` |
| 状态机 | 在 `active` 阶段来电 | 静默暂停，通话结束自动恢复，无通知 |
| 状态机 | 长按 3 秒 | 立即硬静音 + 纯黑 + "已停" |
| 熄屏 | Android 息屏 30 分钟后闹钟触发 | 全屏闹钟亮起，法器音播放，可长按停止 |
| 熄屏 | iOS 息屏 | 锁屏通知显示单元名 + 角色 + 动作 |
| 静音 | 首次启动 | 无任何通知弹窗，无任何声音 |
| 静音 | 会话中 | 无横幅、无 Toast、无评分弹窗 |
| 静音 | 禅修结束 | 无推送通知，仅档案页有记录 |
| 音频 | 全部法器音播放 | 音量可控，可单独静音旁白保留法器 |
| 旁白 | 维那单元 | 文本含原文引号内容 |
| 跨端 | 手机中途切桌面端 | 状态一致（游标同步） |
| 家庭 | 两人同时在会话 | 各自角色独立，不互相触发 |

### 13.2 静音回归测试（每次发布必跑）

```bash
# 自动化：安装后 60 秒内不得有任何通知或声音
adb shell pm clear com.chanxiu.chan
adb install app.apk
adb shell am start -n com.chanxiu.chan/.MainActivity
sleep 60
# 断言：通知栏为空，音频轨迹无输出
```

### 13.3 计时精度

- Android：`AlarmManager.setExactAndAllowWhileIdle`，误差 < 1s
- iOS：通知系统限制在 1s 内，系统级不可保证；重要节点用本地调度 + 音频会话维持
- 桌面：`< 100ms` 精度（系统级定时器）

---

## 十四、风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 单元拆解工作量大 | M1 延期 | 先拆 30 个核心单元验证模型；单元格式可由非工程人员填写（表单） |
| iOS 后台审核风险 | 上架受阻 | 全屏闹钟做成可选开关（默认关），主路径用系统通知 |
| TTS 离线不可用 | 旁白缺失 | 降级为法器音 + 屏幕文字，不阻塞流程 |
| 用户误触紧急停止 | 中断体验 | 停止后仍保留"长按 3 秒恢复"，且不惩罚 |
| 时钟漂移 | 闹钟不准 | 用单调时钟计算 elapsed，绝对时刻用 `AlarmManager` |
| 电池优化限制 | 闹钟不准 | 引导用户关闭电池优化（设置页一次提示） |
| 版权 | 仪轨原文引用 | 《禅七仪规》文本属可引用范围；法语段落需取得授权或仅索引不全文 |

---

## 十五、M1 交付物清单（4 周）

```
第 1 周
  ☐ 单元格式定稿（JSON Schema）
  ☐ 编写《仪轨拆解工作表》（Excel/Sheets 模板）
  ☐ 拆解 30 个核心单元（起止类 + 时钟类）
  ☐ WebAudio 法器合成原型（8 个音效）

第 2 周
  ☐ 拆解剩余 90 个单元
  ☐ 音效补齐（全部 16 个）
  ☐ 状态机实现 + 单元测试
  ☐ Web 端跑通"一日禅"完整流程

第 3 周
  ☐ 编排引擎（展开/override/压缩/冲突）
  ☐ 旁白生成器 + TTS 集成
  ☐ 家庭模式（可用时段、轮值、碎片模式）
  ☐ 中断恢复 + 紧急停止

第 4 周
  ☐ Web/PWA 打磨
  ☐ 单元库编辑器（可视化）
  ☐ Profile 导入导出 + 分享
  ☐ 静音策略审计 + 自动化测试
  ☐ 内部试用（2 个真实禅七）
```

**M1 验收标准：**

1. 一个完整的 7 日禅日程，任意时刻可断电恢复，状态无损
2. 所有法器音能被用户盲听分辨（内测 5 人以上正确率 > 90%）
3. 全程 0 条非禅修通知（自动化断言）
4. 单元库可由非工程师编辑并即时生效

---

## 附录 A：需求对照索引

| 需求 | 方案章节 | 验收锚点 |
|---|---|---|
| 1 仪轨切分 + 即时组合 | §2.2、§3.1、第四章 | 120 单元库；堂规 override 实时生效 |
| 2 天数作息 → 闹钟 + 法器音 | §2.4、§3.2、第五章、第七章 | 排程输出绝对时间 + 音轨；法器音盲听可辨 |
| 3 家庭机动性 | §3.3 | lay 变体；可用时段约束；碎片模式 |
| 4 角色与语言旁白 | §2.3、§6、§6.5 | 9 执事人格；原文直取 |
| 5 随时停止与恢复 | §3.5、第十章 | 三级中断；不补播；断电恢复 |
| 6 跨平台 + 桌面端 | §3.6 | PWA + Capacitor + Electron |
| 7 熄屏显示闹钟与下一任务 | §3.7、第八章 | 全屏 Activity / 锁屏通知，含角色分工 |
| 8 启动静音 + 无其他信息 | §3.8、第九章 | 唯一信息出口清单；静音回归测试 |

## 附录 B：术语对照

| 术语 | 释义 | 出处 |
|---|---|---|
| 维那 | 禅堂主调度，喊口令、报时 | 仪轨 |
| 监香 | 巡香并警策者 | 仪轨 |
| 监值 | 管帘门、开关者 | 仪轨 |
| 当值 | 敲板木鱼、报钟者 | 仪轨 |
| 散香师 | 供茶供食、收杯子者 | 仪轨 |
| 护七 | 供具递物者 | 仪轨 |
| 香灯 | 点香供灯者 | 仪轨 |
| 司水 | 供水者 | 仪轨 |
| 夜巡 | 巡夜报更者 | 仪轨 |
| 抽解 | 鱼板一下，为动作转换信号 | 仪轨 |
| 卓香板 | 横持香板立于白砖 | 仪轨 |
| 扬板 | 举香板至眉 | 仪轨 |
| 行香 | 顺圈子行走 | 仪轨 |
| 放腿下位 | 结束坐香起立 | 仪轨 |
| 草鞋圈子 | 行香所走之圆圈 | 仪轨 |
| 两把半 | 敷腿两衣角之名相 | 仪轨 |
| 二十四支香 | 七日禅每日行坐各十二支香 | 仪规 |
| 小解七 | 一七圆满后再起一七 | 仪规 |
| 枯木龙吟 | 喻不惊不扰而自有照用 | 典故 |

---

*文档结束*
