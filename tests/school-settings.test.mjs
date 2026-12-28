import test from 'node:test'
import assert from 'node:assert/strict'
import { eventDateLabel, monthLabel, monthRange, orderEvents, shiftMonth, validateCalendarEvent } from '../src/features/school-settings/calendar-model.ts'
import { daftarAgenda } from '../src/features/school-settings/calendar-api.ts'
import { parseKkm, parseRetentionYears, statusCode, validateReference } from '../src/features/school-settings/settings-model.ts'
import { canManageSchoolSettings, canReadSchoolCalendar, canReadSchoolSettings } from '../src/utils/permissions.ts'

const agenda = { eventDate: '2027-01-29', endDate: '', kind: 'libur', title: 'Data Contoh libur', description: '' }

test('bulan bergeser melewati tahun dan Februari kabisat', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
  assert.deepEqual(monthRange('2028-02'), { first: '2028-02-01', last: '2028-02-29' })
  assert.deepEqual(monthRange('2026-12'), { first: '2026-12-01', last: '2026-12-31' })
  assert.equal(monthLabel('2027-01'), 'Januari 2027')
})

test('validasi agenda menolak isian yang juga ditolak database', () => {
  assert.equal(validateCalendarEvent(agenda), '')
  assert.equal(validateCalendarEvent({ ...agenda, endDate: '2027-01-29' }), '')
  assert.match(validateCalendarEvent({ ...agenda, title: '   ' }), /nama agenda/)
  assert.match(validateCalendarEvent({ ...agenda, title: 'x'.repeat(161) }), /160/)
  assert.match(validateCalendarEvent({ ...agenda, kind: 'toString' }), /jenis/)
  assert.match(validateCalendarEvent({ ...agenda, eventDate: '2027-02-30' }), /mulai/)
  assert.match(validateCalendarEvent({ ...agenda, endDate: '2027-01-28' }), /mendahului/)
  assert.match(validateCalendarEvent({ ...agenda, description: 'x'.repeat(2001) }), /2000/)
})

test('tanggal agenda sehari dan beberapa hari', () => {
  assert.equal(eventDateLabel({ event_date: '2027-01-29', end_date: null }), 'Jumat, 29 Januari 2027')
  assert.equal(eventDateLabel({ event_date: '2027-01-29', end_date: '2027-01-29' }), 'Jumat, 29 Januari 2027')
  assert.equal(eventDateLabel({ event_date: '2027-01-29', end_date: '2027-02-02' }), 'Jumat, 29 Januari 2027 sampai Selasa, 2 Februari 2027')
  assert.deepEqual(orderEvents([{ id: 'b', event_date: '2027-01-02', title: 'B' }, { id: 'a', event_date: '2027-01-01', title: 'A' }]).map(item => item.id), ['a', 'b'])
})

// Klien tiruan yang menerapkan filter, supaya agenda lintas bulan benar-benar teruji.
function calendarClient(rows) {
  return { from: () => {
    let result = rows
    const query = {
      select: () => query, order: () => query, abortSignal: () => query,
      gte: (key, value) => { result = result.filter(row => row[key] !== null && row[key] >= value); return query },
      lte: (key, value) => { result = result.filter(row => row[key] !== null && row[key] <= value); return query },
      lt: (key, value) => { result = result.filter(row => row[key] !== null && row[key] < value); return query },
      limit: count => { result = result.slice(0, count); return query },
      then: (resolve, reject) => Promise.resolve({ data: result, error: null }).then(resolve, reject),
    }
    return query
  } }
}

test('agenda yang melewati pergantian bulan tampil di kedua bulan', async () => {
  const signal = new AbortController().signal
  const rows = [
    { id: 'lintas', event_date: '2027-01-29', end_date: '2027-02-02', title: 'Kemah' },
    { id: 'sehari', event_date: '2027-01-10', end_date: null, title: 'Rapat' },
    { id: 'panjang', event_date: '2026-12-20', end_date: '2027-03-01', title: 'Libur' },
  ]
  const ids = async month => (await daftarAgenda(calendarClient(rows), month, signal)).items.map(item => item.id)
  assert.deepEqual(await ids('2027-01'), ['panjang', 'sehari', 'lintas'])
  assert.deepEqual(await ids('2027-02'), ['panjang', 'lintas'])
  assert.deepEqual(await ids('2027-04'), [])
  const many = Array.from({ length: 201 }, (_, index) => ({ id: String(index), event_date: '2027-05-01', end_date: null, title: 'Contoh' }))
  const full = await daftarAgenda(calendarClient(many), '2027-05', signal)
  assert.equal(full.items.length, 200)
  assert.equal(full.truncated, true)
})

test('isian KKM menerima koma dan menolak nilai di luar 0-100', () => {
  assert.equal(parseKkm('75'), 75)
  assert.equal(parseKkm(' 72,5 '), 72.5)
  assert.equal(parseKkm('0'), 0)
  assert.equal(parseKkm('100'), 100)
  for (const value of ['', '-1', '100.01', '101', '7e1', '72.555', 'abc']) assert.equal(parseKkm(value), null, value)
})

test('masa simpan berupa bilangan bulat 0-100', () => {
  assert.equal(parseRetentionYears('5'), 5)
  for (const value of ['', '-1', '1.5', '101', 'lima']) assert.equal(parseRetentionYears(value), null, value)
})

test('kode status selalu sesuai pola database', () => {
  assert.equal(statusCode('Cuti bersama'), 'cuti_bersama')
  assert.equal(statusCode('Dinas luar (DL)'), 'dinas_luar_dl')
  for (const name of ['Cuti', '2 jam terlambat', '---', 'Énergi', 'x'.repeat(80), `${'a'.repeat(39)} b`]) assert.match(statusCode(name), /^[a-z][a-z0-9_]{0,39}$/, name)
})

test('daftar pilihan wajib bernama, dan kategori diperiksa bila dipakai', () => {
  const input = { name: 'Prota', category: 'perencanaan', isActive: true }
  assert.equal(validateReference(input, 120, true), '')
  assert.equal(validateReference({ ...input, category: '' }, 80, false), '')
  assert.match(validateReference({ ...input, category: '' }, 120, true), /kategori/)
  assert.match(validateReference({ ...input, name: ' ' }, 120, true), /nama/i)
  assert.match(validateReference({ ...input, name: 'x'.repeat(81) }, 80, false), /80/)
})

test('kalender untuk lima peran; pengaturan hanya administrator dan kepala sekolah', () => {
  for (const role of ['administrator', 'principal', 'teacher', 'student', 'parent']) assert.equal(canReadSchoolCalendar(role), true, role)
  assert.equal(canReadSchoolCalendar('pending'), false)
  assert.deepEqual(['administrator', 'principal', 'teacher', 'student', 'parent', 'pending', null].filter(canReadSchoolSettings), ['administrator', 'principal'])
  assert.deepEqual(['administrator', 'principal', 'teacher', 'student', 'parent', 'pending', null].filter(canManageSchoolSettings), ['administrator'])
})
