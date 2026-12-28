// Tipe baris tabel — sama persis dengan supabase/migrations/20261210000001_fondasi.sql

export type Jenjang = 'TK-PAUD' | 'SD' | 'SMP' | 'SMA' | 'SLB'
export type Jabatan = 'perencana' | 'pengawas' | 'admin'
export type PeranPejabat = 'kepala_sekolah' | 'bendahara' | 'ketua_p2sp' | 'pelaksana' | 'sekretaris' | 'perencana' | 'pengawas'
export type StatusRab = 'draf' | 'disahkan'

export const JENJANG: readonly Jenjang[] = ['TK-PAUD', 'SD', 'SMP', 'SMA', 'SLB']
export const JABATAN: readonly Jabatan[] = ['perencana', 'pengawas', 'admin']
// Baris PPK pemberi bantuan diganti Perencana dan Pengawas (Des 2026). Baris 'ppk' lama di database diabaikan aplikasi.
export const PERAN_PEJABAT: readonly PeranPejabat[] = ['kepala_sekolah', 'bendahara', 'ketua_p2sp', 'pelaksana', 'sekretaris', 'perencana', 'pengawas']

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
  /** Peran utama yang diberikan Team Leader; hak per proyek tetap dari penugasan. */
  jabatan_utama?: Jabatan | null
  /** Akun demo boleh berganti mode peran (lihat demo_ganti_mode). */
  demo?: boolean
  dibuat_pada: string
}

export interface Proyek {
  id: string
  /** Terisi = diarsipkan: disembunyikan dari daftar proyek, isinya tetap. */
  diarsipkan_pada?: string | null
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
  /** Terisi = RAB menunggu dicek (hanya-baca). */
  rab_diajukan_pada?: string | null
  rab_diajukan_oleh?: string | null
  /** Catatan pengawas saat mengembalikan RAB. */
  rab_catatan?: string | null
  /** Kurva S rencana: draf (perencana menyusun) / disahkan (perubahan lewat revisi jadwal). */
  status_jadwal?: 'draf' | 'disahkan'
  /** Kop surat sekolah (migrasi 20261220000001_kop_ttd.sql); berkas di bucket 'berkas'. */
  logo_path?: string | null
  kop_instansi?: string | null
  telepon?: string | null
  email?: string | null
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
/** Kategori bangunan. `perabot` tampil sebagai Mebeler; `persiapan` hanya ada di RAB lama (digantikan Management). */
export type KategoriMenu = 'persiapan' | 'bangun_baru' | 'rehabilitasi' | 'perabot' | 'management' | 'sanitasi'
/** Kategori yang bisa dipilih untuk bangunan baru, urut seperti di popup. */
export const KATEGORI_MENU: readonly KategoriMenu[] = ['rehabilitasi', 'bangun_baru', 'sanitasi', 'management', 'perabot']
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
  /** Kelompok tampilan "Material dan Upah" (mis. Agregat & perekat); kosong = bawaan per jenis. */
  kategori?: string | null
  /** Tingkat komponen dalam negeri 0 sampai 100; kosong = belum diisi. */
  tkdn_persen?: Numerik | null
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
  /** Overhead + profit (%) 0–10; harga satuan F = D × (1 + O&P). */
  overhead_persen?: Numerik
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
  /** PPN di rekap RAB (default mati). */
  ppn_aktif: boolean
  ppn_persen: number | string
  /** Kolom TKDN ditampilkan di proyek ini; tidak ada bila database belum punya kolomnya. */
  tkdn_aktif?: boolean
}

export interface RabMenu {
  id: string
  proyek_id: string
  urutan: number
  kategori: KategoriMenu
  nama: string
  jumlah: number
  satuan: string
  /** Urutan judul termasuk yang belum berisi item ("Judul › Sub judul"); kosong = ikut urutan item. */
  judul_draf?: string[]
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
  /** TKDN (%) yang diketik untuk item berharga langsung (Ls); kosong = belum diisi. */
  tkdn_persen?: Numerik | null
  /** Terisi = biaya manajemen: harganya persen ini × biaya fisik, dihitung ulang selama RAB draf (persen-fisik-core.ts). */
  persen_fisik?: Numerik | null
  /** Sub-judul (kelompok pekerjaan); kosong = ditebak dari uraian. */
  kelompok?: string
  /** Catatan cara menghitung volume; tidak ada bila database belum punya kolomnya. */
  keterangan_volume?: string
  /** O&P (%) yang berlaku: dari AHSP selama draf, nilai beku setelah RAB disahkan (diisi ambilRab). */
  overhead_persen?: Numerik | null
  dibuat_oleh: string | null
  /** Terisi = pekerjaan baru dari CCO yang disetujui, bukan bagian RAB awal. */
  cco_item_id?: string | null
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
  tkdn_persen?: Numerik | null
}

export type TahapFoto = 'nol' | 'dua_lima' | 'progres' | 'lima_puluh' | 'seratus'
export type SumberFoto = 'kamera' | 'galeri'
/** Hanya 'disetujui' yang mengubah volume kontrak; 'draf' belum diajukan. */
export type StatusCcoDok = 'draf' | 'usulan' | 'disetujui'
/** Pemakaian tambahan sebuah foto; satu baris satu tujuan (tanggal laporan harian, item backup volume, atau CCO). */
export interface FotoPakai {
  id: string
  tanggal: string | null
  rab_item_id: string | null
  cco_id: string | null
  cco?: { nomor: string; tanggal: string } | null
}
export interface Foto {
  id: string
  proyek_id: string
  menu_id: string | null
  rab_item_id: string | null
  tahap: TahapFoto
  arah: number | null
  keterangan: string
  diambil_pada: string | null
  /** Tanggal laporan harian yang memakai foto (diatur di Smart Gallery); kosong = tanggal diambil. */
  tanggal_laporan?: string | null
  /** Pemakaian tambahan (tabel foto_pakai), dibaca bersama fotonya. */
  pakai?: FotoPakai[]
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
