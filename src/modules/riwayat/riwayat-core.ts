// Riwayat perubahan (audit trail): label, ringkasan isi, dan aturan "Urungkan" (logika murni).
import { formatTanggal } from '../../lib/format'

export interface Riwayat {
  id: number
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

const LABEL_TABEL: Record<string, string> = {
  proyek: 'Data sekolah', pejabat_proyek: 'Pejabat proyek', penugasan: 'Tim proyek', pengguna: 'Pengguna',
  rab_pengaturan: 'Pengaturan RAB', rab_menu: 'Ruang RAB', rab_item: 'Item RAB', jadwal_item: 'Jadwal', jadwal_revisi: 'Revisi jadwal', mc0: 'MC 0%', mc0_item: 'Item MC 0%',
  laporan_harian: 'Laporan harian', harian_tenaga: 'Tenaga harian', harian_alat: 'Alat harian', harian_material: 'Material harian', harian_kegiatan: 'Kegiatan harian', volume_minggu: 'Volume mingguan',
  foto: 'Foto', foto_eksterior: 'Foto eksterior', foto_pakai: 'Pemakaian foto', foto_grup: 'Grup foto', foto_grup_isi: 'Isi grup foto', berkas_proyek: 'Dokumen proyek', dokumen_sekolah: 'Dokumen sekolah',
  transaksi: 'Transaksi', transaksi_pajak: 'Pajak transaksi', pekerja: 'Pekerja', hari_kerja: 'Hari kerja', material_mutasi: 'Logistik material',
  bayar_upah: 'Pembayaran upah', tutup_buku: 'Tutup buku',
  transport: 'Transport', transport_penerima: 'Penerima transport', pelaksana: 'Pelaksana', pengeluaran_aktual: 'Pengeluaran aktual',
  uang_tl: 'Uang Team Leader', uang_tl_rencana: 'Rencana uang Team Leader',
  cco: 'CCO', cco_item: 'Item CCO', backup_segmen: 'Backup volume', kerusakan: 'Analisis kerusakan (form lama)', kerusakan_lantai: 'Analisis kerusakan',
  pbj: 'PBJ', pbj_item: 'Item PBJ', pbj_penyedia: 'Penyedia PBJ', pbj_harga: 'Harga penawaran PBJ',
  rpd_pengaturan: 'Pengaturan RPD', rpd_menu: 'RPD per ruang', ttd_dokumen: 'Tanda tangan dokumen', teks_dokumen: 'Teks dokumen', penanda_tangan: 'Penanda tangan',
  pustaka: 'Kumpulan analisa', ahsp: 'Analisa', ahsp_komponen: 'Komponen analisa', sumber_daya: 'Bahan, upah, dan alat', harga_dasar: 'Harga dasar',
}
const LABEL_KOLOM: Record<string, string> = {
  harga_manual: 'Harga', persen_fisik: 'Persen dari biaya fisik', bukti_nama: 'Bukti', pihak: 'Dari atau kepada', nama_sekolah: 'Nama sekolah', tanggal_survei: 'Tanggal survei', kondisi_eksisting: 'Kondisi eksisting',
  nomor_bukti: 'Nomor bukti', nomor_bpb: 'Nomor BPB', minggu_mulai: 'Minggu mulai', minggu_selesai: 'Minggu selesai',
  cuaca_pagi: 'Cuaca pagi', cuaca_siang: 'Cuaca siang', cuaca_sore: 'Cuaca sore', cuaca_malam: 'Cuaca malam', jam_kerja_siang: 'Jam kerja siang', jam_kerja_malam: 'Jam kerja malam', rencana_besok: 'Rencana kerja besok', tanggal_laporan: 'Tanggal laporan', nilai_bantuan: 'Nilai kontrak', tanggal_mulai: 'Tanggal mulai',
  durasi_hari: 'Durasi (hari)', menu_id: 'Ruang', diarsipkan_pada: 'Diarsipkan', rab_catatan: 'Catatan RAB', rab_item_id: 'Item RAB', persen_perencanaan: 'Biaya perencanaan (%)',
  persen_pengawasan: 'Biaya pengawasan (%)', persen_pengelolaan: 'Biaya pengelolaan (%)',
}
const rapikan = (s: string) => { const t = s.replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1) }
export const labelTabel = (t: string) => LABEL_TABEL[t] ?? rapikan(t)
export const labelKolom = (k: string) => LABEL_KOLOM[k] ?? rapikan(k)

