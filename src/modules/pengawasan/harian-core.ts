// Laporan harian ala RumpakaSupervisor: daftar minggu (mode Mingguan) dan kelengkapan isian per hari.
import { hariKerja, liburNasional } from '../../lib/libur-nasional'
import { jumlahMinggu, mingguKe, rentangMinggu } from './progres-core'

export interface MingguHarian { minggu: number; mulai: string; selesai: string; hari: number; rencana: number; realisasi: number | null; deviasi: number | null; status: 'selesai' | 'berjalan' | 'akan' }

const dua = (n: number) => Math.round(n * 100) / 100

/** Rencana & realisasi = kurva S kumulatif (%) per minggu; realisasi minggu yang belum dimulai dikosongkan. */
export function daftarMingguHarian(o: { mulai: string; nMinggu: number; hariIni: string; tanggalLaporan: string[]; rencana: number[]; realisasi: number[] }): MingguHarian[] {
  return Array.from({ length: o.nMinggu }, (_, i) => {
    const r = rentangMinggu(o.mulai, i + 1)
    const status = o.hariIni > r.selesai ? 'selesai' : o.hariIni >= r.mulai ? 'berjalan' : 'akan'
    const rencana = dua(o.rencana[i] ?? 0)
    const realisasi = status === 'akan' ? null : dua(o.realisasi[i] ?? 0)
    return {
      minggu: i + 1, mulai: r.mulai, selesai: r.selesai,
      hari: o.tanggalLaporan.filter((t) => t >= r.mulai && t <= r.selesai).length,
      rencana, realisasi, deviasi: realisasi === null ? null : dua(realisasi - rencana), status,
    }
  })
}

export type BagianHarian = 'tenaga' | 'kegiatan' | 'cuaca' | 'foto'
export function kelengkapanHarian(o: { tenaga: number; kegiatan: number; cuaca: boolean; foto: number }): { lengkap: boolean; kurang: BagianHarian[] } {
  const kurang: BagianHarian[] = []
  if (o.tenaga <= 0) kurang.push('tenaga')
  if (o.kegiatan <= 0) kurang.push('kegiatan')
  if (!o.cuaca) kurang.push('cuaca')
  if (o.foto <= 0) kurang.push('foto')
  return { lengkap: !kurang.length, kurang }
}

/** Minggu berjalan sebuah proyek bagi pengawas dan hari kerja sampai hari ini yang belum dilaporkan (Minggu dan libur nasional tidak ditagih); null bila belum mulai. */
export function statusMingguIni(o: { tanggalMulai: string | null; durasiHari: number | null; hariIni: string; tanggalLaporan: string[] }): { minggu: number; nMinggu: number; belum: string[] } | null {
  if (!o.tanggalMulai || o.hariIni < o.tanggalMulai) return null
  const nMinggu = jumlahMinggu(o.durasiHari ?? 120)
  const minggu = Math.min(nMinggu, Math.max(1, mingguKe(o.tanggalMulai, o.hariIni)))
  const ada = new Set(o.tanggalLaporan)
  const belum = semingguDari(rentangMinggu(o.tanggalMulai, minggu).mulai, o.tanggalMulai).filter((t) => t <= o.hariIni && hariKerja(t) && !ada.has(t))
  return { minggu, nMinggu, belum }
}

const geserHari = (t: string, n: number) => {
  const [y, m, d] = t.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}
/** 0 = Minggu … 6 = Sabtu. */
export const hariKe = (t: string) => new Date(`${t}T00:00:00Z`).getUTCDay()

/** Tujuh tanggal minggu yang memuat `tanggal`: minggu proyek, atau Senin–Minggu bila proyek belum mulai di tanggal itu. */
export function semingguDari(tanggal: string, mulai: string | null): string[] {
  const awal = mulai && tanggal >= mulai ? rentangMinggu(mulai, mingguKe(mulai, tanggal)).mulai : geserHari(tanggal, -((hariKe(tanggal) + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => geserHari(awal, i))
}

export interface StatusHari { tanggal: string; jenis: 'lengkap' | 'kurang' | 'kosong' | 'hari-ini' | 'akan' | 'libur'; teks: string }
/** Status tiap hari untuk pita minggu. Hari Minggu tanpa laporan = libur, tidak ditagih; begitu juga sebelum proyek mulai. */
export function statusHari(tanggal: string[], o: { hariIni: string; mulai: string | null; kelengkapan: Map<string, { lengkap: boolean; kurang: BagianHarian[] }> }): StatusHari[] {
  return tanggal.map((t) => {
    const k = o.kelengkapan.get(t)
    if (k?.lengkap) return { tanggal: t, jenis: 'lengkap', teks: 'Lengkap' }
    if (k) return { tanggal: t, jenis: 'kurang', teks: k.kurang.length === 1 ? `Belum ${k.kurang[0]}` : 'Belum lengkap' }
    const libur = liburNasional(t)
    if (libur) return { tanggal: t, jenis: 'libur', teks: 'Libur nasional' }
    if (t === o.hariIni) return { tanggal: t, jenis: 'hari-ini', teks: 'Hari ini' }
    if (t > o.hariIni) return { tanggal: t, jenis: 'akan', teks: 'Belum tiba' }
    if (hariKe(t) === 0 || (o.mulai && t < o.mulai)) return { tanggal: t, jenis: 'libur', teks: hariKe(t) === 0 ? 'Libur' : 'Belum mulai' }
    return { tanggal: t, jenis: 'kosong', teks: 'Belum lapor' }
  })
}
/** Alasan laporan baru di tanggal ini ditolak; null = boleh. Sama dengan penjagaan di database (jaga_tanggal_harian). */
export function galatTanggal(t: string, o: { hariIni: string; mulai: string | null }): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return 'Tanggal wajib diisi'
  if (t > o.hariIni) return 'Tanggal ini belum tiba'
  if (o.mulai && t < o.mulai) return 'Tanggal ini sebelum proyek mulai'
  return null
}
/** Hari yang masih perlu dilengkapi (hari ini baru ditagih besok, kecuali laporannya sudah dimulai). */
export const hariBelumLengkap = (xs: StatusHari[]) => xs.filter((x) => x.jenis === 'kosong' || x.jenis === 'kurang').length

/** Riwayat per bulan (terbaru di atas). */
export function rekapBulan(xs: { tanggal: string; orang: number; keg: number; foto: number }[]): { bulan: string; laporan: number; orang: number; foto: number }[] {
  const per = new Map<string, { bulan: string; laporan: number; orang: number; foto: number }>()
  for (const x of xs) {
    const bulan = x.tanggal.slice(0, 7)
    const b = per.get(bulan) ?? { bulan, laporan: 0, orang: 0, foto: 0 }
    per.set(bulan, { bulan, laporan: b.laporan + 1, orang: b.orang + x.orang, foto: b.foto + x.foto })
  }
  return [...per.values()].sort((a, b) => b.bulan.localeCompare(a.bulan))
}

export const statusIsiMinggu = (m: MingguHarian): 'berjalan' | 'terisi' | 'kosong' | 'akan' =>
  m.status === 'berjalan' ? 'berjalan' : m.status === 'akan' ? 'akan' : m.hari > 0 ? 'terisi' : 'kosong'
/** Minggu berjalan paling atas, lalu yang sudah lewat dari yang terbaru; yang belum tiba terpisah. */
export function urutMinggu(xs: MingguHarian[]): { sekarang: MingguHarian[]; akan: MingguHarian[] } {
  return { sekarang: xs.filter((m) => m.status !== 'akan').sort((a, b) => b.minggu - a.minggu), akan: xs.filter((m) => m.status === 'akan') }
}
