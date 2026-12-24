# 华为应用市场 AppGallery · 上架文案（en）

> 版本：v0.1.1　·　平台：<https://appgallery.huawei.com/>
> Store field names differ between Google Play and App Store, so this file lists the fields — fill them into the matching fields of each console.

## 一、基本信息（Basic information）

| 字段 | 内容 |
| --- | --- |
| 应用名 | Chanxiu |
| 副题 | 赛博禅修 |
| 简短说明（≤ 80 字） | Turn the Zen Seven Ritual into 120 timed units — an offline practice alarm. |
| 分类 | Lifestyle（生活服务） |
| 关键词 | meditation,zen,chanxiu,daily routine,alarm,schedule,offline,buddhist practice,session timer,notes,journal,self reflection |
| 隐私政策 URL | https://www.yuezangjing.com/privacy.html |
| 许可与授权 URL | https://www.yuezangjing.com/copyright.html |
| 支持 URL | https://github.com/dazangjing/cyber_chanxiu/issues |
| 营销 URL | https://www.yuezangjing.com/chanxiu.html |
| 源码仓库 | https://github.com/dazangjing/cyber_chanxiu |
| 应用图标（分层上传） | Foreground `../assets/icon-foreground-1024.png` (1024×1024, transparent ground, mark centred) + background `../assets/icon-background-1024.png` (1024×1024, square, full-bleed solid #15130F) — upload the two files separately; do not round the corners yourself and do not add padding inside the artwork |
| 截图 | 7 phone screenshots at 1080×1920, in `../assets/` (at least 2) |

### 发布方（开发者）信息（Publisher details）

> The publisher fields of each store — fill them in under “developer profile” in the account settings. Same entity as “Yuezang”.

| 字段 | 内容 |
| --- | --- |
| 开发者名称（商店所显） | Chanxiu |
| 法定名称 | Shijinkui |
| 主体类型 | Individual (non-enterprise) |
| 法定地址 | Cuiyuan Subdistrict, Hangzhou, Zhejiang, China |
| 联系电话 | +8618806718330 |
| 电子邮箱 | yuezangjing@163.com |

## 二、完整描述（Full description）

Chanxiu is “cyber chanxiu” — it takes the Zen Seven Ritual (《禅七仪规》) apart into atomic ritual units, assembles them into an executable schedule with alarms, and makes sure the practitioner always has something to say.

No guided meditation track, no streak counter. A walkable ritual is broken into the smallest executable units, then — by the discipline (堂规) you choose — assembled into a day: a bell when it is time, silence when it is time to settle, measure in walking, standing, sitting and lying down. Within the ritual everything has its place; outside it, someone is there to answer.

◆ 120 units
The Zen Seven Ritual is dismantled entry by entry into 120 ritual units, in six kinds — beginning and ending, bell board, clock, formal practice, collective, daily life. Every unit has been checked word for word against the original text: name, order and lines reproduced unchanged, nothing rewritten or added. Not an invention of this app’s author, but the original ritual, taken apart and looked at.

◆ Two disciplines, one ritual
The Mountain Gate (山门) and the Household (家庭) are two sets of discipline; either may be chosen, and the same units are arranged into a day — the Gate follows the monastic shape, the Household the shape of practising at home. What differs is the density of the schedule, never the ritual.

◆ Thirteen voices
While the practice runs a voice keeps speaking: thirteen officiating characters speak according to the moment, drawing on the ritual itself — not comfort, not urging, only a clear statement of what is to be done.

◆ Silent assessment
When a session ends, an assessment is written silently: six dimensions measured against the classical criteria, a grade assigned, filed in the history. It records and does not compare: no push notification, no pop-up, no comparison with anyone else, a grade rather than a score, no praise or blame.

◆ A reply
A reflection may be sent out: it is routed through the built-in figure library (30 figures, 427 verbatim quotations) into a three-part reply — what is lacking and what is wrong, how to fix it, what was done well. You may also hand the deep review to a model you configure yourself: the note and the chosen figure’s material go to the service you entered, and the model answers in that voice. Who answers is yours to decide.

◆ Practice notes
Four kinds of writing, a self-rating from 1 to 5, and a recording (Web only); metadata and content are kept on the device and go on uninstall.

◆ The ledger
Entries, days, consecutive days, the questions that keep coming back, and what was left over last time — compared with no one but the person you were before.

◆ Six themes
Dawn Light (晨光), Ink Night (墨夜), Night Practice (夜修), Huangbo (黄檗), Ru Kiln (汝窑) and Deadwood (枯木) — six themes, Ink Night by default, switched in Settings.

◆ One build, five shells
Web (PWA), desktop (Electron), Android, iOS and HarmonyOS all wrap one single web build, so interface, data and rules are identical. Each shell only shows the page, registers the alarms and asks for permissions.

◆ No dependencies
Zero runtime dependencies, and the app itself makes no external request. The audio is a self-written synthesis core (16 parameterised syntheses) with no sample files in the package. Your data stays on the device: not networked, not uploaded, not tracked, gone on uninstall. No accounts, no ads, no in-app purchases, no subscriptions, no third-party SDKs (no analytics, advertising or crash reporting). The only possible outbound path is the deep review: when you enter a review service of your own, it happens on your tap — the service is yours, and so is the decision to keep it.

◆ Notice
A tool for a personal schedule and for keeping a record of oneself. It is not religious instruction, and provides no fortune-telling, divination, consecration, date selection or fundraising, nor any scripture teaching, ordination or ritual conducting.

## 三、内容分级（Content rating questionnaire）

| 问题 | 答案 |
| --- | --- |
| violence | None |
| sexuality | None |
| language | None |
| controlled_substances | None |
| gambling | None |
| user_interaction | None — no accounts, no social features, no user-to-user sharing |
| user_generated_content | None — reflections and comments never leave the device and are not shared in-app; feedback is submitted via GitHub Issues |
| location | Not collected |
| personal_info | Not collected |
| expected_rating | Everyone |

## 四、数据安全 / 隐私标签（Data safety / privacy labels）

| 字段 | 内容 |
| --- | --- |
| collected | False |
| shared | False |
| optional | The app collects no data; all data is stored on the device and removed on uninstall. The only possible transmission: when the user voluntarily uses the deep review and enters a review service of their own, the note of that session is sent to that service. The app itself makes no request of any kind. |
| encrypted_in_transit | Not applicable (the app itself transmits no personal data; if the user enters a review service, its transport is that service’s own responsibility) |
| deletable | All data is stored on the device and removed on uninstall |

## 五、审核备注（App Review Notes）

> For the reviewer — the offline nature of the app, the boundaries of its content and where the data goes.

【Nature of the app】A fully offline schedule and self-record tool for Chan practice. The package bundles all 120 ritual units, the narration corpus and the self-written synthesis audio core; at runtime the app contacts no server of its own. There are no accounts, no ads, no in-app purchases, no subscriptions, and no third-party SDKs (no analytics, advertising or crash reporting).

【Where the data goes】The app itself makes no network request; all data is stored on the device and removed on uninstall. The only possible transmission: the user enters an address for a review service of their own and taps “deep review”, and only then is the note of that session sent to that service. The service is provided by the user, not by the developer, and is not part of the app. With no address entered, nothing is ever sent. This is also stated at https://www.yuezangjing.com/privacy.html .

【Provenance and checking】The 120 ritual units are taken entry by entry from 《禅七仪规》 and have been checked word for word against the original text; names, order and lines are not rewritten. The built-in figure library (30 figures, 427 verbatim quotations) is a verbatim index, with every quotation matched. Review material is limited to that library, or is answered by a model the user configures.

【Functional boundaries】No live streaming, no recording of religious rituals, no fortune-telling / divination / consecration / date selection, no fundraising and no proxy prayer or proxy observance, no scripture teaching, Dharma transmission, ordination or ritual conducting, and no user-to-user content sharing. Notes and reflections stay on the device and are not visible to other users; feedback is submitted via GitHub Issues.

【Audio and rendering】The audio is generated on the spot by a self-written parameterised synthesis core (16 syntheses); there are no sample files and no external media is loaded.

【Note】This app is a Simplified Chinese app (an English store listing is provided as well); please let us know if other locales are needed.

## 六、免责声明（Disclaimer）

This app is a tool for a personal schedule and for keeping a record of oneself. It is not religious instruction, and it provides no fortune-telling, divination, consecration, date selection, fundraising, proxy prayer or proxy observance services, nor any scripture teaching, Dharma transmission, ordination or ritual conducting.

## 七、许可与授权声明（Licence and attribution）

The application code, and the works created or arranged by the developer (the dismantling and arrangement of the 120 ritual units, the index of the narration corpus, the synthesis audio core, the interface and the icon), are owned by the Chanxiu project and are released under the **MIT License** (full text in the `LICENSE` file of the source repository; also at https://www.yuezangjing.com/copyright.html ). The text of 《禅七仪规》remains the copyright of its author; this app is a downstream user of that text and a scheduling tool for it, not its publisher, licensee or agent. Full statement, including version information and the notice required for redistribution: https://www.yuezangjing.com/copyright.html

## 八、素材清单（Asset checklist）

| 素材 | 要求 | 现状 |
| --- | --- | --- |
| 应用图标（前景图） | 1024×1024 PNG, transparent ground, mark centred — uploaded as the foreground layer; do not round the corners yourself and do not add padding inside the artwork | `../assets/icon-foreground-1024.png` |
| 应用图标（背景图） | 1024×1024 PNG, square, full-bleed solid #15130F — uploaded as the background layer; the system applies the mask and the layout | `../assets/icon-background-1024.png` |
| 扁平合成图（**不合分层规格，勿上传**） | 1024×1024 PNG | `../assets/icon-1024.png`（仅供他店与发布页用） |
| 商店截图 | 7 phone screenshots at 1080×1920 (at least 2) | `../assets/screenshot-01..07-*.png` |
| 隐私政策 | Public URL | https://www.yuezangjing.com/privacy.html |
| 许可声明 | Public URL | https://www.yuezangjing.com/copyright.html |
