import { hitungDompet, selisihDompet } from './dompet-core'
import { LAINNYA, periksaUang, saringUang, uangPerProyek, type UangTl } from './uang-tl-core'

const U = (id: string, proyek_id: string | null, jenis: 'masuk' | 'keluar', nominal: number, tanggal: string, oleh = 'u'): UangTl =>
  ({ id, proyek_id, jenis, nominal, tanggal, uraian: 'x', pihak: '', bukti_path: null, bukti_nama: '', dibuat_oleh: oleh, dibuat_pada: `2026-12-20T00:00:0${id}Z` })
const uang = [
  U('3', null, 'keluar', 150_000, '2026-12-05'), U('1', 'a', 'masuk', 1_000_000, '2026-12-01'), U('2', 'a', 'keluar', 400_000, '2026-12-05'),
  U('4', 'a', 'masuk', 9_000_000, '2026-12-05', 'orang lain'), U('5', null, 'keluar', 50_000, '2026-12-31'),
]

test('saldo dompet: catatan sendiri sampai hari ini, proyek dan Lainnya, dengan saldo berjalan', () => {
  const d = hitungDompet(uang, 'u', '2026-12-26')
  expect(d).toMatchObject({ saldo: 450_000, masuk: 1_000_000, keluar: 550_000, proyek: 600_000, lainnya: -150_000, nanti: 1 })
  expect(d.mutasi.map((m) => [m.uang.id, m.saldo])).toEqual([['3', 450_000], ['2', 600_000], ['1', 1_000_000]])
  expect(hitungDompet([], 'u', '2026-12-26')).toMatchObject({ saldo: 0, mutasi: [], nanti: 0 })
})
test('selisih dengan uang yang ada', () => {
  expect(selisihDompet(450_000, 400_000)).toEqual({ jenis: 'keluar', nominal: 50_000 })
  expect(selisihDompet(-10, 20)).toEqual({ jenis: 'masuk', nominal: 30 })
  expect(selisihDompet(5, 5)).toBeNull()
})
test('Lainnya: tersimpan tanpa proyek, tidak masuk hitungan proyek, dan bisa disaring', () => {
  expect(periksaUang({ proyek_id: LAINNYA, tanggal: '2026-12-01', jenis: 'keluar', nominal: '5000', uraian: 'Kopi', pihak: '' }).isi).toMatchObject({ proyek_id: null, nominal: 5000 })
  expect(uangPerProyek([{ id: 'a' }, { id: LAINNYA }], uang.slice(0, 3)).map((x) => [x.proyek.id, x.sisa])).toEqual([['a', 600_000], [LAINNYA, -150_000]])
  expect(saringUang(uang, { proyek: LAINNYA, jenis: '', bulan: '', cari: '' }).map((u) => u.id)).toEqual(['5', '3'])
})
