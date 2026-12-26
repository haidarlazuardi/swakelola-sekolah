import { alamatMasuk, namaMasuk, validasiTambahAnggota } from './validasi'

test('validasiTambahAnggota menolak password < 8 karakter dengan pesan', () => {
  expect(validasiTambahAnggota({ email: 'a@b.id', nama: 'Rina', passwordSementara: '1234567' }))
    .toEqual({ ok: false, pesan: 'Kata sandi minimal 8 karakter' })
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
    .toEqual({ ok: true, data: { email: 'rina@contoh.id', nama: 'Rina', passwordSementara: '12345678', jabatan: null, proyekIds: [] } })
})

const P = '11111111-1111-1111-1111-111111111111'
const isi = { nama: 'Budi', username: ' Budi ', passwordSementara: '12345678', jabatan: 'pengawas', proyekIds: [P, P] }
test('akun dengan username: alamat internal, peran, dan sekolah ikut sekaligus', () => {
  expect(validasiTambahAnggota(isi)).toEqual({ ok: true, data: { email: 'budi@swakelola-sekolah.pages.dev', nama: 'Budi', passwordSementara: '12345678', jabatan: 'pengawas', proyekIds: [P] } })
})
test.each([
  [{ username: 'bu' }, /Username 3 sampai 30/], [{ username: 'budi santoso' }, /tanpa spasi/], [{ username: 'a@b.id' }, /Username/],
  [{ jabatan: 'bos' }, /Peran tidak dikenal/], [{ jabatan: undefined }, /Pilih peran/], [{ proyekIds: ['x'] }, /Sekolah tidak dikenal/], [{ proyekIds: 'x' }, /Sekolah tidak dikenal/],
])('menolak %j', (ubah, pesan) => {
  expect(validasiTambahAnggota({ ...isi, ...ubah })).toEqual({ ok: false, pesan: expect.stringMatching(pesan) })
})
test('kolom masuk menerima username maupun email akun lama', () => {
  expect(alamatMasuk(' Budi ')).toBe('budi@swakelola-sekolah.pages.dev')
  expect(alamatMasuk('Rina@Contoh.id ')).toBe('rina@contoh.id')
  expect(namaMasuk(alamatMasuk('budi'))).toBe('budi')
  expect(namaMasuk('rina@contoh.id')).toBe('rina@contoh.id')
})
