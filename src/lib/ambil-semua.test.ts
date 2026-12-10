import { describe, expect, it } from 'vitest'
import { ambilSemua, HALAMAN } from './ambil-semua'

// Meniru PostgREST: setiap permintaan dipotong maksimal 1000 baris (max_rows).
const sumber = Array.from({ length: 2345 }, (_, i) => ({ n: i }))
const kueri = (dari: number, sampai: number) =>
  Promise.resolve({ data: sumber.slice(dari, Math.min(sampai + 1, dari + 1000)), error: null })

describe('ambilSemua', () => {
  it('mengambil semua baris walau melewati batas 1000 baris server', async () => {
    const rows = await ambilSemua(kueri)
    expect(rows).toHaveLength(2345)
    expect(rows.at(-1)).toEqual({ n: 2344 })
  })

  it('ukuran halaman tidak melebihi batas server', () => {
    expect(HALAMAN).toBeLessThanOrEqual(1000)
  })

  it('melempar galat dari server', async () => {
    await expect(ambilSemua(() => Promise.resolve({ data: null, error: { message: 'boom' } }))).rejects.toThrow('boom')
  })
})
