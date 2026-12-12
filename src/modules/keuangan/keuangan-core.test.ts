import { bukuKas, bukuPajak, jenisBukti, rekapUpah, saldoMaterial, sisaPlafon, type Trx } from './keuangan-core'

const t = (o: Partial<Trx>): Trx => ({ id: 'x', tanggal: '2026-08-01', uraian: '', jenis: 'keluar', kas: 'tunai', ke_kas: null, kategori: 'bahan', nominal: 0, penerima: '', nomor_bukti: '', ...o })

test('jenis bukti dari nominal: ≤10 juta nota, sampai 50 juta kwitansi, di atas itu SPK', () => {
  expect(jenisBukti(10_000_000)).toBe('nota')
  expect(jenisBukti(10_000_001)).toBe('kwitansi')
  expect(jenisBukti(50_000_000)).toBe('kwitansi')
  expect(jenisBukti(50_000_001)).toBe('spk')
})

const TRX: Trx[] = [
  t({ id: 'a', tanggal: '2026-08-01', uraian: 'Dana tahap 1', jenis: 'masuk', kas: 'bank', kategori: 'dana_masuk', nominal: 210_000_000 }),
  t({ id: 'b', tanggal: '2026-08-02', uraian: 'Tarik tunai', jenis: 'pindah', kas: 'bank', ke_kas: 'tunai', kategori: 'pindah_buku', nominal: 20_000_000 }),
  t({ id: 'c', tanggal: '2026-08-03', uraian: 'Semen', jenis: 'keluar', kas: 'tunai', nominal: 2_600_000 }),
  t({ id: 'd', tanggal: '2026-09-01', uraian: 'Besi', jenis: 'keluar', kas: 'bank', nominal: 15_000_000 }),
]

test('BKU: pindah buku tidak mengubah saldo gabungan; saldo berjalan', () => {
  const b = bukuKas(TRX, 'semua', '2026-08-01', '2026-08-31')
  expect(b.saldoAwal).toBe(0)
  expect(b.baris.map((x) => x.saldo)).toEqual([210_000_000, 210_000_000, 207_400_000])
  expect(b.saldoAkhir).toBe(207_400_000)
})

test('buku kas tunai dan bank memisahkan pindah buku jadi masuk dan keluar', () => {
  expect(bukuKas(TRX, 'tunai', '2026-08-01', '2026-08-31').baris.map((x) => [x.debet, x.kredit])).toEqual([[20_000_000, 0], [0, 2_600_000]])
  expect(bukuKas(TRX, 'bank', '2026-08-01', '2026-08-31').saldoAkhir).toBe(190_000_000)
})

test('saldo awal bulan berikutnya = saldo akhir bulan sebelumnya', () => {
  const sep = bukuKas(TRX, 'bank', '2026-09-01', '2026-09-30')
  expect(sep.saldoAwal).toBe(190_000_000)
  expect(sep.saldoAkhir).toBe(175_000_000)
})

test('buku pajak: dipungut masuk debet, disetor masuk kredit, sisa belum disetor', () => {
  const b = bukuPajak(TRX, [
    { id: 'p1', transaksi_id: 'c', jenis: 'pph22', nominal: 39_000, disetor_pada: '2026-08-10' },
    { id: 'p2', transaksi_id: 'd', jenis: 'ppn', nominal: 1_486_486, disetor_pada: null },
  ], '2026-08-01', '2026-09-30')
  expect(b.baris.map((x) => [x.tanggal, x.debet, x.kredit])).toEqual([
    ['2026-08-03', 39_000, 0], ['2026-08-10', 0, 39_000], ['2026-09-01', 1_486_486, 0],
  ])
  expect(b.belumDisetor).toBe(1_486_486)
})

test('rekap upah: hari × upah harian per pekerja dan HOK per jenis', () => {
  const r = rekapUpah(
    [{ id: 'w1', nama: 'Udin', jenis: 'tukang', upah_harian: 145_000 }, { id: 'w2', nama: 'Asep', jenis: 'pekerja', upah_harian: 100_000 }],
    [{ pekerja_id: 'w1', tanggal: '2026-08-03', hari: 1 }, { pekerja_id: 'w1', tanggal: '2026-08-04', hari: 0.5 }, { pekerja_id: 'w2', tanggal: '2026-08-03', hari: 1 }, { pekerja_id: 'w2', tanggal: '2026-08-20', hari: 1 }],
    '2026-08-01', '2026-08-15',
  )
  expect(r.baris.map((x) => [x.nama, x.hari, x.upah])).toEqual([['Udin', 1.5, 217_500], ['Asep', 1, 100_000]])
  expect(r.hok).toEqual({ pekerja: 1, tukang: 1.5, kepala_tukang: 0, mandor: 0 })
  expect(r.total).toBe(317_500)
})

test('saldo material per nama dan satuan', () => {
  expect(saldoMaterial([
    { nama: 'Semen', satuan: 'zak', jenis: 'masuk', volume: 40 }, { nama: 'semen ', satuan: 'zak', jenis: 'keluar', volume: 15 },
    { nama: 'Pasir', satuan: 'm3', jenis: 'masuk', volume: 3 },
  ])).toEqual([{ nama: 'Pasir', satuan: 'm3', masuk: 3, keluar: 0, saldo: 3 }, { nama: 'Semen', satuan: 'zak', masuk: 40, keluar: 15, saldo: 25 }])
})

test('sisa plafon pelaksana', () => {
  expect(sisaPlafon({ id: 'p', plafon: 100 }, [{ pelaksana_id: 'p', nominal: 30 }, { pelaksana_id: 'q', nominal: 5 }])).toEqual({ terpakai: 30, sisa: 70, persen: 30 })
})
