# Google Play · 上架指引（v0.1.1）

- 平台：<https://play.google.com/console>
- 范围：全球
- 渠道：人工登录平台后台上传
- 应用：禅修（Chanxiu）· 副题「赛博禅修」
- 发布主体：禅修（Shijinkui，个人主体）

## 一、待上传之产物

| 文件 | 大小 | SHA-256 |
| --- | --- | --- |
| `chanxiu-android-0.1.1-debug.apk` | 2.7 MB（2,863,686 字节） | `285b4ae579993957ad49810e77ba52ec87b9e7e43f265c73bbbcbf08b354629b` |

产物在仓库 `release/` 下，校验档 `release/chanxiu-android-0.1.1-debug.apk.sha256` 与之同目录，下载后请以 `shasum -a 256 -c` 核验。

⚠ **本包为调试签名，上架前须以正式密钥重签** —— Google Play 只接受以正式密钥（upload key／app signing key）签名之包；调试签名（debug keystore，口令为公认之 `android`）不得上架。故上架之前须：

1. 备正式密钥（keystore 与其口令）—— 置于仓库之外，不可入库；
2. 以正式密钥重签（或改出 release 包），并重新计算 SHA-256；
3. 回填本节表格，并更新 `release/` 下之 `.sha256` 校验档。

⚠ **包格式** —— Google Play 要求新应用以 Android App Bundle（`.aab`）上传；本轮产物为通用 `.apk`，须先由构建脚本产出 `.aab`（如 `bundleRelease`），再行上传。此项与上条一并处理。

⚠ **权限声明（如审核问及）** —— 本包之 `AndroidManifest` 声明六项权限：`INTERNET`、`RECORD_AUDIO`、`VIBRATE`、`SCHEDULE_EXACT_ALARM`、`USE_EXACT_ALARM`、`RECEIVE_BOOT_COMPLETED`。`INTERNET` 仅供用户自行填入之「点评服务」使用（不填则应用零请求）；其余五项为录音、震动、精确闹钟与开机恢复之所需，无可删者。

## 二、资质闸门

### 内容分级问卷 —— 📄 由管线备齐（文案见 listing）
- 办理：按问卷如实作答。本应用无暴力、无色情、无粗俗语、无违禁物质、无赌博，亦无账号、无社交、无用户间内容共享，故落于「全年龄／Everyone」一项
- 责任方：开发者
- 依据：Play 管理中心「应用内容 → 内容分级问卷」；官方帮助中心 <https://support.google.com/googleplay/android-developer>
- 编号：无（以 Play 管理中心之申报记录为准）

### 数据安全表（Data safety）—— 📄 由管线备齐（文案见 listing）
- 办理：如实填「不收集、不共享用户数据」；「数据在传输中是否加密」填「不适用」；数据删除一栏说明：全部数据存于本机，随卸载删除
- 责任方：开发者
- 依据：Play 管理中心「应用内容 → 数据安全」；政策原文 <https://play.google/developer-content-policy/>
- 编号：无（以 Play 管理中心之申报记录为准）

### 隐私政策 URL —— 📄 由管线备齐（文案见 listing）
- 办理：填 https://www.yuezangjing.com/privacy.html 。政策正文须与申报一致：应用自身不收集数据、不追踪、数据只存本机
- 责任方：开发者
- 依据：Play 管理中心「应用内容 → 隐私政策」；官方帮助中心 <https://support.google.com/googleplay/android-developer>
- 编号：无（以 Play 管理中心之申报记录为准）

### 目标受众与广告声明 —— 📄 由管线备齐（文案见 listing）
- 办理：目标受众选「全年龄」（即适用之最低年龄）；广告声明选「此应用不含广告」；应用无内购、无订阅，若后台另有询问项，一并据实作答
- 责任方：开发者
- 依据：Play 管理中心「应用内容 → 目标受众与内容」「是否含有广告」；政策原文 <https://play.google/developer-content-policy/>
- 编号：无（以 Play 管理中心之申报记录为准）

### 正式签名与 `.aab` 产物 —— ○ 尚未取得（本轮之实际阻断项）
- 办理：备正式密钥 → 以其重签 → 产出 `.aab` → 重算 SHA-256 → 回填第一节
- 责任方：开发者
- 依据：Play 管理中心「发布 → 创建新版本」须上传 Android App Bundle；密钥须符合 Google Play 应用签名计划之要求（官方帮助中心 <https://support.google.com/googleplay/android-developer>）
- 编号：（密钥与证书指纹由开发者自持，不公开；本文件不载）

### 中国开发者之备案证明（ICP 备案号） —— ○ 建议，尚未取得
- 办理：以工信部备案号与实体信息提交；非中国开发者则不适用
- 责任方：开发者
- 依据：Google Play 要求中国开发者提供 ICP 备案证明（现行细则逐年调整，未找到稳定之官方页面）

## 三、发布方（开发者）申报信息

填入商店之「开发者资料」处 —— 本项目之发布主体与「阅藏」为同一主体。

| 字段 | 内容 |
| --- | --- |
| 开发者名称（商店所显） | 禅修 |
| 法定名称 | Shijinkui |
| 主体类型 | 个人（非企业） |
| 法定地址 | 浙江省杭州市翠苑街道 |
| 联系电话（国际格式） | +8618806718330 |
| 电子邮箱 | yuezangjing@163.com |

⚠ **本项目之发布主体为个人（非企业）** —— 其影响：

- ✅ **Google Play：个人账号可用，**无须邓白氏编码**；中国大陆为「支持 Play 开发者注册」之地区（<https://support.google.com/googleplay/android-developer/answer/9306917>）；个人账号之验证须提供政府签发之身份证件、设备验证、开发者邮箱与电话号码。
- ✅ App Store 海外区：Individual 开发者账号，无须邓白氏编码。
- ❌ **中国大陆区之应用商店（App Store 中国区／华为 AppGallery 中国大陆区／国内安卓商店）：个人主体不可** —— 要求企业主体＋软著＋ICP 备案＋APP 备案。
- ⚠ Google Play 之中国开发者另须备 ICP 备案证明（见第二节末条）。

## 四、上架素材

文案见同目录 `listing.zh-CN.md` 与 `listing.en.md`（含标题、描述、关键词、审核备注、内容分级与数据安全说明）。图标与截图见 `assets/`（相对本目录为 `../assets/`）：

| 素材 | 要求 | 文件 |
| --- | --- | --- |
| 应用图标 | 512×512 PNG | `../assets/icon-512.png` |
| 应用图标（高分辨率母本） | 1024×1024 PNG（备用／他店） | `../assets/icon-1024.png` |
| 商店截图 | 至少 2 张；备 7 张 1080×1920 手机截图 | `../assets/screenshot-01..07-*.png` |
| 功能图 | 1024×500 PNG（可选） | 可自发布页截取，或留空 |
| 隐私政策 | 公开 URL | https://www.yuezangjing.com/privacy.html |
| 许可声明 | 公开 URL | https://www.yuezangjing.com/copyright.html |

## 五、发布后

1. 记下商店之应用链接与版本号，回填 `publish/android/manifest.json`（如涉新取得之资质）；
2. 依 `scripts/publish-release.mjs` 之流程发版至 GitHub Releases，并同步发布页（<https://www.yuezangjing.com/chanxiu.html>），使下载链接一致；
3. 若应用内容、权限或版本有变，须同步更新本目录之 SHA-256 清单与 listing 之文案；
4. 审核被拒时，先查同目录 `listing.zh-CN.md` 第五节「审核备注」，其内容即照审核员所问而写。
