// Alat uji untuk policy RLS pada tabel besar: berapa kali fungsi pemeriksa hak dipanggil,
// dan baris mana yang terlihat. Jumlah panggilan dipakai sebagai ukuran karena tidak
// bergantung pada kecepatan mesin, berbeda dengan waktu kueri.
// Semua fungsi di sini dipanggil di dalam transaksi milik tes.
const CALLS = "select coalesce(sum(calls),0)::int as calls from pg_stat_xact_user_functions where schemaname='school_private'"

async function inSavepoint(db, profileId, body) {
  await db.exec('savepoint access_cost')
  try {
    await db.exec("set local track_functions = 'all'")
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [profileId])
    return await body()
  } finally {
    await db.exec('rollback to savepoint access_cost')
  }
}

/** Baris yang dilihat akun ini lewat RLS dan jumlah panggilan fungsi school_private untuk itu. */
export const readAs = (db, profileId, sql) => inSavepoint(db, profileId, async () => {
  const count = async () => (await db.query(CALLS)).rows[0].calls
  const earlier = await count()
  await db.exec('set local role authenticated')
  const { rows } = await db.query(sql)
  await db.exec('reset role')
  return { ids: rows.map(row => row.id).sort(), calls: await count() - earlier }
})

/** Baris yang seharusnya terlihat: fungsi aturan akses dinilai per baris tanpa RLS. */
export const allowedFor = (db, profileId, table, rule) => inSavepoint(db, profileId, async () => {
  const { rows } = await db.query(`select t.id from public.${table} t where ${rule}`)
  return rows.map(row => row.id).sort()
})
