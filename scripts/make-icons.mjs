// Erzeugt die PNG-Icons für PWA und iOS aus public/favicon.svg.
// Aufruf: node scripts/make-icons.mjs
import sharp from 'sharp'
import { readFile } from 'node:fs/promises'

const svg = await readFile(new URL('../public/favicon.svg', import.meta.url))
const out = (name) => new URL(`../public/${name}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')

const make = async (name, size, inner = size) => {
  // inner < size: Motiv verkleinert mit Rand (für maskierbare Icons)
  const icon = await sharp(svg, { density: 384 }).resize(inner, inner).png().toBuffer()
  const pad = Math.round((size - inner) / 2)
  await sharp({ create: { width: size, height: size, channels: 4, background: '#1f3a5f' } })
    .composite([{ input: icon, top: pad, left: pad }])
    .png()
    .toFile(decodeURIComponent(out(name)))
  console.log('geschrieben:', name)
}

await make('icon-192.png', 192)
await make('icon-512.png', 512)
await make('icon-maskable-512.png', 512, 400) // Sicherheitszone 80 %
await make('apple-touch-icon.png', 180)
