import { describe, expect, test } from 'vitest'
import type { RabItem, RabMenu } from '../../lib/db-types'
import type { HasilRab } from './ahsp-core'
import { hurufMenu, judulMenu, rekapRab } from './rab-tabel-core'

const menu: RabMenu = { id: 'm1', proyek_id: 'p', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas 1', jumlah: 1, satuan: 'Ruang', dibuat_oleh: null }
const item = (id: string, uraian: string, urutan: number): RabItem => ({
  id, proyek_id: 'p', menu_id: 'm1', urutan, ahsp_id: 'a', uraian, satuan: 'm2', volume: 1, harga_manual: null, dibuat_oleh: null,
})
const isi = [item('i1', 'Pemasangan rangka atap baja ringan', 1), item('i2', 'Pemasangan atap genteng', 2), item('i3', 'Pemasangan plafon gypsum', 3)]
const hasil: HasilRab = {
  baris: isi.map((i) => ({ id: i.id, hargaSatuan: 100n, jumlah: 100n, kurang: [] })),
  perMenu: { m1: 300n }, total: 300n, lengkap: true, bobot: { i1: 33_333_333n, i2: 33_333_333n, i3: 33_333_334n },
}

describe('hurufMenu', () => {
  test('A sampai Z lalu AA', () => {
    expect(hurufMenu(0)).toBe('A')
    expect(hurufMenu(25)).toBe('Z')
    expect(hurufMenu(26)).toBe('AA')
  })
})

describe('judulMenu', () => {
  test('kategori · nama (jumlah satuan)', () => {
    expect(judulMenu(menu)).toBe('Rehabilitasi · Ruang Kelas 1 (1 ruang)')
  })
})

describe('rekapRab', () => {
  test('PPN mati: total = jumlah, dibulatkan ke bawah ribuan', () => {
    const r = rekapRab([menu], { ...hasil, perMenu: { m1: 291_746_584n }, total: 291_746_584n }, { aktif: false, persen: 11 })
    expect(r).toMatchObject({ ppn: 0n, total: 291_746_584n, dibulatkan: 291_746_000n })
    expect(r.baris[0]).toMatchObject({ nomor: 'A', jumlah: 291_746_584n })
    expect(r.terbilang).toMatch(/^Dua Ratus Sembilan Puluh Satu Juta Tujuh Ratus Empat Puluh Enam Ribu Rupiah$/)
  })

  test('PPN aktif 11%', () => {
    const r = rekapRab([menu], { ...hasil, perMenu: { m1: 1_000_000n }, total: 1_000_000n }, { aktif: true, persen: 11 })
    expect(r).toMatchObject({ ppn: 110_000n, total: 1_110_000n })
  })
})

test('nomorItem: sama dengan nomor di RAB dan unik antar bangunan', async () => {
  const { nomorItem } = await import('./rab-tabel-core')
  const i = (id: string, menu_id: string, urutan: number, kelompok: string) => ({ id, menu_id, urutan, uraian: id, kelompok })
  const n = nomorItem([{ id: 'm2', urutan: 2 }, { id: 'm1', urutan: 1 }], [
    i('a', 'm1', 1, 'Lantai'), i('b', 'm1', 2, 'Lantai'), i('c', 'm1', 3, 'Beton › Sloof › S1'), i('d', 'm1', 4, 'Beton › Kolom'), i('e', 'm2', 1, 'Lantai'),
  ])
  expect(Object.fromEntries(n)).toEqual({ a: 'A.I.1', b: 'A.I.2', c: 'A.II.a.1.1', d: 'A.II.b.1', e: 'B.I.1' })
})
