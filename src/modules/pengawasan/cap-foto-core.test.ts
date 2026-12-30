import { barisCap, fotoBaru, waktuWib } from './cap-foto-core'

const KINI = Date.UTC(2026, 11, 30, 17, 14) // 31 Desember 00.14 WIB

test('waktu cap selalu WIB, juga saat tanggalnya sudah berganti', () => {
  expect(waktuWib(KINI)).toBe('Kamis, 31 Desember 2026, 00.14 WIB')
})

test('isi cap: sekolah, waktu, koordinat dengan akurasi, pengawas; tanpa GPS disebut apa adanya', () => {
  const isi = { sekolah: 'SDN 1', pengawas: 'Budi' }
  expect(barisCap(isi, KINI, { lat: -6.590123, lng: 106.79, akurasi: 7.6 })).toEqual(['SDN 1', 'Kamis, 31 Desember 2026, 00.14 WIB', '-6,59012; 106,79000 (± 8 m)', 'Budi'])
  expect(barisCap({ ...isi, pengawas: '' }, KINI, null)).toEqual(['SDN 1', 'Kamis, 31 Desember 2026, 00.14 WIB', 'Lokasi tidak tersedia'])
})

test('foto lama yang dipilih lewat tombol Kamera tidak dianggap baru', () => {
  const menit = 60_000
  expect(fotoBaru({ terakhirDiubah: KINI - 2 * menit, diambilPada: null, kini: KINI })).toBe(true)
  expect(fotoBaru({ terakhirDiubah: KINI - 11 * menit, diambilPada: null, kini: KINI })).toBe(false)
  expect(fotoBaru({ terakhirDiubah: KINI, diambilPada: new Date(KINI - 3 * 86_400_000).toISOString(), kini: KINI })).toBe(false)
  expect(fotoBaru({ terakhirDiubah: 0, diambilPada: null, kini: KINI })).toBe(true)
})
