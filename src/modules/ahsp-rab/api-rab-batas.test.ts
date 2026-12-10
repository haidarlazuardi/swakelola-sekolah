import { vi } from 'vitest'

// Pembangun kueri tiruan yang memotong hasil di 1000 baris, seperti PostgREST (max_rows).
const tabel = vi.hoisted(() => ({} as Record<string, unknown[]>))
vi.mock('../../lib/supabase', () => {
  const buat = (nama: string) => {
    let dari = 0
    let sampai = Infinity
    const b = {
      select: () => b, eq: () => b, order: () => b,
      range: (a: number, z: number) => { dari = a; sampai = z; return b },
      single: () => Promise.resolve({ data: tabel[nama][0], error: null }),
      maybeSingle: () => Promise.resolve({ data: tabel[nama][0] ?? null, error: null }),
      then: (ok: (r: unknown) => unknown) =>
        Promise.resolve({ data: tabel[nama].slice(dari, Math.min(sampai + 1, dari + 1000)), error: null }).then(ok),
    }
    return b
  }
  return { supabase: { from: buat } }
})

import { ambilRab } from './api-rab'
import { daftarAhsp, daftarHargaDasar, daftarSumberDaya } from './api-pustaka'

const banyak = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `x${i}` }))

test('ambilRab mengembalikan semua komponen walau lebih dari 1000 baris', async () => {
  Object.assign(tabel, {
    proyek: [{ id: 'p1' }], rab_pengaturan: [], rab_menu: banyak(3), rab_item: banyak(1200), v_rab_komponen: banyak(5400),
  })
  const d = await ambilRab('p1')
  expect(d.komponen).toHaveLength(5400)
  expect(d.item).toHaveLength(1200)
})

test('pustaka besar terbaca utuh', async () => {
  Object.assign(tabel, { sumber_daya: banyak(1500), ahsp: banyak(1300), harga_dasar: banyak(1100) })
  expect(await daftarSumberDaya()).toHaveLength(1500)
  expect(await daftarAhsp()).toHaveLength(1300)
  expect(await daftarHargaDasar('Bogor', 2026)).toHaveLength(1100)
})
