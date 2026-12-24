# 华为应用市场 AppGallery · 上架指引（v0.1.1）

- 平台：<https://appgallery.huawei.com/>（上架操作在 AppGallery Connect：<https://developer.huawei.com/consumer/cn/service/josp/agc/index.html>）
- 范围：全球（**中国大陆区另见第二节「软著与企业主体」——个人主体不可上架**）
- 渠道：人工登录平台后台上传
- 应用：禅修（Chanxiu）· 副题「赛博禅修」
- 发布主体：禅修（Shijinkui，个人主体）

## 一、待上传之产物

| 文件 | 大小 | SHA-256 |
| --- | --- | --- |
| `.app`（多模块聚合包 —— 鸿蒙上架之主包） | （尚未产出） | （尚未产出） |
| `.hap`（单一模块包，本工程之 `entry` 模块） | （尚未产出） | （尚未产出） |

⚠ **本轮尚无产物** —— 本机无 DevEco Studio 与鸿蒙 SDK，故尚未编译出任何 `.app`／`.hap` 包。须在装有鸿蒙 SDK（DevEco／hvigor）之机器上执行：

```bash
node scripts/build.mjs          # 先出 web 产物（壳之内容）
bash scripts/build.sh harmony    # 再编译鸿蒙包
```

产物落在 `apps/harmony/entry/build/default/outputs/default/entry-default-signed.hap`；编出后须计算 SHA-256 并回填本节表格。

⚠ **包形态** —— 鸿蒙上架以 `.app`（多模块聚合包）为主，`.hap` 为单一模块包。本工程现只有一个模块（`entry`），故 `build.sh harmony` 只出 `.hap`；须另配聚合目标，或于 DevEco Studio 中以 Build 产出 `.app` 后上传。

⚠ **签名** —— 现产出为 `buildMode=debug` 且 `build-profile.json5` 之 `signingConfigs` 为空，所出之包带调试签名。上架前须以正式证书重出（见第二节「签名与 CodeSignBlock」）。

## 二、资质闸门

### 应用图标分层上传 —— 📄 由管线备齐（素材见 `assets/`）
- 办理：前景图与背景图**各 1024×1024，分别上传**：前景透明底、标识居中；背景方形满幅纯色 #15130F。**不得自行裁切圆角，不得在资源内添加内间距** —— 遮罩与布局由系统施加。扁平合成图不合分层规格，AppGallery Connect 后台须分别上传两张
- 责任方：开发者
- 依据：华为体验设计规范（应用图标）<https://developer.huawei.com/consumer/cn/doc/doccenter-ux-design/ux-guidelines-general-0000001760708152>
- 编号：无（以 AppGallery Connect 之素材记录为准）

### 内容分级与隐私政策 URL —— 📄 由管线备齐（文案见 listing）
- 办理：内容分级各项据实填「无」，评级「全年龄」；隐私政策填 https://www.yuezangjing.com/privacy.html ，正文须与申报一致（离线、数据本机、不追踪）
- 责任方：开发者
- 依据：发布 Harmony 应用 <https://developer.huawei.com/consumer/cn/doc/app/agc-help-releaseharmony-0000001933963166>；应用信息填写 <https://developer.huawei.com/consumer/cn/doc/app/agc-help-appinfo-0000001108123486>
- 编号：无（以 AppGallery Connect 之申报记录为准）

### 软著与企业主体 —— ❌ 个人主体不可（中国大陆区）
- 办理：中国大陆区之 AppGallery 要求**企业主体＋软件著作权＋ICP 备案＋APP 备案**；软著须以单位名义申请，个人不得申请。故本项目**中国大陆区个人主体不可上架**；海外版（AppGallery 海外）可按个人主体尝试
- 责任方：开发者
- 依据：发布 Harmony 应用 <https://developer.huawei.com/consumer/cn/doc/app/agc-help-releaseharmony-0000001933963166>
- 编号：（软著证书之号，取得后回填；现阶段无）

