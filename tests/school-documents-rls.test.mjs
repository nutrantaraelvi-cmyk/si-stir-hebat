// Alur dokumen sekolah memakai fungsi API asli terhadap semua migration (PGlite),
// sebagai peran `authenticated`. Tes tiruan di school-documents.test.mjs dan tes
// browser tidak dapat melihat grant kolom, RLS, atau trigger yang menolak klien.
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'
import { buatDrafDokumenSekolah, pesanGalatDokumen, tambahVersiDokumenSekolah, tindakLanjutDokumen } from '../src/features/school-documents/api/index.ts'
import { actAs, createPgliteClient } from './helpers/pglite-client.mjs'

const BUCKET = 'school-documents'
const ids = {
  administrator: '40000000-0000-4000-8000-000000000001',
  principal: '40000000-0000-4000-8000-000000000002',
  teacher: '40000000-0000-4000-8000-000000000003',
  otherTeacher: '40000000-0000-4000-8000-000000000004',
  student: '40000000-0000-4000-8000-000000000005',
  parent: '40000000-0000-4000-8000-000000000006',
  pending: '40000000-0000-4000-8000-000000000007',
  unlinkedTeacher: '40000000-0000-4000-8000-000000000008',
}
const roles = { ...Object.fromEntries(Object.keys(ids).map(name => [name, name])), otherTeacher: 'teacher', unlinkedTeacher: 'teacher' }
const denied = { code: '42501' }
const berkas = name => ({ name, type: 'application/pdf', size: 200 })
let db
let client

before(async () => {
  db = await replayMigrations()
  client = createPgliteClient(db)
  // Stub Storage tidak memberi UPDATE; Supabase memberinya. Tanpa ini tes "tidak
  // dapat ditimpa" selalu lolos walau policy-nya terbuka.
  await db.exec('grant update on storage.objects to authenticated')
  for (const [name, id] of Object.entries(ids)) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    await db.query('update public.profiles set role=$1, full_name=$2 where id=$3', [roles[name], `Data Contoh ${name}`, id])
  }
  for (const [index, name] of ['teacher', 'otherTeacher'].entries()) {
    await db.query('insert into public.teachers (code,name,profile_id,created_by) values ($1,$2,$3,$4)', [`DOK${index}`, `Data Contoh Guru ${index}`, ids[name], ids.administrator])
  }
})
after(() => db?.close())
beforeEach(async () => {
  await actAs(db, null)
  await db.query('delete from storage.objects where bucket_id=$1', [BUCKET])
  await db.query('delete from public.school_documents')
})

const as = name => actAs(db, ids[name])
const rows = async (sql, values) => (await db.query(sql, values)).rows
async function asOwner(sql, values) {
  await actAs(db, null)
  return rows(sql, values)
}
const objectNames = async () => (await asOwner('select name from storage.objects where bucket_id=$1 order by name', [BUCKET])).map(row => row.name)

/** Klien yang menjalankan `action` di antara unggahan berkas dan pembaruan dokumennya. */
const duringUpload = action => ({ ...client, storage: { from: bucket => ({
  ...client.storage.from(bucket),
  async upload(path) {
    const result = await client.storage.from(bucket).upload(path)
    await action()
    return result
  },
}) } })

async function draft(owner = 'teacher') {
  await as(owner)
  return buatDrafDokumenSekolah(client, { category: 'rkt', title: 'Data Contoh Rencana', file: berkas('rencana.pdf') })
}
async function submitted() {
  const created = await draft()
  return tindakLanjutDokumen(client, created.id, created.revision, 'submitted')
}
async function approved() {
  const waiting = await submitted()
  await as('principal')
  return tindakLanjutDokumen(client, waiting.id, waiting.revision, 'approved')
}

