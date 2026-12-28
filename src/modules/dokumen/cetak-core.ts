// Panel cetak per peran (ala RumpakaSupervisor): tab jenis laporan, dokumen per tab, dan URL bundel beberapa dokumen.
import type { Jabatan, StatusCcoDok } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'
import { rentangMinggu } from '../pengawasan/progres-core'

export type TabCetak = 'perencanaan' | 'harian' | 'mingguan' | 'bulanan' | 'akhir' | 'surat' | 'keuangan'
export const LABEL_TAB_CETAK: Record<TabCetak, string> = {
  perencanaan: 'Perencanaan', harian: 'Harian', mingguan: 'Mingguan', bulanan: 'Bulanan', akhir: 'Akhir', surat: 'Surat & BA', keuangan: 'Keuangan',
}
const URUT: TabCetak[] = ['perencanaan', 'harian', 'mingguan', 'bulanan', 'akhir', 'surat', 'keuangan']
const MILIK: Record<TabCetak, Jabatan[]> = {
  perencanaan: ['perencana'], harian: ['pengawas'], mingguan: ['pengawas'], bulanan: ['pengawas', 'admin'], akhir: ['pengawas'], surat: ['pengawas', 'admin'], keuangan: ['admin'],
}
/** Periode yang dipilih di tab: tanggal harian, minggu, bulan (YYYY-MM). */
export const PERIODE_TAB: Partial<Record<TabCetak, 'tanggal' | 'minggu' | 'bulan'>> = { harian: 'tanggal', mingguan: 'minggu', bulanan: 'bulan', keuangan: 'bulan' }

export function daftarTabCetak(o: { teamLeader: boolean; jabatan: Jabatan[]; intip?: boolean }): TabCetak[] {
  if (o.teamLeader || o.intip) return URUT
  return URUT.filter((t) => MILIK[t].some((j) => o.jabatan.includes(j)))
}

export interface Periode {
  tanggal: string
  /** Minggu yang ikut bundel (boleh lebih dari satu). */
  minggu: number[]
  bulan: string
  cco: { id: string; nomor: string; status: StatusCcoDok }[]
  tanggalMulai?: string | null
  /** Jumlah minggu proyek (lampiran mingguan di tab Bulanan dan Akhir). */
  jumlahMinggu?: number
  /** Tanggal yang sudah punya laporan harian. */
  harian?: string[]
}
/** Satu lembar pratinjau. `kunci` = pilihan di Isi bundel PDF (satu pilihan bisa menghasilkan banyak lembar). */
export interface DokCetak {
  id: string
  kunci: string
  grup: string
  /** Teks pilihan di Isi bundel PDF. */
  label: string
  /** Judul lembar di pratinjau. */
  judul: string
  /** Path relatif terhadap /proyek/:id/. */
  path: string
  /** false = tidak dicentang sejak awal. */
  bawaan: boolean
}

type Isi = [kunci: string, label: string, path: string, opsi?: { bawaan?: boolean; judul?: string; id?: string }]
const susun = (grup: string, isi: Isi[]): DokCetak[] =>
  isi.map(([kunci, label, path, o]) => ({ id: o?.id ?? kunci, kunci, grup, label, judul: o?.judul ?? label, path, bawaan: o?.bawaan ?? true }))

const mingguanP2sp = (minggu: number[]): Isi[] =>
  minggu.map((m) => ['mingguan', 'Laporan mingguan (P2SP)', `cetak/mingguan/${m}`, { id: `mingguan-${m}`, judul: `Laporan mingguan ke-${m} (P2SP)`, bawaan: false }])

function satuMinggu(m: number, p: Periode): DokCetak[] {
  const rg = p.tanggalMulai ? rentangMinggu(p.tanggalMulai, m) : null
  const hari = rg ? (p.harian ?? []).filter((t) => t >= rg.mulai && t <= rg.selesai).sort() : []
  const ke = (judul: string) => ({ id: `${judul}-${m}`, judul: `${judul}, minggu ke-${m}` })
  return [
    ...susun('Laporan', [
      ['sampul', 'Sampul', `cetak/sampul/mingguan/${m}`, ke('Sampul')],
      ['pengantar', 'Surat pengantar', `cetak/pengantar/mingguan/${m}`, ke('Surat pengantar')],
      ['mingguan', 'Laporan mingguan (P2SP)', `cetak/mingguan/${m}`, { id: `mingguan-${m}`, judul: `Laporan mingguan ke-${m} (P2SP)` }],
      ['fasilitator', 'Laporan mingguan (fasilitator)', `cetak/mingguan/${m}/fasilitator?bagian=ringkasan`, { id: `fasilitator-${m}`, judul: `Laporan mingguan ke-${m} (fasilitator)` }],
      ['kurva-s', 'Kurva S', rg ? `cetak/kurva-s?sampai=${rg.selesai}` : 'cetak/kurva-s', ke('Kurva S')],
    ]),
    ...susun('Lampiran', [
      ...hari.map((t): Isi => ['harian-fasilitator', 'Laporan harian (fasilitator)', `cetak/mingguan/${m}/fasilitator?harian=${t}`, { id: `harian-fasilitator-${t}`, judul: `Laporan harian ${formatTanggal(t)} (fasilitator)` }]),
      ...hari.map((t): Isi => ['harian', 'Laporan harian (P2SP)', `cetak/harian/${t}`, { id: `harian-${t}`, judul: `Laporan harian ${formatTanggal(t)} (P2SP)`, bawaan: false }]),
      ['rekap-bahan', 'Rekap bahan dan alat', `cetak/rekap-bahan/mingguan/${m}`, ke('Rekap bahan dan alat')],
      ['foto', 'Dokumentasi foto', `cetak/foto/mingguan/${m}`, ke('Dokumentasi foto')],
    ]),
  ]
}

