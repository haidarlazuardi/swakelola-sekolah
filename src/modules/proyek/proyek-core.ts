import { JENJANG, PERAN_PEJABAT, type Jenjang, type PeranPejabat } from '../../lib/db-types'

export interface ProyekInput {
  nama_sekolah: string
  npsn: string
  jenjang: Jenjang | ''
  alamat: string
  desa: string
  kecamatan: string
  kabupaten: string
  provinsi: string
  tahun_anggaran: number
  nilai_bantuan: number
  nomor_sk: string
  nomor_pks: string
  tanggal_pks: string
  tanggal_mulai: string
  durasi_hari: number | null
  pejabat: Record<PeranPejabat, { nama: string; nip: string }>
}

export const LABEL_PERAN: Record<PeranPejabat, string> = {
  kepala_sekolah: 'Kepala Sekolah',
  bendahara: 'Bendahara',
  ketua_p2sp: 'Ketua P2SP',
  pelaksana: 'Pelaksana',
  sekretaris: 'Sekretaris/Logistik',
  perencana: 'Perencana',
  pengawas: 'Pengawas',
}

/** Tugas tiap pejabat, ditampilkan di tabel pejabat supaya jelas siapa mengisi apa. */
export const TUGAS_PERAN: Record<PeranPejabat, string> = {
  kepala_sekolah: 'Menyetujui dokumen',
  bendahara: 'Buku kas dan pembayaran',
  ketua_p2sp: 'Pelaksana swakelola',
  pelaksana: 'Memimpin pekerjaan',
  sekretaris: 'Surat dan material',
  perencana: 'Menyusun perencanaan dan RAB',
  pengawas: 'Mengawasi pekerjaan',
}

export function proyekInputKosong(): ProyekInput {
  const pejabat = Object.fromEntries(PERAN_PEJABAT.map((p) => [p, { nama: '', nip: '' }])) as ProyekInput['pejabat']
  return {
    nama_sekolah: '', npsn: '', jenjang: '', alamat: '', desa: '', kecamatan: '', kabupaten: '', provinsi: '',
    tahun_anggaran: new Date().getFullYear(), nilai_bantuan: 0, nomor_sk: '', nomor_pks: '', tanggal_pks: '',
    tanggal_mulai: '', durasi_hari: null, pejabat,
  }
}

/** Kunci = nama field (pejabat memakai "pejabat.<peran>"), nilai = pesan. Kosong = valid. */
export function validasiProyek(i: ProyekInput): Record<string, string> {
  const g: Record<string, string> = {}
  if (!i.nama_sekolah.trim()) g.nama_sekolah = 'Nama sekolah wajib diisi'
  if (!/^[0-9]{8}$/.test(i.npsn)) g.npsn = 'NPSN harus 8 digit angka'
  if (!JENJANG.includes(i.jenjang as Jenjang)) g.jenjang = 'Pilih jenjang'
  if (!Number.isInteger(i.tahun_anggaran) || i.tahun_anggaran < 2020 || i.tahun_anggaran > 2100) {
    g.tahun_anggaran = 'Tahun anggaran 2020–2100'
  }
  if (!Number.isSafeInteger(i.nilai_bantuan) || i.nilai_bantuan < 0) {
    g.nilai_bantuan = 'Nilai bantuan harus bilangan bulat rupiah, tidak negatif'
  }
  if (i.durasi_hari !== null && !(Number.isInteger(i.durasi_hari) && i.durasi_hari > 0)) {
    g.durasi_hari = 'Durasi harus lebih dari 0 hari'
  }
  if (!i.pejabat.kepala_sekolah.nama.trim()) g['pejabat.kepala_sekolah'] = 'Nama kepala sekolah wajib diisi'
  return g
}

// ---------- Kartu data sekolah: tiap kartu diisi dan disimpan sendiri ----------
export type KartuIsian = 'identitas' | 'alamat' | 'kontrak'
export type KartuData = KartuIsian | 'pejabat'
type FieldKartu = Exclude<keyof ProyekInput, 'pejabat' | 'nilai_bantuan'>

export const KARTU_DATA: Record<KartuIsian, { judul: string; field: { kunci: FieldKartu; label: string }[] }> = {
  identitas: { judul: 'Identitas', field: [
    { kunci: 'nama_sekolah', label: 'Nama sekolah' }, { kunci: 'npsn', label: 'NPSN' },
    { kunci: 'jenjang', label: 'Jenjang' }, { kunci: 'tahun_anggaran', label: 'Tahun anggaran' },
  ] },
  alamat: { judul: 'Alamat', field: [
    { kunci: 'alamat', label: 'Jalan' }, { kunci: 'desa', label: 'Desa/kelurahan' }, { kunci: 'kecamatan', label: 'Kecamatan' },
    { kunci: 'kabupaten', label: 'Kabupaten/kota' }, { kunci: 'provinsi', label: 'Provinsi' },
  ] },
  kontrak: { judul: 'Kontrak', field: [
    { kunci: 'nomor_sk', label: 'Nomor SK' }, { kunci: 'nomor_pks', label: 'Nomor PKS' }, { kunci: 'tanggal_pks', label: 'Tanggal PKS' },
    { kunci: 'tanggal_mulai', label: 'Tanggal mulai' }, { kunci: 'durasi_hari', label: 'Tanggal selesai' },
  ] },
}

