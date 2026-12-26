import { gabungJadwal, geserBatang, kelompokTahap, ubahRentang } from './batang-core'
import type { ItemUsulan } from './usulan-jadwal-core'

const J = (id: string, minggu: number[], porsi: number[] | null = null) => ({ rab_item_id: id, minggu, porsi })

test('geser: semua item ikut, porsi tetap, berhenti di tepi durasi', () => {
  const js = [J('a', [2, 3], [30, 70]), J('b', [4])]
  expect(geserBatang(js, 2, 10)).toEqual([J('a', [4, 5], [30, 70]), J('b', [6])])
  expect(geserBatang(js, -9, 10)).toEqual([J('a', [1, 2], [30, 70]), J('b', [3])])
  expect(geserBatang(js, 9, 10)).toEqual([J('a', [8, 9], [30, 70]), J('b', [10])])
  expect(geserBatang(js, 0, 10)).toBe(js)
})

test('panjangkan dan pendekkan: urutan item di dalam batang tetap, porsi utuh', () => {
  expect(ubahRentang([J('a', [1]), J('b', [2])], { awal: 1, akhir: 4 }, 10)).toEqual([J('a', [1, 2]), J('b', [3, 4])])
  expect(ubahRentang([J('a', [1, 2]), J('b', [3, 4])], { awal: 3, akhir: 4 }, 10)).toEqual([J('a', [3]), J('b', [4])])
  expect(ubahRentang([J('a', [1, 2], [20, 80])], { awal: 1, akhir: 1 }, 10)).toEqual([J('a', [1])])
  expect(ubahRentang([J('a', [9])], { awal: 9, akhir: 99 }, 10)).toEqual([J('a', [9, 10])])
  for (const akhir of [1, 2, 3, 5, 7, 8]) {
    for (const j of ubahRentang([J('a', [1, 2, 3], [10, 60, 30]), J('b', [3, 4])], { awal: 1, akhir }, 8)) {
      expect(Math.max(...j.minggu)).toBeLessThanOrEqual(akhir)
      if (j.porsi) expect(j.porsi.reduce((s, x) => s + x, 0)).toBe(100)
    }
  }
})

test('kelompok per bangunan dan tahap, urut kerja lapangan, perabot terakhir', () => {
  const i = (id: string, uraian: string, urutan: number, menuId = 'm1'): ItemUsulan => ({ id, uraian, urutan, menuId, menuUrutan: menuId === 'm1' ? 1 : 2, kelompok: '', kategori: 'bangun_baru', nilai: 1, orangHari: null })
  const k = kelompokTahap([i('z', 'Meja guru', 1), i('a', 'Pengecatan', 2), i('b', 'Beton sloof', 3), i('c', 'Bekisting sloof', 4), i('d', 'Galian tanah', 5, 'm2')])
  expect(k.map((x) => [x.menuId, x.nama, x.itemIds])).toEqual([
    ['m1', 'Sloof', ['b', 'c']], ['m1', 'Pengecatan', ['a']], ['m1', 'Perabot', ['z']], ['m2', 'Galian tanah', ['d']],
  ])
})

test('gabung: hanya item yang diubah yang diganti, item baru ditambahkan', () => {
  expect(gabungJadwal([J('a', [1]), J('b', [2])], [J('b', [5]), J('c', [6])])).toEqual([J('a', [1]), J('b', [5]), J('c', [6])])
})