/** Kolom sistem: tidak ditampilkan dan tidak pernah ditulis ulang saat urungkan. */
const SISTEM = new Set(['id', 'proyek_id', 'kantor_id', 'dibuat_oleh', 'dibuat_pada', 'diubah_oleh', 'diubah_pada', 'path', 'path_thumb', 'bukti_path', 'rencana_id',
  'status_rab', 'status_jadwal', 'rab_diajukan_pada', 'rab_diajukan_oleh', 'judul_draf', 'disahkan_oleh', 'disahkan_pada', 'status', 'cco_item_id', 'pbj_id', 'disetujui_oleh', 'disetujui_pada', 'overhead_persen'])

function teks(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'number') return v.toLocaleString('id-ID', { maximumFractionDigits: 4 })
  if (typeof v === 'boolean') return v ? 'ya' : 'tidak'
  if (Array.isArray(v)) return v.length ? `${v.length} baris` : '—'
  let s: string
  if (typeof v === 'object') {
    const isi = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== null && x !== undefined && x !== '')
    if (!isi.length) return '—'
    s = isi.map(([k, x]) => `${k.replace(/_/g, ' ')} ${typeof x === 'object' ? '…' : teks(x)}`).join(', ')
  } else s = String(v)
  return s.length > 80 ? `${s.slice(0, 77)}…` : s
}

export function ringkasPerubahan(r: Riwayat): { kolom: string; lama: string; baru: string }[] {
  const kunci = [...new Set([...Object.keys(r.data_lama ?? {}), ...Object.keys(r.data_baru ?? {})])].filter((k) => !SISTEM.has(k))
  return kunci.map((k) => ({
    kolom: labelKolom(k),
    lama: r.data_lama ? teks(r.data_lama[k]) : '',
    baru: r.data_baru ? teks(r.data_baru[k]) : '',
  }))
}

/** Tabel yang perubahannya bisa diurungkan, dengan kolom kuncinya (urutan sama dengan baris_id "a|b"). */
export const KUNCI_URUNGKAN: Record<string, string[]> = {
  proyek: ['id'], pejabat_proyek: ['id'], rab_pengaturan: ['proyek_id'], rab_menu: ['id'], rab_item: ['id'], jadwal_item: ['rab_item_id'],
  // transaksi sengaja tidak ada: pajaknya disimpan di baris lain (transaksi_pajak), urungkan sebagian membuat buku tidak cocok
  laporan_harian: ['id'], kerusakan: ['id'], kerusakan_lantai: ['id'], material_mutasi: ['id'], rpd_pengaturan: ['proyek_id'], rpd_menu: ['menu_id'],
  ttd_dokumen: ['proyek_id', 'dokumen'], teks_dokumen: ['proyek_id', 'dokumen', 'lembar', 'kunci'], berkas_proyek: ['id'], foto: ['id'],
}
/** Kolom *_path menunjuk berkas storage yang mungkin sudah dihapus: tidak pernah dipulihkan. */
const kolomSistem = (k: string) => SISTEM.has(k) || k.endsWith('_path')
const isian = (d: Record<string, unknown> | null) => Object.fromEntries(Object.entries(d ?? {}).filter(([k]) => !kolomSistem(k)))

export const bolehUrungkan = (r: Riwayat) =>
  r.aksi === 'ubah' && !!KUNCI_URUNGKAN[r.tabel] && Object.keys(isian(r.data_lama)).length > 0

function sama(a: unknown, b: unknown): boolean {
  const angka = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : null)
  const na = angka(a)
  const nb = angka(b)
  if (na !== null && nb !== null) return na === nb
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
}

/** Data sekarang harus sama dengan hasil perubahan itu (data_baru); kalau tidak, ada perubahan lebih baru yang akan tertimpa. */
export function rencanaUrungkan(r: Riwayat, sekarang: Record<string, unknown> | null):
  { tabel: string; kunci: Record<string, string>; isi: Record<string, unknown> } | { galat: string } {
  const kolomKunci = KUNCI_URUNGKAN[r.tabel]
  if (!bolehUrungkan(r) || !kolomKunci) return { galat: 'Perubahan ini tidak bisa diurungkan.' }
  if (!sekarang) return { galat: 'Data ini sudah dihapus.' }
  const isi = isian(r.data_lama)
  if (Object.keys(isi).some((k) => !sama(sekarang[k], r.data_baru?.[k]))) {
    return { galat: 'Data ini sudah diubah lagi setelah perubahan tersebut. Urungkan perubahan yang lebih baru dulu.' }
  }
  const nilai = r.baris_id.split('|')
  return { tabel: r.tabel, kunci: Object.fromEntries(kolomKunci.map((k, i) => [k, nilai[i]])), isi }
}

