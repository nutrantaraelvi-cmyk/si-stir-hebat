import { splitCsvLine } from './bulk-accounts.mjs'

const CODE_PATTERN = /^[A-Z0-9_-]{1,30}$/
const MAX_NAME_LENGTH = 120

// Pesan tidak memuat nama murid agar aman bila layar difoto atau disalin.
function problemOf({ code, name, class: className }, seen) {
  if (!CODE_PATTERN.test(code)) return 'kode hanya boleh huruf, angka, garis bawah, atau tanda hubung (1-30 karakter)'
  if (seen.has(code)) return `kode ${code} muncul lebih dari sekali`
  if (!name) return 'nama kosong'
  if (Array.from(name).length > MAX_NAME_LENGTH) return `nama lebih dari ${MAX_NAME_LENGTH} karakter`
  if (name.includes('\uFFFD')) return 'nama berisi huruf rusak; simpan ulang sebagai CSV UTF-8'
  if (!className) return 'kelas kosong'
  return ''
}

export function parseStudentsCsv(text) {
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/)
  const header = lines[0] ?? ''
  const separator = header.split(';').length > header.split(',').length ? ';' : ','
  const names = splitCsvLine(header, separator).map(name => name.toLowerCase())
  const [code, name, className] = ['kode', 'nama', 'kelas'].map(column => names.indexOf(column))
  if ([code, name, className].some(index => index < 0)) {
    return { rows: [], errors: [{ line: 1, message: 'Baris pertama harus berisi kolom: kode, nama, kelas' }] }
  }

  const seen = new Set()
  const rows = []
  const errors = []
  for (const [index, raw] of lines.entries()) {
    if (index === 0 || !raw.replaceAll(separator, '').trim()) continue
    const cells = splitCsvLine(raw, separator)
    const classCell = cells[className] ?? ''
    const row = {
      line: index + 1,
      code: (cells[code] ?? '').toUpperCase(),
      name: cells[name] ?? '',
      class: /^[1-6]$/.test(classCell) ? `Kelas ${classCell}` : classCell,
    }
    const message = problemOf(row, seen)
    seen.add(row.code)
    if (message) errors.push({ line: row.line, message })
    else rows.push(row)
  }
  return { rows, errors }
}
