import { jumlahMinggu, kurvaRealisasi, kurvaRencana, mingguKe, progresItem, rekapTenaga, rentangMinggu } from './progres-core'

test('minggu ke-n dihitung dari tanggal mulai, 7 hari per minggu', () => {
  expect(mingguKe('2026-08-03', '2026-08-03')).toBe(1)
  expect(mingguKe('2026-08-03', '2026-08-09')).toBe(1)
  expect(mingguKe('2026-08-03', '2026-08-10')).toBe(2)
  expect(mingguKe('2026-08-03', '2026-08-02')).toBe(0)
})

test('jumlah minggu = durasi dibagi 7 dibulatkan ke atas', () => {
  expect(jumlahMinggu(120)).toBe(18)
  expect(jumlahMinggu(14)).toBe(2)
})

test('rentang tanggal minggu ke-n', () => {
  expect(rentangMinggu('2026-08-03', 2)).toEqual({ mulai: '2026-08-10', selesai: '2026-08-16' })
})

test('kurva rencana: bobot item dibagi rata selama minggu jadwalnya, kumulatif', () => {
  const k = kurvaRencana([{ id: 'a', bobot: 60 }, { id: 'b', bobot: 40 }],
    [{ rab_item_id: 'a', minggu_mulai: 1, minggu_selesai: 2 }, { rab_item_id: 'b', minggu_mulai: 2, minggu_selesai: 3 }], 4)
  expect(k).toEqual([30, 80, 100, 100])
})

test('item tanpa jadwal tidak masuk kurva rencana', () => {
  expect(kurvaRencana([{ id: 'a', bobot: 60 }, { id: 'b', bobot: 40 }], [{ rab_item_id: 'a', minggu_mulai: 1, minggu_selesai: 1 }], 2)).toEqual([60, 60])
})

test('progres item dibatasi 100%', () => {
  expect(progresItem(100, 25)).toBe(25)
  expect(progresItem(100, 130)).toBe(100)
  expect(progresItem(0, 5)).toBe(0)
})

test('kurva realisasi kumulatif dari volume kegiatan harian per minggu', () => {
  const k = kurvaRealisasi(
    [{ id: 'a', bobot: 50, volume: 10 }, { id: 'b', bobot: 50, volume: 4 }],
    [{ rab_item_id: 'a', volume: 5, minggu: 1 }, { rab_item_id: 'a', volume: 5, minggu: 2 }, { rab_item_id: 'b', volume: 1, minggu: 2 }],
    3,
  )
  expect(k).toEqual([25, 62.5, 62.5])
})

test('rekap tenaga menjumlahkan orang-hari per jenis', () => {
  expect(rekapTenaga([[{ jenis: 'pekerja', jumlah: 5 }, { jenis: 'tukang', jumlah: 2 }], [{ jenis: 'pekerja', jumlah: 4 }]]))
    .toEqual({ pekerja: 9, tukang: 2, kepala_tukang: 0, mandor: 0 })
})
