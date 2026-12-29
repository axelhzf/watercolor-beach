// node tools/page.mjs <port> <desk|phone> [first] [last]: walks down the page and photographs each scene
import { chromium } from 'playwright-core'
const [port, kind, first = 0, last = 99] = process.argv.slice(2), phone = kind === 'phone'
const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: phone ? { width: 390, height: 780 } : { width: 1360, height: 850 }, deviceScaleFactor: phone ? 2 : 1, hasTouch: phone, isMobile: phone })
p.on('console', m => ['error', 'warning'].includes(m.type()) && console.log('LOG', m.text().slice(0, 400))); p.on('pageerror', e => console.log('ERR', e.message))
await p.goto(`http://127.0.0.1:${port}/_site/`)
await p.waitForTimeout(8000)
const n = await p.locator('main > section').count()
for (let i = +first; i < Math.min(n, +last + 1); i++) {
  await p.evaluate(async ([i, n]) => {
    const s = document.querySelectorAll('main > section')[i], r = s.getBoundingClientRect(), card = s.querySelector('.slip, .tray')
    const to = i === n - 1 ? s.offsetTop + s.offsetHeight - innerHeight : i ? scrollY + (card ?? s).getBoundingClientRect().top + (card ?? s).offsetHeight / 2 - innerHeight * (innerWidth < 760 ? .7 : .5) : 0, from = scrollY
    for (let k = 1; k <= 20; k++) { scrollTo(0, from + (to - from) * k / 20); await new Promise(f => setTimeout(f, 30)) }
  }, [i, n])
  await p.waitForTimeout(i === 0 ? 300 : 3600)
  await p.screenshot({ path: `shots/review/page-${kind}-${String(i).padStart(2, '0')}.png` })
  console.log(i, await p.evaluate(() => [document.querySelectorAll('.sheet').length, document.querySelector('.sheet iframe')?.contentWindow.__fps, document.querySelector('#hands [aria-pressed=true]').textContent.trim(), document.documentElement.scrollWidth]).then(JSON.stringify))
}
await b.close()