### 签名与 CodeSignBlock —— ○ 尚未取得
- 办理：备正式证书与私钥（`.p12`），导出 `.cer`，于 `apps/harmony/build-profile.json5` 之 `signingConfigs` 中配置后，以 release 模式重新出包；CodeSignBlock（签名块）由构建工具随包生成并上送，缺失则包不可验签
- 责任方：开发者
- 依据：hvigor 签名指引 <https://developer.huawei.com/consumer/cn/doc/harmonyos-guides/ide-hvigor-sign-V5>；hvigor 构建 <https://developer.huawei.com/consumer/cn/doc/harmonyos-guides/ide-hvigor-V5>
- 编号：（证书指纹由开发者自持，不公开；本文件不载）

## 三、发布方（开发者）申报信息

填入 AppGallery Connect 之「开发者信息」处 —— 本项目之发布主体与「阅藏」为同一主体。

| 字段 | 内容 |
| --- | --- |
| 开发者名称（商店所显） | 禅修 |
| 法定名称 | Shijinkui |
| 主体类型 | 个人（非企业） |
| 法定地址 | 浙江省杭州市翠苑街道 |
| 联系电话（国际格式） | +8618806718330 |
| 电子邮箱 | yuezangjing@163.com |

⚠ **本项目之发布主体为个人（非企业）** —— 其影响：

- ✅ **AppGallery 海外版：可按个人主体尝试上架**，无须软著。
- ❌ **中国大陆区 AppGallery：个人主体不可** —— 要求企业主体＋软著＋ICP 备案＋APP 备案（见第二节「软著与企业主体」）。此为当前之硬性阻断项：若拟在中国大陆区上架，须先以组织主体承接，并补 `duns` 与组织之法定名称、地址、电话、官网。
- ✅ Google Play：个人账号可用，无须邓白氏编码。
- ✅ App Store 海外区：Individual 开发者账号，无须邓白氏编码。

## 四、上架素材

文案见同目录 `listing.zh-CN.md` 与 `listing.en.md`（含标题、描述、关键词、审核备注、内容分级与数据安全说明）。图标与截图见 `assets/`（相对本目录为 `../assets/`）：

| 素材 | 要求 | 文件 |
| --- | --- | --- |
| 应用图标（前景图） | 1024×1024 PNG，透明底，标识居中 —— **单独上传** | `../assets/icon-foreground-1024.png` |
| 应用图标（背景图） | 1024×1024 PNG，方形满幅纯色 #15130F —— **单独上传** | `../assets/icon-background-1024.png` |
| 扁平合成图 | 1024×1024 PNG —— **不合分层规格，勿上传**（仅供他店与发布页用） | `../assets/icon-1024.png` |
| 商店截图 | 1080×1920 手机截图 7 张（至少 2 张） | `../assets/screenshot-01..07-*.png` |
| 隐私政策 | 公开 URL | https://www.yuezangjing.com/privacy.html |
| 许可声明 | 公开 URL | https://www.yuezangjing.com/copyright.html |

⚠ 图标规范原文（须遵）：<https://developer.huawei.com/consumer/cn/doc/doccenter-ux-design/ux-guidelines-general-0000001760708152> —— 前景与背景分两张上传，不得自行裁切圆角，不得在资源内添加内间距。

## 五、发布后

1. 记下商店之应用链接与版本号，回填 `publish/harmony/manifest.json`（如涉新取得之资质）；
2. 依 `scripts/publish-release.mjs` 之流程发版至 GitHub Releases，并同步发布页（<https://www.yuezangjing.com/chanxiu.html>），使下载链接一致；
3. 若应用内容、版本或签名有变，须同步更新本目录之 SHA-256 清单与 listing 之文案；
4. 审核被拒时，先查同目录 `listing.zh-CN.md` 第五节「审核备注」，其内容即照审核员所问而写。
