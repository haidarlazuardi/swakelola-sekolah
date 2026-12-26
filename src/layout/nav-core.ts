// Navigasi ala RumpakaSupervisor: tab dock bawah per proyek, tab aktif dari rute, aksi tombol + per jabatan.
import type { Jabatan } from '../lib/db-types'

export type TabDock = 'dashboard' | 'rab' | 'backup' | 'kerusakan' | 'analisa' | 'kurva' | 'laporan' | 'harian' | 'mingguan' | 'galeri' | 'kontrak' | 'keuangan' | 'pbj' | 'logistik' | 'cetak'
/** lihatSaja: tampil hanya karena "intip pekerjaan peran lain" (bukan jabatan sendiri). */
export interface SubDock { label: string; ket?: string; ke: string; lihatSaja?: boolean }
/** pendek: label di dock HP bila label lengkapnya tidak muat. */
/** lipatHp: di HP pindah ke menu titik tiga supaya tab lain muat terbaca. */
export interface ItemDock { lipatHp?: boolean; tab: TabDock; label: string; pendek?: string; ke: string; sub?: SubDock[]; lihatSaja?: boolean }
export interface PeranMenu { teamLeader: boolean; jabatan: Jabatan[]; intip?: boolean }

export function proyekDariPath(path: string): string | null {
  const m = /^\/proyek\/([^/]+)/.exec(path)
  return m && m[1] !== 'baru' ? m[1] : null
}

/** `alamat` = path, boleh dengan query: daftar minggu tinggal di /harian?mode=mingguan. */
export function tabAktif(alamat: string): TabDock | null {
  const [path, kueri = ''] = alamat.split('?')
  const id = proyekDariPath(path)
  if (!id) return null
  const s = path.slice(`/proyek/${id}`.length) || '/'
  if (s === '/' || s.startsWith('/info')) return 'dashboard'
  if (/^\/analisa\b/.test(s)) return 'analisa'
  if (/^\/jadwal\b|^\/cetak\/kurva-s\b/.test(s)) return 'kurva'
  if (/^\/kerusakan\b|^\/cetak\/kerusakan\b/.test(s)) return 'kerusakan'
  if (/^\/rab\/backup\b/.test(s)) return 'backup'
  if (/^\/rab\b|^\/cetak\/(rab|boq|rpd|rpd-mingguan|rks)\b/.test(s)) return 'rab'
  if (/^\/galeri\b/.test(s)) return 'galeri'
  if (/^\/harian\/minggu\b/.test(s) || (/^\/harian\b/.test(s) && new URLSearchParams(kueri).get('mode') === 'mingguan')) return 'mingguan'
  if (/^\/harian\b|^\/cetak\/harian\b/.test(s)) return 'harian'
  if (/^\/(mc0|cco|backup)\b|^\/cetak\/(mc0|cco|backup)\b/.test(s)) return 'kontrak'
  if (/^\/pbj\b/.test(s)) return 'pbj'
  if (/^\/logistik\b|^\/cetak\/logistik\b/.test(s)) return 'logistik'
  if (/^\/(keuangan|kebutuhan)\b|^\/cetak\/kebutuhan\b/.test(s)) return 'keuangan'
  if (/^\/(laporan|cetak)\b/.test(s)) return 'cetak'
  return null
}

/** Tab dock menyala bila halaman sekarang miliknya, atau milik salah satu isi grupnya. */
export function tabDockAktif(item: ItemDock, aktif: TabDock | null): boolean {
  if (!aktif) return false
  return item.tab === aktif || !!item.sub?.some((s) => tabAktif(s.ke) === aktif)
}

/** Satu-satunya tab dock yang menyala: pemilik langsung halaman itu, kalau tidak ada grup pertama yang memuatnya; -1 = tidak ada. */
export function indeksAktif(menu: ItemDock[], aktif: TabDock | null): number {
  if (!aktif) return -1
  const langsung = menu.findIndex((t) => t.tab === aktif)
  return langsung >= 0 ? langsung : menu.findIndex((t) => tabDockAktif(t, aktif))
}

