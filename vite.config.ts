import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  const rawBase = process.env.VITE_BASE_PATH || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const enableHmr = process.env.VITE_ENABLE_HMR === 'true';

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'app-icon-v4.png',
          'favicon.ico',
          'favicon-16x16-v4.png',
          'favicon-32x32.png',
          'favicon-32x32-v4.png',
          'favicon-48x48-v4.png',
          'apple-touch-icon.png',
          'apple-touch-icon-v4.png',
          'pwa-192x192.png',
          'pwa-192x192-v4.png',
          'pwa-512x512.png',
          'pwa-512x512-v4.png',
          'pwa-maskable-512x512.png',
          'pwa-maskable-512x512-v4.png',
          'manifest.webmanifest',
          'version.json',
          'fonts/LiberationSans-Regular.ttf',
          'fonts/LiberationSans-Bold.ttf',
        ],
        manifest: {
          id: base,
          lang: 'it',
          name: 'MongeLab',
          short_name: 'MongeLab',
          description:
            'Laboratorio didattico interattivo per il Disegno Tecnico: solidi 3D nel triedro di Monge e generazione automatica delle proiezioni ortogonali 2D su PO, PV e PL.',
          theme_color: '#0F172A',
          background_color: '#0F172A',
          display: 'standalone',
          orientation: 'any',
          start_url: base,
          scope: base,
          categories: ['education', 'graphics', 'productivity'],
          icons: [
            {
              src: `${base}pwa-192x192-v4.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}pwa-512x512-v4.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}pwa-maskable-512x512-v4.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,ttf,webmanifest,json}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 15,
                  maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: enableHmr,
      watch: enableHmr ? undefined : null,
    },
  };
});
