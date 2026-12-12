import { durasiDariTanggal, LABEL_PERAN, proyekInputKosong, tanggalSelesai, validasiProyek, type ProyekInput } from './proyek-core'

const valid = (o: Partial<ProyekInput> = {}): ProyekInput => {
  const i = proyekInputKosong()
  i.nama_sekolah = 'SD Negeri 1 Merdeka'
  i.npsn = '20311677'
  i.jenjang = 'SD'
  i.tahun_anggaran = 2026
  i.nilai_bantuan = 392426700
  i.pejabat.kepala_sekolah.nama = 'Wawan, S.Pd.'
  return { ...i, ...o }
}

test('input lengkap tidak punya galat', () => {
  expect(validasiProyek(valid())).toEqual({})
})

test('npsn dengan nol di depan valid', () => {
  expect(validasiProyek(valid({ npsn: '02051234' }))).toEqual({})
})

test('npsn bukan 8 digit ditolak dengan pesan', () => {
  expect(validasiProyek(valid({ npsn: '2051' })).npsn).toBe('NPSN harus 8 digit angka')
  expect(validasiProyek(valid({ npsn: '2031167a' })).npsn).toBe('NPSN harus 8 digit angka')
})

test('field wajib dan rentang', () => {
  const g = validasiProyek(valid({ nama_sekolah: ' ', tahun_anggaran: 2019, nilai_bantuan: -1, durasi_hari: 0 }))
  expect(g.nama_sekolah).toBe('Nama sekolah wajib diisi')
  expect(g.tahun_anggaran).toBe('Tahun anggaran 2020–2100')
  expect(g.nilai_bantuan).toBe('Nilai bantuan harus bilangan bulat rupiah, tidak negatif')
  expect(g.durasi_hari).toBe('Durasi harus lebih dari 0 hari')
})

test('nilai bantuan pecahan ditolak', () => {
  expect(validasiProyek(valid({ nilai_bantuan: 10.5 })).nilai_bantuan).toBeDefined()
})

test('kepala sekolah wajib', () => {
  const i = valid()
  i.pejabat.kepala_sekolah.nama = ''
  expect(validasiProyek(i)['pejabat.kepala_sekolah']).toBe('Nama kepala sekolah wajib diisi')
})

test('tanggal selesai = mulai + durasi - 1 hari kalender', () => {
  expect(tanggalSelesai('2026-08-03', 120)).toBe('2026-11-30')
  expect(tanggalSelesai('2026-12-31', 1)).toBe('2026-12-31')
})

test('durasi = selisih tanggal mulai dan selesai, hari mulai dihitung hari ke-1', () => {
  expect(durasiDariTanggal('2026-08-03', '2026-11-30')).toBe(120)
  expect(durasiDariTanggal('2026-12-31', '2026-12-31')).toBe(1)
  expect(durasiDariTanggal('2027-02-27', '2027-03-01')).toBe(3)
})

test('durasi kosong bila tanggal belum lengkap atau selesai sebelum mulai', () => {
  expect(durasiDariTanggal('', '2026-11-30')).toBeNull()
  expect(durasiDariTanggal('2026-08-03', '')).toBeNull()
  expect(durasiDariTanggal('2026-08-03', '2026-08-02')).toBeNull()
})

test('label peran pejabat', () => {
  expect(LABEL_PERAN).toEqual({
    kepala_sekolah: 'Kepala Sekolah',
    bendahara: 'Bendahara',
    ketua_p2sp: 'Ketua P2SP',
    pelaksana: 'Pelaksana',
    sekretaris: 'Sekretaris/Logistik',
  })
})
