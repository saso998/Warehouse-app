import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';

// npm run build           → app installabile (PWA) in dist/, da pubblicare su un hosting statico
// npm run build:anteprima → un unico file HTML (senza funzionamento offline), comodo per provarla
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    svelte(),
    mode === 'anteprima'
      ? viteSingleFile()
      : VitePWA({
          registerType: 'autoUpdate',
          includeAssets: ['icona.svg', 'icona-180.png'],
          manifest: {
            name: 'Magazzini – Dove si trova?',
            short_name: 'Magazzini',
            description: 'Inventario dei magazzini: scaffali, scatole e oggetti.',
            lang: 'it',
            start_url: './',
            scope: './',
            display: 'standalone',
            background_color: '#f4f2ee',
            theme_color: '#f4f2ee',
            icons: [
              { src: 'icona-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icona-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icona-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
          },
        }),
  ],
  build: { outDir: mode === 'anteprima' ? 'dist-anteprima' : 'dist' },
}));
