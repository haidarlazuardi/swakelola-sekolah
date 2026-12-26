// Beranda Team Leader (murni): realisasi tiap peran per sekolah, tahap proyek, dan hal yang perlu ditindaklanjuti.
import { kaitanTransaksi } from '../keuangan/bukti-core'
import { akhirBulan, ditutupSampai } from '../keuangan/tutup-core'
import { peringatanProyek } from '../dashboard/dashboard-core'
import type { Keputusan } from './kendali-core'

export type Tahap = 'berjalan' | 'belum' | 'selesai'
/** Pekerjaan yang sudah punya realisasi dianggap berjalan walau tanggal mulainya kosong atau masih nanti. */
export function tahapProyek(p: { tanggal_mulai: string | null }, progres: number, hariIni: string): Tahap {
  if (progres >= 100) return 'selesai'
  return progres > 0 || (!!p.tanggal_mulai && p.tanggal_mulai <= hariIni) ? 'berjalan' : 'belum'
}

export interface Butir { label: string; selesai: boolean }
export interface Capaian { selesai: number; dari: number; persen: number; kurang: string[] }
export function capaian(butir: Butir[]): Capaian {
  const selesai = butir.filter((b) => b.selesai).length
  return { selesai, dari: butir.length, persen: butir.length ? (selesai / butir.length) * 100 : 0, kurang: butir.filter((b) => !b.selesai).map((b) => b.label) }
}
export const rataRata = (n: number[]) => (n.length ? Math.round((n.reduce((s, x) => s + x, 0) / n.length) * 100) / 100 : 0)

export interface DataAdmin {
  transaksi: { id: string; proyek_id: string; tanggal: string; jenis: 'masuk' | 'keluar' | 'pindah'; kategori: string }[]
  bayarUpah: { proyek_id: string; transaksi_id: string }[]
  transport: { proyek_id: string; transaksi_id: string | null }[]
  nota: { proyek_id: string; transaksi_id: string | null }[]
  tutup: { proyek_id: string; bulan: string }[]
  dokumen: { proyek_id: string; jenis: string; nomor: string; tanggal: string | null }[]
}
const DOKUMEN = [['pendahuluan', 'Laporan pendahuluan'], ['kemajuan', 'Laporan kemajuan'], ['bast_p2sp', 'BAST P2SP'], ['bast_dinas', 'BAST dinas']] as const

/** Tujuh hal administrasi satu sekolah. Belum ada transaksi = belum dikerjakan, bukan sudah beres. */
export function butirAdmin(semua: DataAdmin, proyekId: string, hariIni: string): Butir[] {
  const milik = <T extends { proyek_id: string }>(x: T[]) => x.filter((r) => r.proyek_id === proyekId)
  const trx = milik(semua.transaksi)
  const k = kaitanTransaksi({ bayarUpah: milik(semua.bayarUpah), transport: milik(semua.transport), nota: milik(semua.nota) })
  const keluar = trx.filter((t) => t.jenis === 'keluar')
  // Aturan bukti sama dengan daftar periksa tutup buku
  const berbukti = (t: DataAdmin['transaksi'][number]) =>
    t.kategori === 'upah' ? k.upah.has(t.id) : t.kategori === 'transport' ? k.transport.has(t.id) : k.nota.has(t.id) || k.upah.has(t.id) || k.transport.has(t.id)
  const sampai = ditutupSampai(milik(semua.tutup))
  const lewat = [...new Set(trx.map((t) => t.tanggal.slice(0, 7)))].map(akhirBulan).filter((a) => a < hariIni)
  const dok = milik(semua.dokumen)
  return [
    { label: 'Dana masuk tercatat', selesai: trx.some((t) => t.jenis === 'masuk') },
    { label: 'Bukti belanja lengkap', selesai: keluar.length > 0 && keluar.every(berbukti) },
    { label: 'Buku bulan lalu ditutup', selesai: trx.length > 0 && lewat.every((a) => !!sampai && a <= sampai) },
    ...DOKUMEN.map(([jenis, label]) => ({ label, selesai: dok.some((d) => d.jenis === jenis && !!d.nomor.trim() && !!d.tanggal) })),
  ]
}

export interface KeadaanLapangan {
  id: string; sekolah: string; mulai: string | null; selesai: string | null
  progres: number; deviasi: number; harianTerakhir: string | null
}
export interface TindakLanjut { kunci: string; jenis: 'mendesak' | 'keputusan' | 'laporan'; proyekId: string; sekolah: string; teks: string; keputusan?: Keputusan }

/** Terlambat atau lewat batas (paling tertinggal dulu), lalu keputusan yang menunggu, lalu yang lama tanpa laporan harian. */
export function susunTindakLanjut(lapangan: KeadaanLapangan[], keputusan: Keputusan[], hariIni: string): TindakLanjut[] {
  const masalah = lapangan.flatMap((p) => {
    // Foto sengaja tidak dihitung di sini; tandanya tetap ada di kartu proyek
    const tanda = peringatanProyek({ ...p, hariIni, fotoTerakhir: hariIni })
    if (!tanda.length) return []
    const mendesak = p.deviasi < -5 || (!!p.selesai && hariIni > p.selesai)
    return [{ deviasi: p.deviasi, baris: { kunci: p.id, jenis: mendesak ? 'mendesak' : 'laporan', proyekId: p.id, sekolah: p.sekolah, teks: tanda.join(', ') } as TindakLanjut }]
  }).sort((a, b) => a.deviasi - b.deviasi).map((x) => x.baris)
  return [
    ...masalah.filter((m) => m.jenis === 'mendesak'),
    ...keputusan.map((k): TindakLanjut => ({ kunci: k.kunci, jenis: 'keputusan', proyekId: k.proyekId, sekolah: k.sekolah, teks: k.jenis === 'rab' ? k.judul : `${k.judul} menunggu keputusan`, keputusan: k })),
    ...masalah.filter((m) => m.jenis === 'laporan'),
  ]
}
