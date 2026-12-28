// Isi dokumen administrasi sekolah disusun sekali di sini, lalu dipakai tampilan cetak (PDF) dan ekspor Excel,
// supaya kalimat dan angka di kedua format selalu sama.
import type { KategoriMenu, PejabatProyek, PeranPejabat, Proyek } from '../../lib/db-types'
import { formatRupiah, formatTanggal } from '../../lib/format'
import { kalimatTanggal, terbilang } from '../../lib/terbilang'
import { BUKTI_RESMI } from '../keuangan/bukti-core'
import { untukPembayaran } from '../keuangan/kuitansi-core'
import { LABEL_KATEGORI } from '../ahsp-rab/rab-tabel-core'
import { bantuanPerKategori, direktoratPemberi, URUT_KATEGORI } from './sekolah-core'

type Menu = { id: string; urutan: number; kategori: KategoriMenu; nama: string; jumlah: number; satuan: string }
export type Dok = { nomor: string; tanggal: string | null } | undefined
const TITIK = '…………………………'

const orang = (pejabat: PejabatProyek[], peran: PeranPejabat) => {
  const p = pejabat.find((x) => x.peran === peran)
  return { nama: p?.nama ?? '', nip: p?.nip || null }
}
export const alamatSekolah = (p: Proyek) => [p.alamat, p.desa, p.kecamatan, p.kabupaten, p.provinsi].filter(Boolean).join(', ')
const tempat = (p: Proyek, tanggal: string | null | undefined) => `${p.kabupaten ?? TITIK}, ${tanggal ? formatTanggal(tanggal) : TITIK}`
const urutMenu = (menu: Menu[]) => [...menu].sort((a, b) => URUT_KATEGORI.indexOf(a.kategori) - URUT_KATEGORI.indexOf(b.kategori) || a.urutan - b.urutan)

// ---------- Kuitansi BOSP ----------
export interface DataKuitansi {
  judul: string; nomorBuku: string; kodeRekening: string; kodeKegiatan: string; dari: string; nominal: number; terbilang: string
  untuk: string; tempatTanggal: string; penerima: string; bendahara: { nama: string; nip: string | null }
  wakil: { nama: string; jabatan: string }; mengetahui: string; kepala: { nama: string; nip: string | null }
}

export function susunKuitansi(o: {
  proyek: Proyek; pejabat: PejabatProyek[]; nomorBuku: string
  trx: { tanggal: string; uraian: string; nominal: number; penerima: string; kategori?: string; kode_rekening?: string; kode_kegiatan?: string; penerima_wakil?: string; penerima_jabatan?: string }
}): DataKuitansi {
  const { proyek: p, trx: t } = o
  return {
    judul: BUKTI_RESMI.judul, nomorBuku: o.nomorBuku, kodeRekening: t.kode_rekening ?? '', kodeKegiatan: t.kode_kegiatan ?? '',
    dari: BUKTI_RESMI.pembayar(p.nama_sekolah), nominal: t.nominal, terbilang: terbilang(t.nominal),
    untuk: untukPembayaran({ uraian: t.uraian, kode_rekening: t.kode_rekening ?? '', kategori: t.kategori }, p.tahun_anggaran),
    tempatTanggal: tempat(p, t.tanggal), penerima: t.penerima,
    bendahara: orang(o.pejabat, 'bendahara'), wakil: { nama: t.penerima_wakil ?? '', jabatan: t.penerima_jabatan ?? '' },
    mengetahui: `Kepala ${p.nama_sekolah}`, kepala: orang(o.pejabat, 'kepala_sekolah'),
  }
}

