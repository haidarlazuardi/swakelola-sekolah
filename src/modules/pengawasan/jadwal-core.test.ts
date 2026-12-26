import { itemTanpaJadwal, polaJadwal, polaPorsi, porsiMingguan, terapkanBobot, terapkanPersen, toggleMinggu } from './jadwal-core'
import { kurvaRencana } from './progres-core'
import { susunJadwalKlasik } from './jadwal-klasik'

const obj = (m: Map<number, number>) => Object.fromEntries([...m].map(([k, v]) => [k, Math.round(v * 1e6) / 1e6]))

test('porsi mingguan: minggu terpisah rata, dengan porsi, dan rentang lama tanpa minggu', () => {
  expect(obj(porsiMingguan({ minggu_mulai: 1, minggu_selesai: 18, minggu: [1, 18], porsi: null }))).toEqual({ 1: 0.5, 18: 0.5 })
  expect(obj(porsiMingguan({ minggu_mulai: 1, minggu_selesai: 18, minggu: [1, 18], porsi: [30, 70] }))).toEqual({ 1: 0.3, 18: 0.7 })
  expect(obj(porsiMingguan({ minggu_mulai: 1, minggu_selesai: 18, minggu: [1, 18], porsi: ['30.000', '70'] }))).toEqual({ 1: 0.3, 18: 0.7 })
  expect(obj(porsiMingguan({ minggu_mulai: 3, minggu_selesai: 5 }))).toEqual({ 3: 0.333333, 4: 0.333333, 5: 0.333333 })
})

test('kurva rencana dan jadwal klasik memakai porsi per minggu', () => {
  const item = [{ id: 'a', bobot: 60 }, { id: 'b', bobot: 40 }]
  const jadwal = [{ rab_item_id: 'a', minggu_mulai: 1, minggu_selesai: 4, minggu: [1, 4], porsi: [25, 75] }, { rab_item_id: 'b', minggu_mulai: 2, minggu_selesai: 2 }]
  expect(kurvaRencana(item, jadwal, 4)).toEqual([15, 55, 55, 100])
  const k = susunJadwalKlasik({ item, jadwal, nMinggu: 4 })
  expect(k.perItem.get('a')).toEqual([15, null, null, 45])
  expect(k.kumulatif).toEqual([15, 55, 55, 100])
})

test('klik minggu: nyala/mati, porsi kembali rata; mematikan minggu terakhir = null', () => {
  expect(toggleMinggu({ rab_item_id: 'x', minggu: [3, 4, 5], porsi: [20, 30, 50] }, 9)).toEqual({ rab_item_id: 'x', minggu: [3, 4, 5, 9], porsi: null })
  expect(toggleMinggu({ rab_item_id: 'x', minggu: [3, 4, 5], porsi: null }, 4)).toEqual({ rab_item_id: 'x', minggu: [3, 5], porsi: null })
  expect(toggleMinggu({ rab_item_id: 'x', minggu: [7], porsi: null }, 7)).toBeNull()
})

test('terapkan persen: wajib 100%, minggu 0% dibuang', () => {
  expect(terapkanPersen({ rab_item_id: 'x', minggu: [1, 2], porsi: null }, new Map([[1, 30], [2, 60]]))).toEqual({ galat: 'Jumlah persen minggu harus 100%' })
  expect(terapkanPersen({ rab_item_id: 'x', minggu: [1, 2, 3], porsi: null }, new Map([[1, 30], [2, 70], [3, 0]])))
    .toEqual({ jadwal: { rab_item_id: 'x', minggu: [1, 2], porsi: [30, 70] } })
  expect(terapkanPersen({ rab_item_id: 'x', minggu: [1], porsi: null }, new Map([[1, 120], [2, -20]]))).toEqual({ galat: 'Persen tidak boleh negatif' })
})

test('item tanpa jadwal ditandai', () => {
  expect(itemTanpaJadwal(['a', 'b', 'c'], [{ rab_item_id: 'b' }])).toEqual(['a', 'c'])
})

describe('pola porsi (rata / naik / turun) setelah klik minggu', () => {
  test('naik dan turun: bobot 1..n, jumlah 100', () => {
    expect(polaPorsi([2, 3, 4, 5], 'naik')).toEqual([10, 20, 30, 40])
    expect(polaPorsi([2, 3, 4, 5], 'turun')).toEqual([40, 30, 20, 10])
    const tiga = polaPorsi([1, 2, 3], 'naik')!
    expect(tiga).toEqual([16.67, 33.33, 50])
    expect(tiga.reduce((s, x) => s + x, 0)).toBeCloseTo(100, 6)
  })
  test('rata = porsi kosong (dibagi sama)', () => {
    expect(polaPorsi([1, 2, 3], 'rata')).toBeNull()
  })
  test('mengenali pola yang sedang dipakai', () => {
    expect(polaJadwal({ rab_item_id: 'x', minggu: [1, 2], porsi: null })).toBe('rata')
    expect(polaJadwal({ rab_item_id: 'x', minggu: [1, 2, 3, 4], porsi: [10, 20, 30, 40] })).toBe('naik')
    expect(polaJadwal({ rab_item_id: 'x', minggu: [1, 2, 3, 4], porsi: [40, 30, 20, 10] })).toBe('turun')
    expect(polaJadwal({ rab_item_id: 'x', minggu: [1, 2, 3], porsi: [20, 30, 50] })).toBe('atur')
  })
  test('klik minggu mempertahankan pola naik/turun', () => {
    expect(toggleMinggu({ rab_item_id: 'x', minggu: [1, 2, 3, 4], porsi: [10, 20, 30, 40] }, 4)).toEqual({ rab_item_id: 'x', minggu: [1, 2, 3], porsi: [16.67, 33.33, 50] })
  })
})

describe('terapkanBobot: angka di sel = bobot item (persen total proyek), sama dengan mode klik', () => {
  const j = { rab_item_id: 'x', minggu: [1, 2], porsi: null }
  test('jumlah baris = bobot item → porsi persen item', () => {
    expect(terapkanBobot(j, 75, new Map([[1, 22.5], [2, 52.5]]))).toEqual({ jadwal: { rab_item_id: 'x', minggu: [1, 2], porsi: [30, 70] } })
  })
  test('jumlah beda dari bobot ditolak dengan pesan berisi bobot', () => {
    expect(terapkanBobot(j, 75, new Map([[1, 30], [2, 70]]))).toEqual({ galat: 'Jumlah baris harus sama dengan bobot item (75%)' })
  })
  test('selisih pembulatan tampilan (3 desimal per sel) diterima lalu dinormalkan ke 100%', () => {
    // bobot 0,2634 dibagi 3 tampil 0,088 ×3 = 0,264
    const r = terapkanBobot({ rab_item_id: 'x', minggu: [1, 2, 3], porsi: null }, 0.2634, new Map([[1, 0.088], [2, 0.088], [3, 0.088]]))
    expect('jadwal' in r && r.jadwal.porsi!.reduce((s, v) => s + v, 0)).toBeCloseTo(100, 6)
  })
  test('nol mematikan minggu; negatif ditolak', () => {
    expect(terapkanBobot({ rab_item_id: 'x', minggu: [1, 2, 3], porsi: null }, 10, new Map([[1, 4], [2, 0], [3, 6]])))
      .toEqual({ jadwal: { rab_item_id: 'x', minggu: [1, 3], porsi: [40, 60] } })
    expect(terapkanBobot(j, 10, new Map([[1, -1], [2, 11]]))).toEqual({ galat: 'Angka tidak boleh negatif' })
  })
})
