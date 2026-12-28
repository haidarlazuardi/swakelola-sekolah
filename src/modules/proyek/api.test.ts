import { vi } from 'vitest'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))

import { keProyekInput, simpanProyek } from './api'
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
  expect(arg.p_data).toMatchObject({ nama_sekolah: 'SDN 1', npsn: '20311677' })
  // nilai kontrak tidak dikirim dari form: mengikuti total RAB
  expect(arg.p_data).not.toHaveProperty('nilai_bantuan')
  expect(arg.p_data).not.toHaveProperty('kantor_id')
  expect(arg.p_pejabat).toContainEqual({ peran: 'kepala_sekolah', nama: 'Wawan', nip: '' })
  expect(arg.p_pejabat.map((x: { peran: string }) => x.peran))
    .toEqual(['kepala_sekolah', 'bendahara', 'ketua_p2sp', 'pelaksana', 'sekretaris', 'perencana', 'pengawas'])
})

test('baris PPK lama di database tidak ikut ke isian, jadi terhapus saat pejabat disimpan', () => {
  const proyek = { nama_sekolah: 'SDN', npsn: '20311677', jenjang: 'SD', tahun_anggaran: 2026, nilai_bantuan: 1, durasi_hari: null } as unknown as Parameters<typeof keProyekInput>[0]
  const pejabat = [
    { id: '1', proyek_id: 'p1', peran: 'pengawas', nama: 'Budi', nip: '1980' },
    { id: '2', proyek_id: 'p1', peran: 'ppk', nama: 'Pak PPK', nip: null },
  ] as unknown as Parameters<typeof keProyekInput>[1]
  const i = keProyekInput(proyek, pejabat)
  expect(i.pejabat.pengawas).toEqual({ nama: 'Budi', nip: '1980' })
  expect(Object.keys(i.pejabat)).not.toContain('ppk')
})

test('galat dari database diteruskan sebagai pesan', async () => {
  rpc.mockResolvedValue({ data: null, error: { message: 'Proyek tidak ditemukan atau Anda tidak berhak mengubahnya' } })
  await expect(simpanProyek(proyekInputKosong(), 'p1')).rejects.toThrow('tidak berhak')
})
