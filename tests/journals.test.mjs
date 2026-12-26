import test from 'node:test'
import assert from 'node:assert/strict'
import { journalPayload, validateJournal, validateJournalRange } from '../src/features/journals/journal-model.ts'
import { cacheKueri } from '../src/lib/api/cache.ts'
import { pilihanPenugasanJurnal } from '../src/features/journals/journal-assignments.ts'
const valid={assignment_id:'test',topic:' Data Contoh ',activities:' Kegiatan ',reflection:' Refleksi '}
test('journal date filter accepts all dates or an inclusive valid ordered range',()=>{
  for(const [start,end] of [['',''],['2024-02-29','2024-02-29'],['2026-01-01','2026-12-31']]) assert.equal(validateJournalRange(start,end),'')
  for(const [start,end] of [['2026-01-01',''],['','2026-01-01'],['2026-02-29','2026-03-01'],['2026-01-02','2026-01-01'],['0000-01-01','0000-01-02'],['2026-1-1','2026-01-02']]) assert.notEqual(validateJournalRange(start,end),'')
})
test('journal validates meaningful content and unicode length bounds',()=>{
  assert.equal(validateJournal(valid),'')
  for(const draft of [{...valid,assignment_id:''},{...valid,topic:'\n\t'},{...valid,activities:' '},{...valid,topic:'x'.repeat(161)},{...valid,activities:'x'.repeat(4001)},{...valid,reflection:'x'.repeat(2001)}]) assert.notEqual(validateJournal(draft),'')
  assert.equal(validateJournal({...valid,topic:'🎓'.repeat(160)}),'')
})
test('journal payload trims only permitted content and never sends author or snapshots',()=>{
  assert.deepEqual(journalPayload({...valid,created_by:'forged',class_name:'forged'}),{assignment_id:'test',topic:'Data Contoh',activities:'Kegiatan',reflection:'Refleksi'})
})

test('pilihan jurnal hanya memuat penugasan aktif milik guru ini, urut nama kelas', async () => {
  const jawaban = {
    teachers: { data: { id: 'guru-saya' }, error: null },
    teacher_assignments: { data: [
      { id: 't2', teacher_id: 'guru-saya', class_id: 'k2', subject_id: 'm1' },
      { id: 't1', teacher_id: 'guru-saya', class_id: 'k1', subject_id: 'm1' },
      { id: 'lain', teacher_id: 'guru-lain', class_id: 'k1', subject_id: 'm1' },
      { id: 'mapel-nonaktif', teacher_id: 'guru-saya', class_id: 'k1', subject_id: 'm-hilang' },
    ], error: null, count: 4 },
    school_classes: { data: [{ id: 'k1', name: 'Data Contoh 1A', academic_year_id: 't-ada' }, { id: 'k2', name: 'Data Contoh 2A', academic_year_id: 't-hilang' }], error: null, count: 2 },
    subjects: { data: [{ id: 'm1', name: 'Membaca' }], error: null, count: 1 },
    academic_years: { data: [{ id: 't-ada', name: '2026/2027' }], error: null },
  }
  const kueri = hasil => new Proxy({}, { get: (_t, nama) => nama === 'then' ? (ok, gagal) => Promise.resolve(hasil).then(ok, gagal) : () => kueri(hasil) })
  const client = { from: tabel => kueri(jawaban[tabel]) }
  cacheKueri.kosongkan()
  assert.deepEqual(await pilihanPenugasanJurnal(client, 'u1'), {
    choices: [{ id: 't1', label: 'Data Contoh 1A · Membaca · 2026/2027' }, { id: 't2', label: 'Data Contoh 2A · Membaca · Tahun tidak tersedia' }],
    truncated: false,
  })
  jawaban.subjects = { data: null, error: { code: '42501' }, count: null }
  cacheKueri.kosongkan()
  await assert.rejects(pilihanPenugasanJurnal(client, 'u1'), { code: '42501' })
})
