// Cloudflare memanggil Worker ini hanya bila permintaan tidak cocok dengan berkas di
// dist/ dan bukan navigasi yang sudah dilayani not_found_handling SPA. Aturannya sama
// dengan rewrite Vercel lama: chunk di /assets/ yang hilang (mis. sesudah deploy)
// dibalas 404 agar tidak tersimpan sebagai HTML ber-cache `immutable`; rute lain
// mendapat index.html, termasuk browser tanpa header Sec-Fetch-Mode (iOS < 16.4).
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/assets/')) {
      return new Response('Tidak ditemukan', {
        status: 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
      })
    }
    return env.ASSETS.fetch(new Request(new URL('/', url), request))
  },
}
