import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useDisplayPreferences } from '../features/device/display-preferences'
import { prefersReducedMotion, startAnimeMotion } from '../lib/motion/animeMotion'

/** Memasang lapisan gerak sesuai pilihan pengguna, lalu memutar ulang transisi halaman tiap rute berganti. */
export function MotionLayer() {
  const { pathname } = useLocation()
  const [{ lessMotion }] = useDisplayPreferences()
  useEffect(() => {
    const main = document.getElementById('main-content')
    return main ? startAnimeMotion(main) : undefined
  }, [lessMotion])
  useEffect(() => {
    const main = document.getElementById('main-content')
    if (!main || prefersReducedMotion()) return
    main.classList.remove('am-page-enter')
    void main.offsetWidth
    main.classList.add('am-page-enter')
  }, [pathname])
  return null
}

/** Grid titik dekoratif dengan riak stagger dari tengah, ciri khas demo Anime.js. */
export function StaggerGrid({ cols = 13, rows = 9 }: { cols?: number; rows?: number }) {
  const cx = (cols - 1) / 2
  const cy = (rows - 1) / 2
  return <div className="am-grid" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
    {Array.from({ length: cols * rows }, (_, i) => {
      const d = Math.hypot((i % cols) - cx, Math.floor(i / cols) - cy)
      return <span key={i} style={{ animationDelay: `${(d * 90).toFixed(0)}ms` }}/>
    })}
  </div>
}
