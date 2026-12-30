import { hitungTarget, isiTarget, tertinggalPerMenu } from './target-core'

// Proyek mulai Senin 21 Desember 2026: minggu 1 punya lima hari kerja (Jumat 25 libur Natal), minggu 2 juga lima (Jumat 1 Januari libur)
const I = (id: string, volume: number, bobot: number, menu_id = 'm1') => ({ id, menu_id, uraian: id, satuan: 'm2', volume, bobot })
const J = (rab_item_id: string, minggu: number[]) => ({ proyek_id: 'p', rab_item_id, minggu_mulai: Math.min(...minggu), minggu_selesai: Math.max(...minggu), minggu, porsi: null })
const V = (rab_item_id: string, tanggal: string, volume: number) => ({ rab_item_id, tanggal, volume })
const item = [I('bata', 100, 40), I('cat', 50, 30, 'm2'), I('atap', 20, 20, 'm2'), I('lampu', 10, 10)]
const jadwal = [J('bata', [1, 2]), J('cat', [2]), J('atap', [3])]
const hitung = (tanggal: string, volume: ReturnType<typeof V>[] = []) => hitungTarget({ item, jadwal, volume, mulai: '2026-12-21', tanggal })!

test('libur nasional bukan hari kerja; rencana sampai hari ini dibagi per hari kerja', () => {
  const t = hitung('2026-12-30', [V('bata', '2026-12-22', 30)])
  expect(t).toMatchObject({ minggu: 2, nHari: 5, sisaHari: 3, libur: false })
  // bata: 50 minggu lalu + 50 × 3/5 = 80, realisasi 30
  expect(t.kejar.map((b) => [b.id, b.kurang])).toEqual([['bata', 50], ['cat', 30]])
  expect(t.rencana).toBe(50) // 40 × 80% + 30 × 60%
  expect(t.realisasi).toBe(12)
})

test('target hari ini = sisa target minggu ini dibagi sisa hari kerja; tunggakan minggu lalu disebut terpisah', () => {
  const t = hitung('2026-12-30', [V('bata', '2026-12-22', 30), V('cat', '2026-12-28', 20)])
  const bata = t.hariIni.find((b) => b.id === 'bata')!
  expect(bata.targetHari).toBeCloseTo(50 / 3, 3)
  expect(bata.tunggakan).toBe(20)
  expect(isiTarget(bata)).toBe(16.67)
  expect(t.hariIni.find((b) => b.id === 'cat')).toMatchObject({ targetHari: 10, tunggakan: 0 })
  expect(t.mingguDepan.map((b) => b.id)).toEqual(['atap'])
})

test('volume hari ini tidak mengubah target hari ini, tapi mengurangi yang harus dikejar', () => {
  const t = hitung('2026-12-30', [V('cat', '2026-12-30', 30)])
  expect(t.hariIni.find((b) => b.id === 'cat')?.targetHari).toBeCloseTo(50 / 3, 3)
  expect(t.kejar.map((b) => b.id)).toEqual(['bata'])
})

test('hari libur tidak punya target; jadwal kosong atau proyek belum mulai = tanpa target', () => {
  expect(hitung('2027-01-01').hariIni).toEqual([])
  expect(hitungTarget({ item, jadwal: [], volume: [], mulai: '2026-12-21', tanggal: '2026-12-30' })).toBeNull()
  expect(hitungTarget({ item, jadwal, volume: [], mulai: '2026-12-21', tanggal: '2026-12-20' })).toBeNull()
})

test('item yang tuntas tidak ditagih; ringkasan per bangunan', () => {
  const t = hitung('2026-12-30', [V('bata', '2026-12-28', 100)])
  expect(t.hariIni.map((b) => b.id)).toEqual(['cat'])
  expect(t.mingguIni.map((b) => b.id)).toEqual(['cat'])
  expect(tertinggalPerMenu(t)).toEqual([{ menuId: 'm2', rencana: 30, realisasi: 0, kurang: 18, jumlah: 1 }])
})
