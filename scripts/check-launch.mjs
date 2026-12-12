// Run against a local preview with node scripts/check-launch.mjs http://localhost:4173/
import assert from 'node:assert/strict'
import { chromium, webkit, devices } from 'playwright'

const url = process.argv[2]
assert(url, 'Supply the preview URL including the base path')
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    for (const [width, height] of [[320,568],[390,844],[844,390],[768,1024],[1440,860]]) {
      for (const colorScheme of ['light','dark']) {
        for (const scale of [100,200]) {
          const reducedMotion = scale === 200 ? 'reduce' : 'no-preference'
          const page = await browser.newPage({
            ...(width < 1000 ? devices['iPhone 13'] : {}),
            viewport: {width,height}, colorScheme, reducedMotion
          })
          const errors = []
          page.on('pageerror', e => errors.push(e.message))
          console.log(engine.name(), width, height, colorScheme, scale)
          await page.goto(url)
          const card = page.locator('.splash-card')
          await card.waitFor()
          await page.evaluate(value => { document.documentElement.style.fontSize = value + '%' }, scale)
          await page.locator('.splash-logo').evaluate(img => img.decode())
          if (reducedMotion === 'reduce') {
            assert.equal(await page.locator('.splash-logo').evaluate(el => getComputedStyle(el).animationName), 'none')
          }
          assert(await card.evaluate(el => el.scrollWidth <= el.clientWidth && el.offsetWidth <= innerWidth))
          for (const button of await card.getByRole('button').all()) {
            await button.scrollIntoViewIfNeeded()
            assert(await button.evaluate(el => {
              const rect = el.getBoundingClientRect()
              return rect.height >= 44 && rect.top >= 0 && rect.bottom <= innerHeight &&
                el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight
            }), await button.innerText())
          }
          await page.getByTestId('splash-continue').click()
          await card.waitFor({state:'hidden'})
          assert.deepEqual(errors, [])
          await page.close()
        }
      }
    }
  } finally { await browser.close() }
}
