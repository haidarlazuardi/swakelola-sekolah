import { kunciNanti, perluIngat } from './pengingat-core'

const jam = (tanggal: string, j: number) => Date.parse(`${tanggal}T00:00:00+07:00`) + j * 3_600_000
const dasar = { kini: jam('2026-12-30', 15), mulai: '2026-11-02', selesai: '2027-01-31', tanggalLaporan: ['2026-12-29'], belumDikunci: false, progres: 50, ditunda: false }

test('muncul mulai pukul 15.00 WIB bila laporan hari ini belum ada', () => {
  expect(perluIngat(dasar)).toBe(true)
  expect(perluIngat({ ...dasar, kini: jam('2026-12-30', 14.9) })).toBe(false)
  expect(perluIngat({ ...dasar, tanggalLaporan: ['2026-12-30'] })).toBe(false)
})

test('tidak muncul di hari libur, di luar masa proyek, sebelum RAB dikunci, setelah selesai, atau setelah ditunda', () => {
  expect(perluIngat({ ...dasar, kini: jam('2026-12-27', 16) })).toBe(false) // Minggu
  expect(perluIngat({ ...dasar, kini: jam('2027-01-01', 16) })).toBe(false) // Tahun Baru
  expect(perluIngat({ ...dasar, kini: jam('2027-02-01', 16) })).toBe(false)
  expect(perluIngat({ ...dasar, mulai: null })).toBe(false)
  expect(perluIngat({ ...dasar, belumDikunci: true })).toBe(false)
  expect(perluIngat({ ...dasar, progres: 100 })).toBe(false)
  expect(perluIngat({ ...dasar, ditunda: true })).toBe(false)
})

test('penundaan berlaku per sekolah dan per hari', () => {
  expect(kunciNanti('p1', jam('2026-12-30', 16))).toBe('rs-ingat-p1-2026-12-30')
  expect(kunciNanti('p1', jam('2026-12-31', 16))).not.toBe(kunciNanti('p1', jam('2026-12-30', 16)))
})
