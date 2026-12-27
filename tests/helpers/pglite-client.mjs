// Klien bergaya supabase-js yang meneruskan panggilan ke PGlite. SQL-nya meniru
// PostgREST (INSERT/UPDATE ... RETURNING) dan Storage API (unggah = INSERT, hapus =
// DELETE), sehingga fungsi API asli diuji terhadap grant, RLS, dan trigger migration.
// Hanya metode yang dipakai tes. Nilai selalu dikirim sebagai parameter.
const ident = name => `"${String(name).trim().replaceAll('"', '""')}"`
const columnList = list => list === '*' ? '*' : list.split(',').map(ident).join(',')

export async function actAs(db, profileId) {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [profileId ?? ''])
  if (profileId) await db.exec('set role authenticated')
}

export function createPgliteClient(db) {
  async function run(text, values) {
    try {
      return { data: (await db.query(text, values)).rows, error: null }
    } catch (error) {
      return { data: null, error: { code: error.code ?? '', message: error.message } }
    }
  }

  function from(table) {
    const target = `public.${ident(table)}`
    const filters = []
    let action = 'select'
    let payload = {}
    let columns = '*'
    let single = false

    async function execute() {
      const values = []
      const bind = value => `$${values.push(value)}`
      const keys = Object.keys(payload)
      const assignments = action === 'update' ? keys.map(key => `${ident(key)} = ${bind(payload[key])}`).join(', ') : ''
      const inserted = action === 'insert' ? keys.map(key => bind(payload[key])).join(', ') : ''
      const where = filters.length ? ` where ${filters.map(([column, value]) => `${ident(column)} = ${bind(value)}`).join(' and ')}` : ''
      const sql = {
        select: `select ${columns} from ${target}${where}`,
        insert: `insert into ${target} (${keys.map(ident).join(', ')}) values (${inserted}) returning ${columns}`,
        update: `update ${target} set ${assignments}${where} returning ${columns}`,
      }[action]
      const result = await run(sql, values)
      if (result.error || !single) return result
      return result.data.length === 1
        ? { data: result.data[0], error: null }
        : { data: null, error: { code: 'PGRST116', message: `${result.data.length} baris` } }
    }

    const builder = {
      select(list) { columns = columnList(list); return builder },
      insert(row) { action = 'insert'; payload = row; return builder },
      update(row) { action = 'update'; payload = row; return builder },
      eq(column, value) { filters.push([column, value]); return builder },
      single() { single = true; return builder },
      then(resolve, reject) { return execute().then(resolve, reject) },
    }
    return builder
  }

  return {
    from,
    async rpc(name, args) {
      const keys = Object.keys(args)
      const result = await run(`select * from public.${ident(name)}(${keys.map((key, index) => `${ident(key)} => $${index + 1}`).join(', ')})`, keys.map(key => args[key]))
      if (result.error) return result
      // Seperti PostgREST: SETOF menjadi larik, tipe baris menjadi objek, selain itu nilai tunggal.
      const [kind] = (await db.query("select p.proretset as many, t.typtype as type from pg_proc p join pg_type t on t.oid = p.prorettype where p.pronamespace = 'public'::regnamespace and p.proname = $1", [name])).rows
      if (kind.many) return result
      return { data: kind.type === 'c' ? result.data[0] : Object.values(result.data[0])[0], error: null }
    },
    storage: {
      from: bucket => ({
        upload: path => run('insert into storage.objects (bucket_id,name) values ($1,$2)', [bucket, path]),
        remove: paths => run('delete from storage.objects where bucket_id=$1 and name=any($2) returning name', [bucket, paths]),
      }),
    },
  }
}
