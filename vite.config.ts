import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({command, mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: process.env.VITE_BASE || '/',
    plugins: [
      react(), 
      tailwindcss(),
      ...(command === 'build' ? [VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
        workbox: {
          globPatterns: ['**/*.{css,html,ico,png,svg}'],
          globIgnores: ['**/corpus-*', '**/*.map', '**/vendor-docs*'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          navigateFallbackDenylist: [/^\/api/, /^\/stream/, /^\/privacy-policy/, /^\/terms-of-service/, /^\/google[a-zA-Z0-9]+\.html$/],
          runtimeCaching: [
            {
              urlPattern: ({ request }) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'documents-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 3600,
                },
              },
            },
            {
              urlPattern: ({ request }) => request.destination === 'script' || request.destination === 'style',
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'app-scripts-styles',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 30 * 24 * 60 * 60, // 30 Days
                },
              },
            },
            {
              urlPattern: ({ url }) => url.pathname.startsWith('/api') || url.pathname.startsWith('/stream'),
              handler: 'NetworkOnly',
            },
          ],
        },
        manifest: {
          name: 'Miru Santali Translator',
          short_name: 'Miru',
          description: 'A Santali translation and education app',
          theme_color: '#0891b2',
          background_color: '#0f172a',
          display: 'standalone',
          icons: [
            {
              src: 'icon.svg',
              sizes: '192x192',
              type: 'image/svg+xml'
            },
            {
              src: 'icon.svg',
              sizes: '512x512',
              type: 'image/svg+xml'
            },
            {
              src: 'icon.svg',
              sizes: '512x512',
              type: 'image/svg+xml',
              purpose: 'any maskable'
            }
          ]
        }
      })] : [])
    ],
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), '.'),
      },
    },
    build: {
      target: 'esnext',
      minify: 'esbuild',
      cssCodeSplit: true,
      modulePreload: {
        polyfill: true,
      },
      rollupOptions: {
        // U7a: the teacher review page is its own small entry, so it never loads the main app
        input: { main: path.resolve(process.cwd(), 'index.html'), review: path.resolve(process.cwd(), 'review.html') },
        output: {
          manualChunks(id) {
            if (id.includes('bhashadeep_expansion_2000.json')) {
              return 'corpus-expansion';
            }
            if (id.includes('bhashadeep_master_corpus.json')) {
              return 'corpus-master';
            }
            if (id.includes('santali_modern_vocab_2000.json')) {
              return 'corpus-modern';
            }
            if (id.includes('cbseTextbooks') || id.includes('santali_grammar_rules')) {
              return 'corpus-academic';
            }
            if (id.includes('node_modules')) {
              if (id.includes('react') || id.includes('react-dom')) {
                return 'vendor-react';
              }
              if (id.includes('motion')) {
                return 'vendor-motion';
              }
              if (id.includes('lucide-react')) {
                return 'vendor-lucide';
              }
              if (id.includes('firebase')) {
                return 'vendor-firebase';
              }
              if (id.includes('@google/genai')) {
                return 'vendor-genai';
              }
              if (id.includes('jspdf') || id.includes('pdfjs-dist') || id.includes('jszip')) {
                return 'vendor-docs';
              }
            }
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
