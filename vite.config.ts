import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { getPublicSupabaseConfig } from './src/lib/config'
import { APP_VERSION_META, resolveBuildVersion } from './scripts/lib/build-version'
import { parseHeadersFile } from './scripts/lib/headers-file.ts'

const require = createRequire(import.meta.url)

// Header keamanan produksi berasal dari public/_headers (Cloudflare). `vite preview`
// memakai header yang sama agar pelanggaran CSP terlihat secara lokal. HSTS dan
// upgrade-insecure-requests dilepas karena preview berjalan di http://127.0.0.1.
function productionSecurityHeaders(): Record<string, string> {
  const rules = parseHeadersFile(readFileSync(new URL('./public/_headers', import.meta.url), 'utf8'))
  const entries = Object.entries(rules.find(rule => rule.path === '/*')?.headers ?? {})
  return Object.fromEntries(entries
    .filter(([key]) => key !== 'Strict-Transport-Security')
    .map(([key, value]) => [key, value.replace(/;\s*upgrade-insecure-requests/, '')]))
}

// The academic report uses only normal and bold Roboto. Keep its lazy font
// chunk limited to those variants while retaining the original TTF glyphs.
function academicPdfFonts() {
  return {
    name: 'academic-pdf-fonts',
    enforce: 'pre' as const,
    transform(_code: string, id: string) {
      if (!id.replaceAll('\\', '/').endsWith('/pdfmake/build/vfs_fonts.js')) return
      const fonts = Object.fromEntries(['Regular', 'Medium'].map(variant => {
        const filename = `Roboto-${variant}.ttf`
        return [filename, readFileSync(require.resolve(`pdfmake/fonts/Roboto/${filename}`)).toString('base64')]
      }))
      return `export default ${JSON.stringify(fonts)}`
    },
  }
}

// Bakar SHA commit ke index.html saat build. Bila SHA tidak bisa ditentukan
// (mis. build dari arsip zip), tag tidak dipasang dan smoke rilis akan gagal
// dengan pesan yang jelas, bukan diam-diam lulus.
function appVersionMeta(env: Record<string, string | undefined>) {
  return {
    name: 'app-version-meta',
    apply: 'build' as const,
    transformIndexHtml() {
      const version = resolveBuildVersion({ env })
      return version ? [{ tag: 'meta', attrs: { name: APP_VERSION_META, content: version }, injectTo: 'head' as const }] : []
    },
  }
}

// Daftar potongan semua halaman untuk public/sw.js, agar halaman yang belum pernah dibuka
// tersedia saat offline. Pembuat PDF dan pembaca Excel (sekitar 540 KB) tetap diunduh saat dipakai.
function offlinePageList() {
  return {
    name: 'offline-page-list',
    apply: 'build' as const,
    enforce: 'post' as const,
    generateBundle(this: { emitFile: (file: { type: 'asset'; fileName: string; source: string }) => string }, _options: unknown, bundle: Record<string, unknown>) {
      const pages = Object.keys(bundle).filter(name => /^assets\/.+\.(?:js|css)$/.test(name) && !/pdf|xlsx/i.test(name))
      this.emitFile({ type: 'asset', fileName: 'aset.json', source: JSON.stringify(pages.map(name => `/${name}`)) })
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  if (command === 'build' && !getPublicSupabaseConfig(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
    throw new Error('Build dihentikan: konfigurasi Supabase belum valid. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY pada hosting sebelum build.')
  }
  return {
  plugins: [academicPdfFonts(), react(), tailwindcss(), appVersionMeta(env), offlinePageList()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    // On Windows a concurrent editor can hold a lock on a source file, which
    // makes the watcher throw EBUSY and kills the dev server. Test runs do not
    // need HMR, so Playwright disables the watcher for a stable web server.
    watch: process.env.VITE_TEST_NO_WATCH === '1' ? null : undefined,
  },
  // Paket yang hanya diimpor web worker tidak ditemukan Vite saat mulai. Tanpa daftar
  // ini, file Excel pertama memicu muat ulang halaman dan pilihan file hilang (hanya di dev).
  optimizeDeps: { include: ['unzipit', 'read-excel-file/universal'] },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, headers: productionSecurityHeaders() },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/pdfmake/')) return id.includes('vfs_fonts') ? 'pdf-fonts' : 'pdf-engine'
          if (id.includes('node_modules')) return id.includes('@supabase') ? 'supabase' : 'vendor'
        },
      },
    },
  },
  }
})
