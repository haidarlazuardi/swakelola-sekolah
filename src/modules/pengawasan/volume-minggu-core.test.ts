import { ubahVolumeMinggu, volumePeriode, volumeResmi, type VolumeMinggu } from './volume-minggu-core'
import { ringkasProgres } from './ringkas'

const KERJA = ['2026-12-21', '2026-12-22', '2026-12-23']
const harian = KERJA.map((tanggal) => ({ id: tanggal, tanggal }))
const kegiatan = KERJA.map((laporan_id) => ({ laporan_id, rab_item_id: 'a', volume: 5 }))
const total = (o: Partial<VolumeMinggu> = {}): VolumeMinggu => ({ proyek_id: 'p', rab_item_id: 'a', mulai: '2026-12-21', tanggal: '2026-12-23', volume: 20, dibagi: false, ...o })
const jumlah = (xs: { volume: number }[]) => xs.reduce((s, x) => s + x.volume, 0)

test('total mingguan menggantikan harian item itu di minggu itu saja', () => {
  const lain = { harian: [...harian, { id: 'x', tanggal: '2026-12-28' }], kegiatan: [...kegiatan, { laporan_id: 'x', rab_item_id: 'a', volume: 3 }, { laporan_id: '2026-12-21', rab_item_id: 'b', volume: 7 }] }
  const v = volumeResmi({ ...lain, mingguan: [total()] })
  expect(jumlah(v.filter((x) => x.rab_item_id === 'a'))).toBe(23)
  expect(jumlah(v.filter((x) => x.rab_item_id === 'b'))).toBe(7)
})
test('cetakan tengah minggu, sebelum tanggal total, tetap memakai harian', () => expect(jumlah(volumeResmi({ harian, kegiatan, mingguan: [total()] }, '2026-12-22'))).toBe(10))
test('total yang dibagi ke harian tidak dihitung dua kali, dan harian susulan tetap masuk', () => expect(jumlah(volumeResmi({ harian, kegiatan, mingguan: [total({ volume: 10, dibagi: true })] }))).toBe(15))
test('periode yang memotong minggu: jumlah antar periode tetap sama dengan total resmi', () => {
  const pg = { harian, kegiatan, mingguan: [total()] }
  expect(volumePeriode(pg, '2026-12-01', '2026-12-22').get('a')).toBe(10)
  expect(volumePeriode(pg, '2026-12-23', '2026-12-31').get('a')).toBe(10)
})
test('progres dan kurva S memakai total mingguan', () => {
  const rab = { item: [{ id: 'a', menu_id: 'm', urutan: 1, uraian: 'A', satuan: 'm2', volume: '40', harga_manual: 1000, kelompok: '', ahsp_id: null }], komponen: [] } as unknown as Parameters<typeof ringkasProgres>[0]
  const r = ringkasProgres(rab, { harian: harian as never, kegiatan, jadwal: [], mingguan: [total()] }, { tanggal_mulai: '2026-12-21', durasi_hari: 14 }, '2026-12-30')
  expect(r.progresFisik).toBe(50)
  expect(r.realisasi).toEqual([50, 50])
})

const isi = new Map(KERJA.map((t) => [t, '5']))
test('item yang hariannya sudah diisi: harian dibiarkan, total disimpan terpisah', () => {
  expect(ubahVolumeMinggu({ total: '20', harian: isi, kerja: KERJA })).toEqual({ harian: null, simpan: { tanggal: '2026-12-23', volume: '20', dibagi: false } })
})
test('dikosongkan atau disamakan: kembali ikut harian', () => {
  expect(ubahVolumeMinggu({ total: null, harian: isi, kerja: KERJA, tersimpan: total() })).toEqual({ harian: null, simpan: null })
  expect(ubahVolumeMinggu({ total: '15', harian: isi, kerja: KERJA, tersimpan: total() })).toEqual({ harian: null, simpan: null })
  expect(ubahVolumeMinggu({ total: '15.0000', harian: isi, kerja: KERJA })).toEqual({ harian: null, simpan: undefined })
})
test('item tanpa harian dibagi rata; diubah lagi dibagi ulang selama hariannya belum disentuh', () => {
  const baru = ubahVolumeMinggu({ total: '9', harian: new Map(), kerja: KERJA })
  expect([...baru.harian!.values()]).toEqual(['3', '3', '3'])
  expect(baru.simpan).toMatchObject({ dibagi: true, volume: '9' })
  const lama = total({ volume: '15.0000', dibagi: true })
  expect([...ubahVolumeMinggu({ total: '30', harian: isi, kerja: KERJA, tersimpan: lama }).harian!.values()]).toEqual(['10', '10', '10'])
  expect(ubahVolumeMinggu({ total: null, harian: isi, kerja: KERJA, tersimpan: lama })).toEqual({ harian: new Map(), simpan: null })
  expect(ubahVolumeMinggu({ total: '30', harian: new Map([...isi, [KERJA[0], '6']]), kerja: KERJA, tersimpan: lama })).toMatchObject({ harian: null, simpan: { dibagi: false } })
})
