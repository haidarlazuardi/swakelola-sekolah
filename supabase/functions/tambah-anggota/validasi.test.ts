import { validasiTambahAnggota } from './validasi'

test('validasiTambahAnggota menolak password < 8 karakter dengan pesan', () => {
  expect(validasiTambahAnggota({ email: 'a@b.id', nama: 'Rina', passwordSementara: '1234567' }))
    .toEqual({ ok: false, pesan: 'Password sementara minimal 8 karakter' })
})

test('validasiTambahAnggota menolak email tidak valid dan nama kosong', () => {
  expect(validasiTambahAnggota({ email: 'bukan-email', nama: 'Rina', passwordSementara: '12345678' }))
    .toEqual({ ok: false, pesan: 'Email tidak valid' })
  expect(validasiTambahAnggota({ email: 'a@b.id', nama: '  ', passwordSementara: '12345678' }))
    .toEqual({ ok: false, pesan: 'Nama wajib diisi' })
  expect(validasiTambahAnggota(null)).toEqual({ ok: false, pesan: 'Data tidak valid' })
})

test('validasiTambahAnggota merapikan email dan nama', () => {
  expect(validasiTambahAnggota({ email: ' Rina@Contoh.ID ', nama: ' Rina ', passwordSementara: '12345678' }))
    .toEqual({ ok: true, data: { email: 'rina@contoh.id', nama: 'Rina', passwordSementara: '12345678' } })
})
