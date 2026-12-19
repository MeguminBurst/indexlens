import { launch } from '../scripts/chrome.mjs'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('artifacts', { recursive: true })
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 930 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const url = new URL('../dist/IndexLens.html', import.meta.url).href
  await page.goto(url)
  page.setDefaultTimeout(4000)
  page.setDefaultTimeout(19000)
  const done = () => page.waitForSelector('.ok')
  await done()
  await page.screenshot({ path: 'artifacts/demo.png' })

  assert.match(await page.innerText('.plans'), /SEARCH events/)
  await page.locator('#recipes button').last().click()
  await done()
  assert.doesNotMatch(await page.innerText('.plans'), /SEARCH/)
  await page.click('#empty')
  await page.click('#run')
  assert.match(await page.innerText('#status'), /选择/)
  await page.locator('#columns button').first().click()
  await page.fill('#sql', 'SELECT * FROM foo')
  await page.click('#run')
  await page.waitForFunction(() =>
    document.querySelector('#status').textContent.includes('no such table'),
  )
  await page.fill('#sql', 'SELECT count(*) FROM events AS a, events AS b')
  await page.click('#run')
  await page.click('#stop')
  assert.match(await page.innerText('#status'), /已停止/)
  await page.locator('#recipes button').first().click()
  await done()
  const wait = page.waitForEvent('download')
  await page.click('#sqlout')
  assert.equal((await wait).suggestedFilename(), 'indexlens.sql')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await done()
  await page.screenshot({ path: 'artifacts/mobile.png' })
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
    'mobile overflow',
  )
  assert.deepEqual(errors, [])
  console.log('Browser checks passed')
} finally {
  await browser.close()
}
