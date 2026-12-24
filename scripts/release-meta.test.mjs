/**
 * 禅修 App · 发布元数据生成器之测试
 *
 * 跑法：node --test scripts/release-meta.test.mjs
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAssetName, unitStats, buildMeta } from './release-meta.mjs'

test('资产名之解析：命名规范之全形皆识', () => {
  assert.deepEqual(parseAssetName('chanxiu-web-0.1.1.zip'), {
    platform: 'web', version: '0.1.1', ext: 'zip',
  })
  assert.deepEqual(parseAssetName('chanxiu-desktop-0.1.1-darwin-arm64.zip'), {
    platform: 'desktop', variant: 'darwin-arm64', version: '0.1.1', ext: 'zip',
  })
  assert.deepEqual(parseAssetName('chanxiu-android-0.1.1-debug.apk'), {
    platform: 'android', variant: 'debug', version: '0.1.1', ext: 'apk',
  })
  assert.equal(parseAssetName('chanxiu-web-0.1.1.zip.sha256'), null)
  assert.equal(parseAssetName('random.txt'), null)
})

test('仪轨单元之统计：自稽核档实算', () => {
  const stats = unitStats()
  assert.equal(stats.totals.works, 120)
  assert.equal(stats.totals.volumes, 3)
  assert.equal(stats.divisions.length, 3)
  assert.equal(stats.canons[0].code, 'SJYG')
})

test('组装：产出之 release json 合于契约', () => {
  const meta = buildMeta({
    version: '0.1.1',
    tag: 'v0.1.1',
    repo: 'dazangjing/cyber_chanxiu',
    release: {
      published_at: '2026-12-24T06:00:00Z',
      assets: [
        {
          name: 'chanxiu-web-0.1.1.zip',
          size: 1024,
          digest: `sha256:${'a'.repeat(64)}`,
          browser_download_url: 'https://example.test/web.zip',
        },
        {
          name: 'chanxiu-web-0.1.1.zip.sha256',
          size: 100,
          digest: `sha256:${'b'.repeat(64)}`,
          browser_download_url: 'https://example.test/web.zip.sha256',
        },
      ],
    },
    stats: unitStats(),
  })
  assert.equal(meta.schemaVersion, '1.0.0')
  assert.equal(meta.product.id, 'chanxiu')
  assert.equal(meta.release.name, '禅修 v0.1.1')
  // 校验档（.sha256）不入安装包清单
  assert.equal(meta.packages.length, 1)
  assert.equal(meta.packages[0].platform, 'web')
  // 下载渠道：GitHub 与发布页
  assert.ok(meta.downloads.some((d) => d.category === 'github'))
  assert.ok(meta.downloads.some((d) => d.category === 'official'))
  // 截图七帧（站点根相对之路径）
  assert.equal(meta.screenshots.length, 7)
  assert.equal(meta.screenshots[0].contentUrl, 'public/chanxiu-shot-01.jpg')
  // 版权与开发者声明
  assert.ok(meta.legal.copyright.length > 0)
  assert.ok(meta.legal.developerStatement.length > 0)
  // 项目信息
  assert.equal(meta.links.officialWebsite, 'https://www.yuezangjing.com/chanxiu.html')
  assert.equal(meta.links.wechatOfficialAccount.name, '阅藏经')
})