/** Saringan modul di halaman riwayat. */
export const MODUL_RIWAYAT: { id: string; label: string; tabel: string[] }[] = [
  { id: 'rab', label: 'RAB & jadwal', tabel: ['rab_pengaturan', 'rab_menu', 'rab_item', 'jadwal_item', 'jadwal_revisi', 'mc0', 'mc0_item'] },
  { id: 'lapangan', label: 'Laporan lapangan', tabel: ['laporan_harian', 'harian_tenaga', 'harian_alat', 'harian_material', 'harian_kegiatan', 'volume_minggu', 'backup_segmen'] },
  { id: 'keuangan', label: 'Keuangan & PBJ', tabel: ['transaksi', 'transaksi_pajak', 'pekerja', 'hari_kerja', 'bayar_upah', 'tutup_buku', 'material_mutasi', 'transport', 'transport_penerima', 'pelaksana', 'pengeluaran_aktual', 'pbj', 'pbj_item', 'pbj_penyedia', 'pbj_harga'] },
  { id: 'dokumen', label: 'Dokumen, foto & CCO', tabel: ['foto', 'foto_eksterior', 'foto_pakai', 'foto_grup', 'foto_grup_isi', 'berkas_proyek', 'dokumen_sekolah', 'kerusakan', 'kerusakan_lantai', 'rpd_pengaturan', 'rpd_menu', 'ttd_dokumen', 'teks_dokumen', 'cco', 'cco_item'] },
  { id: 'proyek', label: 'Proyek & tim', tabel: ['proyek', 'pejabat_proyek', 'penugasan'] },
]

/** Kolom isian yang diubah (dipakai untuk membaca nilai sekarang sebelum urungkan). */
export const kolomIsian = (r: Riwayat) => Object.keys(isian(r.data_lama))

type Isi = Record<string, unknown>
const teksIsi = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
const tgl = (v: unknown) => (teksIsi(v) ? formatTanggal(String(v).slice(0, 10)) : undefined)
const satuKolom = (kolom: string) => ({ kolom, nama: (d: Isi) => teksIsi(d[kolom]) })
/** Entri "tambah" tidak menyimpan isinya: namanya dibaca dari data yang sekarang, lewat kolom ini. */
export const SUMBER_NAMA: Record<string, { kolom: string; nama: (d: Isi) => string | undefined }> = {
  transaksi: satuKolom('uraian'), pengeluaran_aktual: satuKolom('uraian'), cco_item: satuKolom('uraian'), transport: satuKolom('kegiatan'),
  ...Object.fromEntries(['berkas_proyek', 'material_mutasi', 'pekerja', 'pelaksana', 'foto_grup', 'harian_alat', 'harian_material', 'transport_penerima', 'pbj_item', 'pbj_penyedia', 'pejabat_proyek'].map((t) => [t, satuKolom('nama')])),
  foto: { kolom: 'keterangan,diambil_pada', nama: (d) => teksIsi(d.keterangan) ?? tgl(d.diambil_pada) },
  laporan_harian: { kolom: 'tanggal', nama: (d) => tgl(d.tanggal) },
  bayar_upah: { kolom: 'dari,sampai', nama: (d) => [tgl(d.dari), tgl(d.sampai)].filter(Boolean).join(' sampai ') || undefined },
  cco: { kolom: 'nomor', nama: (d) => (d.nomor ? `Nomor ${d.nomor}` : undefined) },
  jadwal_revisi: { kolom: 'nomor', nama: (d) => (d.nomor ? `Nomor ${d.nomor}` : undefined) },
}
export const kunciNama = (r: Pick<Riwayat, 'tabel' | 'baris_id'>) => `${r.tabel}:${r.baris_id}`

/** Nama yang sudah ikut tersimpan di entri riwayatnya. */
export function namaDariIsi(r: Riwayat): string | undefined {
  const d = r.data_lama ?? r.data_baru ?? {}
  return teksIsi(d.uraian) ?? teksIsi(d.nama) ?? teksIsi(d.nama_sekolah) ?? teksIsi(d.judul)
}

/** Baris yang namanya perlu dicari, per tabel dan tanpa pengulangan. */
export function perluNama(rs: Riwayat[]): Map<string, string[]> {
  const per = new Map<string, Set<string>>()
  for (const r of rs) {
    if (r.aksi === 'hapus' || !SUMBER_NAMA[r.tabel] || namaDariIsi(r)) continue
    per.set(r.tabel, (per.get(r.tabel) ?? new Set()).add(r.baris_id))
  }
  return new Map([...per].map(([t, ids]) => [t, [...ids]]))
}

/** Entri "ubah" yang hanya menyentuh kolom sistem (mis. perapian data) tidak ditampilkan. */
export const tampilkanRiwayat = (r: Riwayat) => r.aksi !== 'ubah' || ringkasPerubahan(r).length > 0
