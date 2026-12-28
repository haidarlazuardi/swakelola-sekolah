import { akhirBulan, daftarTabCetak, dokumenTab, lembarTerpilih, mingguDalamBulan, pilihanBundel, urlBundel } from './cetak-core'

const periode = { tanggal: '2026-08-03', minggu: [2], bulan: '2026-08', cco: [{ id: 'c1', nomor: 'CCO-01', status: 'disetujui' as const }],
  tanggalMulai: '2026-08-03', jumlahMinggu: 6, harian: ['2026-08-12', '2026-08-10', '2026-08-18'] }

test('tab cetak per peran: perencana Perencanaan; pengawas Harian/Mingguan/Bulanan/Akhir/Surat; admin Bulanan/Surat/Keuangan; TL & intip semua', () => {
  expect(daftarTabCetak({ teamLeader: false, jabatan: ['perencana'] })).toEqual(['perencanaan'])
  expect(daftarTabCetak({ teamLeader: false, jabatan: ['pengawas'] })).toEqual(['harian', 'mingguan', 'bulanan', 'akhir', 'surat'])
  expect(daftarTabCetak({ teamLeader: false, jabatan: ['admin'] })).toEqual(['bulanan', 'surat', 'keuangan'])
  const semua = ['perencanaan', 'harian', 'mingguan', 'bulanan', 'akhir', 'surat', 'keuangan']
  expect(daftarTabCetak({ teamLeader: true, jabatan: [] })).toEqual(semua)
  expect(daftarTabCetak({ teamLeader: false, jabatan: ['perencana'], intip: true })).toEqual(semua)
})

test('dokumen per tab memakai periode terpilih; kerusakan opsional; CCO per nomor', () => {
  const pr = dokumenTab('perencanaan', periode, {})
  expect(pr.map((d) => d.path)).toEqual(['cetak/sampul/perencanaan/semua', 'cetak/rab', 'cetak/boq', 'cetak/rks', 'cetak/rpd', 'cetak/kurva-s', 'cetak/kurva-s?templat=klasik', 'cetak/papan-nama'])
  expect(dokumenTab('perencanaan', periode, { kerusakan: [{ id: 'f1', label: 'Gedung B lantai 1' }], kerusakanLama: true }).map((d) => d.path)).toEqual(expect.arrayContaining(['cetak/kerusakan/f1', 'cetak/kerusakan-lama']))
  expect(dokumenTab('harian', periode).map((d) => d.path)).toEqual(['cetak/harian/2026-08-03', 'cetak/foto/harian/2026-08-03'])
  expect(dokumenTab('harian', { ...periode, tanggal: '' })).toEqual([])
  expect(dokumenTab('keuangan', periode).map((d) => d.path)).toEqual([
    'keuangan/cetak/buku/bku/2026-08', 'keuangan/cetak/buku/tunai/2026-08', 'keuangan/cetak/buku/bank/2026-08', 'keuangan/cetak/buku/pajak/2026-08',
    'keuangan/cetak/material', 'keuangan/cetak/semua-kuitansi/2026-08', 'keuangan/cetak/upah/2026-08', 'cetak/kebutuhan', 'keuangan/cetak/anggaran', 'keuangan/cetak/lpj',
  ])
  expect(dokumenTab('surat', periode).map((d) => d.label)).toContain('BA CCO CCO-01')
  expect(dokumenTab('akhir', periode).filter((d) => d.bawaan).map((d) => d.kunci))
    .toEqual(['sampul', 'pengesahan', 'daftar-isi', 'pendahuluan', 'kemajuan-50', 'akhir-100', 'kurva-s'])
})

test('URL bundel memuat dokumen terpilih berurutan', () => {
  expect(urlBundel('p1', 'Mingguan', ['cetak/mingguan/2', 'cetak/mingguan/2/fasilitator']))
    .toBe('/proyek/p1/cetak/bundel?judul=Mingguan&d=cetak%2Fmingguan%2F2&d=cetak%2Fmingguan%2F2%2Ffasilitator')
})

test('mingguan: beberapa minggu berurutan; laporan harian jadi lembar sendiri per tanggal dalam minggunya', () => {
  const satu = lembarTerpilih('mingguan', dokumenTab('mingguan', periode), {})
  expect(satu.map((d) => d.path)).toEqual([
    'cetak/sampul/mingguan/2', 'cetak/pengantar/mingguan/2', 'cetak/mingguan/2', 'cetak/mingguan/2/fasilitator?bagian=ringkasan', 'cetak/kurva-s?sampai=2026-08-16',
    'cetak/mingguan/2/fasilitator?harian=2026-08-10', 'cetak/mingguan/2/fasilitator?harian=2026-08-12', 'cetak/rekap-bahan/mingguan/2', 'cetak/foto/mingguan/2',
  ])
  const dua = dokumenTab('mingguan', { ...periode, minggu: [3, 2] })
  expect(dua.filter((d) => d.kunci === 'mingguan').map((d) => d.path)).toEqual(['cetak/mingguan/2', 'cetak/mingguan/3'])
  expect(new Set(dua.map((d) => d.id)).size).toBe(dua.length)
  // satu pilihan mengatur lembar yang sama di semua minggu
  expect(lembarTerpilih('mingguan', dua, { 'mingguan|foto': false }).some((d) => d.kunci === 'foto')).toBe(false)
  expect(pilihanBundel(dua).map((g) => g.grup)).toEqual(['Laporan', 'Lampiran'])
  expect(pilihanBundel(dua)[0].pilihan).toHaveLength(5)
})

test('centang tersimpan per tab; daftar isi mengikuti dokumen yang dicentang tanpa sampul', () => {
  const dok = dokumenTab('akhir', periode)
  expect(lembarTerpilih('akhir', dok, { 'mingguan|kurva-s': false }).some((d) => d.kunci === 'kurva-s')).toBe(true)
  const isi = new URLSearchParams(lembarTerpilih('akhir', dok, { 'akhir|kemajuan-50': false, 'akhir|mingguan': true }).find((d) => d.kunci === 'daftar-isi')!.path.split('?')[1]).getAll('isi')
  expect(isi).toEqual(['Lembar pengesahan', 'Laporan pendahuluan 0% (foto 0%)', 'Laporan akhir 100% (foto 0–100%)', 'Kurva S', 'Laporan mingguan (P2SP)'])
})

test('minggu yang menyentuh satu bulan dan hari terakhir bulan', () => {
  expect(mingguDalamBulan('2026-08-03', 6, '2026-08')).toEqual([1, 2, 3, 4, 5])
  expect(mingguDalamBulan('2026-08-03', 6, '2026-09')).toEqual([5, 6])
  expect(akhirBulan('2028-02')).toBe('2028-02-29')
  expect(akhirBulan('2026-12')).toBe('2026-12-31')
})

test('draf CCO tidak masuk daftar cetak; usulan ditandai', () => {
  const isi = JSON.stringify(dokumenTab('surat', { ...periode, cco: [{ id: 'd1', nomor: 'CCO-02', status: 'draf' }, { id: 'u1', nomor: 'CCO-03', status: 'usulan' }] }))
  expect(isi).not.toContain('CCO-02')
  expect(isi).toContain('BA CCO CCO-03 (usulan)')
})

test('Penarikan dana per minggu tidak ada lagi di daftar Cetak perencanaan (permintaan tim)', () => {
  const pr = dokumenTab('perencanaan', periode, {})
  expect(pr.map((d) => d.judul)).not.toContain('Penarikan dana per minggu')
  expect(pr.some((d) => d.path.includes('rpd-mingguan'))).toBe(false)
})
