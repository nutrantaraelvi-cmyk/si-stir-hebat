import test from 'node:test'
import assert from 'node:assert/strict'

test('school documents API uses bounded pagination and omits private payload fields', async () => {
  const { daftarDokumenSekolah, riwayatVersiDokumen } = await import('../src/features/school-documents/api/index.ts')
  const rows = Array.from({ length: 26 }, (_, index) => ({ id: String(index), title: 'Data Contoh' }))
  let queriedTable = ''
  let range
  const client = {
    from(table) {
      queriedTable = table
      return {
        select(columns) { assert.equal(columns.includes('review_note'), true); return this },
        order() { return this },
        eq() { return this },
        range(start, end) { range = [start, end]; return this },
        then(resolve) { return resolve({ data: rows, error: null }) },
      }
    },
  }
  const page = await daftarDokumenSekolah(client, 0, 'submitted')
  assert.equal(queriedTable, 'school_documents')
  assert.deepEqual(range, [0, 25])
  assert.equal(page.items.length, 25)
  assert.equal(page.hasMore, true)
  await assert.rejects(daftarDokumenSekolah(client, -1), /Halaman/)
  await assert.rejects(riwayatVersiDokumen(client, ' '), /Identitas/)
})

test('document status API uses revision guard and requires a reason for revision requests', async () => {
  const { tindakLanjutDokumen } = await import('../src/features/school-documents/api/index.ts')
  let payload
  let filters = []
  const query = {
    update(value) { payload = value; return this },
    eq(key, value) { filters.push([key, value]); return this },
    select() { return this },
    async single() { return { data: { id: 'doc-1', status: payload.status, revision: 5 }, error: null } },
  }
  const client = { from() { return query } }
  await assert.rejects(tindakLanjutDokumen(client, 'doc-1', 0, 'needs_revision', 'x'), /Catatan revisi/)
  const result = await tindakLanjutDokumen(client, 'doc-1', 4, 'submitted')
  assert.deepEqual(payload, { status: 'submitted' }, 'revision hanya dinaikkan trigger database')
  assert.deepEqual(filters, [['id', 'doc-1'], ['revision', 4]])
  assert.equal(result.status, 'submitted')
})

test('versi yang tersimpan tetapi jawabannya hilang dilaporkan berhasil; revisi basi tidak mengunggah apa pun', async () => {
  const { pesanGalatDokumen, tambahVersiDokumenSekolah } = await import('../src/features/school-documents/api/index.ts')
  const file = { name: 'rencana.pdf', type: 'application/pdf', size: 200 }
  const build = (committed, cleaned = true) => {
    const log = { uploads: 0, removed: [] }
    let row = { id: 'doc-1', file_path: 'doc-1/lama.pdf', revision: 3 }
    const from = () => {
      let patch
      const query = {
        select: () => query, eq: () => query, update: value => { patch = value; return query },
        single: async () => {
          if (!patch) return { data: row, error: null }
          if (committed) row = { ...row, ...patch, revision: row.revision + 1 }
          return { data: null, error: { code: '', message: 'TypeError: Failed to fetch' } }
        },
      }
      return query
    }
    const bucket = { upload: async () => { log.uploads += 1; return { error: null } }, remove: async paths => { log.removed.push(...paths); return { data: cleaned ? paths.map(name => ({ name })) : [], error: null } } }
    return { log, client: { from, storage: { from: () => bucket } } }
  }
  const stored = build(true)
  assert.equal((await tambahVersiDokumenSekolah(stored.client, 'doc-1', 3, file)).revision, 4)
  assert.deepEqual(stored.log.removed, [])
  const lost = build(false)
  await assert.rejects(tambahVersiDokumenSekolah(lost.client, 'doc-1', 3, file), { message: 'TypeError: Failed to fetch' })
  assert.equal(lost.log.removed.length, 1)
  await assert.rejects(tambahVersiDokumenSekolah(lost.client, 'doc-1', 2, file), /sudah berubah/)
  assert.equal(lost.log.uploads, 1)
  // Policy yang menolak penghapusan menjawab daftar kosong tanpa galat.
  const orphaned = await tambahVersiDokumenSekolah(build(false, false).client, 'doc-1', 3, file).catch(error => error)
  assert.match(pesanGalatDokumen(orphaned), /hubungi operator/)
  const stale = await tambahVersiDokumenSekolah(build(false).client, 'doc-1', 2, file).catch(error => error)
  assert.match(pesanGalatDokumen(stale), /sudah berubah/)
})

test('hanya penolakan pasti yang diberi penjelasan sendiri', async () => {
  const { pesanGalatDokumen } = await import('../src/features/school-documents/api/index.ts')
  assert.match(pesanGalatDokumen({ code: '55000', message: 'Document file has not been uploaded' }), /belum terunggah/)
  assert.match(pesanGalatDokumen({ code: '42501', message: 'new row violates row-level security policy for table "school_documents"' }), /belum terhubung/)
  for (const other of [undefined, new Error('Failed to fetch'), { code: '55000', message: 'lain' }, { code: '42501', message: 'mfa_required' },
    { code: '42501', message: 'new row violates row-level security policy "zz_require_mfa_when_enrolled" for table "school_documents"' }]) {
    assert.equal(pesanGalatDokumen(other), undefined)
  }
})

test('document upload enforces client bounds and discards only an unuploaded draft on failure', async () => {
  const { buatDrafDokumenSekolah } = await import('../src/features/school-documents/api/index.ts')
  let metadata
  let uploadedPath
  let cleanup
  const uploadFailure = new Error('synthetic upload failure')
  const query = {
    insert(value) { metadata = value; return this },
    select() { return this },
    async single() { return { data: { ...metadata, owner_profile_id: 'teacher-1', status: 'draft', revision: 0 }, error: null } },
  }
  const client = {
    from(table) { assert.equal(table, 'school_documents'); return query },
    storage: { from(bucket) { assert.equal(bucket, 'school-documents'); return { async upload(path) { uploadedPath = path; return { error: uploadFailure } } } } },
    async rpc(name, args) { cleanup = [name, args]; return { data: null, error: null } },
  }
  const file = { name: '../../rencana final.pdf', type: 'application/pdf', size: 200 }
  await assert.rejects(buatDrafDokumenSekolah(client, { category: 'rkt', title: 'Data Contoh Rencana', file }), error => error === uploadFailure)
  assert.match(uploadedPath, /^[0-9a-f-]{36}\/[0-9a-f-]{36}-rencana_final\.pdf$/)
  assert.equal(metadata.file_path, uploadedPath)
  assert.deepEqual(cleanup, ['discard_unuploaded_school_document_draft', { target_id: metadata.id, expected_revision: 0 }])
  await assert.rejects(buatDrafDokumenSekolah(client, { category: 'rkt', title: 'Data Contoh', file: { ...file, type: 'text/plain' } }), /Berkas harus/)
})
