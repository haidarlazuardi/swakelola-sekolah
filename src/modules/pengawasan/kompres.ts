// Kompres foto di HP sebelum unggah: foto penuh 1600 px dan thumbnail 320 px (WebP, cadangan JPEG).
import { fotoBaru, type Lokasi } from './cap-foto-core'
import { bacaExif, UKURAN, ukuranTarget, type MetaExif } from './foto-core'

export interface FotoSiap {
  penuh: Blob
  thumb: Blob
  meta: MetaExif
  namaAsli: string
}

const KUALITAS_JPEG = 0.8

async function bacaMeta(file: File): Promise<MetaExif> {
  const kosong: MetaExif = { diambilPada: null, lat: null, lng: null }
  if (!/jpe?g/i.test(file.type) && !/\.jpe?g$/i.test(file.name)) return kosong
  try {
    return bacaExif(await file.slice(0, 128 * 1024).arrayBuffer()) ?? kosong
  } catch {
    return kosong
  }
}

function keBlob(c: HTMLCanvasElement, tipe: string, kualitas: number): Promise<Blob | null> {
  return new Promise((ok) => c.toBlob(ok, tipe, kualitas))
}

/** Warna pada piksel foto, bukan warna UI: harus terbaca di atas foto apa pun dan di kertas. */
const LATAR_CAP = 'black'
const TEKS_CAP = 'white'

/** Bilah cap di bagian bawah foto; ukuran huruf mengikuti lebar foto. */
function gambarCap(ctx: CanvasRenderingContext2D, w: number, h: number, baris: string[]) {
  const huruf = Math.max(8, Math.round(Math.min(w, h * 1.4) / 36))
  const jarak = Math.round(huruf * 1.4), tepi = huruf
  const tinggi = baris.length * jarak + tepi
  ctx.globalAlpha = 0.68
  ctx.fillStyle = LATAR_CAP
  ctx.fillRect(0, h - tinggi, w, tinggi)
  ctx.globalAlpha = 1
  ctx.fillStyle = TEKS_CAP
  ctx.textBaseline = 'middle'
  baris.forEach((t, i) => {
    ctx.font = `${i === 0 ? 700 : 400} ${huruf}px Inter, system-ui, sans-serif`
    ctx.fillText(t, tepi, h - tinggi + tepi / 2 + jarak * (i + 0.5), w - 2 * tepi)
  })
}

async function gambar(bitmap: ImageBitmap, sisi: number, kualitas: number, cap: string[] | null): Promise<Blob> {
  const { w, h } = ukuranTarget(bitmap.width, bitmap.height, sisi)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Canvas tidak tersedia')
  ctx.drawImage(bitmap, 0, 0, w, h)
  if (cap?.length) gambarCap(ctx, w, h, cap)
  const webp = await keBlob(c, 'image/webp', kualitas)
  if (webp && webp.type === 'image/webp') return webp
  const jpeg = await keBlob(c, 'image/jpeg', KUALITAS_JPEG)
  if (!jpeg) throw new Error('Gagal mengompres foto')
  return jpeg
}

/** `buatCap` hanya dipanggil untuk foto yang baru dipotret; lokasinya mengisi data foto yang tidak membawa GPS. */
export async function siapkanFoto(file: File, buatCap?: (waktu: number) => Promise<{ baris: string[]; lokasi: Lokasi | null }>): Promise<FotoSiap> {
  let meta = await bacaMeta(file)
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    try {
      // Browser lama (iOS 15, Chrome < 112) menolak opsi orientasi. Lebih baik foto tersimpan (mungkin tanpa koreksi putar) daripada ditolak.
      bitmap = await createImageBitmap(file)
    } catch {
      throw new Error(`File ini bukan foto yang bisa dibaca: ${file.name}`)
    }
  }
  try {
    const kini = Date.now()
    const cap = buatCap && fotoBaru({ terakhirDiubah: file.lastModified, diambilPada: meta.diambilPada, kini }) ? await buatCap(file.lastModified || kini) : null
    if (cap?.lokasi && meta.lat === null) meta = { ...meta, lat: cap.lokasi.lat, lng: cap.lokasi.lng }
    const penuh = await gambar(bitmap, UKURAN.penuh.sisi, UKURAN.penuh.kualitas, cap?.baris ?? null)
    const thumb = await gambar(bitmap, UKURAN.thumb.sisi, UKURAN.thumb.kualitas, cap?.baris ?? null)
    return { penuh, thumb, meta, namaAsli: file.name }
  } finally {
    bitmap.close()
  }
}

/** Berurutan supaya memori HP tidak habis; satu file gagal tidak menghentikan lainnya. */
export async function siapkanBanyak(files: File[]): Promise<{ siap: FotoSiap[]; galat: { nama: string; pesan: string }[] }> {
  const siap: FotoSiap[] = []
  const galat: { nama: string; pesan: string }[] = []
  for (const f of files) {
    try {
      siap.push(await siapkanFoto(f))
    } catch (e) {
      galat.push({ nama: f.name, pesan: e instanceof Error ? e.message : 'Gagal memproses foto' })
    }
  }
  return { siap, galat }
}
