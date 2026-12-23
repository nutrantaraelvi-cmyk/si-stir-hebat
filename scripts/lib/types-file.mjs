// Fungsi murni untuk scripts/gen-types.mjs: dipisah agar dapat diuji tanpa Supabase.

export function normalisasiTipe(text) {
  return `${text.replace(/\r\n/g, '\n').replace(/\s+$/, '')}\n`
}

// Membandingkan berkas tersimpan (null bila belum ada) dengan hasil generate.
export function bandingkanTipe(tersimpan, hasil) {
  if (tersimpan === null) return { sama: false, baris: 1 }
  const a = normalisasiTipe(tersimpan).split('\n')
  const b = normalisasiTipe(hasil).split('\n')
  const panjang = Math.max(a.length, b.length)
  for (let index = 0; index < panjang; index++) {
    if (a[index] !== b[index]) return { sama: false, baris: index + 1 }
  }
  return { sama: true, baris: null }
}

export function argumenGenTypes({ remote }) {
  const args = ['supabase', 'gen', 'types', '--lang', 'typescript', '--schema', 'public']
  return remote ? [...args, '--remote'] : args
}
