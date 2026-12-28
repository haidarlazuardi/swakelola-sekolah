import { bolehAtur, dokumenSekelompok, DOKUMEN_BERTTD, jagaUkuran, keKolomBlok, lepasBawaan, lokasiDokumen, petugasTtd, rapikanTeks, susunanBawaan, type KolomBlok } from './atur-core'
import { RUTE_DOKUMEN } from './rute-cetak'

test('jenis dokumen dari alamat: susunan TTD per jenis, teks per lembar', () => {
  expect(lokasiDokumen('/proyek/p1/cetak/mingguan/3')).toEqual({ dokumen: 'lapangan-mingguan', lembar: 'mingguan/3' })
  expect(lokasiDokumen('/proyek/p1/cetak/mingguan/3/fasilitator')).toEqual({ dokumen: 'lapangan-fasilitator', lembar: 'mingguan/3/fasilitator' })
  expect(lokasiDokumen('/proyek/p1/cetak/rab')?.dokumen).toBe('rencana-rab')
  expect(lokasiDokumen('/proyek/p1/keuangan/cetak/buku/bku/2026-07')?.dokumen).toBe('keuangan-buku-bku')
  expect(lokasiDokumen('/proyek/p1/rab')).toBeNull()
})

test('semua rute dokumen punya jenis yang diterima database', () => {
  for (const { pola } of RUTE_DOKUMEN) {
    const alamat = pola.replace(':id', 'p1').replace(/:(jenis|pihak)\??/g, 'bku').replace(/:\w+\??/g, 'x1')
    const l = lokasiDokumen(alamat)
    expect(l, pola).not.toBeNull()
    expect(l!.dokumen, pola).toMatch(/^(kerusakan|(rencana|lapangan|keuangan|umum)-[a-z0-9-]{1,50})$/)
  }
})

test('hak mengatur mengikuti pemilik dokumen', () => {
  const o = (...jabatan: ('perencana' | 'pengawas' | 'admin')[]) => ({ teamLeader: false, jabatan })
  expect(bolehAtur('kerusakan', o('perencana'))).toBe(true)
  expect(bolehAtur('rencana-rab', o('pengawas', 'admin'))).toBe(false)
  expect(bolehAtur('lapangan-harian', o('pengawas'))).toBe(true)
  expect(bolehAtur('keuangan-lpj', o('pengawas'))).toBe(false)
  expect(bolehAtur('umum-kurva-s', o('perencana'))).toBe(true)
  expect(bolehAtur('keuangan-lpj', { teamLeader: true, jabatan: [] })).toBe(true)
})

test('pakai di semua lembar hanya dalam kelompok yang sama', () => {
  expect(dokumenSekelompok('rencana-rab')).toEqual(['rencana-boq', 'rencana-rks', 'rencana-rpd-mingguan'])
  expect(dokumenSekelompok('kerusakan')).toEqual([])
  expect(dokumenSekelompok('lapangan-harian').every((d) => d in DOKUMEN_BERTTD && d.startsWith('lapangan-'))).toBe(true)
})

const bawaan: KolomBlok[] = [{ judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }, { judul: 'Pengawas', nama: 'Ir. Awas' }, { judul: 'Penyedia', nama: 'CV Toko', nip: '9' }]
const sumber = { daftar: [{ id: 't1', jabatan: 'PPK', nama: 'Nama Baru', nip: '', instansi: '' }], pengawas: { nama: 'Ir. Awas' }, perencana: { nama: 'Ir. Rencana', nip: '1980' } }

test('susunan bawaan mencetak sama persis; nama dari Master TTD mengikuti daftar, salinan dipakai bila sudah dihapus', () => {
  expect(keKolomBlok(susunanBawaan(bawaan).kolom, bawaan, sumber)).toEqual(bawaan)
  const [a, b] = keKolomBlok([{ judul: 'PPK', sumber: 'daftar', penanda_tangan_id: 't1', nama: 'Nama Lama' }, { judul: 'PPK', sumber: 'daftar', penanda_tangan_id: 'hilang', nama: 'Nama Lama' }], bawaan, sumber)
  expect([a.nama, b.nama]).toEqual(['Nama Baru', 'Nama Lama'])
})

test('untuk dokumen lain, kolom bawaan diganti sumber yang tetap mengikuti data', () => {
  expect(lepasBawaan(susunanBawaan(bawaan).kolom, bawaan, sumber)).toEqual([
    { judul: 'Kepala Sekolah', sumber: 'peran', peran: 'kepala_sekolah' }, { judul: 'Pengawas', sumber: 'pengawas' }, { judul: 'Penyedia', sumber: 'tulis', nama: 'CV Toko', nip: '9' }])
})

test('perencana & pengawas di TTD: isian Pejabat sekolah dulu, kalau kosong nama akun yang ditugaskan', () => {
  const pejabat = [{ peran: 'pengawas' as const, nama: 'Budi Santoso, S.T.', nip: '198501012010011001' }, { peran: 'perencana' as const, nama: 'Ir. Rina', nip: null }]
  expect(petugasTtd(pejabat, 'pengawas', 'budi')).toEqual({ nama: 'Budi Santoso, S.T.', nip: '198501012010011001' })
  expect(petugasTtd(pejabat, 'perencana', 'rina')).toEqual({ nama: 'Ir. Rina' })
  expect(petugasTtd([], 'pengawas', 'Akun Pengawas')).toEqual({ nama: 'Akun Pengawas' })
  expect(petugasTtd([{ peran: 'pengawas', nama: '  ', nip: '1' }], 'pengawas', 'Akun Pengawas')).toEqual({ nama: 'Akun Pengawas' })
  expect(petugasTtd([], 'pengawas', undefined)).toEqual({})
})

test('kolom Atur TTD bersumber perencana/pengawas ikut membawa NIP', () => {
  expect(keKolomBlok([{ judul: 'Perencana', sumber: 'perencana' }, { judul: 'Pengawas', sumber: 'pengawas' }], [], sumber))
    .toEqual([{ judul: 'Perencana', nama: 'Ir. Rencana', nip: '1980' }, { judul: 'Pengawas', nama: 'Ir. Awas' }])
})

test('ukuran dijaga dan ketikan dirapikan', () => {
  expect([jagaUkuran('teks', 200), jagaUkuran('ruang', 1)]).toEqual([130, 10])
  expect(rapikanTeks('  Judul\n baru\u00a0 ', false)).toBe('Judul baru')
  expect(rapikanTeks('\nSatu  \nDua\n\n', true)).toBe('Satu\nDua')
})
