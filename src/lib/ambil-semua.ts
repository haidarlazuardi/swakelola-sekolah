/** Batas baris per permintaan di Supabase/PostgREST (max_rows). */
export const HALAMAN = 1000

type Hasil<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

/**
 * Mengambil semua baris dengan berhalaman. Server memotong hasil di HALAMAN baris tanpa galat,
 * jadi kueri tanpa halaman bisa diam-diam kehilangan data. Kueri wajib berurutan stabil.
 */
export async function ambilSemua<T>(kueri: (dari: number, sampai: number) => Hasil<T>): Promise<T[]> {
  const semua: T[] = []
  for (let dari = 0; ; dari += HALAMAN) {
    const r = await kueri(dari, dari + HALAMAN - 1)
    if (r.error) throw new Error(r.error.message)
    const rows = r.data ?? []
    semua.push(...rows)
    if (rows.length < HALAMAN) return semua
  }
}
