import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

function buildLabel(): string {
  const sha = process.env.GITHUB_SHA
  let hash = "dev"
  if (sha && sha.length >= 7) hash = sha.slice(0, 7)
  else {
    try {
      hash = execSync("git rev-parse --short=7 HEAD", { encoding: "utf8" }).trim()
    } catch {
      hash = "dev"
    }
  }
  const time = new Date().toISOString().slice(0, 16).replace("T", " ")
  return `${hash} · ${time}Z`
}

export default defineConfig({
  base: '/finnish-cards/',
  define: {
    __BUILD_LABEL__: JSON.stringify(buildLabel()),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      manifest: {
        name: 'Suomi — карточки',
        short_name: 'Suomi',
        description: 'Карточки финских слов и фраз с переводом на русский.',
        lang: 'ru',
        display: 'standalone',
        start_url: '/finnish-cards/',
        scope: '/finnish-cards/',
        theme_color: '#0c4a6e',
        background_color: '#e7eef3',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // index.html is network-first so an update is not stuck behind a precached page.
        globPatterns: ['**/*.{js,css,svg,png,ico,webmanifest}'],
        navigateFallback: undefined,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'html-network-first',
              networkTimeoutSeconds: 3,
            },
          },
        ],
      },
    }),
  ],
})
