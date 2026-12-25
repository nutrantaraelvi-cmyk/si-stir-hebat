import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { anonDeniedTables, probeColumn } from '../scripts/lib/anon-denied-tables.mjs'

// Isi "create table public.x (...)" per tabel, dibaca dari berkas migration.
async function publicTables() {
  const directory = new URL('../supabase/migrations/', import.meta.url)
  const files = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()
  const statements = (await Promise.all(files.map(name => readFile(new URL(name, directory), 'utf8'))))
    .map(sql => sql.replace(/--.*$/gm, '')).join('\n')
  const created = [...statements.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z_]+)\s*\(([\s\S]*?)\n\);/gi)]
  const dropped = new Set([...statements.matchAll(/drop\s+table\s+(?:if\s+exists\s+)?public\.([a-z_]+)/gi)].map(match => match[1]))
  return new Map(created.filter(([, name]) => !dropped.has(name)).map(([, name, body]) => [name, body]))
}

test('pemeriksaan akses anonim mencakup semua tabel public di migration', async () => {
  assert.deepEqual([...anonDeniedTables].sort(), [...(await publicTables()).keys()].sort())
})

test('kolom yang diminta pemeriksaan memang ada di tabelnya', async () => {
  for (const [name, body] of await publicTables()) {
    assert.match(body, new RegExp(`^\\s*${probeColumn(name)}\\s`, 'm'), name)
  }
})
