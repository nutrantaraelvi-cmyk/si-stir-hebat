import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import {
  SCHOOL_TIME_LABEL, SCHOOL_TIME_ZONE, formatSchoolDate, formatSchoolDateTime, formatSchoolTime,
  schoolDateOffset, schoolLocalToIso, schoolToday,
} from '../src/utils/date.ts'

// SDN 03 Wonosari berada di Boalemo, Gorontalo: WITA (UTC+8, tanpa DST).

test('zona waktu sekolah adalah WITA', () => {
  assert.equal(SCHOOL_TIME_ZONE, 'Asia/Makassar')
  assert.equal(SCHOOL_TIME_LABEL, 'WITA')
})

test('"hari ini" berganti pada tengah malam WITA, sama dengan trigger database', () => {
  assert.equal(schoolToday(new Date('2026-12-22T15:59:00Z')), '2026-12-22') // 23.59 WITA
  assert.equal(schoolToday(new Date('2026-12-22T16:00:00Z')), '2026-12-23') // 00.00 WITA
  assert.equal(schoolToday(new Date('2026-12-31T16:30:00Z')), '2027-01-01') // 00.30 WITA, tahun baru
})

test('pergeseran hari dihitung dari tanggal hari ini', () => {
  const now = new Date('2026-12-22T16:30:00Z') // 00.30 WITA 23 Desember
  assert.equal(schoolDateOffset(0, now), '2026-12-23')
  assert.equal(schoolDateOffset(-13, now), '2026-12-10')
})

test('migration batas hari WITA mencakup semua fungsi tanggal database', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261224100000_school_day_wita.sql', import.meta.url), 'utf8')
  const body = sql.replace(/^--.*$/gm, '')
  assert.doesNotMatch(body, /Asia\/Jakarta/)
  assert.match(body, /\(now\(\) at time zone 'Asia\/Makassar'\)::date/)
})

test('input jam lokal guru dibaca sebagai WITA', () => {
  assert.equal(schoolLocalToIso('2026-12-23T07:00'), '2026-12-22T23:00:00.000Z')
  assert.equal(schoolLocalToIso(''), null)
})

test('format tanggal dan jam memakai jam dinding sekolah', () => {
  assert.equal(formatSchoolTime('2026-12-22T23:00:00Z'), '07.00')
  assert.equal(formatSchoolDate('2026-12-23'), '23 Desember 2026')
  assert.match(formatSchoolDateTime('2026-12-22T23:00:00Z'), /23\/12\/2026.*07\.00/)
})

async function* sourceFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir)
    if (entry.isDirectory()) yield* sourceFiles(path)
    else if (/\.(ts|tsx)$/.test(entry.name)) yield path
  }
}

test('zona waktu hanya ditulis di src/utils/date.ts', async () => {
  const offenders = []
  for await (const file of sourceFiles(new URL('../src/', import.meta.url))) {
    if (file.pathname.endsWith('/src/utils/date.ts')) continue
    const text = await readFile(file, 'utf8')
    if (/Asia\/Jakarta|\+07:00|\bWIB\b/.test(text)) offenders.push(file.pathname.split('/src/')[1])
  }
  assert.deepEqual(offenders, [])
})

test('tanggal dan jam di layar tidak mengikuti zona perangkat', async () => {
  const offenders = []
  for await (const file of sourceFiles(new URL('../src/', import.meta.url))) {
    if (file.pathname.endsWith('/src/utils/date.ts')) continue
    const text = await readFile(file, 'utf8')
    if (/new Date\([^\n]*\)\.toLocale(Date|Time)?String\(/.test(text)) offenders.push(file.pathname.split('/src/')[1])
  }
  assert.deepEqual(offenders, [], 'pakai formatSchoolDate/formatSchoolTime/formatSchoolDateTime')
})
