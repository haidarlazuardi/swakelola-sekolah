// @vitest-environment node
import 'fake-indexeddb/auto'
import { vi } from 'vitest'
import type { FotoSiap } from './kompres'
import type { TagFoto } from './antrean-foto'

type Modul = typeof import('./antrean-foto')
let m: Modul

const hapusDb = () => new Promise<void>((ok) => {
  const r = indexedDB.deleteDatabase('revit-sekolah')
  r.onsuccess = r.onerror = r.onblocked = () => ok()
})

beforeEach(async () => {
  await hapusDb()
  vi.resetModules()
  m = await import('./antrean-foto')
})

const foto = (): FotoSiap => ({
  penuh: new Blob(['p'.repeat(300)], { type: 'image/webp' }),
  thumb: new Blob(['t'.repeat(20)], { type: 'image/webp' }),
  meta: { diambilPada: '2026-12-10T08:15:30', lat: -6.59, lng: 106.8 },
  namaAsli: 'a.jpg',
})
const tag: TagFoto = { menu_id: 'm1', rab_item_id: null, tahap: 'nol', arah: 3, keterangan: 'Depan' }

function apiPalsu(o: { gagalDi?: (langkah: string, n: number) => Error | null } = {}) {
  const panggil: string[] = []
  const baris: Record<string, unknown>[] = []
  let n = 0
  return {
    panggil,
    baris,
    api: {
      unggahBerkas: vi.fn(async (path: string) => {
        n++
        const e = o.gagalDi?.(path.endsWith('-t.webp') ? 'thumb' : 'penuh', n)
        if (e) throw e
        panggil.push(path)
      }),
      simpanBaris: vi.fn(async (b: Record<string, unknown>) => {
        n++
        const e = o.gagalDi?.('baris', n)
        if (e) throw e
        panggil.push('baris')
        baris.push(b)
      }),
    },
  }
}

test('item bertahan di IndexedDB setelah modul dimuat ulang', async () => {
  await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  vi.resetModules()
  const m2: Modul = await import('./antrean-foto')
  const xs = await m2.daftarAntrean()
  expect(xs).toHaveLength(1)
  expect(xs[0].status).toBe('menunggu')
  expect((await m2.ambilBerkas(xs[0].id))!.penuh.size).toBe(300)
})

test('sukses: unggah penuh, thumb, lalu baris; item dihapus', async () => {
  const id = await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  const a = apiPalsu()
  expect(await m.kirimAntrean(a.api, 'u1')).toEqual({ terkirim: 1, menunggu: 0, gagal: 0 })
  expect(a.panggil).toEqual([`p/${id}.webp`, `p/${id}-t.webp`, 'baris'])
  expect(await m.daftarAntrean()).toHaveLength(0)
})

test('jaringan putus di thumb: item tetap menunggu, percobaan 1, item berikutnya tidak dicoba', async () => {
  await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  const a = apiPalsu({ gagalDi: (l) => (l === 'thumb' ? new m.GalatJaringan('offline') : null) })
  expect(await m.kirimAntrean(a.api, 'u1')).toEqual({ terkirim: 0, menunggu: 2, gagal: 0 })
  expect(a.api.unggahBerkas).toHaveBeenCalledTimes(2)
  const xs = await m.daftarAntrean()
  expect(xs.map((x) => x.percobaan).sort()).toEqual([0, 1])
})

test('kirim ulang setelah separuh berhasil memakai path dan id yang sama', async () => {
  const id = await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  const a1 = apiPalsu({ gagalDi: (l) => (l === 'baris' ? new m.GalatJaringan('putus') : null) })
  await m.kirimAntrean(a1.api, 'u1')
  const a2 = apiPalsu()
  expect((await m.kirimAntrean(a2.api, 'u1')).terkirim).toBe(1)
  expect(a2.panggil).toEqual([`p/${id}.webp`, `p/${id}-t.webp`, 'baris'])
  expect(a2.baris[0].id).toBe(id)
})

