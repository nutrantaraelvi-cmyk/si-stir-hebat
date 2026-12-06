import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string
  reset: (widgetId: string) => void
  remove: (widgetId: string) => void
}
declare global { interface Window { turnstile?: TurnstileApi } }

const env = (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env ?? {}
const rawKey = env['VITE_TURNSTILE_SITE_KEY']
/** Site key Cloudflare Turnstile. Kosong = CAPTCHA nonaktif dan formulir tidak meminta token. */
export const captchaSiteKey = typeof rawKey === 'string' ? rawKey.trim() : ''
export const captchaEnabled = captchaSiteKey !== ''

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let scriptPromise: Promise<TurnstileApi> | null = null
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile'))
    script.onerror = () => { scriptPromise = null; script.remove(); reject(new Error('turnstile')) }
    document.head.appendChild(script)
  })
  return scriptPromise
}

export type CaptchaHandle = { reset: () => void }

/** Token Turnstile hanya sekali pakai: panggil `reset()` setelah setiap permintaan ke Supabase Auth. */
export function Captcha({ action, onToken, ref }: { action: string; onToken: (token: string) => void; ref?: Ref<CaptchaHandle> }) {
  const container = useRef<HTMLDivElement>(null)
  const widget = useRef<string | null>(null)
  const tokenHandler = useRef(onToken)
  const [failed, setFailed] = useState(false)
  useEffect(() => { tokenHandler.current = onToken }, [onToken])
  useImperativeHandle(ref, () => ({
    reset() { tokenHandler.current(''); if (widget.current && window.turnstile) window.turnstile.reset(widget.current) },
  }), [])
  useEffect(() => {
    if (!captchaEnabled) return
    let cancelled = false
    loadTurnstile().then(api => {
      if (cancelled || !container.current) return
      widget.current = api.render(container.current, {
        sitekey: captchaSiteKey, action, language: 'id', theme: 'light',
        callback: (token: string) => { setFailed(false); tokenHandler.current(token) },
        'expired-callback': () => tokenHandler.current(''),
        'error-callback': () => { tokenHandler.current(''); setFailed(true) },
      })
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => {
      cancelled = true
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current)
      widget.current = null
    }
  }, [action])
  if (!captchaEnabled) return null
  return <div className="captcha">
    <div ref={container} />
    {failed && <p className="error" role="alert">Pemeriksaan keamanan gagal dimuat. Periksa koneksi, lalu muat ulang halaman.</p>}
  </div>
}
