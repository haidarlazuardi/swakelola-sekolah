import { galatTanggal, daftarMingguHarian, kelengkapanHarian , hariBelumLengkap, rekapBulan, semingguDari, statusHari } from './harian-core'

test('daftar minggu: periode, hari terisi, rencana/realisasi kumulatif, deviasi, status', () => {
  const m = daftarMingguHarian({
    mulai: '2026-08-03', nMinggu: 3, hariIni: '2026-08-12',
    tanggalLaporan: ['2026-08-03', '2026-08-04', '2026-08-11'], rencana: [10, 40, 100], realisasi: [12, 30, 30],
  })
  expect(m).toEqual([
    { minggu: 1, mulai: '2026-08-03', selesai: '2026-08-09', hari: 2, rencana: 10, realisasi: 12, deviasi: 2, status: 'selesai' },
    { minggu: 2, mulai: '2026-08-10', selesai: '2026-08-16', hari: 1, rencana: 40, realisasi: 30, deviasi: -10, status: 'berjalan' },
    { minggu: 3, mulai: '2026-08-17', selesai: '2026-08-23', hari: 0, rencana: 100, realisasi: null, deviasi: null, status: 'akan' },
  ])
})

test('kelengkapan laporan: tenaga, kegiatan, cuaca, foto per tanggal', () => {
  expect(kelengkapanHarian({ tenaga: 10, kegiatan: 3, cuaca: true, foto: 2 })).toEqual({ lengkap: true, kurang: [] })
  expect(kelengkapanHarian({ tenaga: 0, kegiatan: 0, cuaca: false, foto: 0 })).toEqual({ lengkap: false, kurang: ['tenaga', 'kegiatan', 'cuaca', 'foto'] })
})

test('status minggu ini untuk pengawas: minggu berjalan dan hari kerja yang belum dilaporkan; hari Minggu libur', async () => {
  const { statusMingguIni } = await import('./harian-core')
  expect(statusMingguIni({ tanggalMulai: '2027-01-04', durasiHari: 120, hariIni: '2027-02-15', tanggalLaporan: ['2027-02-15'] }))
    .toEqual({ minggu: 7, nMinggu: 18, belum: [] })
  // Satu laporan saja tidak membuat seminggu dianggap beres
  expect(statusMingguIni({ tanggalMulai: '2027-01-04', durasiHari: 120, hariIni: '2027-02-21', tanggalLaporan: ['2027-02-15', '2027-02-17'] })?.belum)
    .toEqual(['2027-02-16', '2027-02-18', '2027-02-19', '2027-02-20'])
  expect(statusMingguIni({ tanggalMulai: '2027-01-04', durasiHari: 120, hariIni: '2027-02-15', tanggalLaporan: ['2027-02-12'] })?.belum).toEqual(['2027-02-15'])
  expect(statusMingguIni({ tanggalMulai: null, durasiHari: 120, hariIni: '2027-02-15', tanggalLaporan: [] })).toBeNull()
  expect(statusMingguIni({ tanggalMulai: '2027-03-01', durasiHari: 120, hariIni: '2027-02-15', tanggalLaporan: [] })).toBeNull()
  expect(statusMingguIni({ tanggalMulai: '2027-01-04', durasiHari: 14, hariIni: '2027-03-15', tanggalLaporan: [] })?.minggu).toBe(2)
})

test('pita minggu: tujuh hari minggu proyek dengan statusnya; Minggu dan hari ini tidak ditagih', () => {
  // 3 Agustus 2026 = Senin
  const t = semingguDari('2026-08-12', '2026-08-03')
  expect(t[0]).toBe('2026-08-10')
  expect(t[6]).toBe('2026-08-16')
  expect(semingguDari('2026-08-01', null)[0]).toBe('2026-07-27')
  const s = statusHari(t, { hariIni: '2026-08-13', mulai: '2026-08-03', kelengkapan: new Map([
    ['2026-08-10', { lengkap: true, kurang: [] }], ['2026-08-11', { lengkap: false, kurang: ['foto' as const] }],
  ]) })
  expect(s.map((x) => x.teks)).toEqual(['Lengkap', 'Belum foto', 'Belum lapor', 'Hari ini', 'Belum tiba', 'Belum tiba', 'Belum tiba'])
  expect(hariBelumLengkap(s)).toBe(2)
  const lalu = statusHari(t, { hariIni: '2026-08-20', mulai: '2026-08-03', kelengkapan: new Map() })
  expect(lalu[6].teks).toBe('Libur')
  expect(hariBelumLengkap(lalu)).toBe(6)
})

test('riwayat per bulan menjumlahkan laporan, orang, dan foto', () => {
  expect(rekapBulan([
    { tanggal: '2026-08-31', orang: 4, keg: 1, foto: 2 }, { tanggal: '2026-09-01', orang: 5, keg: 1, foto: 0 }, { tanggal: '2026-09-02', orang: 6, keg: 1, foto: 3 },
  ])).toEqual([{ bulan: '2026-09', laporan: 2, orang: 11, foto: 3 }, { bulan: '2026-08', laporan: 1, orang: 4, foto: 2 }])
})

test('tanggal laporan: tidak boleh belum tiba atau sebelum proyek mulai', () => {
  const o = { hariIni: '2026-08-12', mulai: '2026-08-03' }
  expect(galatTanggal('2026-08-03', o)).toBeNull()
  expect(galatTanggal('2026-08-12', o)).toBeNull()
  expect(galatTanggal('2026-08-13', o)).toBe('Tanggal ini belum tiba')
  expect(galatTanggal('2026-08-02', o)).toBe('Tanggal ini sebelum proyek mulai')
  expect(galatTanggal('2020-01-01', { ...o, mulai: null })).toBeNull()
  expect(galatTanggal('', o)).toBe('Tanggal wajib diisi')
})
