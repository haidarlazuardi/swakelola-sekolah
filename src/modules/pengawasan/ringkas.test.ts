import { formatPersen, ringkasProgres } from './ringkas'

const item = (id: string, volume: string, harga: number) => ({
  id, proyek_id: 'p', menu_id: 'm', urutan: 1, ahsp_id: null, uraian: id, satuan: 'm2', volume, harga_manual: harga, dibuat_oleh: null,
})

test('ringkasan: bobot dari harga, progres dari kegiatan harian, deviasi terhadap rencana minggu ini', () => {
  const r = ringkasProgres(
    { item: [item('a', '10', 600), item('b', '4', 1000)], komponen: [] },
    {
      harian: [{ id: 'h1', proyek_id: 'p', tanggal: '2026-08-04', cuaca_pagi: null, cuaca_siang: null, cuaca_sore: null, catatan: '', kendala: '', dibuat_oleh: null }],
      kegiatan: [{ laporan_id: 'h1', rab_item_id: 'a', volume: '5' }],
      jadwal: [{ proyek_id: 'p', rab_item_id: 'a', minggu_mulai: 1, minggu_selesai: 1 }, { proyek_id: 'p', rab_item_id: 'b', minggu_mulai: 2, minggu_selesai: 2 }],
    },
    { tanggal_mulai: '2026-08-03', durasi_hari: 14 },
    '2026-08-05',
  )
  expect(r.total).toBe(10000n)
  expect(r.item.map((i) => i.bobot)).toEqual([60, 40])
  expect(r.progresFisik).toBe(30)
  expect(r.rencana).toEqual([60, 100])
  expect(r.mingguSekarang).toBe(1)
  expect(r.deviasi).toBe(-30)
})

test('persen nol negatif tampil 0%', () => {
  expect(formatPersen(-0)).toBe('0%')
  expect(formatPersen(-0.001)).toBe('0%')
  expect(formatPersen(12.345)).toBe('12,35%')
})
