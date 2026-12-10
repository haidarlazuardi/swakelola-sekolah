import { dariRupiah, formatDes, jumlah, kali, keRupiah, parseDes, parseDesKetik, bulatkan } from './desimal'

test('parseDes menerima gaya Indonesia dan number', () => {
  expect(parseDes('0,0667')).toBe(66_700n)
  expect(parseDes('0.0667')).toBe(66_700n)
  expect(parseDes('12,5')).toBe(12_500_000n)
  expect(parseDes(12.5)).toBe(12_500_000n)
  expect(parseDes(0.043)).toBe(43_000n)
  expect(parseDes('1.250.000')).toBe(dariRupiah(1250000))
  expect(parseDes('1.250.000,5')).toBe(1_250_000_500_000n)
  expect(parseDes('70')).toBe(70_000_000n)
  expect(parseDes(' 11,5 ')).toBe(11_500_000n)
})

test('parseDes menolak yang tidak terbaca', () => {
  expect(parseDes('')).toBeNull()
  expect(parseDes('1,5,0')).toBeNull()
  expect(parseDes('abc')).toBeNull()
  expect(parseDes('1.25.000')).toBeNull()
  expect(parseDes(Number.NaN)).toBeNull()
})

test('kali tepat tanpa galat float', () => {
  expect(kali(parseDes('0,043')!, dariRupiah(270000))).toBe(dariRupiah(11610))
  expect(keRupiah(kali(parseDes('0,0667')!, dariRupiah(150000)))).toBe(10005n)
})

test('keRupiah bulat setengah ke atas, simetris untuk negatif', () => {
  expect(keRupiah(parseDes('1573562,5')!)).toBe(1573563n)
  expect(keRupiah(parseDes('1573562,49')!)).toBe(1573562n)
  expect(keRupiah(parseDes('-2,5')!)).toBe(-3n)
})

test('jumlah dan format', () => {
  expect(jumlah([parseDes('0,1')!, parseDes('0,2')!])).toBe(parseDes('0,3'))
  expect(formatDes(parseDes('143,75')!)).toBe('143,75')
  expect(formatDes(parseDes('1250000')!)).toBe('1.250.000')
  expect(formatDes(parseDes('0,066667')!, 2)).toBe('0,07')
  expect(formatDes(parseDes('-3,5')!)).toBe('-3,5')
})

test('parseDesKetik: satu titik tanpa koma = desimal (ketikan di HP), selain itu sama dengan parseDes', () => {
  expect(parseDesKetik('2.125')).toBe(parseDes('2,125'))
  expect(parseDesKetik('11.500')).toBe(parseDes('11,5'))
  expect(parseDesKetik('0.043')).toBe(parseDes('0,043'))
  expect(parseDesKetik('1.250.000')).toBe(parseDes('1250000'))
  expect(parseDesKetik('1.250,5')).toBe(parseDes('1250,5'))
  expect(parseDesKetik('12,5')).toBe(parseDes('12,5'))
  expect(parseDesKetik('abc')).toBeNull()
})

test('parseDes(number) di luar ±1e15 → null, bulatkan ke 4 desimal', () => {
  expect(parseDes(1e21)).toBeNull()
  expect(parseDes(-1e16)).toBeNull()
  expect(parseDes(Number.NaN)).toBeNull()
  expect(bulatkan(parseDes('0,12345')!, 4)).toBe(parseDes('0,1235'))
  expect(bulatkan(parseDes('12,5')!, 4)).toBe(parseDes('12,5'))
})
