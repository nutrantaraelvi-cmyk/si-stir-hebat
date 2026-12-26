import { useEffect, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { kontakSekolah } from '../../lib/api/school-references'
import { supabase } from '../../lib/supabase'
import { whatsappUrl } from '../../lib/whatsapp'
import { useAuth } from '../auth/auth-context'

export function SchoolWhatsAppLink({ className = 'button secondary' }: { className?: string }) {
  const userId = useAuth().session?.user.id
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const client = supabase
    if (!client || !userId) return
    const controller = new AbortController()
    kontakSekolah(client, userId, controller.signal).then(
      kontak => { if (kontak) setUrl(whatsappUrl(kontak.whatsapp_number ?? '', kontak.name)) },
      () => { /* tombol opsional: abaikan kegagalan */ },
    )
    return () => controller.abort()
  }, [userId])
  if (!url) return null
  return <a className={className} href={url} target="_blank" rel="noopener noreferrer">
    <MessageCircle aria-hidden="true" size={18} /> Hubungi sekolah via WhatsApp
  </a>
}
