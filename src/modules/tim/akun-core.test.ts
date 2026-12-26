import { usernameSah } from '../../../supabase/functions/tambah-anggota/validasi'
import { alamatWeb, pesanAkun, sandiAcak, saranUsername } from './akun-core'

test.each([
  ['Budi Santoso', [], 'budi'], ['Budi Santoso', ['budi'], 'budisantoso'], ['Budi', ['budi', 'budi2'], 'budi3'],
  ['Al Ghazali', [], 'alghazali'], ['H. José Ma’ruf', [], 'hjose'], ['Al', [], ''], ['', [], ''],
])('saran username %s, dipakai %j → %s', (nama, dipakai, hasil) => {
  const s = saranUsername(nama, new Set(dipakai))
  expect(s).toBe(hasil)
  if (s) expect(usernameSah(s)).toBe(true)
})
test('nama sangat panjang tetap menghasilkan username yang sah', () => {
  const n = 'a'.repeat(40)
  expect(usernameSah(saranUsername(n, new Set()))).toBe(true)
  expect(usernameSah(saranUsername(n, new Set(['a'.repeat(30)])))).toBe(true)
})
test('kata sandi acak: dua kata dan lima angka, tidak berulang', () => {
  const s = Array.from({ length: 20 }, sandiAcak)
  s.forEach((x) => expect(x).toMatch(/^[a-z]+-[a-z]+-\d{5}$/))
  expect(new Set(s).size).toBe(20)
})
test('pesan akun baru memuat semua yang dibutuhkan; pesan kata sandi baru tanpa peran', () => {
  const i = { nama: 'Budi', username: 'budi', sandi: 'bata-biru-12345', web: 'https://x.id' }
  const baru = pesanAkun({ ...i, jabatan: 'pengawas', sekolah: ['SMA A', 'PAUD B'] })
  for (const t of ['Buka: https://x.id', 'Username: budi', 'Kata sandi: bata-biru-12345', 'Peran: Pengawas', 'Sekolah: SMA A, PAUD B']) expect(baru).toContain(t)
  expect(pesanAkun({ ...i, jabatan: 'admin', sekolah: [] })).not.toContain('Sekolah:')
  expect(pesanAkun(i)).toContain('Yang lama sudah tidak berlaku')
  expect(pesanAkun(i)).not.toContain('Peran:')
})
test('dibuka dari PC sendiri, pesannya tetap memakai alamat web yang aktif', () => {
  expect(alamatWeb({ hostname: 'localhost', origin: 'http://localhost:5173' })).toBe('https://swakelola-sekolah.pages.dev')
  expect(alamatWeb({ hostname: 'sekolah.id', origin: 'https://sekolah.id' })).toBe('https://sekolah.id')
})
