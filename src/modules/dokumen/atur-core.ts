// Aturan murni Atur TTD & live edit: jenis dokumen dari alamatnya, siapa boleh mengatur, dan isi kolom tanda tangan.
import type { Jabatan, PejabatProyek, PeranPejabat } from '../../lib/db-types'

export interface KolomTtd {
  pengantar?: string
  judul: string
  /**
   * bawaan = nama kolom ke-`asal` dari susunan asli dokumen (mis. penyedia pada PBJ); perencana/pengawas = isian Pejabat sekolah, kalau kosong yang ditugaskan di proyek;
   * peran = pejabat proyek; daftar = Master TTD; tulis = isian manual.
   */
  sumber: 'bawaan' | 'perencana' | 'pengawas' | 'peran' | 'daftar' | 'tulis'
  asal?: number
  peran?: PeranPejabat
  penanda_tangan_id?: string
  /** Isian manual; untuk `daftar` = salinan terakhir, dipakai bila orangnya sudah dihapus dari daftar. */
  nama?: string
  nip?: string
}
export interface PenandaTangan { id: string; jabatan: string; nama: string; nip: string; instansi: string }
/** Kolom siap cetak BlokTandaTangan. */
export interface KolomBlok { judul: string; peran?: PeranPejabat; nama?: string; nip?: string; pengantar?: string }
/** teks = persen ukuran huruf; ruang = tinggi ruang tanda tangan (mm). */
export interface UkuranTtd { teks?: number; ruang?: number }
export interface SusunanTtd { kolom: KolomTtd[]; ukuran: UkuranTtd }

export const MAKS_KOLOM = 6
export const UKURAN_BAWAAN = { teks: 100, ruang: 22 }
export const BATAS_UKURAN = { teks: [70, 130], ruang: [10, 45] } as const
export const jagaUkuran = (k: keyof typeof BATAS_UKURAN, n: number) => Math.min(BATAS_UKURAN[k][1], Math.max(BATAS_UKURAN[k][0], n))

// ---------- Jenis dokumen ----------
/** `lembar` = dokumen satu periode (kunci teks yang diubah); `dokumen` = jenisnya (kunci susunan tanda tangan). */
export interface LokasiDokumen { dokumen: string; lembar: string }

