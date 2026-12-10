// Tipe baris tabel — sama persis dengan supabase/migrations/20261210000001_fondasi.sql

export type Jenjang = 'SD' | 'SLB' | 'TK-PAUD'
export type Jabatan = 'perencana' | 'pengawas' | 'admin'
export type PeranPejabat = 'kepala_sekolah' | 'bendahara' | 'ketua_p2sp' | 'pelaksana' | 'sekretaris'
export type StatusRab = 'draf' | 'disahkan'

export const JENJANG: readonly Jenjang[] = ['SD', 'SLB', 'TK-PAUD']
export const JABATAN: readonly Jabatan[] = ['perencana', 'pengawas', 'admin']
export const PERAN_PEJABAT: readonly PeranPejabat[] = ['kepala_sekolah', 'bendahara', 'ketua_p2sp', 'pelaksana', 'sekretaris']

export interface Kantor {
  id: string
  nama: string
  dibuat_pada: string
}

export interface Pengguna {
  id: string
  kantor_id: string
  nama: string
  email: string
  team_leader: boolean
  aktif: boolean
  dibuat_pada: string
}

export interface Proyek {
  id: string
  kantor_id: string
  nama_sekolah: string
  npsn: string
  jenjang: Jenjang
  alamat: string | null
  desa: string | null
  kecamatan: string | null
  kabupaten: string | null
  provinsi: string | null
  tahun_anggaran: number
  nilai_bantuan: number
  nomor_sk: string | null
  nomor_pks: string | null
  tanggal_pks: string | null
  tanggal_mulai: string | null
  durasi_hari: number | null
  status_rab: StatusRab
  dibuat_oleh: string | null
  dibuat_pada: string
  diubah_pada: string
}

export interface PejabatProyek {
  id: string
  proyek_id: string
  peran: PeranPejabat
  nama: string
  nip: string | null
}

export interface Penugasan {
  proyek_id: string
  pengguna_id: string
  jabatan: Jabatan
  dibuat_oleh: string | null
  dibuat_pada: string
}
