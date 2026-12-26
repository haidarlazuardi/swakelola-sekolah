import { expect, test } from 'vitest'
import type { KategoriMenu, RabItem } from '../../lib/db-types'
import { bacaPersenFisik, biayaFisik, isiPersenFisik, nilaiPersen, teksPersenFisik } from './persen-fisik-core'

const menu = ([['a', 'rehabilitasi'], ['b', 'bangun_baru'], ['c', 'sanitasi'], ['m', 'management'], ['p', 'perabot']] as [string, KategoriMenu][]).map(([id, kategori]) => ({ id, kategori }))
const item = (id: string, menu_id: string, harga_manual: number, persen_fisik: string | null = null) =>
  ({ id, proyek_id: 'p1', menu_id, urutan: 1, ahsp_id: null, uraian: id, satuan: 'Ls', volume: '1', harga_manual, persen_fisik, dibuat_oleh: null }) as RabItem
// Angka RPD contoh PAUD: fisik 508.276.480 dengan 2,07%, 2,43%, dan 2,59%
const ISI = [item('kelas', 'a', 286600366), item('toilet', 'b', 175469554), item('sanitasi', 'c', 46206560), item('mebel', 'p', 42990000),
  item('rencana', 'm', 0, '2.07'), item('awas', 'm', 0, '2.430'), item('kelola', 'm', 0, '2.59')]

test('hasilnya sama dengan Excel PAUD; mebeler tidak ikut jadi dasar', () => {
  expect(biayaFisik(menu, ISI, [])).toBe(508276480n)
  expect(isiPersenFisik(menu, ISI, []).slice(4).map((i) => i.harga_manual)).toEqual([10521323, 12351118, 13164361])
})
test('persen yang nyasar ke bangunan fisik tidak menghitung dirinya sendiri', () => {
  expect(biayaFisik(menu, [item('x', 'a', 1000), item('y', 'a', 500, '10')], [])).toBe(1000n)
})
test('volume persen selalu 1; tanpa baris persen isinya tidak disentuh', () => {
  expect(isiPersenFisik(menu, [item('x', 'a', 1000), { ...item('y', 'm', 0, '10'), volume: '3' }], [])[1]).toMatchObject({ volume: '1', harga_manual: 100 })
  const biasa = ISI.slice(0, 4)
  expect(isiPersenFisik(menu, biasa, [])).toBe(biasa)
})
test('pembulatan, ketikan, dan tampilan persen', () => {
  expect(nilaiPersen('0.5', 100n)).toBe(1n)
  expect(['2,07', '2.07%', '2,4305', '100', '0', '100,1', '', 'abc', '-1', '0,0001'].map(bacaPersenFisik)).toEqual(['2.07', '2.07', '2.431', '100', null, null, null, null, null, null])
  expect([teksPersenFisik('2.070'), teksPersenFisik(3.1), teksPersenFisik('2.075')]).toEqual(['2,07', '3,10', '2,075'])
})