test('GalatIzin: status gagal dengan pesan, item lain tetap terkirim, tidak dicoba ulang', async () => {
  const id1 = await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  const a = apiPalsu({ gagalDi: (_l, n) => (n === 1 ? new m.GalatIzin('Anda tidak berhak mengunggah foto proyek ini') : null) })
  expect(await m.kirimAntrean(a.api, 'u1')).toEqual({ terkirim: 1, menunggu: 0, gagal: 1 })
  const xs = await m.daftarAntrean()
  expect(xs).toHaveLength(1)
  expect(xs[0]).toMatchObject({ id: id1, status: 'gagal', pesan: 'Anda tidak berhak mengunggah foto proyek ini' })
  const a2 = apiPalsu()
  expect(await m.kirimAntrean(a2.api, 'u1')).toEqual({ terkirim: 0, menunggu: 0, gagal: 1 })
  expect(a2.api.unggahBerkas).not.toHaveBeenCalled()
  await m.buangDariAntrean(id1)
  expect(await m.daftarAntrean()).toHaveLength(0)
})

test('dua kirimAntrean bersamaan tidak mengunggah item yang sama dua kali', async () => {
  await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  const a = apiPalsu()
  await Promise.all([m.kirimAntrean(a.api, 'u1'), m.kirimAntrean(a.api, 'u1')])
  expect(a.api.simpanBaris).toHaveBeenCalledTimes(1)
})

test('baris yang dikirim memuat tag, sumber, meta, path, ukuran', async () => {
  const id = await m.tambahKeAntrean('p', foto(), tag, 'galeri', 'u1')
  const a = apiPalsu()
  await m.kirimAntrean(a.api, 'u1')
  expect(a.baris[0]).toEqual({
    id, proyek_id: 'p', menu_id: 'm1', rab_item_id: null, tahap: 'nol', arah: 3, keterangan: 'Depan',
    sumber: 'galeri', diambil_pada: '2026-12-10T08:15:30', lat: -6.59, lng: 106.8,
    path: `p/${id}.webp`, path_thumb: `p/${id}-t.webp`, ukuran_byte: 320,
  })
})

test('daftarAntrean bisa disaring per proyek', async () => {
  await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  await m.tambahKeAntrean('q', foto(), tag, 'kamera', 'u1')
  expect(await m.daftarAntrean('q')).toHaveLength(1)
})

test('jenisGalat: jaringan vs ditolak server', () => {
  expect(m.jenisGalat({ message: 'TypeError: Failed to fetch' }, true)).toBe('jaringan')
  expect(m.jenisGalat({ message: 'Load failed' }, true)).toBe('jaringan')
  expect(m.jenisGalat({ status: 503, message: 'Service Unavailable' }, true)).toBe('jaringan')
  expect(m.jenisGalat({ message: 'apa pun' }, false)).toBe('jaringan')
  expect(m.jenisGalat({ status: 403, message: 'new row violates row-level security policy' }, true)).toBe('izin')
  expect(m.jenisGalat({ code: '42501', message: 'permission denied' }, true)).toBe('izin')
  expect(m.jenisGalat({ code: '23514', message: 'violates check constraint' }, true)).toBe('izin')
})

test('cobaLagi mengembalikan item gagal ke menunggu lalu terkirim', async () => {
  const id = await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  await m.kirimAntrean(apiPalsu({ gagalDi: () => new m.GalatIzin('ditolak') }).api, 'u1')
  await m.cobaLagi(id)
  expect((await m.daftarAntrean())[0]).toMatchObject({ status: 'menunggu', pesan: null })
  expect((await m.kirimAntrean(apiPalsu().api, 'u1')).terkirim).toBe(1)
})

test('foto milik akun lain di HP yang sama tidak dikirim oleh akun yang sedang masuk', async () => {
  await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'akunA')
  const b = apiPalsu()
  expect(await m.kirimAntrean(b.api, 'akunB')).toEqual({ terkirim: 0, menunggu: 0, gagal: 0 })
  expect(b.api.unggahBerkas).not.toHaveBeenCalled()
  const xs = await m.daftarAntrean()
  expect(xs[0].pengguna_id).toBe('akunA')
  expect((await m.kirimAntrean(apiPalsu().api, 'akunA')).terkirim).toBe(1)
})