const JENIS: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/^cetak\/(rab|boq|rpd|rpd-mingguan|rks|papan-nama)$/, (m) => `rencana-${m[1]}`],
  // Form lama memakai jenis 'kerusakan' (susunan TTD yang sudah tersimpan); form baru susunannya lain
  [/^cetak\/kerusakan-lama$/, 'kerusakan'],
  [/^cetak\/kerusakan(\/[^/]+)?$/, 'rencana-kerusakan'],
  [/^cetak\/(kurva-s|kebutuhan)$/, (m) => `umum-${m[1]}`],
  [/^cetak\/sampul\/perencanaan\//, 'rencana-sampul'],
  [/^cetak\/(sampul|pengantar|rekap-bahan|foto)\//, (m) => `lapangan-${m[1]}`],
  [/^cetak\/(harian|bulanan|cco)\/[^/]+$/, (m) => `lapangan-${m[1]}`],
  [/^cetak\/mingguan\/[^/]+$/, 'lapangan-mingguan'],
  [/^cetak\/mingguan\/[^/]+\/fasilitator$/, 'lapangan-fasilitator'],
  [/^cetak\/(pengesahan|daftar-isi|mc0|pendahuluan|kemajuan-50|akhir-100)$/, (m) => `lapangan-${m[1]}`],
  [/^cetak\/sekolah\/([a-z0-9]+)/, (m) => `lapangan-sekolah-${m[1]}`],
  [/^keuangan\/cetak\/buku\/([a-z]+)\//, (m) => `keuangan-buku-${m[1]}`],
  [/^keuangan\/cetak\/([a-z-]+)/, (m) => `keuangan-${m[1]}`],
  [/^pbj\/[^/]+\/cetak\/([a-z0-9-]+)$/, (m) => `keuangan-pbj-${m[1]}`],
]

/** Dari alamat cetak (/proyek/:id/…); null bila bukan dokumen yang bisa diatur. */
export function lokasiDokumen(pathname: string): LokasiDokumen | null {
  const p = pathname.match(/^\/proyek\/[^/]+\/(.+?)\/?$/)?.[1]
  if (!p) return null
  for (const [pola, jenis] of JENIS) {
    const m = p.match(pola)
    if (m) return { dokumen: typeof jenis === 'string' ? jenis : jenis(m), lembar: p.replace(/^cetak\//, '').replace(/^kerusakan(-lama|\/.+)$/, 'kerusakan').slice(0, 160) }
  }
  return null
}

/** Sama dengan app.boleh_atur_dokumen di database (penentu akhir tetap RLS). */
export function bolehAtur(dokumen: string, o: { teamLeader: boolean; jabatan: Jabatan[] }): boolean {
  if (o.teamLeader) return true
  const pemilik: Jabatan[] = dokumen === 'kerusakan' || dokumen.startsWith('rencana-') ? ['perencana']
    : dokumen.startsWith('lapangan-') ? ['pengawas', 'admin']
    : dokumen.startsWith('keuangan-') ? ['admin']
    : dokumen.startsWith('umum-') ? ['perencana', 'pengawas', 'admin'] : []
  return pemilik.some((j) => o.jabatan.includes(j))
}

/** Dokumen bertanda tangan yang ikut "Pakai di semua lembar". PBJ, bukti, dan pengesahan tidak ikut: penanda tangannya khusus. */
export const DOKUMEN_BERTTD: Record<string, string> = {
  'rencana-rab': 'RAB', 'rencana-boq': 'BOQ', 'rencana-rks': 'RKS', 'rencana-rpd-mingguan': 'Penarikan dana per minggu',
  'umum-kurva-s': 'Kurva S',
  'lapangan-harian': 'Laporan harian', 'lapangan-mingguan': 'Laporan mingguan (P2SP)', 'lapangan-fasilitator': 'Laporan mingguan (fasilitator)',
  'lapangan-bulanan': 'Laporan bulanan', 'lapangan-pengantar': 'Surat pengantar', 'lapangan-rekap-bahan': 'Rekap bahan dan alat',
  'lapangan-mc0': 'BA MC 0%', 'lapangan-cco': 'BA CCO', 'lapangan-pendahuluan': 'Laporan pendahuluan 0%',
  'lapangan-kemajuan-50': 'Laporan kemajuan 50%', 'lapangan-akhir-100': 'Laporan akhir 100%',
  'keuangan-buku-bku': 'Buku kas umum', 'keuangan-buku-tunai': 'Buku kas tunai', 'keuangan-buku-bank': 'Buku bank', 'keuangan-buku-pajak': 'Buku pajak',
  'keuangan-upah': 'Upah & HOK', 'keuangan-material': 'Buku material', 'keuangan-anggaran': 'Laporan sesuai anggaran', 'keuangan-lpj': 'LPJ keuangan',
}
const kelompok = (d: string) => d.split('-')[0]
/** Jenis dokumen lain sekelompok (perencanaan, lapangan, atau keuangan). */
export function dokumenSekelompok(dokumen: string): string[] {
  if (!(dokumen in DOKUMEN_BERTTD)) return []
  return Object.keys(DOKUMEN_BERTTD).filter((d) => d !== dokumen && kelompok(d) === kelompok(dokumen))
}

// ---------- Isi kolom ----------
export const susunanBawaan = (bawaan: KolomBlok[]): SusunanTtd =>
  ({ kolom: bawaan.map((k, asal) => ({ pengantar: k.pengantar, judul: k.judul, sumber: 'bawaan', asal })), ukuran: {} })

/** Perencana/pengawas di blok tanda tangan. */
export interface Petugas { nama?: string; nip?: string }
export interface SumberNama { daftar: PenandaTangan[]; perencana?: Petugas; pengawas?: Petugas }

/** Nama & NIP dari tabel Pejabat sekolah; kalau namanya belum diisi, nama akun yang ditugaskan di proyek (tanpa NIP). */
export function petugasTtd(pejabat: Pick<PejabatProyek, 'peran' | 'nama' | 'nip'>[], peran: 'perencana' | 'pengawas', namaAkun: string | undefined): Petugas {
  const p = pejabat.find((x) => x.peran === peran && x.nama.trim())
  if (p) return { nama: p.nama.trim(), ...(p.nip?.trim() ? { nip: p.nip.trim() } : {}) }
  return namaAkun ? { nama: namaAkun } : {}
}

/** Susunan tersimpan → kolom siap cetak. */
export function keKolomBlok(kolom: KolomTtd[], bawaan: KolomBlok[], s: SumberNama): KolomBlok[] {
  return kolom.map((k) => {
    const isi = { pengantar: k.pengantar, judul: k.judul }
    switch (k.sumber) {
      case 'bawaan': { const b = bawaan[k.asal ?? -1]; return { ...isi, peran: b?.peran, nama: b?.nama, nip: b?.nip } }
      case 'perencana': return { ...isi, nama: s.perencana?.nama, nip: s.perencana?.nip }
      case 'pengawas': return { ...isi, nama: s.pengawas?.nama, nip: s.pengawas?.nip }
      case 'peran': return { ...isi, peran: k.peran }
      case 'daftar': { const p = s.daftar.find((x) => x.id === k.penanda_tangan_id) ?? k; return { ...isi, nama: p.nama || undefined, nip: p.nip || undefined } }
      default: return { ...isi, nama: k.nama || undefined, nip: k.nip || undefined }
    }
  })
}

/** Untuk dipakai di dokumen lain: kolom `bawaan` diganti sumber yang artinya sama di semua dokumen. */
export function lepasBawaan(kolom: KolomTtd[], bawaan: KolomBlok[], s: SumberNama): KolomTtd[] {
  return kolom.map((k) => {
    if (k.sumber !== 'bawaan') return k
    const b = bawaan[k.asal ?? -1]
    const isi = { pengantar: k.pengantar, judul: k.judul }
    if (b?.peran) return { ...isi, sumber: 'peran', peran: b.peran }
    if (b?.nama && b.nama === s.pengawas?.nama) return { ...isi, sumber: 'pengawas' }
    if (b?.nama && b.nama === s.perencana?.nama) return { ...isi, sumber: 'perencana' }
    return { ...isi, sumber: 'tulis', nama: b?.nama, nip: b?.nip }
  })
}

/** Daftar berpoin di kertas: tiap baris diawali satu poin, juga baris yang baru diketik. */
export const beriPoin = (t: string) => t.split('\n').map((b) => b.replace(/^[\s•*-]+/, '').trim()).filter(Boolean).map((b) => `• ${b}`).join('\n')

/** Rapikan ketikan di kertas: satu baris = spasi tunggal; beberapa baris = ujung baris dan baris kosong di ujung dibuang. */
export function rapikanTeks(t: string, baris: boolean): string {
  const s = t.replace(/\u00a0/g, ' ').replace(/\r/g, '')
  return (baris ? s.replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '') : s.replace(/\s+/g, ' ')).trim().slice(0, 4000)
}
