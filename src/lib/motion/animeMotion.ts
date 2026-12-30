/*
 * Lapisan gerak bergaya "Anime.js" tanpa dependensi tambahan.
 * - Reveal bertahap (stagger) saat elemen masuk layar, termasuk halaman lazy.
 * - Sorotan kursor (spotlight) pada kartu, tombol magnetik, angka statistik berhitung.
 * Semua efek mati saat gerakan dikurangi, lewat pengaturan perangkat atau kartu "Perangkat ini".
 * Lapisan ini hanya dekoratif: tidak mengubah teks, peran, atau logika halaman.
 */

const REVEAL_SELECTOR = [
  '.home-role-card', '.home-service-card', '.home-section-heading', '.home-closing',
  '.student-service-card', '.teacher-service-card', '.portal-service-card', '.portal-welcome',
  '.dashboard-stats article', '.announcement', '.announcement-editor', '.tile',
  '.board-heading', '.table-scroll', '.data-table', '.workspace fieldset', '.attendance-history li',
  '.empty', '.role-ledger', '.login',
].join(',')

const SPOT_SELECTOR = [
  '.home-role-card', '.home-service-card', '.student-service-card', '.teacher-service-card',
  '.portal-service-card', '.dashboard-stats article', '.announcement', '.tile', '.login',
].join(',')

const MAGNET_SELECTOR = '.button, .portal-primary-action, .refresh-button'

export const prefersReducedMotion = () => typeof window !== 'undefined'
  && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.gerak === 'kurang')

const easeOutExpo = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t))

function countUp(el: HTMLElement) {
  const node = el.firstChild
  if (!node || node.nodeType !== Node.TEXT_NODE || el.childNodes.length !== 1) return
  const raw = node.nodeValue?.trim() ?? ''
  if (!/^\d{1,6}$/.test(raw)) return
  const target = Number(raw)
  if (target < 2) return
  const start = performance.now()
  const duration = Math.min(1600, 700 + target * 12)
  let last = raw
  const step = (now: number) => {
    // React memperbarui angka di tengah animasi: hentikan agar nilai asli menang.
    if (node.nodeValue !== last) return
    const t = Math.min(1, (now - start) / duration)
    last = t === 1 ? raw : String(Math.round(target * easeOutExpo(t)))
    node.nodeValue = last
    if (t < 1) requestAnimationFrame(step)
  }
  last = '0'
  node.nodeValue = last
  requestAnimationFrame(step)
}

export function startAnimeMotion(root: HTMLElement): () => void {
  const html = document.documentElement
  if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return () => {}
  html.classList.add('am-ready')

  const io = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      const el = entry.target as HTMLElement
      // Atribut, bukan kelas: React menulis ulang className saat peran atau sesi berubah,
      // sehingga kelas tambahan hilang dan elemen kembali transparan.
      el.dataset.am = 'in'
      el.querySelectorAll<HTMLElement>('.dashboard-stats strong, strong[data-count]').forEach(countUp)
      if (el.matches('.dashboard-stats article')) el.querySelectorAll<HTMLElement>('strong').forEach(countUp)
      io.unobserve(el)
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 })

  const scan = () => {
    root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR).forEach(el => {
      if (el.dataset.am) return
      el.dataset.am = 'reveal'
      const siblings = el.parentElement ? Array.from(el.parentElement.children).filter(c => c.matches(REVEAL_SELECTOR)) : [el]
      el.style.setProperty('--am-i', String(Math.min(siblings.indexOf(el), 12)))
      io.observe(el)
    })
  }
  scan()
  let queued = 0
  const mo = new MutationObserver(() => {
    if (queued) return
    queued = requestAnimationFrame(() => { queued = 0; scan() })
  })
  mo.observe(root, { childList: true, subtree: true })

  // Sorotan kursor dan tombol magnetik: hanya untuk pointer presisi.
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
  let magnet: HTMLElement | null = null
  const onMove = (event: PointerEvent) => {
    const target = event.target as Element | null
    const spot = target?.closest?.<HTMLElement>(SPOT_SELECTOR)
    if (spot) {
      const r = spot.getBoundingClientRect()
      spot.style.setProperty('--mx', `${event.clientX - r.left}px`)
      spot.style.setProperty('--my', `${event.clientY - r.top}px`)
    }
    const btn = target?.closest?.<HTMLElement>(MAGNET_SELECTOR) ?? null
    if (magnet && magnet !== btn) magnet.style.translate = ''
    magnet = btn
    if (btn && !(btn as HTMLButtonElement).disabled) {
      const r = btn.getBoundingClientRect()
      const dx = (event.clientX - (r.left + r.width / 2)) / r.width
      const dy = (event.clientY - (r.top + r.height / 2)) / r.height
      btn.style.translate = `${(dx * 8).toFixed(1)}px ${(dy * 6).toFixed(1)}px`
    }
  }
  if (finePointer) document.addEventListener('pointermove', onMove, { passive: true })

  // Bilah progres gulir di atas layar.
  const bar = document.createElement('div')
  bar.className = 'am-progress'
  bar.setAttribute('aria-hidden', 'true')
  document.body.appendChild(bar)
  let ticking = false
  const onScroll = () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(() => {
      ticking = false
      const max = document.documentElement.scrollHeight - window.innerHeight
      bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`
    })
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()

  return () => {
    io.disconnect(); mo.disconnect()
    // Lepas tanda dari elemen yang belum tampil, agar pemasangan berikutnya
    // (StrictMode di dev, atau pasang ulang) mengamatinya lagi.
    root.querySelectorAll<HTMLElement>('[data-am="reveal"]').forEach(el => {
      delete el.dataset.am
      el.style.removeProperty('--am-i')
    })
    document.removeEventListener('pointermove', onMove)
    window.removeEventListener('scroll', onScroll)
    if (magnet) magnet.style.translate = ''
    bar.remove()
    html.classList.remove('am-ready')
  }
}
