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