type Pemilik = Jabatan | 'semua'
interface SubDef extends SubDock { milik: Pemilik | Jabatan[] }
interface TabDef { tab: TabDock; label: string; pendek?: string; ke: string; milik?: Pemilik; sub?: SubDef[] }

/** Susunan gabungan (Team Leader, tanpa peran, atau lebih dari satu jabatan). */
function menuGabungan(id: string): TabDef[] {
  const d = `/proyek/${id}`
  return [
    { tab: 'dashboard', label: 'Dashboard', ke: d, milik: 'semua' },
    { tab: 'rab', label: 'RAB', ke: `${d}/rab`, sub: [
      { label: 'RAB', ket: 'susun & kunci', ke: `${d}/rab`, milik: ['perencana', 'pengawas'] },
      { label: 'Analisa', ket: 'harga dasar & analisa', ke: `${d}/analisa`, milik: 'perencana' },
      { label: 'Kurva S', ket: 'jadwal rencana', ke: `${d}/jadwal`, milik: 'perencana' },
      { label: 'Analisis kerusakan', ke: `${d}/kerusakan`, milik: 'perencana' },
    ] },
    { tab: 'backup', label: 'Backup volume', pendek: 'Volume', ke: `${d}/rab/backup`, milik: 'perencana' },
    { tab: 'laporan', label: 'Laporan', ke: `${d}/harian`, sub: [
      { label: 'Harian', ket: 'progres per tanggal', ke: `${d}/harian`, milik: 'pengawas' },
      { label: 'Mingguan', ket: 'progres per minggu', ke: `${d}/harian?mode=mingguan`, milik: 'pengawas' },
      { label: 'Galeri foto', ke: `${d}/galeri`, milik: 'pengawas' },
    ] },
    { tab: 'kontrak', label: 'Kontrak', ke: `${d}/mc0`, sub: [
      { label: 'MC 0%', ke: `${d}/mc0`, milik: 'pengawas' },
      { label: 'Backup volume', ket: 'ukuran lapangan per segmen', ke: `${d}/backup`, milik: 'pengawas' },
      { label: 'CCO / adendum', ke: `${d}/cco`, milik: 'pengawas' },
      { label: 'Revisi jadwal', ket: 'usulkan ke Team Leader', ke: `${d}/jadwal`, milik: 'pengawas' },
    ] },
    { tab: 'keuangan', label: 'Keuangan', pendek: 'Uang', ke: `${d}/keuangan`, sub: [
      { label: 'Transaksi & buku', ke: `${d}/keuangan`, milik: 'admin' },
      { label: 'PBJ', ket: 'tujuh bukti per pembelian', ke: `${d}/pbj`, milik: 'admin' },
      { label: 'Logistik', ket: 'material masuk & keluar', ke: `${d}/logistik`, milik: 'admin' },
      { label: 'Kebutuhan material & HOK', ke: `${d}/kebutuhan`, milik: 'admin' },
      { label: 'Cetak buku & kuitansi', ke: `${d}/keuangan/cetak`, milik: 'admin' },
    ] },
    { tab: 'cetak', label: 'Cetak', ke: `${d}/laporan`, milik: 'semua' },
  ]
}

