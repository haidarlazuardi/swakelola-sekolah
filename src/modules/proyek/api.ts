import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { PERAN_PEJABAT, type PejabatProyek, type Proyek } from '../../lib/db-types'
import { proyekInputKosong, type ProyekInput } from './proyek-core'

const kosongJadiNull = (s: string) => (s.trim() === '' ? null : s.trim())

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

/** Insert/update proyek lalu simpan pejabat per peran (nama kosong = baris dihapus). Mengembalikan id proyek. */
export async function simpanProyek(i: ProyekInput, kantorId: string, id?: string): Promise<string> {
  const baris = {
    nama_sekolah: i.nama_sekolah.trim(),
    npsn: i.npsn,
    jenjang: i.jenjang,
    alamat: kosongJadiNull(i.alamat),
    desa: kosongJadiNull(i.desa),
    kecamatan: kosongJadiNull(i.kecamatan),
    kabupaten: kosongJadiNull(i.kabupaten),
    provinsi: kosongJadiNull(i.provinsi),
    tahun_anggaran: i.tahun_anggaran,
    nilai_bantuan: i.nilai_bantuan,
    nomor_sk: kosongJadiNull(i.nomor_sk),
    nomor_pks: kosongJadiNull(i.nomor_pks),
    tanggal_pks: kosongJadiNull(i.tanggal_pks),
    tanggal_mulai: kosongJadiNull(i.tanggal_mulai),
    durasi_hari: i.durasi_hari,
  }
  let proyekId = id
  if (proyekId) {
    const { error } = await supabase.from('proyek').update(baris).eq('id', proyekId)
    if (error) throw new Error(error.message)
  } else {
    const { data, error } = await supabase.from('proyek').insert({ ...baris, kantor_id: kantorId }).select('id').single()
    if (error) throw new Error(error.message)
    proyekId = (data as { id: string }).id
  }
  const isi = PERAN_PEJABAT.filter((p) => i.pejabat[p].nama.trim())
  const kosong = PERAN_PEJABAT.filter((p) => !i.pejabat[p].nama.trim())
  if (isi.length) {
    const { error } = await supabase.from('pejabat_proyek').upsert(
      isi.map((peran) => ({ proyek_id: proyekId, peran, nama: i.pejabat[peran].nama.trim(), nip: kosongJadiNull(i.pejabat[peran].nip) })),
      { onConflict: 'proyek_id,peran' },
    )
    if (error) throw new Error(error.message)
  }
  if (kosong.length) {
    const { error } = await supabase.from('pejabat_proyek').delete().eq('proyek_id', proyekId).in('peran', kosong)
    if (error) throw new Error(error.message)
  }
  return proyekId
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
