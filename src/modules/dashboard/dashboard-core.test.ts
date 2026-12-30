import { peringatanProyek } from './dashboard-core'
import { arusKas, statusDokumen } from './dashboard-core'

test('realisasi dokumen menghitung persentase dokumen kunci yang sudah ada', () => {
  const s = statusDokumen({ statusRab: 'disahkan', adaJadwal: true, adaMc0: true, jumlahHarian: 3, adaDanaMasuk: true, fotoTahap: ['nol'], progresFisik: 30, ccoUsulan: 1 })
  expect(s.daftar.filter((d) => !d.selesai).map((d) => d.kunci)).toEqual(['lap50', 'lap100', 'cco'])
  expect(s.persen).toBe(67)
})

test('arus kas: pindah buku tidak dihitung masuk atau keluar', () => {
  expect(arusKas([{ jenis: 'masuk', nominal: 100 }, { jenis: 'pindah', nominal: 50 }, { jenis: 'keluar', nominal: 30 }])).toEqual({ masuk: 100, keluar: 30, titipanPajak: 0, saldo: 70 })
  // Pajak yang dipungut masih ada di kas sampai disetor, sama dengan saldo BKU
  expect(arusKas([{ jenis: 'masuk', nominal: 100 }], [{ nominal: 7, disetor_pada: null }, { nominal: 9, disetor_pada: '2026-08-01' }]).saldo).toBe(107)
})

test('peringatan proyek: terlambat dari kurva S, beberapa hari tanpa laporan atau foto baru, hanya saat proyek berjalan', async () => {
  const { peringatanProyek } = await import('./dashboard-core')
  const dasar = { hariIni: '2026-10-20', mulai: '2026-08-03', selesai: '2026-11-30', deviasi: -2, progres: 40, harianTerakhir: '2026-10-19', fotoTerakhir: '2026-10-18' }
  expect(peringatanProyek(dasar)).toEqual([])
  expect(peringatanProyek({ ...dasar, deviasi: -7.5 })).toEqual(['Terlambat 7,5% dari rencana'])
  expect(peringatanProyek({ ...dasar, harianTerakhir: '2026-10-14' })).toEqual(['6 hari tanpa laporan harian'])
  expect(peringatanProyek({ ...dasar, harianTerakhir: null })).toEqual(['Belum ada laporan harian'])
  expect(peringatanProyek({ ...dasar, fotoTerakhir: '2026-10-10' })).toEqual(['10 hari tanpa foto baru'])
  // lewat masa pelaksanaan dan belum 100%
  expect(peringatanProyek({ ...dasar, hariIni: '2026-12-05', harianTerakhir: '2026-11-30', fotoTerakhir: '2026-11-30', progres: 95 })).toEqual(['Melewati batas waktu, progres 95%'])
  // proyek selesai 100% atau belum mulai: tidak ada peringatan laporan/foto
  expect(peringatanProyek({ ...dasar, hariIni: '2026-12-05', progres: 100, harianTerakhir: '2026-11-30', fotoTerakhir: '2026-11-01' })).toEqual([])
  expect(peringatanProyek({ ...dasar, hariIni: '2026-07-01', harianTerakhir: null, fotoTerakhir: null })).toEqual([])
})

test('progres per menu = Σ bobot × progres ÷ Σ bobot item menu itu (urut menu)', async () => {
  const { progresPerMenu } = await import('./dashboard-core')
  const menu = [{ id: 'm2', nama: 'Toilet', urutan: 2 }, { id: 'm1', nama: 'Ruang Kelas', urutan: 1 }]
  const item = [
    { menu_id: 'm1', bobot: 30, progres: 100 }, { menu_id: 'm1', bobot: 10, progres: 0 },
    { menu_id: 'm2', bobot: 0, progres: 50 },
  ]
  expect(progresPerMenu(menu, item)).toEqual([{ id: 'm1', nama: 'Ruang Kelas', progres: 75 }, { id: 'm2', nama: 'Toilet', progres: 0 }])
})

const T = (tanggal: string, jenis: 'masuk' | 'keluar' | 'pindah', nominal: number, kategori = 'bahan', nomor_bukti = 'BNU-1') => ({ tanggal, jenis, nominal, kategori, nomor_bukti })

test('arus kas per bulan (pindah buku tidak dihitung), urut bulan', async () => {
  const { arusKasBulanan } = await import('./dashboard-core')
  expect(arusKasBulanan([T('2026-09-02', 'keluar', 50), T('2026-08-20', 'masuk', 300), T('2026-08-25', 'keluar', 120), T('2026-08-26', 'pindah', 99)]))
    .toEqual([{ bulan: '2026-08', masuk: 300, keluar: 120 }, { bulan: '2026-09', masuk: 0, keluar: 50 }])
})

test('pengeluaran per kategori, terbesar dulu', async () => {
  const { pengeluaranPerKategori } = await import('./dashboard-core')
  expect(pengeluaranPerKategori([T('2026-08-01', 'keluar', 50, 'upah'), T('2026-08-02', 'keluar', 120, 'bahan'), T('2026-08-03', 'keluar', 30, 'upah'), T('2026-08-04', 'masuk', 999, 'dana_masuk')]))
    .toEqual([{ kategori: 'bahan', nominal: 120 }, { kategori: 'upah', nominal: 80 }])
})

test('perlu perhatian admin: dana masuk belum ada, pajak belum disetor, pengeluaran tanpa nomor bukti, saldo minus', async () => {
  const { perhatianAdmin } = await import('./dashboard-core')
  expect(perhatianAdmin({ transaksi: [T('2026-08-01', 'keluar', 50, 'bahan', '')], pajak: [{ nominal: 1, disetor_pada: null }, { nominal: 1, disetor_pada: '2026-08-10' }] }))
    .toEqual(['Dana masuk belum tercatat', 'Saldo kas minus', '1 pajak belum disetor', '1 pengeluaran tanpa nomor bukti'])
  expect(perhatianAdmin({ transaksi: [T('2026-08-01', 'masuk', 100)], pajak: [] })).toEqual([])
})

test('RAB belum dikunci: satu tanda saja, tidak disebut terlambat', () => {
  expect(peringatanProyek({ hariIni: '2026-12-30', mulai: '2026-11-02', selesai: '2027-01-30', deviasi: -72, progres: 0, harianTerakhir: null, fotoTerakhir: null, belumDikunci: true }))
    .toEqual(['RAB belum dikunci, laporan belum bisa diisi'])
})