/** Susunan satu peran: pekerjaan utama peran itu langsung di menu bawah. */
function menuPeran(id: string, j: Jabatan): ItemDock[] | null {
  const d = `/proyek/${id}`
  const dash: ItemDock = { tab: 'dashboard', label: 'Dashboard', ke: d }
  const cetak: ItemDock = { tab: 'cetak', label: 'Cetak', ke: `${d}/laporan` }
  if (j === 'perencana') return [dash,
    { tab: 'rab', label: 'RAB', ke: `${d}/rab` },
    { tab: 'backup', label: 'Backup volume', pendek: 'Volume', ke: `${d}/rab/backup` },
    { tab: 'analisa', label: 'Analisa', ke: `${d}/analisa` },
    { tab: 'kerusakan', label: 'Kerusakan', pendek: 'Rusak', ke: `${d}/kerusakan` },
    { tab: 'kurva', label: 'Kurva S', ke: `${d}/jadwal` },
    cetak]
  // pengawas mengecek dan mengunci RAB, jadi RAB selalu ada di menunya
  if (j === 'pengawas') return [{ ...dash, pendek: 'Dasbor' },
    { tab: 'rab', label: 'RAB', ke: `${d}/rab` },
    { tab: 'harian', label: 'Harian', ke: `${d}/harian` },
    { tab: 'mingguan', label: 'Mingguan', ke: `${d}/harian?mode=mingguan` },
    { tab: 'galeri', label: 'Galeri', ke: `${d}/galeri` },
    { tab: 'kontrak', label: 'Kontrak', ke: `${d}/mc0`, sub: [
      { label: 'MC 0%', ke: `${d}/mc0` },
      { label: 'Backup volume', ket: 'ukuran lapangan per segmen', ke: `${d}/backup` },
      { label: 'CCO / adendum', ke: `${d}/cco` },
      { label: 'Revisi jadwal', ket: 'usulkan ke Team Leader', ke: `${d}/jadwal` },
    ] },
    { ...cetak, lipatHp: true }]
  if (j === 'admin') return [dash,
    { tab: 'keuangan', label: 'Keuangan', ke: `${d}/keuangan`, sub: [
      { label: 'Transaksi & buku', ke: `${d}/keuangan` },
      { label: 'Kebutuhan material & HOK', ke: `${d}/kebutuhan` },
      { label: 'Cetak buku & kuitansi', ke: `${d}/keuangan/cetak` },
    ] },
    { tab: 'pbj', label: 'PBJ', ke: `${d}/pbj` },
    { tab: 'logistik', label: 'Logistik', ke: `${d}/logistik` },
    cetak]
  return null
}

/**
 * Menu dock. Satu jabatan (tanpa intip) → susunan peran. Team Leader, tanpa peran, atau lebih dari satu jabatan →
 * susunan gabungan berisi grup yang dimiliki; dengan `intip`, grup peran lain ikut tampil bertanda "lihat saja".
 * Grup yang tinggal satu isi jadi tautan langsung.
 */
export function menuDock(id: string, o?: PeranMenu): ItemDock[] {
  const jabatan = [...new Set(o?.jabatan ?? [])]
  if (o && !o.teamLeader && !o.intip && jabatan.length === 1) {
    const peran = menuPeran(id, jabatan[0])
    if (peran) return peran
  }
  const semua = !o || o.teamLeader
  const punya = (m: Pemilik | Jabatan[]) => semua || m === 'semua' || (Array.isArray(m) ? m : [m]).some((x) => jabatan.includes(x as Jabatan))
  const hasil: ItemDock[] = []
  for (const t of menuGabungan(id)) {
    const dasar = { tab: t.tab, label: t.label, ...(t.pendek ? { pendek: t.pendek } : {}) }
    if (!t.sub) {
      if (punya(t.milik ?? 'semua')) hasil.push({ ...dasar, ke: t.ke })
      else if (o?.intip) hasil.push({ ...dasar, ke: t.ke, lihatSaja: true })
      continue
    }
    const sub: SubDock[] = t.sub.flatMap(({ milik, ...s }) =>
      punya(milik) ? [s] : o?.intip ? [{ ...s, lihatSaja: true }] : [])
    if (!sub.length) continue
    if (sub.length === 1) hasil.push({ ...dasar, ke: sub[0].ke, ...(sub[0].lihatSaja ? { lihatSaja: true } : {}) })
    else hasil.push({ ...dasar, ke: t.ke, sub })
  }
  return hasil
}

/** Menu mengikuti urutan pilihan pengguna; tab yang belum pernah diatur tetap di belakang tetangga bawaannya. */
export function urutkanDock(menu: ItemDock[], urutan: TabDock[]): ItemDock[] {
  const hasil = urutan.flatMap((t) => menu.find((m) => m.tab === t) ?? [])
  menu.forEach((m, i) => {
    if (urutan.includes(m.tab)) return
    hasil.splice(i === 0 ? 0 : hasil.indexOf(menu[i - 1]) + 1, 0, m)
  })
  return hasil
}

