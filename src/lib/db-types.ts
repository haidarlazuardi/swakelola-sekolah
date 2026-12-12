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
  /** Akun demo boleh berganti mode peran (lihat demo_ganti_mode). */
  demo?: boolean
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

// ---------- Tahap 3: pustaka AHSP & RAB (supabase/migrations/20261211000001_ahsp_rab.sql) ----------
export type JenisSumberDaya = 'bahan' | 'upah' | 'alat'
export type KategoriMenu = 'persiapan' | 'bangun_baru' | 'rehabilitasi' | 'perabot'
export const KATEGORI_MENU: readonly KategoriMenu[] = ['persiapan', 'bangun_baru', 'rehabilitasi', 'perabot']
/** PostgREST mengirim numeric sebagai number; ubah ke Des sebelum dihitung. */
export type Numerik = string | number

export interface Pustaka {
  id: string
  kantor_id: string
  nama: string
  /** acuan = AHSP resmi per sumber/daerah (mis. SE 30/2025 Jawa Barat); custom = pekerjaan di luar acuan. */
  jenis: 'acuan' | 'custom'
  dibuat_pada: string
}

export interface SumberDaya {
  id: string
  kantor_id: string
  pustaka_id: string
  kode: string
  nama: string
  jenis: JenisSumberDaya
  satuan: string
  dibuat_oleh: string | null
  dibuat_pada: string
}

export interface HargaDasar {
  sumber_daya_id: string
  daerah: string
  tahun: number
  harga: number
}

export interface Ahsp {
  id: string
  kantor_id: string
  pustaka_id: string
  kode: string
  uraian: string
  satuan: string
  dibuat_oleh: string | null
  dibuat_pada: string
}

export interface AhspKomponen {
  ahsp_id: string
  sumber_daya_id: string
  koefisien: Numerik
}

export interface RabPengaturan {
  proyek_id: string
  daerah: string
  tahun: number
  /** Pustaka acuan proyek; AHSP pustaka Custom selalu boleh dipakai. */
  pustaka_id: string | null
}

export interface RabMenu {
  id: string
  proyek_id: string
  urutan: number
  kategori: KategoriMenu
  nama: string
  jumlah: number
  satuan: string
  dibuat_oleh: string | null
}

export interface RabItem {
  id: string
  proyek_id: string
  menu_id: string
  urutan: number
  ahsp_id: string | null
  uraian: string
  satuan: string
  volume: Numerik
  harga_manual: number | null
  dibuat_oleh: string | null
}

/** Baris view v_rab_komponen */
export interface RabKomponen {
  proyek_id: string
  rab_item_id: string
  sumber_daya_id: string
  kode: string
  nama: string
  jenis: JenisSumberDaya
  satuan: string
  koefisien: Numerik
  harga: number | null
  sumber: 'pustaka' | 'beku'
}

export type TahapFoto = 'nol' | 'progres' | 'lima_puluh' | 'seratus'
export type SumberFoto = 'kamera' | 'galeri'
export interface Foto {
  id: string
  proyek_id: string
  menu_id: string | null
  rab_item_id: string | null
  tahap: TahapFoto
  arah: number | null
  keterangan: string
  diambil_pada: string | null
  lat: Numerik | null
  lng: Numerik | null
  sumber: SumberFoto
  path: string
  path_thumb: string
  ukuran_byte: number
  dibuat_oleh: string
  dibuat_pada: string
}

/** Jejak perubahan (diisi trigger di database, hanya bisa dibaca). */
export interface Riwayat {
  id: number
  kantor_id: string | null
  proyek_id: string | null
  tabel: string
  baris_id: string
  aksi: 'tambah' | 'ubah' | 'hapus'
  oleh: string | null
  jabatan_saat_input: string[]
  data_lama: Record<string, unknown> | null
  data_baru: Record<string, unknown> | null
  pada: string
}