test('daftarAntrean tidak memuat data foto; ambilBerkas mengembalikannya', async () => {
  const id = await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  const x = (await m.daftarAntrean())[0] as unknown as Record<string, unknown>
  expect(x.penuh).toBeUndefined()
  expect(x.thumb).toBeUndefined()
  expect(x.ukuran_byte).toBe(320)
  const b = (await m.ambilBerkas(id))!
  expect([b.penuh.size, b.thumb.size]).toEqual([300, 20])
})

test('antrean versi 1 dari pembaruan sebelumnya dipindahkan tanpa kehilangan foto', async () => {
  await hapusDb()
  await new Promise<void>((ok, gagal) => {
    const r = indexedDB.open('revit-sekolah', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('antrean-foto', { keyPath: 'id' })
    r.onsuccess = () => {
      const tx = r.result.transaction('antrean-foto', 'readwrite')
      tx.objectStore('antrean-foto').put({
        id: 'lama', proyek_id: 'p', pengguna_id: 'u1', tag, sumber: 'kamera', meta: foto().meta,
        penuh: new Blob(['p'.repeat(300)], { type: 'image/webp' }), thumb: new Blob(['t'.repeat(20)], { type: 'image/webp' }),
        dibuat: 1, status: 'menunggu', pesan: null, percobaan: 0,
      })
      tx.oncomplete = () => { r.result.close(); ok() }
      tx.onerror = () => gagal(tx.error)
    }
  })
  vi.resetModules()
  const m2: Modul = await import('./antrean-foto')
  const xs = await m2.daftarAntrean()
  expect(xs.map((x) => [x.id, x.ukuran_byte, x.tipe])).toEqual([['lama', 320, 'image/webp']])
  const a = apiPalsu()
  expect((await m2.kirimAntrean(a.api, 'u1')).terkirim).toBe(1)
})

test('penyimpanan permanen diminta saat foto pertama masuk antrean', async () => {
  const persist = vi.fn(async () => true)
  vi.stubGlobal('navigator', { storage: { persist, persisted: vi.fn(async () => false) }, onLine: true })
  await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  expect(persist).toHaveBeenCalled()
  vi.unstubAllGlobals()
})

test('foto yang sudah 3 kali gagal karena jaringan dilewati supaya foto lain tetap terkirim', async () => {
  const macet = await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  const a = apiPalsu({ gagalDi: () => null })
  a.api.unggahBerkas.mockImplementation(async (path: string) => {
    if (path.includes(macet)) throw new m.GalatJaringan('Load failed')
  })
  for (let i = 0; i < 3; i++) await m.kirimAntrean(a.api, 'u1')
  const r = await m.kirimAntrean(a.api, 'u1')
  expect(r.terkirim).toBe(1)
  expect((await m.daftarAntrean()).map((x) => x.id)).toEqual([macet])
})

test('status tidak ditulis lagi bila item sudah dihapus di tab lain', async () => {
  const id = await m.tambahKeAntrean('p', foto(), tag, 'kamera', 'u1')
  const a = apiPalsu()
  a.api.simpanBaris.mockImplementation(async () => {
    await m.buangDariAntrean(id)
    throw new m.GalatIzin('ditolak')
  })
  await m.kirimAntrean(a.api, 'u1')
  expect(await m.daftarAntrean()).toHaveLength(0)
})

test('foto cadangan JPEG memakai ekstensi .jpg', async () => {
  const f = foto()
  const id = await m.tambahKeAntrean('p', { ...f, penuh: new Blob(['p'], { type: 'image/jpeg' }), thumb: new Blob(['t'], { type: 'image/jpeg' }) }, tag, 'kamera', 'u1')
  const a = apiPalsu()
  await m.kirimAntrean(a.api, 'u1')
  expect(a.baris[0]).toMatchObject({ path: `p/${id}.jpg`, path_thumb: `p/${id}-t.jpg` })
})

test('upgrade terhalang tab lama: pesan jelas, bukan menggantung', async () => {
  await hapusDb()
  const lama = await new Promise<IDBDatabase>((ok) => {
    const r = indexedDB.open('revit-sekolah', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('antrean-foto', { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
  })
  vi.resetModules()
  const m2: Modul = await import('./antrean-foto')
  await expect(m2.daftarAntrean()).rejects.toThrow('Tutup tab aplikasi ini yang lain, lalu coba lagi')
  lama.close()
})
