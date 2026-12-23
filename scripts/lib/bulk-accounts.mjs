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

function splitLine(line, separator) {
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
  const names = splitLine(header, separator).map((name) => name.toLowerCase())
  const columns = { email: names.indexOf('email'), nama: names.indexOf('nama'), peran: names.indexOf('peran') }
  if (Object.values(columns).some((index) => index < 0)) {
    return { rows: [], errors: [{ line: 1, message: 'Baris pertama harus berisi kolom: email, nama, peran' }] }
  }

  const result = lines.slice(1).reduce((acc, raw, index) => {
    if (!raw.trim()) return acc
    const line = index + 2
    const { row, error } = validateRow(splitLine(raw, separator), columns, line, acc.seen)
    if (error) return { ...acc, errors: [...acc.errors, { line, message: error }] }
    return { rows: [...acc.rows, row], errors: acc.errors, seen: new Set([...acc.seen, row.email]) }
  }, { rows: [], errors: [], seen: new Set() })

  return { rows: result.rows, errors: result.errors }
}
