import { itemTerakhir, barisRealisasi, laporanSebelum, persenDariVolume, saringBaris, teksWaHarian, volumeDariPersen } from './harian-form-core'

const item = [
  { id: 'i1', menu_id: 'm1', uraian: 'Pasang bata', satuan: 'm2', volume: 100, bobot: 40 },
  { id: 'i2', menu_id: 'm1', uraian: 'Plester', satuan: 'm2', volume: 50, bobot: 60 },
]
const harian = [{ id: 'h1', tanggal: '2026-08-03' }, { id: 'h2', tanggal: '2026-08-04' }, { id: 'h9', tanggal: '2026-08-09' }, { id: 'hIni', tanggal: '2026-08-05' }]
const kegiatan = [
  { laporan_id: 'h1', rab_item_id: 'i1', volume: 30 }, { laporan_id: 'h2', rab_item_id: 'i1', volume: '20' },
  { laporan_id: 'h9', rab_item_id: 'i1', volume: 10 }, { laporan_id: 'hIni', rab_item_id: 'i1', volume: 5 },
  { laporan_id: 'h1', rab_item_id: 'i2', volume: 50 },
]

test('baris realisasi: s/d kemarin dari laporan lain sebelum tanggal ini, sisa dari semua laporan lain, laporan ini tidak dihitung', () => {
  const [b1, b2] = barisRealisasi(item, harian, kegiatan, 'hIni', '2026-08-05')
  expect(b1).toMatchObject({ id: 'i1', sdKemarin: 50, lainSemua: 60, sisa: 40 })
  expect(b2).toMatchObject({ id: 'i2', sdKemarin: 50, sisa: 0, selesai: true })
})

test('volume ↔ persen dua arah terhadap volume kontrak', () => {
  expect(volumeDariPersen('25', 100)).toBe('25')
  expect(volumeDariPersen('12,5', 37.5)).toBe('4,6875')
  expect(persenDariVolume('4,6875', 37.5)).toBe('12,5')
  expect(persenDariVolume('4.6875', 37.5)).toBe('12,5')
  expect(persenDariVolume('', 37.5)).toBe('')
  expect(volumeDariPersen('abc', 10)).toBe('')
})

test('saring: aktif = belum 100% atau diisi hari ini; diisi; semua; cari uraian', () => {
  const rows = barisRealisasi(item, harian, kegiatan, 'hIni', '2026-08-05')
  const isi = new Map([['i1', '5']])
  expect(saringBaris(rows, 'aktif', '', isi).map((r) => r.id)).toEqual(['i1'])
  expect(saringBaris(rows, 'diisi', '', new Map()).map((r) => r.id)).toEqual([])
  expect(saringBaris(rows, 'semua', 'pleS', isi).map((r) => r.id)).toEqual(['i2'])
  // item 100% yang diisi hari ini tetap tampil di Aktif
  expect(saringBaris(rows, 'aktif', '', new Map([['i2', '1']])).map((r) => r.id)).toEqual(['i1', 'i2'])
})

test('laporan sebelum tanggal ini yang paling dekat (untuk isi otomatis)', () => {
  expect(laporanSebelum(harian, '2026-08-05')?.id).toBe('h2')
  expect(laporanSebelum(harian, '2026-08-03')).toBeUndefined()
})

test('teks WhatsApp ringkas: tanggal, cuaca, tenaga, pekerjaan, alat, instruksi, rencana besok', () => {
  const t = teksWaHarian({
    namaProyek: 'SDN 1 Merdeka', tanggal: '2026-08-05', cuaca: { pagi: 'Cerah', siang: 'Hujan', sore: 'Cerah', malam: null },
    tenaga: [{ label: 'Tukang', jumlah: 3 }, { label: 'Pekerja', jumlah: 0 }, { label: 'Mandor', jumlah: 1 }],
    pekerjaan: [{ uraian: 'Pasang bata', volume: '12.5', satuan: 'm2' }], alat: [{ nama: 'Molen', jumlah: 1 }],
    instruksi: 'Pakai APD', rencanaBesok: 'Plester', kendala: '',
  })
  expect(t).toContain('*Laporan harian* · SDN 1 Merdeka')
  expect(t).toContain('5 Agustus 2026')
  expect(t).toContain('Cuaca: pagi Cerah, siang Hujan, sore Cerah')
  expect(t).toContain('Tenaga (4 orang): Tukang 3, Mandor 1')
  expect(t).toContain('- Pasang bata: 12,5 m2')
  expect(t).toContain('Alat: Molen 1')
  expect(t).toContain('Instruksi: Pakai APD')
  expect(t).toContain('Rencana besok: Plester')
  expect(t).not.toContain('Kendala')
})

test('item terakhir dikerjakan: dari laporan terdekat sebelumnya yang berisi volume, ditambah isi laporan ini', () => {
  const harian = [{ id: 'a', tanggal: '2026-08-03' }, { id: 'b', tanggal: '2026-08-04' }, { id: 'c', tanggal: '2026-08-05' }, { id: 'd', tanggal: '2026-08-06' }]
  const kegiatan = [
    { laporan_id: 'a', rab_item_id: 'i1', volume: 1 }, { laporan_id: 'b', rab_item_id: 'i2', volume: '2' }, { laporan_id: 'b', rab_item_id: 'i3', volume: 0 },
    { laporan_id: 'd', rab_item_id: 'i4', volume: 1 },
  ]
  // c kosong, jadi dipakai b
  expect([...itemTerakhir(harian, kegiatan, 'baru', '2026-08-06')]).toEqual(['i2'])
  expect([...itemTerakhir(harian, kegiatan, 'd', '2026-08-06')]).toEqual(['i2', 'i4'])
})