test('guru dan kepala sekolah menjalankan seluruh alur dokumen dengan payload klien', async () => {
  const created = await draft()
  assert.deepEqual([created.status, created.revision, created.owner_profile_id], ['draft', 0, ids.teacher])
  assert.deepEqual(await objectNames(), [created.file_path])

  await as('teacher')
  const revised = await tambahVersiDokumenSekolah(client, created.id, created.revision, berkas('rencana-2.pdf'))
  assert.equal(revised.revision, 1)
  const waiting = await tindakLanjutDokumen(client, created.id, revised.revision, 'submitted')
  assert.deepEqual([waiting.status, waiting.revision], ['submitted', 2])

  await as('principal')
  const returned = await tindakLanjutDokumen(client, created.id, waiting.revision, 'needs_revision', 'Data Contoh catatan')
  assert.deepEqual([returned.status, returned.review_note], ['needs_revision', 'Data Contoh catatan'])

  await as('teacher')
  const third = await tambahVersiDokumenSekolah(client, created.id, returned.revision, berkas('rencana-3.pdf'))
  const again = await tindakLanjutDokumen(client, created.id, third.revision, 'submitted')
  await as('principal')
  const accepted = await tindakLanjutDokumen(client, created.id, again.revision, 'approved')
  const archived = await tindakLanjutDokumen(client, created.id, accepted.revision, 'archived')
  assert.equal(archived.status, 'archived')

  const versions = await asOwner('select version_number,file_path from public.document_versions where document_id=$1 order by version_number', [created.id])
  assert.deepEqual(versions.map(row => row.version_number), [1, 2, 3])
  assert.deepEqual(await objectNames(), versions.map(row => row.file_path).sort())
  const reviews = await asOwner('select to_status from public.document_reviews where document_id=$1 order by created_at,id', [created.id])
  assert.deepEqual(reviews.map(row => row.to_status).sort(), ['approved', 'archived', 'needs_revision', 'submitted', 'submitted'])
})

test('revisi usang ditolak dan unggahan yang tidak jadi dipakai dibersihkan', async () => {
  const created = await draft()
  await as('teacher')
  await tambahVersiDokumenSekolah(client, created.id, 0, berkas('rencana-2.pdf'))
  const before = await objectNames()
  await as('teacher')
  await assert.rejects(tambahVersiDokumenSekolah(client, created.id, 0, berkas('rencana-usang.pdf')), /sudah berubah/)
  assert.deepEqual(await objectNames(), before)

  // Dokumen berubah di tab lain selama berkas masih diunggah.
  await as('teacher')
  const renamed = duringUpload(() => rows("update public.school_documents set title='Data Contoh Judul Baru' where id=$1", [created.id]))
  await assert.rejects(tambahVersiDokumenSekolah(renamed, created.id, 1, berkas('rencana-balapan.pdf')), { code: 'PGRST116' })
  assert.deepEqual(await objectNames(), before)
  await as('teacher')
  await assert.rejects(tindakLanjutDokumen(client, created.id, 0, 'submitted'), { code: 'PGRST116' })

  // Dokumen yang sudah diajukan terkunci, jadi sisa unggahan tidak bisa dibersihkan dan harus dilaporkan.
  const sent = duringUpload(() => tindakLanjutDokumen(client, created.id, 2, 'submitted'))
  await assert.rejects(tambahVersiDokumenSekolah(sent, created.id, 2, berkas('rencana-terlambat.pdf')), /hubungi operator/)
  assert.equal((await objectNames()).length, before.length + 1)
})

test('draf yang berkasnya gagal diunggah dibuang', async () => {
  await as('teacher')
  const failure = new Error('unggahan gagal')
  const offlineStorage = { ...client, storage: { from: () => ({ upload: async () => ({ data: null, error: failure }) }) } }
  await assert.rejects(
    buatDrafDokumenSekolah(offlineStorage, { category: 'rkt', title: 'Data Contoh Gagal', file: berkas('gagal.pdf') }),
    error => error === failure,
  )
  assert.deepEqual(await asOwner('select id from public.school_documents'), [])
})

