import test from 'node:test'
import assert from 'node:assert/strict'

const api = () => import('../src/features/attendance/api/student-attendance.ts')

/** Query builder palsu: mencatat setiap pemanggilan dan mengembalikan hasil tetap saat di-await. */
function fakeQuery(result, calls) {
  const builder = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'then') return (resolve, reject) => Promise.resolve(result).then(resolve, reject)
      return (...args) => { calls.push([prop, ...args]); return builder }
    },
  })
  return builder
}

function fakeClient(tables = {}, rpcResult = { data: null, error: null }) {
  const calls = []
  const rpcCalls = []
  return {
    calls, rpcCalls,
    from(table) { calls.push(['from', table]); return fakeQuery(tables[table] ?? { data: [], error: null, count: 0 }, calls) },
    async rpc(name, args) { rpcCalls.push([name, args]); return rpcResult },
  }
}

test('daftarSesiAbsensi memakai sentinel dan melaporkan halaman berikutnya', async () => {
  const { daftarSesiAbsensi } = await api()
  const rows = Array.from({ length: 21 }, (_, i) => ({ id: `s${i}`, class_id: 'c', held_on: '2026-12-01' }))
  const client = fakeClient({ attendance_sessions: { data: rows, error: null } })
  const page = await daftarSesiAbsensi(client, 2)
  assert.equal(page.items.length, 20)
  assert.equal(page.hasMore, true)
  assert.deepEqual(client.calls.find(call => call[0] === 'range'), ['range', 40, 60])
  await assert.rejects(daftarSesiAbsensi(client, -1), /Halaman/)
})

test('muatReferensiKelas menandai referensi terpotong', async () => {
  const { muatReferensiKelas } = await api()
  const client = fakeClient({
    school_classes: { data: [{ id: 'c1', name: '1A', academic_year_id: 'y1', is_active: true }], error: null, count: 1001 },
    academic_years: { data: [{ id: 'y1', name: '2026/2027' }], error: null },
  })
  const result = await muatReferensiKelas(client)
  assert.equal(result.classes.length, 1)
  assert.deepEqual(result.years, { y1: '2026/2027' })
  assert.equal(result.truncated, true)
})

test('kelasPenugasanGuru hanya memuat kelas milik guru dengan mapel aktif', async () => {
  const { kelasPenugasanGuru } = await api()
  const client = fakeClient({
    teachers: { data: { id: 't1' }, error: null },
    teacher_assignments: { data: [
      { teacher_id: 't1', class_id: 'c1', subject_id: 'm1' },
      { teacher_id: 't1', class_id: 'c1', subject_id: 'm1' },
      { teacher_id: 't2', class_id: 'c2', subject_id: 'm1' },
      { teacher_id: 't1', class_id: 'c3', subject_id: 'nonaktif' },
    ], error: null, count: 4 },
    subjects: { data: [{ id: 'm1' }], error: null, count: 1 },
  })
  const result = await kelasPenugasanGuru(client, 'user-1')
  assert.deepEqual(result, { classIds: ['c1'], truncated: false })
  await assert.rejects(kelasPenugasanGuru(client, ' '), /Pengguna/)
})

test('daftarCatatanSesi menolak roster lebih dari 100 peserta', async () => {
  const { daftarCatatanSesi } = await api()
  const big = Array.from({ length: 101 }, (_, i) => ({ id: `r${i}` }))
  await assert.rejects(daftarCatatanSesi(fakeClient({ attendance_records: { data: big, error: null } }), 's1'), /100/)
  const ok = await daftarCatatanSesi(fakeClient({ attendance_records: { data: [{ id: 'r1' }], error: null } }), 's1')
  assert.equal(ok.length, 1)
})

test('riwayatPerubahanAbsensi tidak memanggil server tanpa catatan dan memotong di 200', async () => {
  const { riwayatPerubahanAbsensi } = await api()
  const empty = fakeClient()
  assert.deepEqual(await riwayatPerubahanAbsensi(empty, []), { items: [], truncated: false })
  assert.equal(empty.calls.length, 0)
  const rows = Array.from({ length: 201 }, (_, i) => ({ id: `h${i}` }))
  const result = await riwayatPerubahanAbsensi(fakeClient({ attendance_changes: { data: rows, error: null } }), ['r1'])
  assert.equal(result.items.length, 200)
  assert.equal(result.truncated, true)
})