// ---------- Laporan Pendahuluan (versi sekolah) ----------
export function susunPendahuluan(o: {
  proyek: Proyek; pejabat: PejabatProyek[]; menu: Menu[]; nilai: Map<string, number>
  danaMasuk: { tanggal: string; nominal: number } | null; pengawas: string | undefined
  /** Jumlah, PPN, pembulatan; kosong bila nilai kontrak = jumlah pekerjaan. */
  rincian?: { label: string; nilai: number }[]; total?: number
}) {
  const p = o.proyek
  const bantuan = bantuanPerKategori(o.menu, o.nilai)
  return {
    identitas: [['Nama Sekolah', p.nama_sekolah], ['NPSN', p.npsn], ['Kab/Kota', p.kabupaten ?? ''], ['Provinsi', p.provinsi ?? '']] as [string, string][],
    bantuan: { ...bantuan, rincian: o.rincian ?? [], total: o.total ?? bantuan.total },
    isian: [
      ['Tanggal Perjanjian Kerja Sama', p.tanggal_pks ? formatTanggal(p.tanggal_pks) : TITIK],
      ['Nomor Perjanjian Kerja Sama', p.nomor_pks || TITIK],
      ['Tanggal dana masuk ke rekening sekolah', o.danaMasuk ? formatTanggal(o.danaMasuk.tanggal) : TITIK],
      ['Dana tahap I', o.danaMasuk ? formatRupiah(o.danaMasuk.nominal) : TITIK],
      ['Lampiran', 'Dokumentasi 0% bangunan'],
    ] as [string, string][],
    ttd: [
      { jabatan: 'Kepala Sekolah', nama: orang(o.pejabat, 'kepala_sekolah').nama },
      { jabatan: 'Ketua P2SP', nama: orang(o.pejabat, 'ketua_p2sp').nama },
      { jabatan: 'Pengawas', nama: o.pengawas ?? '' },
    ],
  }
}

// ---------- Laporan Kemajuan Penyelesaian Pekerjaan (pernyataan KS) ----------
const daftarKalimat = (x: string[]) => (x.length <= 1 ? x.join('') : `${x.slice(0, -1).join(', ')} dan ${x[x.length - 1]}`)
const lingkup = (menu: Menu[]) => urutMenu(menu).filter((m) => m.kategori !== 'persiapan' && m.kategori !== 'management')
  .map((m) => `${LABEL_KATEGORI[m.kategori]} ${m.nama}${Number(m.jumlah) > 1 ? ` (${Number(m.jumlah)} ${m.satuan})` : ''}`)

export function susunKemajuan(o: { proyek: Proyek; pejabat: PejabatProyek[]; menu: Menu[]; dok: Dok; persen: number }) {
  const p = o.proyek
  const tgl = o.dok?.tanggal ?? null
  const ks = orang(o.pejabat, 'kepala_sekolah')
  const persen = `${o.persen.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`
  return {
    nomor: o.dok?.nomor || TITIK,
    pembuka: `Pada hari ini ${tgl ? kalimatTanggal(tgl) : `${TITIK} tanggal ${TITIK} bulan ${TITIK} tahun ${TITIK}`}, yang bertanda tangan di bawah ini:`,
    identitas: [['Nama', ks.nama || TITIK], ['Jabatan', `Kepala Satuan Pendidikan ${p.nama_sekolah}`], ['Alamat', alamatSekolah(p) || TITIK]] as [string, string][],
    pernyataan: [
      `Berdasarkan Surat Keputusan Nomor ${p.nomor_sk || TITIK} dan Perjanjian Kerja Sama Nomor ${p.nomor_pks || TITIK} mendapatkan bantuan Program Revitalisasi Satuan Pendidikan berupa ${daftarKalimat(lingkup(o.menu)) || TITIK} dengan nilai bantuan sebesar ${formatRupiah(p.nilai_bantuan)} (${terbilang(p.nilai_bantuan)}).`,
      `Sampai dengan tanggal ${tgl ? formatTanggal(tgl) : TITIK}, kemajuan penyelesaian pekerjaan Program Revitalisasi Satuan Pendidikan sebesar ${persen}, dengan foto-foto kemajuan pekerjaan sebagaimana terlampir.`,
      'Apabila di kemudian hari atas laporan penyelesaian pekerjaan yang telah dibuat mengakibatkan kerugian negara, maka saya bersedia dituntut penggantian kerugian negara sesuai dengan ketentuan peraturan perundang-undangan.',
    ],
    penutup: 'Demikian Laporan Kemajuan Penyelesaian Pekerjaan ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.',
    tempatTanggal: tempat(p, tgl),
    jabatanTtd: `Kepala ${p.nama_sekolah}`, kepala: ks,
  }
}

// ---------- BAST hasil pekerjaan ----------
export interface Pihak { nama: string; nip: string | null; jabatan: string; alamat: string }

