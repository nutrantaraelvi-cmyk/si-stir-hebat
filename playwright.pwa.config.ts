import { defineConfig } from '@playwright/test'

// Menguji hasil build asli: service worker, mode offline, dan pergantian rilis. Dipisah dari
// playwright.config.ts karena server dev tidak memakai service worker. Server penyeimbang
// beban dinyalakan oleh tesnya sendiri, supaya bisa dimatikan dan diganti di tengah tes.
export default defineConfig({
  testDir: './tests/pwa',
  globalSetup: './tests/pwa/build.ts',
  workers: 1,
  timeout: 60000,
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    trace: 'off',
  },
})
