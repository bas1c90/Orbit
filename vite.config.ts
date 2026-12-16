import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

export default defineConfig({
  base: './',
  define: { __BUILD_DATE__: JSON.stringify(new Date().toISOString()) },
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  build: { chunkSizeWarningLimit: 700, rollupOptions: { output: { manualChunks: { react: ['react', 'react-dom', 'react-router-dom'], data: ['dexie', 'dexie-react-hooks'] } } } },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Orbit',
        short_name: 'Orbit',
        description: 'Ziele, Aufgaben, Kalender, Routinen und News – lokal und privat.',
        theme_color: '#000000',
        background_color: '#000000',
        id: './',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        launch_handler: { client_mode: 'focus-existing' },
        categories: ['productivity', 'lifestyle'],
        shortcuts: [
          { name: 'Eingabe – schreiben oder sprechen', short_name: 'Eingabe', url: './#/eingabe', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Neue Aufgabe', short_name: 'Aufgabe', url: './#/planung/aufgaben?neu=aufgabe', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Neuer Termin', short_name: 'Termin', url: './#/planung/kalender?neu=termin', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Neue Notiz', short_name: 'Notiz', url: './#/planung/notizen?neu=notiz', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
        orientation: 'any',
        start_url: './',
        scope: './',
        lang: 'de',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['splash/**'], navigateFallback: 'index.html' },
    }),
  ],
});
