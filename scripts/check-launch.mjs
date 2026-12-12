// Run against a local preview with node scripts/check-launch.mjs http://localhost:4173/
import assert from 'node:assert/strict'
import { chromium, webkit, devices } from 'playwright'

const url = process.argv[2]
assert(url, 'Supply the preview URL including the base path')
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    for (const [width, height, profile] of [[320,568,'iPhone SE'],[390,844,'iPhone 13'],[844,390,'iPhone 13 landscape'],[768,1024,'iPad Mini'],[412,915,'Pixel 5'],[1440,860,null]]) {
      for (const colorScheme of ['light','dark']) {
        for (const scale of [100,200]) {
          for (const reducedMotion of ['reduce','no-preference']) {
            if (profile) assert(devices[profile], profile)
            const page = await browser.newPage({
              ...(profile ? devices[profile] : {}),
              viewport: {width,height}, colorScheme, reducedMotion
            })
            const errors = []
            page.on('pageerror', e => errors.push(e.message))
            console.log(engine.name(), width, height, colorScheme, scale, reducedMotion)
            await page.goto(url)
            const card = page.locator('.splash-card')
            await card.waitFor()
            if (profile) {
              const install = page.getByTestId('splash-a2hs')
              const android = profile === 'Pixel 5'
              assert.equal(await install.getAttribute('data-platform'), android ? 'android' : 'ios')
              assert.equal((await install.innerText()).includes('Open as Web App'), !android)
            }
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
            const proceed = page.getByTestId('splash-continue')
            if (profile) {
              await page.getByTestId('splash-a2hs-dont').focus()
              await page.keyboard.press('Tab')
              assert(await proceed.evaluate(el => el === document.activeElement))
            }
            await proceed.click()
            await card.waitFor({state:'hidden'})
            assert.deepEqual(errors, [])
            await page.close()
          }
        }
      }
    }
  } finally { await browser.close() }
}