/** Geser satu tab ke kiri (-1) atau kanan (+1). Tab peran lain yang sedang tidak tampil tetap diingat di belakang. */
export function geserDock(menu: ItemDock[], tab: TabDock, arah: -1 | 1, urutan: TabDock[]): TabDock[] {
  const t = menu.map((m) => m.tab)
  const i = t.indexOf(tab), j = i + arah
  if (i >= 0 && j >= 0 && j < t.length) [t[i], t[j]] = [t[j], t[i]]
  return [...t, ...urutan.filter((x) => !t.includes(x))]
}

/** kamera: langsung membuka kamera; hasilnya dibawa ke galeri untuk diberi keterangan. */
export interface AksiCepat { label: string; ke: string; kamera?: boolean }

/** Tombol + hanya untuk pengawas (pekerjaan lapangan yang berulang); peran lain tanpa tombol +. */
export function aksiCepat(o: { teamLeader: boolean; jabatan: Jabatan[] }, id: string, mingguSekarang: number | null = null): AksiCepat[] | null {
  if (!o.jabatan.includes('pengawas')) return null
  const d = `/proyek/${id}`
  return [
    { label: 'Ambil foto', ke: `${d}/galeri`, kamera: true },
    { label: 'Isi harian hari ini', ke: `${d}/harian?isi=hari-ini` },
    ...(mingguSekarang ? [{ label: 'Isi minggu ini', ke: `${d}/harian/minggu/${mingguSekarang}` }] : []),
  ]
}

const HALAMAN_INDUK = ['rab', 'analisa', 'kebutuhan', 'jadwal', 'kerusakan', 'harian', 'galeri', 'dokumen', 'riwayat', 'mc0', 'backup', 'cco', 'keuangan', 'pbj', 'logistik', 'laporan', 'info']

/** Halaman cetak satu modul → halaman modul itu di proyek lain (cetak/harian/… → harian). */
const INDUK_CETAK: Record<string, string> = {
  harian: 'harian', rab: 'rab', kebutuhan: 'kebutuhan', boq: 'rab', rpd: 'rab', rks: 'rab', kerusakan: 'kerusakan', 'kerusakan-lama': 'kerusakan',
  'kurva-s': 'jadwal', 'rpd-mingguan': 'rab', mc0: 'mc0', cco: 'cco', logistik: 'logistik',
}

/** Rute saat proyek diganti dari sidebar: halaman sejenis di proyek lain; halaman rincian/cetak kembali ke induknya. */
export function pindahProyek(path: string, idBaru: string): string {
  const id = proyekDariPath(path)
  const d = `/proyek/${idBaru}`
  if (!id) return d
  const seg = path.slice(`/proyek/${id}`.length).split('/').filter(Boolean)
  if (!seg.length) return d
  if (seg[0] === 'rab' && seg[1] === 'backup') return `${d}/rab/backup`
  if (HALAMAN_INDUK.includes(seg[0])) return `${d}/${seg[0]}`
  if (seg[0] === 'cetak') return `${d}/${INDUK_CETAK[seg[1]] ?? 'laporan'}`
  return d
}

/** Judul tab peramban: halaman, sekolah, lalu nama aplikasi, supaya banyak tab bisa dibedakan. */
export function judulTab(alamat: string, namaProyek: string | undefined): string {
  const [path] = alamat.split('?')
  const APP = 'Revitalisasi Sekolah'
  if (proyekDariPath(path)) {
    const jejak = jejakNav(alamat, namaProyek ?? 'Proyek')
    const halaman = jejak.length > 2 ? jejak.slice(2).map((j) => j.label).reverse().join(', ') : 'Dashboard'
    return [halaman, namaProyek, APP].filter(Boolean).join(' · ')
  }
  const halaman = path === '/' ? 'Beranda' : path === '/proyek' ? 'Semua proyek' : path === '/proyek/baru' ? 'Proyek baru'
    : path.startsWith('/pustaka') ? 'Master Analisa & Harga Satuan' : path === '/anggota' ? 'Pengaturan tim' : path === '/tim' ? 'Tim dan tugas' : path === '/keuangan' ? 'Keuangan Team Leader' : ''
  return [halaman, APP].filter(Boolean).join(' · ')
}

