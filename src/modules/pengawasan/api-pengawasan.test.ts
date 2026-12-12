import { vi, type Mock } from 'vitest'
import { bacaAntreanHarian, kirimAntreanHarian, simpanHarian, type HarianKirim } from './api-pengawasan'
import { supabase } from '../../lib/supabase'

vi.mock('../../lib/supabase', () => ({ supabase: { rpc: vi.fn() } }))

const lap = (o: Partial<HarianKirim> = {}): HarianKirim => ({
  id: 'h1', proyek_id: 'p1', tanggal: '2026-08-05', cuaca_pagi: 'cerah', cuaca_siang: null, cuaca_sore: null,
  catatan: '', kendala: '', tenaga: [], alat: [], material: [], kegiatan: [], ...o,
})

beforeEach(() => { localStorage.clear(); vi.clearAllMocks() })

test('sinyal putus: laporan masuk antrean, bukan hilang', async () => {
  ;(supabase.rpc as Mock).mockRejectedValue(new TypeError('Failed to fetch'))
  expect(await simpanHarian(lap())).toBe('antre')
  expect(bacaAntreanHarian().map((x) => x.id)).toEqual(['h1'])
})

test('laporan tanggal sama menggantikan antrean lama, tidak dobel', async () => {
  ;(supabase.rpc as Mock).mockRejectedValue(new TypeError('Failed to fetch'))
  await simpanHarian(lap())
  await simpanHarian(lap({ id: 'h2', catatan: 'revisi' }))
  expect(bacaAntreanHarian().map((x) => x.id)).toEqual(['h2'])
})

test('galat data (bukan jaringan) dilempar ke pengguna', async () => {
  ;(supabase.rpc as Mock).mockResolvedValue({ data: null, error: { message: 'new row violates row-level security' } })
  await expect(simpanHarian(lap())).rejects.toThrow(/row-level/)
  expect(bacaAntreanHarian()).toEqual([])
})

test('kirim antrean saat sinyal kembali mengosongkan antrean', async () => {
  ;(supabase.rpc as Mock).mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await simpanHarian(lap())
  ;(supabase.rpc as Mock).mockResolvedValue({ data: 'h1', error: null })
  expect(await kirimAntreanHarian()).toBe(1)
  expect(bacaAntreanHarian()).toEqual([])
})
