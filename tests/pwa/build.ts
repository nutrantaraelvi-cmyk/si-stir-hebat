import { execFileSync } from 'node:child_process'

/** Folder build yang diuji. Isi PWA_DIST untuk memakai build yang sudah ada. */
export const FOLDER_BUILD = process.env.PWA_DIST ?? 'dist-pwa'

export default function siapkanBuild() {
  if (process.env.PWA_DIST) return
  // Proses terpisah dengan NODE_ENV=production: Playwright memakai `test`, dan build
  // dengan nilai itu tidak mendaftarkan service worker.
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', FOLDER_BUILD, '--emptyOutDir', '--logLevel', 'error'], {
    stdio: 'inherit',
    env: {
      ...process.env, NODE_ENV: 'production',
      VITE_SUPABASE_URL: 'https://school-abc.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abcdefghijklmnopqrstuv_12345678',
    },
  })
}
