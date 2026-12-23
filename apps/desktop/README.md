# 禅修 · 桌面端（Electron）

同一份 `apps/web/dist` 构建产物 + 一个最薄的 Electron 壳。
业务逻辑全在 core，壳只做宿主（ADR-005）。

**当前状态（v0.1.0）：可构建、可发行。**
- 壳：`main.js`（自定义 `app://` scheme 加载站点，ES 模块与服务工作者需要标准 origin）
- 验证：`--smoke` 无窗口冒烟（页面加载 + boot 渲染断言）
- 发行：`bash scripts/desktop-release.sh` → `release/chanxiu-desktop-<版本>-darwin-arm64.zip`

---

## 一、开发运行

```bash
# 需要 npm（本机没有 npm 时：corepack 或 n 安装）
cd apps/desktop
npm install            # 装 electron（devDependency）
node scripts/build.mjs # 先刷新 web 构建产物（壳从 ../../web/dist 加载）
npm start              # 启动
npm run smoke          # 冒烟：SMOKE OK 禅修 | view=N（N>0）
```

## 二、发行打包（不依赖 npm）

`scripts/desktop-release.sh` 直接用官方 Electron 二进制打包：

1. 下载 `electron-v45.6.0-darwin-arm64.zip`（GitHub release，或 npmmirror 镜像）
   到 `/tmp/chanxiu-tools/electron.zip`，用 GitHub API 的 `digest` 字段校验 sha256
2. 刷新 `apps/web/dist`，组装进 `Electron.app/Contents/Resources/app/`
3. `Info.plist` 品牌化（`CFBundleName/CFBundleDisplayName` = 禅修；
   `CFBundleExecutable` 保持 Electron 不动）
4. SVG 图标 → icns（`qlmanage` + `sips` + `iconutil`，失败则沿用默认图标）
5. 冒烟通过后 zip 打包 + sha256

> Apple Silicon（arm64）。Intel Mac 换 `-darwin-x64` 运行时重跑即可。

## 三、与浏览器版的差异

| 项 | 桌面壳 | 浏览器 PWA |
|---|---|---|
| 加载方式 | `app://` 标准 scheme | http(s) 静态服务器 |
| 录音 / 转写 | Chromium 的 MediaRecorder / Web Speech（与 Chrome 一致） | 同左 |
| 存储 | IndexedDB（app 数据目录） | 浏览器 profile |
| 外部请求 | 无（`app://` 只映射本地文件） | 无 |
| 离线可用 | 天然可用：资源全在 `.app` 包内，无需 Service Worker | 靠 Service Worker（`sw.js` 在站点根目录，作用域覆盖全应用） |
| 亮屏 | 窗口常驻，系统自动调暗时不会全黑 | 由浏览器决定 |

**注意 Service Worker 的差异**：`app://` 是 Electron 的自定义 scheme，
**不支持 Service Worker**（页面已按协议判定跳过注册，不会报错）。
桌面端的离线能力来自「资源全在本地包内」，不依赖 SW。

## 四、后续（原设计文档保留项）

- **系统级通知 + 托盘**：`new Notification()` + `Tray`，把「预备/开始/结束」
  三级闹钟从页面内定时器迁到主进程精确定时（`<100ms`）
- **后台常驻**：锁屏/熄屏后计时不漂移（页面 setInterval 会被节流；
  core 的时间对齐逻辑回前台会自动修正，但通知会延迟）
- **看板模式**：大屏窗口只显示当前单元与角色
