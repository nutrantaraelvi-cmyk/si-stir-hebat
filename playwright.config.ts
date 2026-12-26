import { defineConfig } from '@playwright/test'

const port = Number(process.env.PLAYWRIGHT_PORT ?? 5180)
const baseURL = `http://127.0.0.1:${port}`
// Windows memakai Edge yang sudah terpasang. Hanya untuk Chromium: WebKit menolak `channel`.
const chromium = {
  browserName: 'chromium',
  channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
} as const
// Tes perangkat memuat matriks ukuran layarnya sendiri, jadi tidak diulang di proyek desktop dan mobile.
const TES_PERANGKAT = /[\\/]perangkat[\\/].*\.spec\.ts$/

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: {
    baseURL,
    trace: 'off',
  },
  projects: [
    { name: 'desktop', testIgnore: TES_PERANGKAT, use: { ...chromium, viewport: { width: 1280, height: 900 } } },
    { name: 'mobile', testIgnore: TES_PERANGKAT, use: { ...chromium, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'perangkat-chromium', fullyParallel: true, testMatch: TES_PERANGKAT, use: { ...chromium } },
    // WebKit adalah mesin Safari: pendekatan terdekat untuk iPhone dan iPad tanpa perangkat asli.
    { name: 'perangkat-webkit', fullyParallel: true, testMatch: TES_PERANGKAT, use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: 'https://school-abc.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abcdefghijklmnopqrstuv_12345678', VITE_TEST_NO_WATCH: '1' },
  },
})