test('peran lain tidak dapat membuat atau membaca dokumen guru', async () => {
  const created = await draft()
  for (const name of ['principal', 'student', 'parent', 'pending']) {
    await as(name)
    await assert.rejects(buatDrafDokumenSekolah(client, { category: 'rkt', title: 'Data Contoh', file: berkas('x.pdf') }), denied, name)
  }
  await as('teacher')
  await assert.rejects(
    rows("insert into public.school_documents (owner_profile_id,category,title,file_path,mime_type,file_size) values ($1,'rkt','Data Contoh',$2,'application/pdf',1)", [ids.otherTeacher, created.file_path]),
    denied,
    'dokumen tidak dapat dibuat atas nama guru lain',
  )
  for (const [name, visible] of [['administrator', 1], ['principal', 1], ['teacher', 1], ['otherTeacher', 0], ['student', 0], ['parent', 0], ['pending', 0]]) {
    await as(name)
    assert.equal((await rows('select id from public.school_documents')).length, visible, name)
    // Riwayat dan berkas memakai fungsi; policy tabel induk harus memberi hasil yang sama.
    assert.equal((await rows('select id from public.document_versions')).length, visible, `versi: ${name}`)
    assert.equal((await rows('select name from storage.objects where bucket_id=$1', [BUCKET])).length, visible, `berkas: ${name}`)
  }
  await actAs(db, null)
  await db.exec('set role anon')
  await assert.rejects(rows('select id from public.school_documents'), denied, 'anon')
})

test('guru nonaktif atau tanpa data guru hanya dapat membaca dokumennya', async () => {
  await assert.rejects(draft('unlinkedTeacher'), error => /belum terhubung/.test(pesanGalatDokumen(error)))

  const created = await draft()
  const setActive = async active => {
    await as('administrator')
    await rows('update public.teachers set is_active=$2 where profile_id=$1', [ids.teacher, active])
  }
  await setActive(false)
  try {
    await assert.rejects(draft(), denied)
    assert.equal((await client.storage.from(BUCKET).upload(`${created.id}/50000000-0000-4000-8000-000000000003-baru.pdf`)).error?.code, '42501')
    await assert.rejects(tindakLanjutDokumen(client, created.id, created.revision, 'submitted'), { code: 'PGRST116' })
    assert.deepEqual((await rows('select status from public.school_documents')), [{ status: 'draft' }])
  } finally {
    await setActive(true)
  }
})

test('dokumen tanpa berkas tidak dapat diajukan, dan keputusan kepala sekolah tidak dapat dibuang', async () => {
  // Tab ditutup setelah baris dibuat, sebelum berkasnya terunggah.
  const id = '50000000-0000-4000-8000-000000000010'
  await as('teacher')
  await rows("insert into public.school_documents (id,category,title,file_path,mime_type,file_size) values ($1,'rkt','Data Contoh',$2,'application/pdf',1)",
    [id, `${id}/50000000-0000-4000-8000-000000000011-hilang.pdf`])
  await assert.rejects(tindakLanjutDokumen(client, id, 0, 'submitted'), error => /belum terunggah/.test(pesanGalatDokumen(error)))
  const replaced = await tambahVersiDokumenSekolah(client, id, 0, berkas('susulan.pdf'))
  const waiting = await tindakLanjutDokumen(client, id, replaced.revision, 'submitted')
  await as('principal')
  const returned = await tindakLanjutDokumen(client, id, waiting.revision, 'needs_revision', 'Data Contoh catatan')

  // Berkas hilang di luar aplikasi: catatan tinjauan tetap tidak boleh ikut terhapus.
  await asOwner('delete from storage.objects where bucket_id=$1', [BUCKET])
  await as('teacher')
  const discarded = await client.rpc('discard_unuploaded_school_document_draft', { target_id: id, expected_revision: returned.revision })
  assert.equal(discarded.error?.code, '40001')
  assert.equal((await asOwner('select id from public.document_reviews where document_id=$1', [id])).length, 2)
})

