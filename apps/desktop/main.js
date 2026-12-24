/**
 * 禅修 App 桌面壳（Electron）
 *
 * 原则（ADR-005）：壳只做宿主与音频会话，业务逻辑全在页面。
 * 加载的是与 Web/移动端完全同一份 apps/web/dist 构建产物。
 *
 * 页面用 app:// 自定义 scheme 加载：ES 模块与服务工作者需要标准 origin。
 *
 * 用法：
 *   node_modules/.bin/electron .          正常启动
 *   node_modules/.bin/electron . --smoke  无窗口冒烟（加载完成即退出，CI 用）
 */
const {
  app, BrowserWindow, protocol,
} = require('electron')
const { join, normalize, extname } = require('path')
const { existsSync, statSync, readFileSync } = require('fs')

// 冒烟模式：环境变量（开发机直跑）或标记文件（经 `open` 启动时环境变量不传递，
// 且会话沙箱禁写 HOME 会阻止 Electron 直接执行，只能走 LaunchServices）
// 冒烟标记与结果文件：放系统临时目录（Windows 没有 /tmp）。
// 发行脚本用 os.tmpdir() 计算同一路径，两边必须一致。
const SMOKE_MARKER = join(require('os').tmpdir(), 'chanxiu-smoke')
const SMOKE_RESULT = join(require('os').tmpdir(), 'chanxiu-smoke-result')
const SMOKE =
  process.env.CHANXIU_SMOKE === '1' ||
  process.argv.includes('--smoke') ||
  existsSync(SMOKE_MARKER)

function writeSmokeResult(text) {
  try {
    require('fs').writeFileSync(SMOKE_RESULT, text + '\n')
  } catch {
    /* 结果文件写不丢不影响退出码 */
  }
}
/**
 * 站点目录：发行包里 app 自带一份 web/dist（Resources/app/web/dist）；
 * 开发时回退到仓库根的 apps/web/dist。
 */
const BUNDLED_DIST = join(__dirname, 'web', 'dist')
const REPO_DIST = join(__dirname, '..', '..', 'web', 'dist')
const DIST = existsSync(join(BUNDLED_DIST, 'index.html')) ? BUNDLED_DIST : REPO_DIST

// 必须在 app ready 前注册特权 scheme
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
])

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  // png/webp/woff2：图标与字体。缺了 png 的话 apple-touch-icon 会以
  // application/octet-stream 返回，iOS 主屏拿不到图标。
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}

function createWindow() {
  const win = new BrowserWindow({
    width: 480,
    height: 860,
    minWidth: 380,
    minHeight: 640,
    show: !SMOKE,
    title: '禅修',
    backgroundColor: '#012B36',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })
  win.setMenuBarVisibility(false)

  if (SMOKE) {
    win.webContents.on('did-fail-load', (_e, code, desc) => {
      console.error(`SMOKE FAIL 加载失败 ${code} ${desc}`)
      writeSmokeResult(`SMOKE FAIL 加载失败 ${code} ${desc}`)
      process.exit(1)
    })
  }
  win.loadURL('app://dist/index.html')

  if (SMOKE) {
    win.webContents.on('did-finish-load', () => {
      setTimeout(async () => {
        try {
          // view 非空 = boot() 完成渲染（core 调度、界面装配全部跑过）
          const v = await win.webContents.executeJavaScript(
            '(() => { const el = document.getElementById("view"); ' +
            'return document.title + " | view=" + (el ? el.children.length : -1) + ' +
            ' "| url=" + location.href + " | body=" + (document.body ? document.body.innerHTML.slice(0, 120) : "null"); })()'
          )
          const m = /view=(\d+)/.exec(v)
          if (!m || Number(m[1]) <= 0) throw new Error(`界面未渲染：${v}`)

          // 首次打开直接是首页，点了「开始」才入座。
          // 但本地可能已有一场在进行（上次跑留下的），那时首页没有「开始」按钮——
          // 两种状态都要照顾到。
          const begun = await win.webContents.executeJavaScript(
            '(() => { ' +
            'const begin = document.getElementById("btn-begin"); ' +
            'if (begin) { begin.click(); return "begun"; } ' +
            'if (document.querySelector(".dial-ring")) return "already"; ' +
            'return "neither"; })()'
          )
          if (begun !== 'begun' && begun !== 'already') {
            throw new Error(`首页既没有「开始」按钮也没有香轮（${begun}）`)
          }
          await new Promise((r) => setTimeout(r, 300))

          // 逐个点击导航标签，验证每个界面都能切换过去
          // （曾出现「点击日程/仪轨/历史没反应」的问题，必须在打包后守住）
          // 当前激活的那个标签点了本来就不变——先切走再点它。
          const tabs = await win.webContents.executeJavaScript(
            '(() => { const all = [...document.querySelectorAll(".tab")]; ' +
            'const out = []; ' +
            'for (const t of all) { ' +
            'const other = all.find((x) => x !== t); ' +
            'other.click(); ' +
            'const before = document.getElementById("view").innerHTML; ' +
            't.click(); ' +
            'const after = document.getElementById("view").innerHTML; ' +
            'out.push(t.textContent.trim() + (before !== after ? ":OK" : ":NO-CHANGE")); ' +
            '} return out.join(" "); })()'
          )
          const bad = tabs.split(/\s+/).filter((x) => x.endsWith(':NO-CHANGE'))
          if (bad.length > 0) throw new Error(`导航无反应：${bad.join(' ')}（全部：${tabs}）`)

          console.log(`SMOKE OK ${v} | tabs: ${tabs}`)
          writeSmokeResult(`SMOKE OK ${v} | tabs: ${tabs}`)
          app.quit()
        } catch (err) {
          console.error(`SMOKE FAIL ${err.message}`)
          writeSmokeResult(`SMOKE FAIL ${err.message}`)
          process.exit(1)
        }
      }, 800)
    })
  }
  return win
}

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const url = new URL(req.url)
    let p = decodeURIComponent(url.pathname)
    if (p === '/' || p === '') p = '/index.html'
    let file = normalize(join(DIST, p))
    if (!file.startsWith(DIST) || !existsSync(file)) {
      // SPA 回退
      file = join(DIST, 'index.html')
    }
    if (statSync(file).isDirectory()) file = join(file, 'index.html')
    const data = readFileSync(file)
    return new Response(data, {
      status: 200,
      headers: {
        'content-type': MIME[extname(file)] ?? 'application/octet-stream',
        'cache-control': 'no-cache',
      },
    })
  })
  createWindow()
})

app.on('window-all-closed', () => {
  app.quit()
})