test('alasanSusulan membaca lewat RPC, bukan kolom sesi yang tertutup', async () => {
  const { alasanSusulan, daftarSesiAbsensi } = await api()
  const client = fakeClient({}, { data: 'Data Contoh internet mati', error: null })
  assert.equal(await alasanSusulan(client, 's1'), 'Data Contoh internet mati')
  assert.deepEqual(client.rpcCalls, [['attendance_late_reason', { target_session: 's1' }]])
  assert.equal(await alasanSusulan(fakeClient(), 's1'), '')
  const denied = { code: '42501', message: 'permission denied' }
  await assert.rejects(alasanSusulan(fakeClient({}, { data: null, error: denied }), 's1'), error => error === denied)
  await assert.rejects(alasanSusulan(client, ' '), /Sesi absensi/)
  await daftarSesiAbsensi(client)
  assert.deepEqual(client.calls.find(call => call[0] === 'select'), ['select', 'id,class_id,held_on'])
})

test('simpanAbsensi meneruskan revisi apa adanya dan error server', async () => {
  const { simpanAbsensi } = await api()
  const changes = [{ id: 'r1', status: 'present', revision: 3, reason: '' }]
  const client = fakeClient({}, { data: 1, error: null })
  assert.equal(await simpanAbsensi(client, 's1', changes), 1)
  assert.deepEqual(client.rpcCalls[0], ['record_attendance', { target_session: 's1', changes }])
  const conflict = { code: '40001', message: 'modified' }
  await assert.rejects(simpanAbsensi(fakeClient({}, { data: null, error: conflict }), 's1', changes), error => error === conflict)
  await assert.rejects(simpanAbsensi(client, 's1', []), /perubahan/)
})

test('buatSesiAbsensi memvalidasi tanggal dan mengembalikan id', async () => {
  const { buatSesiAbsensi } = await api()
  const client = fakeClient({ attendance_sessions: { data: { id: 'new' }, error: null } })
  assert.equal(await buatSesiAbsensi(client, 'c1', '2026-12-23'), 'new')
  assert.deepEqual(client.calls.find(call => call[0] === 'insert'), ['insert', { class_id: 'c1', held_on: '2026-12-23' }])
  await assert.rejects(buatSesiAbsensi(client, 'c1', '23-12-2026'), /tidak valid/)
})

test('imporAbsensi mengirim parameter idempoten persis', async () => {
  const { imporAbsensi } = await api()
  const client = fakeClient({}, { data: 2, error: null })
  const input = { sessionId: 's1', changes: [{ id: 'r1', status: 'sick', revision: 0, reason: '' }], requestId: 'req', sourceName: 'a.xlsx', sourceSha256: 'abc', sourceRows: 5 }
  assert.equal(await imporAbsensi(client, input), 2)
  assert.deepEqual(client.rpcCalls[0], ['import_attendance', {
    target_session: 's1', changes: input.changes, request_id: 'req', source_name: 'a.xlsx', source_sha256: 'abc', source_rows: 5,
  }])
  await assert.rejects(imporAbsensi(client, { ...input, requestId: ' ' }), /tidak valid/)
})

test('catatanSaatIni memetakan id ke status dan revisi', async () => {
  const { catatanSaatIni } = await api()
  const client = fakeClient({ attendance_records: { data: [{ id: 'r1', status: 'present', revision: 2 }, { id: 'r2', status: null, revision: 0 }], error: null } })
  assert.deepEqual(await catatanSaatIni(client, ['r1', 'r2']), { r1: { status: 'present', revision: 2 }, r2: { status: null, revision: 0 } })
})

test('jawaban tanpa jumlah tersimpan tidak dianggap berhasil', async () => {
  const { imporAbsensi, simpanAbsensi } = await api()
  const changes = [{ id: 'r1', status: 'present', revision: 0, reason: '' }]
  // supabase-js mengubah 404 kosong dari gateway menjadi { data: null, error: null }.
  const empty = fakeClient({}, { data: null, error: null })
  await assert.rejects(simpanAbsensi(empty, 's1', changes), /tidak dikenali/)
  await assert.rejects(imporAbsensi(empty, { sessionId: 's1', changes, requestId: 'req', sourceName: 'a.xlsx', sourceSha256: 'abc', sourceRows: 1 }), /tidak dikenali/)
})

test('sesiRekapAbsensi menolak rentang lebih dari 31 sesi', async () => {
  const { sesiRekapAbsensi } = await api()
  const rows = Array.from({ length: 32 }, (_, i) => ({ id: `s${i}`, held_on: '2026-12-01' }))
  await assert.rejects(sesiRekapAbsensi(fakeClient({ attendance_sessions: { data: rows, error: null } }), 'c1', '2026-12-01', '2026-12-31'), /31/)
})
