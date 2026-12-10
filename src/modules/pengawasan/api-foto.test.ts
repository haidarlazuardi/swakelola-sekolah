import { vi } from 'vitest'

const upsert = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { from: () => ({ upsert }), storage: { from: vi.fn() } } }))

import { apiPengirim } from './api-foto'
import { GalatIzin, GalatJaringan } from './antrean-foto'

const baris = {
  id: 'f1', proyek_id: 'p', menu_id: 'm1', rab_item_id: 'i1', tahap: 'nol' as const, arah: 2, keterangan: 'Depan',
  sumber: 'kamera' as const, diambil_pada: null, lat: null, lng: null, path: 'p/f1.webp', path_thumb: 'p/f1-t.webp', ukuran_byte: 10,
}

beforeEach(() => upsert.mockReset())

test('PostgREST 503 saat project bangun dari jeda dianggap gangguan jaringan (dicoba lagi)', async () => {
  upsert.mockResolvedValue({ error: { message: 'Could not query the database for the schema cache. Retrying.', code: 'PGRST002' }, status: 503 })
  await expect(apiPengirim.simpanBaris(baris)).rejects.toBeInstanceOf(GalatJaringan)
})

test('menu atau item sudah dihapus perencana: foto tetap tersimpan tanpa tag menu, keterangan diberi catatan', async () => {
  upsert
    .mockResolvedValueOnce({ error: { message: 'violates foreign key constraint "foto_menu_fk"', code: '23503' }, status: 409 })
    .mockResolvedValueOnce({ error: null, status: 201 })
  await apiPengirim.simpanBaris(baris)
  expect(upsert).toHaveBeenCalledTimes(2)
  expect(upsert.mock.calls[1][0]).toMatchObject({ id: 'f1', menu_id: null, rab_item_id: null, keterangan: 'Depan (menu RAB sudah dihapus)' })
})

test('ditolak RLS tetap GalatIzin', async () => {
  upsert.mockResolvedValue({ error: { message: 'new row violates row-level security policy', code: '42501' }, status: 403 })
  await expect(apiPengirim.simpanBaris(baris)).rejects.toBeInstanceOf(GalatIzin)
})
