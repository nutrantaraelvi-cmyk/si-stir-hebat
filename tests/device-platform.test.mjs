import test from 'node:test'
import assert from 'node:assert/strict'
import { detectPlatform, INSTALL_STEPS } from '../src/features/device/platform.ts'

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36',
  androidWebView: 'Mozilla/5.0 (Linux; Android 14; SM-A155F Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36',
  facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/500.0.0;FBBV/1]',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
  chromebook: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
}

test('setiap perangkat mendapat panduan pasang yang sesuai', () => {
  const kenali = (userAgent, maxTouchPoints = 0) => detectPlatform({ userAgent, maxTouchPoints })
  assert.equal(kenali(UA.iphone, 5), 'ios')
  assert.equal(kenali(UA.iphoneChrome, 5), 'ios')
  // iPadOS menyamar sebagai Mac; hanya jumlah titik sentuh yang membedakannya.
  assert.equal(kenali(UA.mac, 5), 'ios')
  assert.equal(kenali(UA.mac, 0), 'mac-safari')
  assert.equal(kenali(UA.macChrome, 0), 'desktop')
  assert.equal(kenali(UA.android, 5), 'android')
  assert.equal(kenali(UA.samsung, 5), 'android')
  assert.equal(kenali(UA.windows, 10), 'desktop')
  assert.equal(kenali(UA.chromebook, 10), 'desktop')
})

test('browser di dalam aplikasi lain diarahkan membuka browser utama', () => {
  assert.equal(detectPlatform({ userAgent: UA.facebook, maxTouchPoints: 5 }), 'in-app')
  assert.equal(detectPlatform({ userAgent: UA.androidWebView, maxTouchPoints: 5 }), 'in-app')
  assert.match(INSTALL_STEPS['in-app'].join(' '), /Safari/)
  assert.match(INSTALL_STEPS['in-app'].join(' '), /Chrome/)
})

test('semua panduan berisi langkah yang bisa diikuti', () => {
  for (const [platform, steps] of Object.entries(INSTALL_STEPS)) assert.ok(steps.length >= 2 && steps.every(step => step.endsWith('.')), platform)
  assert.match(INSTALL_STEPS.ios.join(' '), /Layar Utama/)
})
