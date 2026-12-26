// Mengecilkan foto di perangkat sebelum diunggah: foto kamera HP 4-8 MB menjadi ratusan KB,
// sehingga cepat terkirim di jaringan seluler dan hemat penyimpanan.
const MAX_SIDE = 2048
const QUALITY = .82
/** PNG kecil biasanya ikon atau bagan; mengubahnya menjadi JPEG hanya mengaburkan garisnya. */
const KEEP_PNG_BELOW = 1024 * 1024

export const PHOTO_UNREADABLE = 'Foto ini tidak bisa diproses. Pilih foto lain atau ambil ulang.'

async function redraw(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) return null
    // JPEG tidak punya transparansi; tanpa latar putih, bagian bening menjadi hitam.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise(resolve => { canvas.toBlob(resolve, 'image/jpeg', QUALITY) })
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * Berkas selain foto, PNG kecil, dan PNG yang tidak mengecil dikembalikan apa adanya.
 * JPEG selalu digambar ulang karena itu juga membuang data tersembunyi seperti lokasi GPS.
 * Foto yang tidak bisa digambar ulang menghasilkan null, supaya aslinya tidak terkirim diam-diam.
 */
export async function compressPhoto(file: File): Promise<File | null> {
  const jpeg = file.type === 'image/jpeg'
  if (!jpeg && !(file.type === 'image/png' && file.size > KEEP_PNG_BELOW)) return file
  try {
    const blob = await redraw(file)
    if (!blob) return null
    if (!jpeg && blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified })
  } catch {
    return null
  }
}
