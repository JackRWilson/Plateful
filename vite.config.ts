import react from '@vitejs/plugin-react'
import { defaultClientConditions } from 'vite'
import { defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

// GitHub Pages serves project sites from /<repo-name>/. The deploy workflow
// sets BASE_PATH from the repository name, so renaming the repo keeps working.
const base = process.env.BASE_PATH ?? '/Plateful/'

export default defineConfig({
  base,
  worker: { format: 'es' },
  // Use the runtime files in public/ocr rather than bundling a second copy.
  resolve: { conditions: ['onnxruntime-web-use-extern-wasm', ...defaultClientConditions] },
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      // "prompt" rather than "autoUpdate": a silent reload could throw away a
      // recipe the user is halfway through typing.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Plateful',
        short_name: 'Plateful',
        description: 'Save recipes, plan the week, and shop from one list.',
        id: base,
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#f3f6fa',
        theme_color: '#f3f6fa',
        categories: ['food', 'lifestyle', 'productivity'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['ocr/**', 'models/**'],
        navigateFallback: 'index.html',
        // The OCR engine is ~37 MB, so it is cached on first use, not on install.
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/(ocr|models)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'plateful-ocr-2', cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  test: { environment: 'jsdom', setupFiles: ['src/test-setup.ts'] },
})
