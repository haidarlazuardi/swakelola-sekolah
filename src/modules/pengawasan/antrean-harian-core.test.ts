import type { DataPengawasan, HarianKirim } from './api-pengawasan'
import { gabungAntrean } from './antrean-harian-core'

const inti = { proyek_id: 'p1', cuaca_pagi: null, cuaca_siang: null, cuaca_sore: null, catatan: '', kendala: '' }
const data: DataPengawasan = {
  harian: [{ id: 'h1', tanggal: '2026-08-10', dibuat_oleh: 'u1', ...inti }, { id: 'h2', tanggal: '2026-08-11', dibuat_oleh: 'u1', ...inti }],
  tenaga: [{ laporan_id: 'h1', jenis: 'mandor', jumlah: 1 }, { laporan_id: 'h2', jenis: 'mandor', jumlah: 2 }], alat: [], material: [],
  kegiatan: [{ laporan_id: 'h1', rab_item_id: 'a', volume: 5 }, { laporan_id: 'h2', rab_item_id: 'a', volume: 7 }],
  jadwal: [], mc0: null, mc0Item: [],
}
const kirim = (id: string, tanggal: string, volume: string): HarianKirim => ({ id, tanggal, ...inti, tenaga: [{ jenis: 'mandor', jumlah: 3 }], alat: [{ nama: 'Molen', jumlah: 1 }], material: [], kegiatan: [{ rab_item_id: 'a', volume }] })

test('tanpa antrean: data yang sama', () => expect(gabungAntrean(data, [])).toBe(data))
test('laporan di antrean menggantikan versi server di tanggal yang sama, dan yang baru ikut tampil', () => {
  const g = gabungAntrean(data, [kirim('h2', '2026-08-11', '9'), kirim('h3', '2026-08-12', '4')])
  expect(g.harian.map((h) => h.id)).toEqual(['h1', 'h2', 'h3'])
  expect(g.kegiatan.map((k) => [k.laporan_id, k.volume])).toEqual([['h1', 5], ['h2', '9'], ['h3', '4']])
  expect(g.tenaga.map((t) => t.jumlah)).toEqual([1, 3, 3])
  expect(g.alat).toHaveLength(2)
})