export function susunBast(o: {
  proyek: Proyek; pejabat: PejabatProyek[]; menu: Menu[]; pihak: 'p2sp' | 'dinas'
  nilaiAkhir: { perMenu: Map<string, number>; pekerjaanBaru: number; total: number }
  /** Jumlah, PPN, pembulatan sebelum nilai kontrak akhir (`nilaiAkhir.total`). */
  rincian?: { label: string; nilai: number }[]
  progresMenu: Map<string, number>; progres: number; cco: { nomor: string; tanggal: string } | null; dok: Dok
}) {
  const p = o.proyek
  const alamat = alamatSekolah(p)
  const ketua: Pihak = { ...orang(o.pejabat, 'ketua_p2sp'), jabatan: `Ketua Panitia Pembangunan Satuan Pendidikan (P2SP) ${p.nama_sekolah}`, alamat }
  const ks: Pihak = { ...orang(o.pejabat, 'kepala_sekolah'), jabatan: `Kepala ${p.nama_sekolah}`, alamat }
  // PPK tidak lagi diisi di Pejabat sekolah (Des 2026): nama & NIP ditulis tangan saat tanda tangan
  const ppk: Pihak = { nama: '', nip: null, jabatan: `Pejabat Pembuat Komitmen ${direktoratPemberi(p.jenjang)}`, alamat: '' }
  const [pihak1, pihak2] = o.pihak === 'p2sp' ? [ketua, ks] : [ks, ppk]
  const tgl = o.dok?.tanggal ?? null
  const dasar = [`Surat Keputusan Nomor ${p.nomor_sk || TITIK}`, `Perjanjian Kerja Sama Nomor ${p.nomor_pks || TITIK}`]
  if (o.cco) dasar.push(`Berita Acara Perubahan Pekerjaan (CCO) Nomor ${o.cco.nomor || TITIK} tanggal ${formatTanggal(o.cco.tanggal)}`)
  const selesai = o.progres >= 100
  // Pernyataan "baik dan lengkap" hanya untuk pekerjaan yang benar-benar selesai
  const kondisi = (progres: number | null) => ((progres ?? o.progres) >= 100 ? 'Baik' : 'Belum selesai')
  const baris: { uraian: string; nilai: number; progres: number | null; kondisi: string }[] = urutMenu(o.menu).map((m) => ({
    kondisi: kondisi(o.progresMenu.get(m.id) ?? 0), uraian: `${LABEL_KATEGORI[m.kategori]} · ${m.nama} (${Number(m.jumlah)} ${m.satuan})`, nilai: o.nilaiAkhir.perMenu.get(m.id) ?? 0, progres: o.progresMenu.get(m.id) ?? 0,
  }))
  if (o.nilaiAkhir.pekerjaanBaru) baris.push({ uraian: 'Pekerjaan tambah (CCO)', nilai: o.nilaiAkhir.pekerjaanBaru, progres: null, kondisi: kondisi(null) })
  return {
    judul: 'BERITA ACARA SERAH TERIMA HASIL PEKERJAAN', nomor: o.dok?.nomor || TITIK,
    pembuka: `Pada hari ini ${tgl ? kalimatTanggal(tgl) : `${TITIK} tanggal ${TITIK} bulan ${TITIK} tahun ${TITIK}`}, kami yang bertanda tangan di bawah ini:`,
    pihak1, pihak2,
    dasar: `PIHAK PERTAMA menyerahkan hasil pekerjaan Program Revitalisasi Satuan Pendidikan ${p.nama_sekolah} Tahun Anggaran ${p.tahun_anggaran} kepada PIHAK KEDUA, dan PIHAK KEDUA telah menerima hasil pekerjaan tersebut ${selesai ? 'dalam keadaan baik dan lengkap' : `dengan kemajuan fisik sebesar ${o.progres.toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`}, berdasarkan ${daftarKalimat(dasar)}, dengan rincian sebagai berikut:`,
    baris, rincian: o.rincian ?? [], total: o.nilaiAkhir.total, terbilang: terbilang(o.nilaiAkhir.total),
    penutup: [
      o.pihak === 'p2sp'
        ? 'Sejak Berita Acara ini ditandatangani, pemeliharaan dan pemanfaatan hasil pekerjaan menjadi tanggung jawab PIHAK KEDUA.'
        : 'Sejak Berita Acara ini ditandatangani, hasil pekerjaan dicatat dan dimanfaatkan sesuai ketentuan pengelolaan barang milik negara.',
      'Demikian Berita Acara Serah Terima ini dibuat dengan sebenarnya untuk dipergunakan sebagaimana mestinya.',
    ],
    tempatTanggal: tempat(p, tgl),
  }
}
