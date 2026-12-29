// Interaction checks: motion, touch, replay, time control, save, reduced motion, postMessage, fps.
// node check.mjs [port]   (takes the machine-wide capture lock)
import { createRequire } from 'node:module'
import { mkdirSync, rmdirSync, statSync, utimesSync } from 'node:fs'
const { chromium } = createRequire(new URL('../tools/package.json', import.meta.url))('playwright-core')
const port = process.argv[2] ?? 5172, S = new URL('../shots/2-model/', import.meta.url).pathname + (process.argv[3] ?? ''), LOCK = '/tmp/benijo-shot.lock'
for (;;) { try { mkdirSync(LOCK); break } catch { try { if (Date.now() - statSync(LOCK).mtimeMs > 120000) rmdirSync(LOCK) } catch {} await new Promise(r => setTimeout(r, 500)) } }
const beat = setInterval(() => { try { utimesSync(LOCK, new Date(), new Date()) } catch {} }, 10000)
let browser
try {
  browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const logs = [], requests = new Set()
  const open = async (q, o = {}) => {
    const c = await browser.newContext({ viewport: { width: 1440, height: 960 }, acceptDownloads: true, ...o }), p = await c.newPage()
    p.on('request', r => requests.add(r.url().replace(/\?.*/, '')))
    p.on('console', m => ['error', 'warning'].includes(m.type()) && logs.push(m.text())); p.on('pageerror', e => logs.push(String(e)))
    await p.goto(`http://localhost:${port}/?${q}`); await p.waitForFunction('window.__ready===true', null, { timeout: 25000 }); return p
  }
  const stats = p => p.evaluate(() => ({ fps: window.__fps, ...window.__stats }))
  const say = (k, v) => console.log(k, JSON.stringify(v))
  let p = await open('skipIntro&t=0.25&seed=1')
  await p.waitForTimeout(500); await p.screenshot({ path: S + 'motion-0.png' })
  await p.waitForTimeout(2500); await p.screenshot({ path: S + 'motion-1.png' })
  await p.waitForTimeout(2500); await p.screenshot({ path: S + 'motion-2.png' })
  await p.waitForTimeout(6000); say('fps moving', await stats(p))
  await p.mouse.move(520, 250); await p.mouse.down(); for (let i = 0; i < 30; i++) { await p.mouse.move(520 + i * 9, 250 + Math.sin(i / 4) * 40); await p.waitForTimeout(25) } await p.mouse.up()
  await p.mouse.move(800, 760); await p.mouse.down(); await p.waitForTimeout(500); await p.mouse.up()
  await p.waitForTimeout(400); await p.screenshot({ path: S + 'touch-0.png' }); await p.waitForTimeout(3500); await p.screenshot({ path: S + 'touch-1.png' }); say('fps touch', await stats(p))
  await p.locator('#time').focus(); for (let i = 0; i < 10; i++) await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300); say('slider', await stats(p))
  await p.locator('#flow').click(); const a = await stats(p); await p.waitForTimeout(2000); const b = await stats(p); say('flow', [a.held, a.day, b.day])
  await p.evaluate(() => window.postMessage({ type: 'benijo:time', t: 0.75 }, '*')); await p.waitForTimeout(400); say('postMessage hold', await stats(p))
  await p.screenshot({ path: S + 'controls.png' })
  await p.evaluate(() => window.postMessage({ type: 'benijo:time', t: null }, '*')); await p.waitForTimeout(400); say('postMessage resume', await stats(p))
  const [d] = await Promise.all([p.waitForEvent('download'), p.locator('#save').click()]); await d.saveAs(S + 'saved.png'); say('save', [d.suggestedFilename(), statSync(S + 'saved.png').size])
  await p.locator('#replay').click(); await p.waitForTimeout(1500); say('replay', await stats(p))
  await p.context().close()
  p = await open('seed=1', { reducedMotion: 'reduce' }); await p.waitForTimeout(800); say('reduced motion', await stats(p)); await p.screenshot({ path: S + 'reduced.png' }); await p.context().close()
  p = await open('skipIntro&t=0.25&still&ui=0&seed=1', { deviceScaleFactor: 2 }); await p.waitForTimeout(500); await p.screenshot({ path: S + 'dpr2.png' }); say('dpr2', await stats(p)); await p.context().close()
  p = await open('skipIntro&t=0.25&seed=1', { deviceScaleFactor: 2 }); await p.waitForTimeout(9000); say('dpr2 moving', await stats(p)); await p.context().close()
  p = await open('skipIntro&t=0.25&seed=1')
  await p.evaluate(() => { window.__x = document.getElementById('print').getContext('webgl2').getExtension('WEBGL_lose_context'); window.__x.loseContext() }); await p.waitForTimeout(400)
  say('context lost message', await p.locator('#message p').innerText())
  await Promise.all([p.waitForEvent('load'), p.evaluate(() => window.__x.restoreContext())]); await p.waitForFunction('window.__ready===true', null, { timeout: 25000 }); say('context restored', await stats(p)); await p.context().close()
  say('requests', [...requests].filter(u => !u.includes('/node_modules/') && !u.includes('/src/')))
  say('console', logs)
} finally { await browser?.close(); clearInterval(beat); try { rmdirSync(LOCK) } catch {} }
