import { bacaExif, terjemahGalat, LABEL_TAHAP, pathFoto, saringFoto, statusStorage, ukuranTarget } from './foto-core'
import type { TahapFoto } from '../../lib/db-types'

/** JPEG minimal (SOI + APP1 Exif little-endian) dengan DateTimeOriginal dan GPS. */
function buatJpegExif(o: { waktu?: string; lat?: [number, number, number]; latRef?: string; lng?: [number, number, number]; lngRef?: string }): ArrayBuffer {
  const tiff: number[] = []
  const u16 = (v: number) => tiff.push(v & 0xff, (v >> 8) & 0xff)
  const u32 = (v: number) => tiff.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff)
  const setU32 = (at: number, v: number) => { tiff[at] = v & 0xff; tiff[at + 1] = (v >> 8) & 0xff; tiff[at + 2] = (v >> 16) & 0xff; tiff[at + 3] = (v >>> 24) & 0xff }
  // header
  tiff.push(0x49, 0x49); u16(42); u32(8)
  // IFD0 di offset 8: 2 entri (ExifIFD, GPSIFD)
  u16(2)
  u16(0x8769); u16(4); u32(1); const posExif = tiff.length; u32(0)
  u16(0x8825); u16(4); u32(1); const posGps = tiff.length; u32(0)
  u32(0)
  // Exif IFD
  setU32(posExif, tiff.length)
  const waktu = o.waktu ?? ''
  u16(waktu ? 1 : 0)
  let posWaktu = -1
  if (waktu) { u16(0x9003); u16(2); u32(waktu.length + 1); posWaktu = tiff.length; u32(0) }
  u32(0)
  if (waktu) { setU32(posWaktu, tiff.length); for (const c of waktu) tiff.push(c.charCodeAt(0)); tiff.push(0) }
  // GPS IFD
  setU32(posGps, tiff.length)
  const adaGps = !!(o.lat && o.lng)
  u16(adaGps ? 4 : 0)
  const posRat: number[] = []
  if (adaGps) {
    u16(0x0001); u16(2); u32(2); tiff.push((o.latRef ?? 'N').charCodeAt(0), 0, 0, 0)
    u16(0x0002); u16(5); u32(3); posRat.push(tiff.length); u32(0)
    u16(0x0003); u16(2); u32(2); tiff.push((o.lngRef ?? 'E').charCodeAt(0), 0, 0, 0)
    u16(0x0004); u16(5); u32(3); posRat.push(tiff.length); u32(0)
  }
  u32(0)
  if (adaGps) {
    for (const [i, arr] of [o.lat!, o.lng!].entries()) {
      setU32(posRat[i], tiff.length)
      for (const v of arr) { u32(v); u32(1) }
    }
  }
  const app1Len = 2 + 6 + tiff.length
  const bytes = [0xff, 0xd8, 0xff, 0xe1, (app1Len >> 8) & 0xff, app1Len & 0xff, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xff, 0xd9]
  return new Uint8Array(bytes).buffer
}

test('ukuranTarget menjaga rasio dan tidak memperbesar', () => {
  expect(ukuranTarget(4000, 3000, 1600)).toEqual({ w: 1600, h: 1200 })
  expect(ukuranTarget(3000, 4000, 1600)).toEqual({ w: 1200, h: 1600 })
  expect(ukuranTarget(800, 600, 1600)).toEqual({ w: 800, h: 600 })
})

test('bacaExif membaca waktu ambil dan GPS', () => {
  const m = bacaExif(buatJpegExif({ waktu: '2026:12:10 08:15:30', lat: [6, 35, 24], latRef: 'S', lng: [106, 47, 60], lngRef: 'E' }))!
  expect(m.diambilPada).toBe('2026-12-10T08:15:30')
  expect(m.lat).toBeCloseTo(-6.59, 4)
  expect(m.lng).toBeCloseTo(106.8, 4)
})

test('bacaExif: tanpa APP1, bukan JPEG, dan GPS 0,0', () => {
  expect(bacaExif(new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0, 2, 0xff, 0xd9]).buffer)).toBeNull()
  expect(bacaExif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBeNull()
  const m = bacaExif(buatJpegExif({ waktu: '2026:12:10 08:15:30', lat: [0, 0, 0], lng: [0, 0, 0] }))!
  expect(m).toEqual({ diambilPada: '2026-12-10T08:15:30', lat: null, lng: null })
})

test('pathFoto', () => {
  expect(pathFoto('p1', 'f1')).toEqual({ path: 'p1/f1.webp', path_thumb: 'p1/f1-t.webp' })
})

test('label tahap', () => {
  expect(LABEL_TAHAP).toEqual({ nol: 'Kondisi 0%', progres: 'Progres', lima_puluh: '50%', seratus: '100%' })
})

test('saringFoto berdasarkan tahap dan menu', () => {
  const f = (tahap: TahapFoto, menu_id: string | null) => ({ tahap, menu_id })
  const xs = [f('nol', 'm1'), f('progres', 'm1'), f('progres', null), f('seratus', 'm2')]
  expect(saringFoto(xs, { tahap: 'progres', menuId: 'semua' })).toHaveLength(2)
  expect(saringFoto(xs, { tahap: 'semua', menuId: 'umum' })).toHaveLength(1)
  expect(saringFoto(xs, { tahap: 'semua', menuId: 'm1' })).toHaveLength(2)
})

test('statusStorage', () => {
  const G = 1073741824
  expect(statusStorage(734003200, G)).toEqual({ persen: 68.3, tingkat: 'aman', teks: '700 MB dari 1.024 MB' })
  expect(statusStorage(751619277, G).tingkat).toBe('waspada')
  expect(statusStorage(966367642, G).tingkat).toBe('bahaya')
  expect(statusStorage(0, G).persen).toBe(0)
})

test('terjemahGalat: pesan server berbahasa Inggris jadi bahasa Indonesia', () => {
  expect(terjemahGalat('new row violates row-level security policy for table "foto"')).toBe('Anda tidak berhak menyimpan foto di proyek ini')
  expect(terjemahGalat('TypeError: Failed to fetch')).toBe('Tidak ada sinyal internet')
  expect(terjemahGalat('Payload too large')).toBe('Foto terlalu besar')
  expect(terjemahGalat('insert or update on table "foto" violates foreign key constraint')).toBe('Data terkait (menu atau proyek) sudah dihapus')
  expect(terjemahGalat('JWT expired')).toBe('Sesi masuk habis; silakan masuk lagi')
  expect(terjemahGalat('Pesan lain')).toBe('Pesan lain')
})