test('administrator hanya mengubah metadata setelah dokumen diajukan', async () => {
  const waiting = await submitted()
  for (const status of ['submitted', 'approved', 'archived']) {
    if (status !== 'submitted') {
      await as('principal')
      await rows('update public.school_documents set status=$2 where id=$1', [waiting.id, status])
    }
    await as('administrator')
    const path = `${waiting.id}/50000000-0000-4000-8000-000000000001-lain.pdf`
    await assert.rejects(rows('update public.school_documents set file_path=$2 where id=$1', [waiting.id, path]), denied, `berkas saat ${status}`)
    await assert.rejects(rows('update public.school_documents set file_size=1 where id=$1', [waiting.id]), denied, `ukuran saat ${status}`)
    await assert.rejects(rows("update public.school_documents set review_note='Data Contoh palsu' where id=$1", [waiting.id]), denied, `catatan saat ${status}`)
    assert.equal((await client.storage.from(BUCKET).upload(path)).error?.code, '42501', `unggah saat ${status}`)
    const reviewsBefore = (await rows('select id from public.document_reviews where document_id=$1', [waiting.id])).length
    const [renamed] = await rows('update public.school_documents set title=$2 where id=$1 returning title,status', [waiting.id, `Data Contoh ${status}`])
    assert.deepEqual(renamed, { title: `Data Contoh ${status}`, status })
    assert.equal((await rows('select id from public.document_reviews where document_id=$1', [waiting.id])).length, reviewsBefore, 'mengubah judul bukan tinjauan')
  }
})

test('administrator tetap dapat mengganti berkas selama dokumen masih draf', async () => {
  const created = await draft()
  await as('administrator')
  const replaced = await tambahVersiDokumenSekolah(client, created.id, created.revision, berkas('dari-admin.pdf'))
  assert.equal(replaced.revision, 1)
  await assert.rejects(rows("update public.school_documents set review_note='Data Contoh' where id=$1", [created.id]), denied)
})

test('berkas versi yang tercatat tidak dapat dihapus, ditimpa, atau dipindah', async () => {
  const created = await draft()
  const stray = `${created.id}/50000000-0000-4000-8000-000000000002-sisa.pdf`
  for (const name of ['teacher', 'administrator']) {
    await as(name)
    assert.deepEqual((await client.storage.from(BUCKET).remove([created.file_path])).data, [], `hapus versi: ${name}`)
    assert.deepEqual(await rows('update storage.objects set name=$2 where name=$1 returning name', [created.file_path, stray]), [], `pindah: ${name}`)
    assert.equal((await client.storage.from(BUCKET).upload(stray)).error, null)
    assert.deepEqual((await client.storage.from(BUCKET).remove([stray])).data, [{ name: stray }], `bersihkan sisa: ${name}`)
  }
  await as('otherTeacher')
  assert.equal((await client.storage.from(BUCKET).upload(stray)).error?.code, '42501')

  const accepted = await approved()
  for (const name of ['teacher', 'administrator', 'principal']) {
    await as(name)
    assert.deepEqual((await client.storage.from(BUCKET).remove([accepted.file_path])).data, [], `hapus berkas disetujui: ${name}`)
  }
  assert.deepEqual(await objectNames(), [created.file_path, accepted.file_path].sort())
})

// Storage menguji izin dengan upsert ini lalu membatalkannya, juga saat membuat token unggah.
// Token dipakai tanpa pemeriksaan ulang, jadi pembuatannya yang harus ditolak.
test('berkas tidak dapat ditimpa lewat upsert atau token unggah', async () => {
  const created = await draft()
  const empty = `${created.id}/50000000-0000-4000-8000-000000000004-kosong.pdf`
  const probe = async (operation, path) => {
    await db.query("select set_config('storage.operation',$1,false)", [operation])
    try {
      return await rows('insert into storage.objects (bucket_id,name) values ($1,$2) on conflict (bucket_id,name) do update set name=excluded.name returning name', [BUCKET, path])
    } finally {
      await db.query("select set_config('storage.operation','',false)")
    }
  }
  for (const name of ['teacher', 'administrator']) {
    await as(name)
    await assert.rejects(probe('storage.object.upload', created.file_path), denied, `menimpa: ${name}`)
    await assert.rejects(probe('storage.object.sign_upload_url', empty), denied, `token: ${name}`)
  }
  await as('teacher')
  assert.deepEqual(await probe('storage.object.upload', empty), [{ name: empty }], 'unggahan biasa tetap diterima')
})
