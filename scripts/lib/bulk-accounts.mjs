import { randomInt } from 'node:crypto'

const ROLE_ALIASES = new Map([
  ['guru', 'teacher'],
  ['teacher', 'teacher'],
  ['kepala sekolah', 'principal'],
  ['kepsek', 'principal'],
  ['principal', 'principal'],
  ['siswa', 'student'],
  ['murid', 'student'],
  ['student', 'student'],
  ['wali', 'parent'],
  ['orang tua', 'parent'],
  ['orangtua', 'parent'],
  ['parent', 'parent'],
])

export const ROLE_LABELS = Object.freeze({
  principal: 'kepala sekolah',
  teacher: 'guru',
  student: 'siswa',
  parent: 'wali',
})

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
const MAX_NAME_LENGTH = 120

// Administrator accounts are deliberately excluded: they stay a manual, rare step.
export function toRole(value) {
  return ROLE_ALIASES.get(String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')) ?? null
}

export function generatePassword(length = 12) {
  return Array.from({ length }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join('')
}

export function splitCsvLine(line, separator) {
  const cells = []
  let current = ''
  let quoted = false
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]
    if (quoted && char === '"' && line[i + 1] === '"') {
      current += '"'
      i += 1
    } else if (char === '"') {
      quoted = !quoted
    } else if (char === separator && !quoted) {
      cells.push(current)
      current = ''
    } else {
      current += char
    }
  }
  return [...cells, current].map((cell) => cell.trim())
}

function validateRow(cells, columns, line, seenEmails) {
  const email = (cells[columns.email] ?? '').toLowerCase()
  const fullName = cells[columns.nama] ?? ''
  const role = toRole(cells[columns.peran])
  if (!EMAIL_PATTERN.test(email)) return { error: `email "${email}" tidak valid` }
  if (!fullName) return { error: 'nama kosong' }
  if (fullName.length > MAX_NAME_LENGTH) return { error: `nama lebih dari ${MAX_NAME_LENGTH} karakter` }
  if (!role) return { error: `peran "${cells[columns.peran] ?? ''}" tidak dikenal (pakai: guru, kepala sekolah, siswa, wali)` }
  if (seenEmails.has(email)) return { error: `email ${email} muncul dua kali` }
  return { row: { line, email, fullName, role } }
}

export function parseAccountsCsv(text) {
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/)
  const header = lines[0] ?? ''
  const separator = header.split(';').length > header.split(',').length ? ';' : ','
  const names = splitCsvLine(header, separator).map((name) => name.toLowerCase())
  const columns = { email: names.indexOf('email'), nama: names.indexOf('nama'), peran: names.indexOf('peran') }
  if (Object.values(columns).some((index) => index < 0)) {
    return { rows: [], errors: [{ line: 1, message: 'Baris pertama harus berisi kolom: email, nama, peran' }] }
  }

  const result = lines.slice(1).reduce((acc, raw, index) => {
    if (!raw.trim()) return acc
    const line = index + 2
    const { row, error } = validateRow(splitCsvLine(raw, separator), columns, line, acc.seen)
    if (error) return { ...acc, errors: [...acc.errors, { line, message: error }] }
    return { rows: [...acc.rows, row], errors: acc.errors, seen: new Set([...acc.seen, row.email]) }
  }, { rows: [], errors: [], seen: new Set() })

  return { rows: result.rows, errors: result.errors }
}

const normalizeName = (name) => String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

// Peran dan nama di CSV harus sama dengan akun, supaya salah ketik email tidak
// mengganti kata sandi orang lain. Administrator ikut tertolak karena perannya
// tidak bisa ditulis di CSV.
function resetProblem(row, profile) {
  if (profile.role !== row.role) return `peran akun ini ${ROLE_LABELS[profile.role] ?? profile.role}, bukan ${ROLE_LABELS[row.role]}`
  if (normalizeName(profile.full_name) !== normalizeName(row.fullName)) return 'nama di CSV berbeda dengan nama akun ini'
  return ''
}

export async function resetPassword(client, user, row) {
  const withoutPassword = (status) => ({ ...row, password: '', status })
  if (!user) return withoutPassword('dilewati: email belum terdaftar')

  const { data, error } = await client.from('profiles').select('role, full_name').eq('id', user.id).single()
  if (error) return withoutPassword(`gagal: ${error.message}`)
  const problem = resetProblem(row, data)
  if (problem) return withoutPassword(`dilewati: ${problem}`)

  const password = generatePassword()
  const update = await client.auth.admin.updateUserById(user.id, { password })
  return update.error ? withoutPassword(`gagal: ${update.error.message}`) : { ...row, password, status: 'kata sandi diganti' }
}
