// Logika murni foto: tanpa DOM, tanpa Supabase. EXIF diporting dari RumpakaSupervisor (camera-capture.js).
import type { Foto, TahapFoto } from '../../lib/db-types'

export const UKURAN = {
  penuh: { sisi: 1600, kualitas: 0.72 },
  thumb: { sisi: 320, kualitas: 0.6 },
} as const

/** Sisi terpanjang ≤ sisi, rasio dijaga, tidak pernah memperbesar. */
export function ukuranTarget(w: number, h: number, sisi: number): { w: number; h: number } {
  const k = Math.min(1, sisi / Math.max(w, h))
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) }
}

export interface MetaExif {
  diambilPada: string | null
  lat: number | null
  lng: number | null
}

/** Waktu ambil dan GPS dari JPEG. null bila bukan JPEG atau tanpa EXIF yang berguna. */
export function bacaExif(buf: ArrayBuffer): MetaExif | null {
  try {
    const dv = new DataView(buf)
    if (dv.byteLength < 4 || dv.getUint16(0) !== 0xffd8) return null
    let off = 2
    while (off + 4 <= dv.byteLength) {
      const marker = dv.getUint16(off)
      if ((marker & 0xff00) !== 0xff00) return null
      if (marker === 0xffda || marker === 0xffd9) return null
      const len = dv.getUint16(off + 2)
      if (len < 2) return null
      if (marker === 0xffe1 && off + 10 <= dv.byteLength && dv.getUint32(off + 4) === 0x45786966 && dv.getUint16(off + 8) === 0) {
        return bacaTiff(dv, off + 10, Math.min(dv.byteLength, off + 2 + len))
      }
      off += 2 + len
    }
  } catch {
    return null
  }
  return null
}

interface Entri { type: number; count: number; off: number }
const UKURAN_TIPE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }

function bacaTiff(dv: DataView, tiff: number, akhir: number): MetaExif | null {
  const order = dv.getUint16(tiff)
  const le = order === 0x4949
  if (!le && order !== 0x4d4d) return null
  const u16 = (o: number) => dv.getUint16(o, le)
  const u32 = (o: number) => dv.getUint32(o, le)
  if (u16(tiff + 2) !== 42) return null
  const bacaIfd = (rel: number): Record<number, Entri> => {
    const out: Record<number, Entri> = {}
    const abs = tiff + rel
    if (!rel || abs + 2 > akhir) return out
    const n = u16(abs)
    for (let i = 0; i < n && i < 512; i++) {
      const e = abs + 2 + i * 12
      if (e + 12 > akhir) break
      const type = u16(e + 2)
      const count = u32(e + 4)
      const size = (UKURAN_TIPE[type] ?? 1) * count
      out[u16(e)] = { type, count, off: size <= 4 ? e + 8 : tiff + u32(e + 8) }
    }
    return out
  }
  const ascii = (ent?: Entri) => {
    if (!ent || ent.type !== 2 || ent.off + ent.count > akhir) return ''
    let s = ''
    for (let i = 0; i < ent.count; i++) {
      const c = dv.getUint8(ent.off + i)
      if (!c) break
      s += String.fromCharCode(c)
    }
    return s.trim()
  }
  const rasional = (ent?: Entri) => {
    if (!ent || ent.type !== 5 || ent.off + ent.count * 8 > akhir) return null
    const out: number[] = []
    for (let i = 0; i < ent.count; i++) {
      const den = u32(ent.off + i * 8 + 4)
      out.push(den ? u32(ent.off + i * 8) / den : 0)
    }
    return out
  }
  const ifd0 = bacaIfd(u32(tiff + 4))
  const exif = ifd0[0x8769] ? bacaIfd(u32(ifd0[0x8769].off)) : {}
  const gps = ifd0[0x8825] ? bacaIfd(u32(ifd0[0x8825].off)) : {}

  let diambilPada: string | null = null
  const dt = ascii(exif[0x9003]) || ascii(exif[0x9004]) || ascii(ifd0[0x0132])
  const m = dt.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/)
  if (m && m[1] !== '0000') {
    const zona = ascii(exif[0x9011])
    diambilPada = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${/^[+-]\d{2}:\d{2}$/.test(zona) ? zona : ''}`
  }
  let lat: number | null = null
  let lng: number | null = null
  const la = rasional(gps[0x0002])
  const lo = rasional(gps[0x0004])
  if (la && la.length >= 3 && lo && lo.length >= 3) {
    const derajat = (a: number[]) => a[0] + a[1] / 60 + a[2] / 3600
    lat = derajat(la) * (/^S/i.test(ascii(gps[0x0001])) ? -1 : 1)
    lng = derajat(lo) * (/^W/i.test(ascii(gps[0x0003])) ? -1 : 1)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
      lat = null
      lng = null
    }
  }
  if (!diambilPada && lat === null) return null
  return { diambilPada, lat, lng }
}

export const LABEL_TAHAP: Record<TahapFoto, string> = {
  nol: 'Kondisi 0%',
  progres: 'Progres',
  lima_puluh: '50%',
  seratus: '100%',
}
export const URUTAN_TAHAP: TahapFoto[] = ['nol', 'progres', 'lima_puluh', 'seratus']

/** Ekstensi mengikuti isi berkas: WebP, atau JPEG cadangan di browser yang tidak bisa membuat WebP. */
export function pathFoto(proyekId: string, fotoId: string, tipe = 'image/webp'): { path: string; path_thumb: string } {
  const ext = tipe === 'image/jpeg' ? 'jpg' : 'webp'
  return { path: `${proyekId}/${fotoId}.${ext}`, path_thumb: `${proyekId}/${fotoId}-t.${ext}` }
}

export interface FilterGaleri {
  tahap: TahapFoto | 'semua'
  menuId: string | 'semua' | 'umum'
}

export function saringFoto<T extends Pick<Foto, 'tahap' | 'menu_id'>>(xs: T[], f: FilterGaleri): T[] {
  return xs.filter(
    (x) =>
      (f.tahap === 'semua' || x.tahap === f.tahap) &&
      (f.menuId === 'semua' || (f.menuId === 'umum' ? x.menu_id === null : x.menu_id === f.menuId)),
  )
}

const MB = 1048576
const angka = (n: number) => Math.round(n).toLocaleString('id-ID')

export function statusStorage(terpakai: number, batas: number): { persen: number; tingkat: 'aman' | 'waspada' | 'bahaya'; teks: string } {
  const persen = batas > 0 ? Math.floor((terpakai / batas) * 1000) / 10 : 0
  const tingkat = persen >= 90 ? 'bahaya' : persen >= 70 ? 'waspada' : 'aman'
  return { persen, tingkat, teks: `${angka(terpakai / MB)} MB dari ${angka(batas / MB)} MB` }
}

const TERJEMAHAN: [RegExp, string][] = [
  [/row-level security|permission denied|not authorized|unauthorized|403/i, 'Anda tidak berhak menyimpan foto di proyek ini'],
  [/failed to fetch|load failed|network|fetch failed|timed? ?out/i, 'Tidak ada sinyal internet'],
  [/payload too large|entity too large|exceeded the maximum allowed size|413/i, 'Foto terlalu besar'],
  [/foreign key/i, 'Data terkait (menu atau proyek) sudah dihapus'],
  [/jwt expired|invalid jwt|session/i, 'Sesi masuk habis; silakan masuk lagi'],
  [/check constraint/i, 'Data foto tidak sah'],
  [/quota|insufficient storage|storage limit/i, 'Penyimpanan server penuh; hubungi Team Leader'],
]

/** Pesan galat Postgres/Storage (bahasa Inggris) ke kalimat yang dimengerti pengguna lapangan. */
export function terjemahGalat(pesan: string): string {
  for (const [pola, teks] of TERJEMAHAN) if (pola.test(pesan)) return teks
  return pesan
}
