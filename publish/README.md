# 上架素材（禅修）

本目录是**应用商店上架素材之单一真源** —— logo（应用图标）、应用截图、
以及 Android／鸿蒙两平台之上架文案与上传指引。

要求参照姊妹项目 `yuezangjing`（阅藏）之发布管线：
`sutra_lib_tool/sutra/release/`（平台登记与闸门）、`dist/publish/<平台>/`
（文案与素材）、`fastlane/metadata/android/`（商店文案与图标截图）。

---

## 一、目录

```
publish/
  README.md            本文件
  assets/              logo 与应用截图（由脚本生成）
    manifest.json      素材清单（名称／大小／SHA-256／尺寸／用途）
  android/
    listing.zh-CN.md   Google Play 上架文案（中文）
    listing.en.md      Google Play 上架文案（英文）
    UPLOAD.md          上传指引与资质闸门
  harmony/
    listing.zh-CN.md   华为 AppGallery 上架文案（中文）
    listing.en.md      华为 AppGallery 上架文案（英文）
    UPLOAD.md          上传指引与资质闸门
```

---

## 二、素材规格（照 yuezangjing 之要求）

| 素材 | 规格 | 文件 |
| --- | --- | --- |
| 应用图标（Play） | **512×512 PNG** | `assets/icon-512.png` |
| 应用图标（App Store／鸿蒙扁平图） | **1024×1024 PNG** | `assets/icon-1024.png` |
| 鸿蒙分层图标之**前景** | **1024×1024 透明底**（标识居中，RGBA） | `assets/icon-foreground-1024.png` |
| 鸿蒙分层图标之**背景** | **1024×1024 方形满幅纯色** | `assets/icon-background-1024.png` |
| 商店截图 | **1080×1920**（9:16，手机竖屏） | `assets/screenshot-01..07-*.png` |

### 鸿蒙（AppGallery Connect）之图标须**分层上传**

华为规范：应用图标资源须**分为前景图与背景图两层**，每层 **1024×1024**，
**不得自行裁切圆角、不得在资源内添加内间距**（遮罩与布局由商店／系统侧自为）：

<https://developer.huawei.com/consumer/cn/doc/doccenter-ux-design/ux-guidelines-general-0000001760708152>

故 AGC 后台**须分别上传上述两张**，扁平合成图（`icon-1024.png`）不合分层规格。

本项目之前景层构图**与母本全同**（标识约占画布六成，不缩小、不拉伸、不补内间距），
背景层为母本底色 `#012B36`（深青）之满幅纯色，四角满实。

---

## 三、生成方式

```bash
node scripts/build.mjs              # 先构建 web 产物（截图取自 apps/web/dist）
node scripts/publish-materials.mjs  # 生成图标与截图，并写 assets/manifest.json
node scripts/publish-materials.mjs --icons   # 只重出图标（不需 Chrome 之外的依赖）
```

- **图标**：自母本 `apps/web/icon.svg`（香轮）渲染 —— 走 `scripts/svg2png.mjs`
  （Chrome CDP，零依赖）。分层图标之前景层以 `--transparent` 出透明底 PNG。
- **截图**：无头 Chrome + CDP 打开 `apps/web/dist`（手机视口 360×640 @3x，
  出图 1080×1920），依序走「首页 → 入座 → 日程 → 计划 → 仪轨 → 历史 → 设置」
  七屏；历史屏须先注入若干条记录方有内容可示。

---

## 四、发布

```bash
node scripts/publish-release.mjs
```

发布脚本会将本目录之素材**复制**入 `release/`（改名为 `chanxiu-*`），
连同安装包一并上传为 GitHub Release 之资产，并生成
`chanxiu-store-materials-<版本>.json`（素材清单，含各件 SHA-256）。

发布页 <https://www.yuezangjing.com/chanxiu.html> 之 logo 与截图
即取自该 Release 之资产（`chanxiu-icon-1024.png`、`chanxiu-screenshot-*.png`）。

---

## 五、主体与渠道（须知）

本项目之发布主体为**个人（非企业）**（`Shijinkui`）：

- ✅ Google Play（个人账号，无须邓白氏编码）、GitHub Releases、发布站
- ⚠ 华为 AppGallery **海外版**：可按个人主体尝试
- ❌ 华为 AppGallery **中国大陆区**、国内安卓商店：要求**企业主体＋软著＋ICP 备案＋APP 备案**，
  个人主体不可申请

Android 之安装包目前为 **debug 签名**（仅供侧载试用），上架前须以正式密钥重签。