/** Minggu proyek yang beririsan dengan satu bulan (YYYY-MM). */
export function mingguDalamBulan(tanggalMulai: string, jumlah: number, bulan: string): number[] {
  return Array.from({ length: jumlah }, (_, i) => i + 1).filter((m) => {
    const r = rentangMinggu(tanggalMulai, m)
    return r.mulai.slice(0, 7) <= bulan && r.selesai.slice(0, 7) >= bulan
  })
}

/** Lembar satu tab, urut cetak. Tab berperiode kosong bila periodenya belum ada. */
export function dokumenTab(tab: TabCetak, p: Periode, o: { kerusakan?: { id: string; label: string }[]; kerusakanLama?: boolean } = {}): DokCetak[] {
  switch (tab) {
    case 'perencanaan': return [
      ...susun('Dokumen', [
        ['sampul', 'Sampul', 'cetak/sampul/perencanaan/semua'],
        ['rab', 'RAB, analisa & rekap', 'cetak/rab'], ['boq', 'BOQ', 'cetak/boq'], ['rks', 'RKS', 'cetak/rks'],
        // Penarikan dana per minggu dikeluarkan dari daftar atas permintaan tim (Des 2026); halamannya tetap bisa dibuka lewat alamatnya
        ['rpd', 'RPD (penggunaan dana)', 'cetak/rpd'],
        ['kurva-s', 'Kurva S rencana (standar)', 'cetak/kurva-s'], ['kurva-s-klasik', 'Jadwal pelaksanaan (kurva S klasik)', 'cetak/kurva-s?templat=klasik'],
      ]),
      ...susun('Pelengkap', [
        ...(o.kerusakan ?? []).map((f): Isi => ['kerusakan', 'Penilaian kerusakan bangunan', `cetak/kerusakan/${f.id}`, { id: `kerusakan-${f.id}`, judul: `Penilaian kerusakan ${f.label}` }]),
        ...(o.kerusakanLama ? [['kerusakan-lama', 'Penilaian kerusakan (form lama)', 'cetak/kerusakan-lama'] as Isi] : []),
        ['papan-nama', 'Papan nama', 'cetak/papan-nama'],
      ]),
    ]
    case 'harian': return p.tanggal ? [
      ...susun('Laporan', [['harian', 'Laporan harian', `cetak/harian/${p.tanggal}`]]),
      ...susun('Lampiran', [['foto', 'Dokumentasi foto', `cetak/foto/harian/${p.tanggal}`, { bawaan: false }]]),
    ] : []
    case 'mingguan': return [...p.minggu].sort((a, b) => a - b).flatMap((m) => satuMinggu(m, p))
    case 'bulanan': return p.bulan ? [
      ...susun('Laporan', [
        ['sampul', 'Sampul', `cetak/sampul/bulanan/${p.bulan}`], ['pengantar', 'Surat pengantar', `cetak/pengantar/bulanan/${p.bulan}`],
        ['bulanan', 'Laporan bulanan', `cetak/bulanan/${p.bulan}`], ['kurva-s', 'Kurva S', `cetak/kurva-s?sampai=${akhirBulan(p.bulan)}`],
      ]),
      ...susun('Lampiran', [
        ...(p.tanggalMulai ? mingguanP2sp(mingguDalamBulan(p.tanggalMulai, p.jumlahMinggu ?? 0, p.bulan)) : []),
        ['rekap-bahan', 'Rekap bahan dan alat', `cetak/rekap-bahan/bulanan/${p.bulan}`], ['foto', 'Dokumentasi foto', `cetak/foto/bulanan/${p.bulan}`],
      ]),
    ] : []
    case 'akhir': return [
      ...susun('Laporan', [
        ['sampul', 'Sampul', 'cetak/sampul/akhir/semua'], ['pengesahan', 'Lembar pengesahan', 'cetak/pengesahan'], ['daftar-isi', 'Daftar isi', 'cetak/daftar-isi'],
        ['pendahuluan', 'Laporan pendahuluan 0% (foto 0%)', 'cetak/pendahuluan'], ['kemajuan-50', 'Laporan kemajuan 50% (foto 0–50%)', 'cetak/kemajuan-50'],
        ['akhir-100', 'Laporan akhir 100% (foto 0–100%)', 'cetak/akhir-100'], ['kurva-s', 'Kurva S', 'cetak/kurva-s'],
      ]),
      ...susun('Lampiran', [
        ...(p.tanggalMulai ? mingguanP2sp(Array.from({ length: p.jumlahMinggu ?? 0 }, (_, i) => i + 1)) : []),
        ['foto', 'Dokumentasi foto', 'cetak/foto/akhir/semua', { bawaan: false }],
      ]),
    ]
    case 'surat': return [
      ...susun('Berita acara', [
        ['mc0', 'BA MC 0%', 'cetak/mc0'],
        ...p.cco.filter((c) => c.status !== 'draf').map((c): Isi => [`cco-${c.id}`, `BA CCO ${c.nomor || 'tanpa nomor'}${c.status === 'usulan' ? ' (usulan)' : ''}`, `cetak/cco/${c.id}`]),
        ['bast-p2sp', 'BAST P2SP → Kepala Sekolah', 'cetak/sekolah/bast/p2sp'], ['bast-dinas', 'BAST Kepala Sekolah → PPK', 'cetak/sekolah/bast/dinas'],
      ]),
      ...susun('Laporan sekolah', [
        ['sekolah-pendahuluan', 'Laporan pendahuluan (sekolah)', 'cetak/sekolah/pendahuluan'], ['sekolah-kemajuan', 'Laporan kemajuan (sekolah)', 'cetak/sekolah/kemajuan'],
      ]),
    ]
    case 'keuangan': return [
      ...susun('Buku', [
        ...(p.bulan ? (['bku', 'tunai', 'bank', 'pajak'] as const).map((j): Isi => [j, { bku: 'Buku kas umum', tunai: 'Buku kas tunai', bank: 'Buku bank', pajak: 'Buku pajak' }[j], `keuangan/cetak/buku/${j}/${p.bulan}`]) : []),
        ['material', 'Buku material', 'keuangan/cetak/material'],
        ...(p.bulan ? [['semua-kuitansi', 'Semua kuitansi bulan ini', `keuangan/cetak/semua-kuitansi/${p.bulan}`] as Isi] : []),
      ]),
      ...susun('Laporan', [
        ...(p.bulan ? [['upah', 'Upah & HOK', `keuangan/cetak/upah/${p.bulan}`] as Isi] : []),
        ['kebutuhan', 'Kebutuhan material & HOK', 'cetak/kebutuhan'], ['anggaran', 'Laporan sesuai anggaran', 'keuangan/cetak/anggaran'], ['lpj', 'LPJ keuangan', 'keuangan/cetak/lpj'],
      ]),
    ]
  }
}

