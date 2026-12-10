// Kompres foto di HP sebelum unggah: foto penuh 1600 px dan thumbnail 320 px (WebP, cadangan JPEG).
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

async function gambar(bitmap: ImageBitmap, sisi: number, kualitas: number): Promise<Blob> {
  const { w, h } = ukuranTarget(bitmap.width, bitmap.height, sisi)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Canvas tidak tersedia')
  ctx.drawImage(bitmap, 0, 0, w, h)
  const webp = await keBlob(c, 'image/webp', kualitas)
  if (webp && webp.type === 'image/webp') return webp
  const jpeg = await keBlob(c, 'image/jpeg', KUALITAS_JPEG)
  if (!jpeg) throw new Error('Gagal mengompres foto')
  return jpeg
}

export async function siapkanFoto(file: File): Promise<FotoSiap> {
  const meta = await bacaMeta(file)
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
    const penuh = await gambar(bitmap, UKURAN.penuh.sisi, UKURAN.penuh.kualitas)
    const thumb = await gambar(bitmap, UKURAN.thumb.sisi, UKURAN.thumb.kualitas)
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
