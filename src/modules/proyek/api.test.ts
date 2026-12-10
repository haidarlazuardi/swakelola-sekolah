import { vi } from 'vitest'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))

import { simpanProyek } from './api'
import { proyekInputKosong } from './proyek-core'

test('simpanProyek memakai satu panggilan atomik simpan_proyek', async () => {
  rpc.mockResolvedValue({ data: 'p-baru', error: null })
  const i = proyekInputKosong()
  i.nama_sekolah = 'SDN 1'
  i.npsn = '20311677'
  i.jenjang = 'SD'
  i.nilai_bantuan = 392426700
  i.pejabat.kepala_sekolah = { nama: 'Wawan', nip: '' }
  expect(await simpanProyek(i)).toBe('p-baru')
  expect(rpc).toHaveBeenCalledTimes(1)
  const [nama, arg] = rpc.mock.calls[0]
  expect(nama).toBe('simpan_proyek')
  expect(arg.p_id).toBeNull()
  expect(arg.p_data).toMatchObject({ nama_sekolah: 'SDN 1', npsn: '20311677', nilai_bantuan: 392426700 })
  expect(arg.p_data).not.toHaveProperty('kantor_id')
  expect(arg.p_pejabat).toContainEqual({ peran: 'kepala_sekolah', nama: 'Wawan', nip: '' })
})

test('galat dari database diteruskan sebagai pesan', async () => {
  rpc.mockResolvedValue({ data: null, error: { message: 'Proyek tidak ditemukan atau Anda tidak berhak mengubahnya' } })
  await expect(simpanProyek(proyekInputKosong(), 'p1')).rejects.toThrow('tidak berhak')
})
