// Hari libur nasional menurut SKB 3 Menteri (2026 dan 2027). Cuti bersama sengaja tidak dimasukkan: proyek biasanya tetap bekerja.
// Tahun berikutnya ditambahkan di sini setelah SKB terbit; tahun tanpa daftar hanya mengenal hari Minggu.
const LIBUR: Record<string, string> = {
  '2026-01-01': 'Tahun Baru Masehi', '2026-01-16': 'Isra Mikraj', '2026-02-17': 'Tahun Baru Imlek', '2026-03-19': 'Hari Suci Nyepi',
  '2026-03-21': 'Idulfitri', '2026-03-22': 'Idulfitri', '2026-04-03': 'Wafat Yesus Kristus', '2026-04-05': 'Paskah',
  '2026-05-01': 'Hari Buruh', '2026-05-14': 'Kenaikan Yesus Kristus', '2026-05-27': 'Iduladha', '2026-05-31': 'Hari Raya Waisak',
  '2026-06-01': 'Hari Lahir Pancasila', '2026-06-16': 'Tahun Baru Islam', '2026-08-17': 'Hari Kemerdekaan', '2026-08-25': 'Maulid Nabi', '2026-12-25': 'Hari Raya Natal',
  '2027-01-01': 'Tahun Baru Masehi', '2027-01-05': 'Isra Mikraj', '2027-02-06': 'Tahun Baru Imlek', '2027-03-08': 'Hari Suci Nyepi',
  '2027-03-10': 'Idulfitri', '2027-03-11': 'Idulfitri', '2027-03-26': 'Wafat Yesus Kristus', '2027-03-28': 'Paskah',
  '2027-05-01': 'Hari Buruh', '2027-05-06': 'Kenaikan Yesus Kristus', '2027-05-17': 'Iduladha', '2027-05-20': 'Hari Raya Waisak',
  '2027-06-01': 'Hari Lahir Pancasila', '2027-06-06': 'Tahun Baru Islam', '2027-08-15': 'Maulid Nabi', '2027-08-17': 'Hari Kemerdekaan',
  '2027-12-25': 'Hari Raya Natal', '2027-12-26': 'Isra Mikraj',
}

export const liburNasional = (tanggal: string): string | null => LIBUR[tanggal] ?? null
/** Hari kerja proyek: Senin sampai Sabtu, kecuali libur nasional. */
export const hariKerja = (tanggal: string): boolean => new Date(`${tanggal}T00:00:00Z`).getUTCDay() !== 0 && !LIBUR[tanggal]
