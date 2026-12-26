import { BookHeart, ClipboardCheck, ShieldCheck, Sparkles, UsersRound, type LucideIcon } from 'lucide-react'

export const loginRoles: { id: string; label: string; title: string; detail: string; icon: LucideIcon }[] = [
  { id: 'student', label: 'Murid', title: 'Hai, teman hebat!', detail: 'Siap belajar, bermain, dan tumbuh hari ini?', icon: BookHeart },
  { id: 'parent', label: 'Orang tua', title: 'Selamat datang, Ayah/Bunda', detail: 'Temani tumbuh kembang anak melalui ruang sekolah.', icon: UsersRound },
  { id: 'teacher', label: 'Guru', title: 'Selamat datang, Bapak/Ibu Guru', detail: 'Lanjutkan kegiatan belajar dan pendampingan kelas.', icon: ClipboardCheck },
  { id: 'principal', label: 'Kepala sekolah', title: 'Selamat datang, Kepala Sekolah', detail: 'Pantau kegiatan dan layanan sekolah.', icon: ShieldCheck },
  { id: 'administrator', label: 'Administrator', title: 'Selamat datang, Administrator', detail: 'Kelola layanan sekolah sesuai kewenangan akun.', icon: Sparkles },
]

/** Peran akun terakhir di perangkat ini, agar halaman masuk langsung tampil sesuai pemakainya. */
export const LAST_ROLE_KEY = 'si-stir:ruang-masuk'

export function initialRole(value: string | null, fallback: string) {
  return value && loginRoles.some(role => role.id === value) ? value : fallback
}

type PickerProps = { legend: string; ariaLabel?: string; selected: string; onSelect: (id: string) => void }

export function RolePicker({ legend, ariaLabel, selected, onSelect }: PickerProps) {
  return <fieldset className="login-role-picker" aria-label={ariaLabel}>
    <legend>{legend}</legend>
    <div className="login-role-options">{loginRoles.map(role => {
      const Icon = role.icon
      return <button key={role.id} type="button" className="login-role-option" aria-pressed={selected === role.id} onClick={() => onSelect(role.id)}>
        <Icon aria-hidden="true"/><span>{role.label}</span>
      </button>
    })}</div>
  </fieldset>
}
