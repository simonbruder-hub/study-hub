/**
 * Build des Study Hub (Preact + TypeScript).
 *   npm run dev          Entwicklungsserver (http://localhost:5175)
 *   npm run build        PWA nach dist/app (GitHub Pages: https://simonbruder-hub.github.io/study-hub/)
 *   npm run dev:demo     Ablage ohne Supabase mit Beispieldaten im Speicher des Browsers
 *   npm run build:demo   dasselbe als Build nach dist/demo (für die End-to-End-Tests)
 * Die Verbindung zu Supabase kommt aus VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY
 * (GitHub-Variablen beim Build oder .env.local beim Entwickeln).
 * Die Daten des Formelbuchs prüft und erzeugt das Plugin inhalt() aus inhalt/ (scripts/inhalt.mjs).
 * Der Semesterplaner ist eine eigene Seite (web/planer/index.html) mit Vue statt Preact. Seine Stundenpläne liegen
 * im Build als Dateien in planer/daten/ (npm run planer:daten, auf GitHub stündlich); beim Entwickeln holt er sie
 * live über den Proxy /planer-api.
 */
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';
import { checkContent, formatProblem, readContent } from './scripts/inhalt.mjs';

const root = fileURLToPath(new URL('./web', import.meta.url));
const INHALT = fileURLToPath(new URL('./inhalt', import.meta.url));

/**
 * Formelbuch: prüft inhalt/ und liefert die Daten als Modul «virtual:inhalt» (geladen von src/data/inhalt.ts).
 * Fehler im Inhalt brechen den Build ab. Beim Entwickeln lädt die Seite nach jeder Änderung in inhalt/ neu.
 */
function inhalt(): Plugin {
  const id = 'virtual:inhalt';
  const resolved = `\0${id}`;
  return {
    name: 'study-hub-inhalt',
    resolveId: (source) => (source === id ? resolved : undefined),
    load(source) {
      if (source !== resolved) return undefined;
      const files = readContent(INHALT);
      for (const f of files.keys()) this.addWatchFile(join(INHALT, f));
      const { errors, data } = checkContent(files);
      if (errors.length) this.error(`Inhalte mit ${errors.length} Fehlern (npm run inhalt):\n${errors.map(formatProblem).join('\n')}`);
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(data))});`;
    },
    configureServer(server) {
      const reload = (file: string) => {
        if (!file.startsWith(INHALT)) return;
        const mod = server.moduleGraph.getModuleById(resolved);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.add(INHALT);
      server.watcher.on('add', reload).on('change', reload).on('unlink', reload);
    },
  };
}

/**
 * Semesterplaner: Das Manifest der PWA liegt eine Ebene über seiner Seite. vite-plugin-pwa verlinkt es relativ
 * zur Seite, das zeigt bei planer/index.html ins Leere.
 */
function planerManifest(): Plugin {
  return {
    name: 'study-hub-planer-manifest',
    enforce: 'post',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html, { path }) =>
        path.startsWith('/planer/') ? html.replace('href="./manifest.webmanifest"', 'href="../manifest.webmanifest"') : html,
    },
  };
}

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  return {
    root,
    base: './',
    envDir: fileURLToPath(new URL('.', import.meta.url)),
    define: { __DEMO__: JSON.stringify(demo) },
    // web/index.html lädt /src/main.tsx: /src zeigt auf den Ordner src neben web (beim Entwickeln und im Build)
    resolve: { alias: [{ find: /^\/src\//, replacement: `${fileURLToPath(new URL('./src', import.meta.url))}/` }] },
    plugins: [
      inhalt(),
      // Preact für den Study Hub, Vue nur für die Dateien des Semesterplaners
      preact({ exclude: [/node_modules/, /[\\/]src[\\/]planer[\\/]/] }),
      vue(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: ['icon.svg', 'icon-192.png'],
        manifest: {
          name: 'Study Hub',
          short_name: 'Study Hub',
          description: 'Formelbuch zum Lernen und Drucken, dazu Formelsammlungen, Probeprüfungen und alte Prüfungen und ein Semesterplaner für den Stundenplan, von Studierenden für Studierende.',
          lang: 'de-CH',
          id: './',
          start_url: './',
          scope: './',
          display: 'standalone',
          background_color: '#eef2f1',
          theme_color: '#eef2f1',
          categories: ['education'],
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          ],
          shortcuts: [
            { name: 'Formelbuch', url: './#/explorer', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
            { name: 'Ablage', url: './#/ablage', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
            { name: 'Semesterplaner', url: './planer/', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          ],
        },
        workbox: {
          // Vorab die Hülle der App und das Formelbuch mit seinen Daten und den Schriften von KaTeX (offline),
          // dazu die Seite des Semesterplaners mit ihrem Code. Seine Stundenpläne speichert er selbst im Browser.
          // Die Ablage (Supabase, PDF.js, pdf-lib) braucht ohnehin Netz; ihre Teile kommen beim ersten Öffnen in
          // den Cache (siehe unten), ebenso die Schrift des Semesterplaners.
          globPatterns: ['index.html', '*.{svg,png}', 'assets/index-*.{js,css}', 'assets/inhalt-*.{js,css}', 'assets/KaTeX_*.woff2',
            'assets/{virtual_pwa-register,workbox-window}*.js', 'planer/index.html', 'assets/planer-*.{js,css}'],
          navigateFallback: 'index.html',
          // Der Semesterplaner ist eine eigene Seite, nicht die Startseite unter anderer Adresse
          navigateFallbackDenylist: [/\/planer\//],
          runtimeCaching: [{
            urlPattern: ({ url }) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'fonts', expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          }, {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.includes('/assets/'),
            handler: 'CacheFirst',
            options: { cacheName: 'assets', expiration: { maxEntries: 60 } },
          }],
        },
      }),
      planerManifest(),
    ],
    build: {
      outDir: fileURLToPath(new URL(demo ? './dist/demo' : './dist/app', import.meta.url)),
      emptyOutDir: true,
      target: 'es2022',
      chunkSizeWarningLimit: 1200,
      // Alle Zielbrowser (ES2022) können modulepreload; ohne Polyfill teilen sich die zwei Seiten keinen Code,
      // und jede Seite steht mit ihrem eigenen Paket im Cache der PWA
      modulePreload: { polyfill: false },
      // Zwei Seiten: der Study Hub (index) und der Semesterplaner (planer)
      rolldownOptions: { input: { index: join(root, 'index.html'), planer: join(root, 'planer', 'index.html') } },
    },
    preview: { port: demo ? 4176 : 4175 },
    server: {
      port: 5175,
      fs: { allow: [fileURLToPath(new URL('.', import.meta.url))] },
      // Die Modulplaner-API erlaubt keine Abrufe von fremden Seiten; beim Entwickeln leitet der Dev-Server weiter
      proxy: {
        '/planer-api': {
          target: 'https://modulplaner.technik.fhnw.ch',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/planer-api/, '/api'),
        },
      },
    },
  };
});
