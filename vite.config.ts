import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// Unterpfad für GitHub Pages: https://<benutzer>.github.io/<repo>/
// Über die Umgebungsvariable BASE_PATH änderbar (z. B. BASE_PATH=/ npm run build).
const base = process.env.BASE_PATH ?? '/russisch-express/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // 'prompt': ein neuer Service Worker wartet, bis du in der App auf
      // "Aktualisieren" tippst – so wird nie mitten in einer Runde neu geladen.
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png', 'favicon.svg'],
      manifest: {
        name: 'Russisch-Express',
        short_name: 'Russisch',
        description: 'Russisch lesen, schreiben und hören lernen – mit der Transsibirischen Eisenbahn.',
        lang: 'de',
        start_url: base,
        scope: base,
        id: base,
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#14161c',
        background_color: '#14161c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json,webmanifest}'],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