/** Nama isian yang masih kosong di satu kartu; daftar kosong = kartu lengkap. */
export function kekuranganKartu(i: ProyekInput, kartu: KartuData): string[] {
  if (kartu === 'pejabat') return PERAN_PEJABAT.filter((p) => !i.pejabat[p].nama.trim()).map((p) => LABEL_PERAN[p])
  return KARTU_DATA[kartu].field.filter(({ kunci }) => !String(i[kunci] ?? '').trim()).map((f) => f.label)
}

/**
 * Data terbaru dari server ditimpa hanya oleh isian yang benar-benar diubah (isian dibanding awal) di satu kartu.
 * Penyimpanan proyek menulis semua kolom dan semua pejabat sekaligus, jadi tanpa ini form yang dibuka lebih dulu
 * bisa mengembalikan perubahan orang lain.
 */
export function gabungKartu(terbaru: ProyekInput, kartu: KartuData, isian: ProyekInput, awal: ProyekInput): ProyekInput {
  if (kartu === 'pejabat') {
    const pejabat = { ...terbaru.pejabat }
    for (const p of PERAN_PEJABAT) {
      const [a, b] = [awal.pejabat[p], isian.pejabat[p]]
      if (a.nama !== b.nama || a.nip !== b.nip) pejabat[p] = b
    }
    return { ...terbaru, pejabat }
  }
  const diubah = KARTU_DATA[kartu].field.filter(({ kunci }) => isian[kunci] !== awal[kunci]).map(({ kunci }) => [kunci, isian[kunci]])
  return { ...terbaru, ...(Object.fromEntries(diubah) as Partial<ProyekInput>) }
}

/** Galat validasi yang menjadi urusan satu kartu saja. */
export function galatKartu(i: ProyekInput, kartu: KartuData): Record<string, string> {
  const milik = kartu === 'pejabat' ? PERAN_PEJABAT.map((p) => `pejabat.${p}`) : KARTU_DATA[kartu].field.map((f) => f.kunci as string)
  return Object.fromEntries(Object.entries(validasiProyek(i)).filter(([k]) => milik.includes(k)))
}

/** Hari kalender, hari mulai dihitung hari ke-1: 2026-08-03 + 120 hari → 2026-11-30. */
export function tanggalSelesai(mulai: string, durasiHari: number): string {
  const [y, m, d] = mulai.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + durasiHari - 1))
  return t.toISOString().slice(0, 10)
}

const TANGGAL = /^\d{4}-\d{2}-\d{2}$/
const keUtc = (t: string) => {
  const [y, m, d] = t.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Kebalikan tanggalSelesai: 2026-08-03 s.d. 2026-11-30 → 120 hari. Null bila belum lengkap atau selesai < mulai. */
export function durasiDariTanggal(mulai: string, selesai: string): number | null {
  if (!TANGGAL.test(mulai) || !TANGGAL.test(selesai)) return null
  const hari = Math.round((keUtc(selesai) - keUtc(mulai)) / 86_400_000) + 1
  return hari >= 1 ? hari : null
}

// ---------- Kop surat & tanda tangan (bucket privat 'berkas') ----------
const EKSTENSI_GAMBAR: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }
export const BATAS_BERKAS_GAMBAR = 1_048_576

/** null = boleh diunggah; selain itu pesan galat untuk ditampilkan di bawah field. */
export function cekBerkasGambar(f: Pick<File, 'type' | 'size'>): string | null {
  if (!EKSTENSI_GAMBAR[f.type]) return 'Pilih gambar PNG, JPG, atau WebP.'
  if (f.size > BATAS_BERKAS_GAMBAR) return 'Ukuran gambar maksimal 1 MB.'
  return null
}

/** Nama berkas selalu baru, supaya gambar lama di cache tidak tertukar dan tidak perlu menimpa objek. */
export function pathBerkas(proyekId: string, jenis: 'logo', tipe: string): string {
  return `${proyekId}/${jenis}-${crypto.randomUUID()}.${EKSTENSI_GAMBAR[tipe] ?? 'png'}`
}

/** Nama sekolah tanpa awalan jenisnya ("SD Negeri Bantarjati 5" → "Bantarjati 5"), untuk label batang grafik yang sempit. */
export function namaPendekSekolah(nama: string): string {
  const sisa = nama.replace(/^\s*(SDN|SMPN|SMAN|SMKN|SD|SMP|SMA|SMK|SLB|TK|PAUD|MI|MTs|MA)(\s+Negeri)?\s+/i, '').trim()
  return sisa && !/^negeri$/i.test(sisa) ? sisa : nama
}
