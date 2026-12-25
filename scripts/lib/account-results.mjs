import { closeSync, openSync, writeSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { createCsv } from '../../src/utils/csv.ts'
import { ROLE_LABELS } from './bulk-accounts.mjs'

const HEADERS = ['email', 'nama', 'peran', 'kata sandi', 'status']

export function resultsPath(inputPath, resetMode) {
  const name = basename(inputPath, extname(inputPath))
  return join(dirname(inputPath), `${name}${resetMode ? '-sandi-baru' : ''}-hasil.csv`)
}

// Kata sandi hanya ada di file ini. Karena itu file dibuka sebelum akun pertama
// diubah, tiap baris langsung ditulis, dan file hasil lama tidak pernah ditimpa.
export function openResults(path) {
  let file
  try {
    file = openSync(path, 'wx', 0o600)
  } catch (error) {
    if (error.code !== 'EEXIST') throw new Error(`file hasil ${path} tidak bisa dibuat (${error.code}). Tidak ada akun yang diubah.`, { cause: error })
    throw new Error(`${path} sudah ada dan mungkin berisi kata sandi yang belum dibagikan. Hapus atau pindahkan dulu. Tidak ada akun yang diubah.`, { cause: error })
  }
  writeSync(file, createCsv(HEADERS, []))
  return {
    add(result) {
      const cells = [result.email, result.fullName, ROLE_LABELS[result.role], result.password, result.status]
      writeSync(file, createCsv(cells, []).replace(/^\uFEFF/, ''))
    },
    close() { closeSync(file) },
  }
}