/** Hari terakhir satu bulan (YYYY-MM) dalam ISO. */
export function akhirBulan(bulan: string): string {
  const [y, m] = bulan.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}

/** Pilihan di Isi bundel PDF per kelompok, urut kemunculan. */
export function pilihanBundel(dok: DokCetak[]): { grup: string; pilihan: { kunci: string; label: string }[] }[] {
  const hasil: { grup: string; pilihan: { kunci: string; label: string }[] }[] = []
  for (const d of dok) {
    if (hasil.some((g) => g.pilihan.some((x) => x.kunci === d.kunci))) continue
    let g = hasil.find((x) => x.grup === d.grup)
    if (!g) hasil.push((g = { grup: d.grup, pilihan: [] }))
    g.pilihan.push({ kunci: d.kunci, label: d.label })
  }
  return hasil
}

/** Lembar yang dicentang. `centang` = ubahan pengguna per "tab|kunci"; tanpa ubahan memakai bawaan. */
export function lembarTerpilih(tab: TabCetak, dok: DokCetak[], centang: Record<string, boolean>): DokCetak[] {
  const pilih = dok.filter((d) => centang[`${tab}|${d.kunci}`] ?? d.bawaan)
  const isi = [...new Set(pilih.filter((d) => d.kunci !== 'sampul' && d.kunci !== 'daftar-isi').map((d) => d.label))]
  return pilih.map((d) => (d.kunci === 'daftar-isi' ? { ...d, path: `${d.path}?${new URLSearchParams(isi.map((x) => ['isi', x]))}` } : d))
}

export function urlBundel(proyekId: string, judul: string, path: string[]): string {
  const q = new URLSearchParams({ judul })
  for (const p of path) q.append('d', p)
  return `/proyek/${proyekId}/cetak/bundel?${q.toString()}`
}
