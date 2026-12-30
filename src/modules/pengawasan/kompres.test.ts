import { vi } from 'vitest'
import { siapkanBanyak, siapkanFoto } from './kompres'

const dicatat: { w: number; h: number; tipe: string; kualitas: number }[] = []
let tipeKeluar: (diminta: string) => string = (d) => d

beforeEach(() => {
  dicatat.length = 0
  tipeKeluar = (d) => d
  vi.stubGlobal('createImageBitmap', vi.fn(async (f: File) => {
    if (f.name.startsWith('rusak')) throw new Error('decode gagal')
    return { width: 4000, height: 3000, close: vi.fn() }
  }))
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() })) as never
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback, tipe?: string, kualitas?: number) {
    dicatat.push({ w: this.width, h: this.height, tipe: tipe ?? '', kualitas: kualitas ?? -1 })
    cb(new Blob(['x'.repeat(10)], { type: tipeKeluar(tipe ?? '') }))
  }
})

afterEach(() => vi.unstubAllGlobals())

const file = (nama: string, tipe = 'image/jpeg') => new File([new Uint8Array([1, 2, 3])], nama, { type: tipe })

test('canvas foto penuh 1600×1200 dan thumbnail 320×240 untuk sumber 4000×3000', async () => {
  const s = await siapkanFoto(file('a.jpg'))
  expect(dicatat.map((d) => [d.w, d.h, d.tipe, d.kualitas])).toEqual([
    [1600, 1200, 'image/webp', 0.72],
    [320, 240, 'image/webp', 0.6],
  ])
  expect(s.penuh.type).toBe('image/webp')
  expect(s.namaAsli).toBe('a.jpg')
})

test('jatuh ke JPEG 0,8 bila browser tidak menghasilkan WebP', async () => {
  tipeKeluar = (d) => (d === 'image/webp' ? 'image/png' : d)
  const s = await siapkanFoto(file('a.jpg'))
  expect(dicatat.filter((d) => d.tipe === 'image/jpeg').map((d) => d.kualitas)).toEqual([0.8, 0.8])
  expect(s.penuh.type).toBe('image/jpeg')
  expect(s.thumb.type).toBe('image/jpeg')
})

test('siapkanBanyak dengan satu file rusak tetap memproses file lain', async () => {
  const r = await siapkanBanyak([file('rusak.heic', 'image/heic'), file('a.jpg')])
  expect(r.siap).toHaveLength(1)
  expect(r.galat).toEqual([{ nama: 'rusak.heic', pesan: 'File ini bukan foto yang bisa dibaca: rusak.heic' }])
})

test('iPhone lama (iOS 15) yang menolak opsi orientasi tetap bisa memproses foto', async () => {
  vi.stubGlobal('createImageBitmap', vi.fn(async (_f: File, opsi?: object) => {
    if (opsi) throw new TypeError("Failed to execute 'createImageBitmap': The provided value 'from-image' is not a valid enum value")
    return { width: 4000, height: 3000, close: vi.fn() }
  }))
  const r = await siapkanBanyak([file('a.jpg')])
  expect(r.galat).toEqual([])
  expect(r.siap).toHaveLength(1)
})

test('foto kamera yang baru dipotret diberi cap di foto penuh dan kecil, GPS-nya ikut tersimpan; foto lama tidak', async () => {
  const teks: string[] = []
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn(), fillRect: vi.fn(), fillText: (t: string) => teks.push(t) })) as never
  const cap = vi.fn(async () => ({ baris: ['SDN 1', 'Lokasi'], lokasi: { lat: -6.5, lng: 106.7, akurasi: 5 } }))
  const s = await siapkanFoto(file('a.jpg'), cap)
  expect(teks).toEqual(['SDN 1', 'Lokasi', 'SDN 1', 'Lokasi'])
  expect(s.meta).toMatchObject({ lat: -6.5, lng: 106.7 })
  teks.length = 0
  await siapkanFoto(new File([new Uint8Array([1])], 'lama.jpg', { type: 'image/jpeg', lastModified: Date.now() - 3_600_000 }), cap)
  expect(teks).toEqual([])
  expect(cap).toHaveBeenCalledTimes(1)
})
