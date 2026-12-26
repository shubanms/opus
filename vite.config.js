import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the app under /opus/.
export default defineConfig({
  base: '/opus/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png', 'robots.txt'],
      manifest: {
        name: 'OPUS',
        short_name: 'OPUS',
        description: 'A simple daily check-in for weight, steps, calories and the gym.',
        theme_color: '#100E0C',
        background_color: '#100E0C',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/opus/',
        scope: '/opus/',
        icons: [
          { src: '/opus/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/opus/icon-512.png', sizes: '512x512', type: 'image/png' },
          // Maskable: the mark sits inside the inner 60% and the ground bleeds
          // to the edges, so Android can crop to any shape without clipping it.
          { src: '/opus/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Gym', url: '/opus/gym' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg}'],
        // Purge old precached assets and take control immediately, so a new
        // deploy never leaves a client with a stale index.html pointing at
        // asset hashes that no longer exist (which breaks the whole layout).
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
});
