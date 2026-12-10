import { hargaSatuanAhsp, hitungRab, kebutuhanSumberDaya, type BarisRab, type Komponen } from './ahsp-core'
import { dariRupiah, formatDes, parseDes } from './desimal'
import type { JenisSumberDaya } from '../../lib/db-types'

const BATA: [string, JenisSumberDaya, string, number][] = [
  ['M.BATA', 'bahan', '70', 750], ['M.SEMEN', 'bahan', '11,5', 1300], ['M.PASIR', 'bahan', '0,043', 270000],
  ['L.PEKERJA', 'upah', '0,3', 105000], ['L.TUKANG', 'upah', '0,1', 120000],
  ['L.KEPALA', 'upah', '0,01', 130000], ['L.MANDOR', 'upah', '0,015', 135000],
]

const komponen = (rows: typeof BATA, tanpaHarga?: string): Komponen[] =>
  rows.map(([kode, jenis, koef, harga]) => ({
    sumber_daya_id: kode, kode, nama: kode, jenis, satuan: jenis === 'upah' ? 'OH' : 'unit',
    koefisien: parseDes(koef)!, harga: kode === tanpaHarga ? null : BigInt(harga),
  }))

const barisBata = (vol: string, o: { tanpaHarga?: string; id?: string } = {}): BarisRab => ({
  id: o.id ?? 'bata', menu_id: 'm1', uraian: 'Pasangan bata', satuan: 'm2', volume: parseDes(vol)!,
  harga_manual: null, komponen: komponen(BATA, o.tanpaHarga),
})
const lumpsum = (uraian: string, vol: string, harga: bigint, menu = 'm1'): BarisRab => ({
  id: uraian, menu_id: menu, uraian, satuan: 'ls', volume: parseDes(vol)!, harga_manual: harga, komponen: [],
})

test('harga satuan AHSP pasangan bata', () => {
  expect(hargaSatuanAhsp(komponen(BATA))).toEqual({ harga: 125885n, kurang: [] })
})

test('harga satuan AHSP dengan harga kurang', () => {
  expect(hargaSatuanAhsp(komponen(BATA, 'M.SEMEN'))).toEqual({ harga: null, kurang: ['M.SEMEN'] })
})

test('jumlah baris = round(volume × harga satuan), setengah ke atas', () => {
  const h = hitungRab([barisBata('12,5')])
  expect(h.baris[0]).toEqual({ id: 'bata', hargaSatuan: 125885n, jumlah: 1573563n, kurang: [] })
  expect(h.total).toBe(1573563n)
  expect(h.lengkap).toBe(true)
})

test('lumpsum memakai harga manual', () => {
  expect(hitungRab([lumpsum('Papan informasi', '1', 1200000n)]).total).toBe(1200000n)
})

test('baris tanpa harga tidak dijumlahkan dan RAB tidak lengkap', () => {
  const h = hitungRab([barisBata('10', { tanpaHarga: 'M.SEMEN' }), lumpsum('X', '1', 500000n)])
  expect(h).toMatchObject({ total: 500000n, lengkap: false })
  expect(h.baris[0]).toMatchObject({ jumlah: null, hargaSatuan: null, kurang: ['M.SEMEN'] })
})

test('subtotal per menu dan bobot persen', () => {
  const h = hitungRab([lumpsum('A', '1', 1n, 'm1'), lumpsum('B', '1', 3n, 'm2')])
  expect(h.perMenu).toEqual({ m1: 1n, m2: 3n })
  expect(formatDes(h.bobot['B'], 2)).toBe('75')
  expect(formatDes(hitungRab([lumpsum('Nol', '0', 5n)]).bobot['Nol'])).toBe('0')
})

test('kebutuhan: kuantitas per sumber daya, HOK untuk upah, lumpsum diabaikan', () => {
  const kb = kebutuhanSumberDaya([barisBata('12,5'), lumpsum('Papan', '1', 1000n)])
  expect(formatDes(kb.find((x) => x.kode === 'M.SEMEN')!.kuantitas)).toBe('143,75')
  expect(formatDes(kb.find((x) => x.kode === 'L.PEKERJA')!.kuantitas)).toBe('3,75')
  expect(kb.find((x) => x.kode === 'M.PASIR')!.biaya).toBe(145125n) // 0,5375 m3 × 270.000
  expect(kb.map((x) => x.jenis)).toEqual(['bahan', 'bahan', 'bahan', 'upah', 'upah', 'upah', 'upah'])
  expect(kb.map((x) => x.kode).slice(0, 3)).toEqual(['M.BATA', 'M.PASIR', 'M.SEMEN'])
})

test('kebutuhan menggabungkan sumber daya yang sama dari beberapa baris', () => {
  const kb = kebutuhanSumberDaya([barisBata('10', { id: 'a' }), barisBata('2,5', { id: 'b' })])
  expect(formatDes(kb.find((x) => x.kode === 'M.SEMEN')!.kuantitas)).toBe('143,75')
  expect(kb).toHaveLength(7)
})

test('kebutuhan tanpa harga: biaya null, kuantitas tetap', () => {
  const kb = kebutuhanSumberDaya([barisBata('12,5', { tanpaHarga: 'M.SEMEN' })])
  expect(kb.find((x) => x.kode === 'M.SEMEN')).toMatchObject({ harga: null, biaya: null })
  expect(kb.find((x) => x.kode === 'M.SEMEN')!.kuantitas).toBe(dariRupiah(0) + parseDes('143,75')!)
})

test('baris AHSP tanpa komponen ditandai dan membuat RAB tidak lengkap', () => {
  const kosong: BarisRab = { id: 'k', menu_id: 'm1', uraian: 'Kosong', satuan: 'm2', volume: parseDes('3')!, harga_manual: null, komponen: [] }
  const h = hitungRab([kosong, lumpsum('Papan', '1', 1000n)])
  expect(h.baris[0]).toMatchObject({ hargaSatuan: null, jumlah: null, kurang: ['(AHSP tanpa komponen)'] })
  expect(h.lengkap).toBe(false)
  expect(h.total).toBe(1000n)
})
