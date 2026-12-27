/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };
import { OFFLINE_GLOBS } from './scripts/offline';

export default defineConfig({
  // GitHub Pages serves the site under /<repo>/.
  base: process.env.BASE_PATH ?? '/tidy-simulator/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      workbox: {
        globPatterns: OFFLINE_GLOBS,
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // Zoom tiles stay out of the offline download; each is kept once it has been seen.
        runtimeCaching: [{ urlPattern: /\/art\/[^/]+\/zoom\/[^/]+\.png$/, handler: 'CacheFirst', options: { cacheName: 'zoom-tiles', expiration: { maxEntries: 400 } } }],
      },
      manifest: {
        name: 'Tidy Simulator',
        short_name: 'Tidy',
        description: 'A calm, ad-free tidy-up puzzle.',
        theme_color: '#f3e7d3',
        background_color: '#f3e7d3',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    testTimeout: 300_000,
    setupFiles: ['test/setup.ts'],
  },
});
