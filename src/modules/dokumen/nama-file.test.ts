import { namaFileDokumen } from './nama-file'

test('nama file dokumen bersih dari karakter terlarang', () => {
  expect(namaFileDokumen('Papan Nama Proyek', 'SD Negeri 1 Merdeka')).toBe('Papan Nama Proyek - SD Negeri 1 Merdeka.pdf')
  expect(namaFileDokumen('Papan Nama Proyek', 'SD Negeri 1 Merdeka / Wonogiri')).toBe('Papan Nama Proyek - SD Negeri 1 Merdeka Wonogiri.pdf')
  expect(namaFileDokumen('Laporan Harian', "SDN 2 Jati'rejo & Co", '2026-08-03')).toBe('Laporan Harian - SDN 2 Jatirejo Co - 2026-08-03.pdf')
})
