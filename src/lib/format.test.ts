import { formatRupiah, formatTanggal, parseRupiah } from './format'

test('formatRupiah memakai titik ribuan', () => {
  expect(formatRupiah(392426700)).toBe('Rp 392.426.700')
  expect(formatRupiah(0)).toBe('Rp 0')
})

test('parseRupiah menerima gaya Indonesia', () => {
  expect(parseRupiah('392.426.700')).toBe(392426700)
  expect(parseRupiah('Rp 392.426.700,00')).toBe(392426700)
  expect(parseRupiah('392426700')).toBe(392426700)
  expect(parseRupiah('  Rp392.426.700 ')).toBe(392426700)
})

test('parseRupiah menolak yang bukan angka rupiah', () => {
  expect(parseRupiah('abc')).toBeNull()
  expect(parseRupiah('')).toBeNull()
  expect(parseRupiah('12,5')).toBeNull()
  expect(parseRupiah('-5')).toBeNull()
})

test('formatTanggal bahasa Indonesia', () => {
  expect(formatTanggal('2026-08-14')).toBe('14 Agustus 2026')
  expect(formatTanggal('2026-11-30')).toBe('30 November 2026')
})
