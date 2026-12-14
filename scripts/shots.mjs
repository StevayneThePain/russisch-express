// Screenshots in iPhone-17-Pro-Größe (402×874 @3x), hell und dunkel.
// Aufruf: node scripts/shots.mjs <url> <ausgabeordner>
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'

const url = process.argv[2] ?? 'http://localhost:5173/'
const out = process.argv[3] ?? 'shots'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch({ channel: 'msedge' })
for (const scheme of ['dark', 'light']) {
  const ctx = await browser.newContext({
    viewport: { width: 402, height: 874 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: scheme,
  })
  const page = await ctx.newPage()
  // Eine Stimme vortäuschen, damit auch Hörübungen erscheinen (nur für die Optik)
  await page.addInitScript(() => {
    speechSynthesis.getVoices = () => [{ lang: 'ru-RU', localService: true, name: 'Test', default: false, voiceURI: 't' }]
  })
  await page.goto(url)
  await page.waitForSelector('.status-card')
  await page.screenshot({ path: `${out}/${scheme}-1-home.png` })

  await page.click('.lesson.next')
  await page.waitForSelector('text=Los geht')
  await page.screenshot({ path: `${out}/${scheme}-2-intro.png` })
  await page.click('text=Los geht')
  await page.waitForSelector('.question')
  await page.screenshot({ path: `${out}/${scheme}-3-aufgabe.png` })
  // richtige Antwort geben, dann Rückmeldung zeigen
  await page.click('.option:not([disabled])')
  await page.waitForSelector('.sheet')
  await page.screenshot({ path: `${out}/${scheme}-4-feedback.png` })

  for (const [tab, name] of [['Statistik', '5-statistik'], ['Mehr', '6-mehr']]) {
    await page.reload()
    await page.waitForSelector('.status-card')
    await page.click(`.tabbar >> text=${tab}`)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/${scheme}-${name}.png` })
  }
  await ctx.close()
}
await browser.close()
console.log('fertig:', out)
