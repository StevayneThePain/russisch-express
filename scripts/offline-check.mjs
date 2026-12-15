// Prüft: Service Worker installiert sich, danach läuft die App ohne Netz – inklusive einer Runde und Fortschritt.
// Aufruf: node scripts/offline-check.mjs <url>   (Standard: http://localhost:4174/)
// Nutzt den installierten Microsoft Edge (kein Browser-Download nötig).
import { chromium } from '@playwright/test'

const url = process.argv[2] ?? 'http://localhost:4174/'
const browser = await chromium.launch({ channel: 'msedge' })
const ctx = await browser.newContext({
  viewport: { width: 402, height: 874 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  serviceWorkers: 'allow',
})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

const ok = (cond, msg) => {
  console.log(`${cond ? '✔' : '✘'} ${msg}`)
  if (!cond) process.exitCode = 1
}

await page.goto(url)
await page.waitForSelector('.status-card')
await page.evaluate(() => navigator.serviceWorker.ready)
const cached = await page.evaluate(async () => {
  let n = 0
  for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).length
  return n
})
ok(cached >= 10, `Service Worker aktiv, ${cached} Dateien im Cache`)

await ctx.setOffline(true)
await page.reload()
await page.waitForSelector('.status-card', { timeout: 10_000 })
ok(true, 'Seite lädt im Flugmodus neu')
ok((await page.title()) === 'Russisch-Express', 'Titel stimmt offline')

// Lektion 1 offline spielen
await page.click('.lesson.next')
await page.waitForSelector('text=Los geht', { timeout: 10_000 })
await page.click('text=Los geht')
for (let i = 0; i < 120; i++) {
  if (await page.$('.result-screen')) break
  const sheetBtn = await page.$('.sheet .btn')
  if (sheetBtn) {
    await sheetBtn.click()
    continue
  }
  if (await page.$('.tile-pool')) {
    // Wort bauen: alle Kacheln der Reihe nach antippen (richtig oder falsch ist egal)
    for (const t of await page.$$('.tile-pool .tile-btn:not([disabled])')) await t.click()
    await page.click('.trace-actions .btn.primary')
    continue
  }
  if (await page.$('.trace-box')) {
    // Nachspuren: ein Strich über die Fläche
    const canvas = await page.$('.trace-canvas.pen')
    const box = await canvas.boundingBox()
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.7)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.3, { steps: 8 })
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.7, { steps: 8 })
    await page.mouse.up()
    await page.click('.trace-actions .btn.primary')
    const rate = await page.waitForSelector('.rate-box .btn, .sheet .btn', { timeout: 3000 }).catch(() => null)
    if (rate && (await rate.evaluate((n) => n.closest('.rate-box')))) await rate.click()
    continue
  }
  if (await page.$('.typed')) {
    await page.click('.key')
    await page.click('.kb-area .btn.primary')
    continue
  }
  const opt = await page.$('.option:not([disabled])')
  if (opt) {
    await opt.click()
    const next = await page.waitForSelector('.sheet .btn', { timeout: 3000 }).catch(() => null)
    await next?.click()
    continue
  }
  if (await page.$('.match-grid')) {
    // Zuordnen: einfach die Zeit ablaufen lassen (zählt als Revanche), dann weiter
    const next = await page.waitForSelector('.sheet .btn', { timeout: 40_000 })
    await next.click()
    continue
  }
  const sheet = await page.$('.sheet .btn')
  if (sheet) await sheet.click()
  else await page.waitForTimeout(300)
}
ok(!!(await page.$('.result-screen')), 'Runde offline bis zum Ergebnis gespielt')
await page.screenshot({ path: process.argv[3] ?? 'offline-result.png' })
await page.click('text=Fertig')
await page.waitForSelector('.status-card')
const xp = await page.textContent('.status-card > .muted.small')
ok(/\d+ \/ \d+ XP/.test(xp ?? ''), `Fortschritt gespeichert offline (${xp?.trim()})`)

// Nach Neuladen (immer noch offline) ist der Fortschritt da
await page.reload()
await page.waitForSelector('.status-card')
const xp2 = await page.textContent('.status-card > .muted.small')
ok(xp2 === xp, 'Fortschritt überlebt Neuladen')

ok(errors.length === 0, `keine Konsolenfehler ${errors.length ? JSON.stringify(errors) : ''}`)
await browser.close()
