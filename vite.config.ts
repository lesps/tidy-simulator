/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

import { readFileSync } from 'node:fs';
import { OFFLINE_GLOBS, packFiles } from './scripts/offline';
import { squeezeTree } from './scripts/squeeze';

// The rooms on hold's pictures stay out of the offline download.
const onHold = packFiles(JSON.parse(readFileSync('public/art/manifest.json', 'utf8'))).map((f) => `art/${f}`);

export default defineConfig(() => ({
  // GitHub Pages serves the site under /<repo>/.
  base: process.env.BASE_PATH ?? '/tidy-simulator/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    {
      // Every picture squeezed losslessly (about a third smaller, same pixels, as quick to decode), once
      // they're copied into the built site and before the offline list is written from it.
      name: 'tidy-squeeze-art',
      apply: 'build',
      closeBundle: {
        sequential: true,
        order: 'pre',
        async handler() {
          const r = await squeezeTree('dist/art');
          console.log(`Squeezed ${r.files} pictures: ${(r.before / 1e6).toFixed(1)} MB to ${(r.after / 1e6).toFixed(1)} MB`);
        },
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      workbox: {
        globPatterns: OFFLINE_GLOBS,
        globIgnores: onHold,
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // Zoom tiles stay out of the offline download; each is kept once it has been seen.
        runtimeCaching: [
          { urlPattern: /\/art\/[^/]+\/zoom\/[^/]+\.png$/, handler: 'CacheFirst', options: { cacheName: 'zoom-tiles', expiration: { maxEntries: 400 } } },
          // A room on hold's pack, kept once a run there has fetched it (the offline download serves the rest first).
          { urlPattern: /\/art\/(items|rooms|furniture)\/[^/]+\.png$/, handler: 'CacheFirst', options: { cacheName: 'room-packs' } },
        ],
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
}));
