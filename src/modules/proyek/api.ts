import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { PERAN_PEJABAT, type PejabatProyek, type Proyek } from '../../lib/db-types'
import { proyekInputKosong, type ProyekInput } from './proyek-core'

export async function daftarProyek(): Promise<Proyek[]> {
  const { data, error } = await supabase.from('proyek').select('*').order('nama_sekolah')
  if (error) throw new Error(error.message)
  return data as Proyek[]
}

export async function ambilProyek(id: string): Promise<{ proyek: Proyek; pejabat: PejabatProyek[] }> {
  const [p, j] = await Promise.all([
    supabase.from('proyek').select('*').eq('id', id).single(),
    supabase.from('pejabat_proyek').select('*').eq('proyek_id', id),
  ])
  if (p.error) throw new Error(p.error.code === 'PGRST116' ? 'Proyek tidak ditemukan atau Anda tidak punya akses.' : p.error.message)
  if (j.error) throw new Error(j.error.message)
  return { proyek: p.data as Proyek, pejabat: j.data as PejabatProyek[] }
}

/** Simpan proyek + pejabat dalam satu transaksi database (fungsi simpan_proyek). Mengembalikan id proyek. */
export async function simpanProyek(i: ProyekInput, id?: string): Promise<string> {
  const { pejabat, ...data } = i
  const { data: hasil, error } = await supabase.rpc('simpan_proyek', {
    p_id: id ?? null,
    p_data: { ...data, nama_sekolah: data.nama_sekolah.trim(), durasi_hari: data.durasi_hari ?? '' },
    p_pejabat: PERAN_PEJABAT.map((peran) => ({ peran, nama: pejabat[peran].nama.trim(), nip: pejabat[peran].nip.trim() })),
  })
  if (error) throw new Error(error.message)
  return hasil as string
}

export function keProyekInput(p: Proyek, pejabat: PejabatProyek[]): ProyekInput {
  const i = proyekInputKosong()
  for (const j of pejabat) i.pejabat[j.peran] = { nama: j.nama, nip: j.nip ?? '' }
  return {
    ...i,
    nama_sekolah: p.nama_sekolah, npsn: p.npsn, jenjang: p.jenjang,
    alamat: p.alamat ?? '', desa: p.desa ?? '', kecamatan: p.kecamatan ?? '', kabupaten: p.kabupaten ?? '', provinsi: p.provinsi ?? '',
    tahun_anggaran: p.tahun_anggaran, nilai_bantuan: Number(p.nilai_bantuan),
    nomor_sk: p.nomor_sk ?? '', nomor_pks: p.nomor_pks ?? '', tanggal_pks: p.tanggal_pks ?? '', tanggal_mulai: p.tanggal_mulai ?? '',
    durasi_hari: p.durasi_hari,
  }
}

export const useDaftarProyek = () => useQuery({ queryKey: ['proyek'], queryFn: daftarProyek })
export const useProyek = (id: string | undefined) =>
  useQuery({ queryKey: ['proyek', id], queryFn: () => ambilProyek(id!), enabled: !!id })