/** Satu langkah breadcrumb; tanpa `ke` = halaman sekarang. */
export interface Jejak { label: string; ke?: string }

const LABEL_HALAMAN: Record<string, string> = {
  info: 'Data sekolah', rab: 'RAB', kerusakan: 'Analisis kerusakan', analisa: 'Analisa', jadwal: 'Kurva S', harian: 'Laporan harian',
  galeri: 'Galeri foto', mc0: 'MC 0%', backup: 'Backup volume', cco: 'CCO / adendum', keuangan: 'Keuangan', pbj: 'PBJ',
  logistik: 'Logistik', kebutuhan: 'Kebutuhan material & HOK', laporan: 'Cetak', dokumen: 'Dokumen', riwayat: 'Riwayat',
}
const LABEL_CETAK: Record<string, string> = {
  rab: 'RAB', boq: 'BOQ', rpd: 'RPD', 'rpd-mingguan': 'RPD mingguan', rks: 'RKS', kerusakan: 'Analisis kerusakan', 'kerusakan-lama': 'Analisis kerusakan (form lama)', 'kurva-s': 'Kurva S',
  harian: 'Laporan harian', mingguan: 'Laporan mingguan', mc0: 'MC 0%', cco: 'CCO', backup: 'Backup volume', kebutuhan: 'Kebutuhan material',
  logistik: 'Logistik', sekolah: 'Dokumen sekolah', bundel: 'Bundel laporan',
  sampul: 'Sampul', pengantar: 'Surat pengantar', pengesahan: 'Lembar pengesahan', 'daftar-isi': 'Daftar isi',
  'rekap-bahan': 'Rekap bahan dan alat', foto: 'Dokumentasi foto',
}
const judul = (s: string) => { const t = decodeURIComponent(s).replace(/-/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1) }

/** Breadcrumb halaman proyek: Semua proyek › nama proyek › halaman › sub-halaman. Di luar proyek kosong. */
export function jejakNav(alamat: string, namaProyek: string): Jejak[] {
  const [path] = alamat.split('?')
  const id = proyekDariPath(path)
  if (!id) return []
  const d = `/proyek/${id}`
  const [a, b, c] = path.slice(d.length).split('/').filter(Boolean)
  const awal: Jejak[] = [{ label: 'Semua proyek', ke: '/proyek' }]
  if (!a) return [...awal, { label: namaProyek }]
  awal.push({ label: namaProyek, ke: d })
  if (a === 'cetak') {
    const induk: Jejak = { label: 'Cetak', ke: `${d}/laporan` }
    return b ? [...awal, induk, { label: LABEL_CETAK[b] ?? judul(b) }] : [...awal, { label: 'Cetak' }]
  }
  const mingguan = tabAktif(alamat) === 'mingguan'
  const label = mingguan ? 'Laporan mingguan' : LABEL_HALAMAN[a] ?? judul(a)
  if (!b) return [...awal, { label }]
  const induk: Jejak = { label, ke: `${d}/${a}${mingguan ? '?mode=mingguan' : ''}` }
  const anak = a === 'rab' && b === 'backup' ? 'Backup volume rencana'
    : a === 'harian' && b === 'minggu' ? `Minggu ${c ?? ''}`.trim()
    : a === 'galeri' && b === 'peta' ? 'Peta foto'
    : a === 'keuangan' && b === 'cetak' ? 'Cetak buku & kuitansi'
    : a === 'analisa' ? 'Pustaka'
    : 'Rincian'
  return [...awal, induk, { label: anak }]
}
