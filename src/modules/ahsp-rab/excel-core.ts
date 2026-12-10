// Membaca template Excel pustaka & RAB dari baris mentah (murni, tanpa ExcelJS). Galat dilaporkan per baris Excel.
import type { JenisSumberDaya, KategoriMenu } from '../../lib/db-types'
import { keRupiah, parseDes, type Des } from './desimal'

export const KOLOM_TEMPLATE = {
  SUMBER_DAYA: ['Kode', 'Uraian', 'Jenis', 'Satuan', 'Harga'],
  AHSP: ['Kode AHSP', 'Uraian', 'Satuan', 'Kode Sumber Daya', 'Koefisien'],
  RAB: ['Kategori', 'Menu', 'Jumlah Menu', 'Satuan Menu', 'Kode AHSP', 'Uraian', 'Satuan', 'Volume', 'Harga Lumpsum'],
} as const satisfies Record<'SUMBER_DAYA' | 'AHSP' | 'RAB', readonly string[]>

export interface Galat {
  baris: number
  pesan: string
}
export interface Hasil<T> {
  data: T
  galat: Galat[]
}

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
const teks = (v: unknown) => String(v ?? '').trim()
const kosong = (r: readonly unknown[]) => r.every((v) => teks(v) === '')

const JENIS: Record<string, JenisSumberDaya> = {
  bahan: 'bahan', material: 'bahan',
  upah: 'upah', tenaga: 'upah', 'tenaga kerja': 'upah',
  alat: 'alat', peralatan: 'alat',
}
const KATEGORI: Record<string, KategoriMenu> = {
  persiapan: 'persiapan',
  'bangun baru': 'bangun_baru', bangun_baru: 'bangun_baru',
  rehab: 'rehabilitasi', rehabilitasi: 'rehabilitasi',
  perabot: 'perabot',
}

/** Petakan judul kolom → indeks; galat baris 1 untuk kolom yang hilang. */
function petaKolom(rows: readonly (readonly unknown[])[], kolom: readonly string[]): { idx: Record<string, number>; galat: Galat[] } {
  const kepala = (rows[0] ?? []).map(norm)
  const idx: Record<string, number> = {}
  const galat: Galat[] = []
  for (const k of kolom) {
    const i = kepala.indexOf(norm(k))
    if (i < 0) galat.push({ baris: 1, pesan: `Kolom '${k}' tidak ditemukan` })
    else idx[k] = i
  }
  return { idx, galat }
}

function* barisIsi(rows: readonly (readonly unknown[])[]) {
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] ?? []
    if (!kosong(r)) yield { r, no: i + 1 }
  }
}

export interface SumberDayaImpor {
  kode: string
  nama: string
  jenis: JenisSumberDaya
  satuan: string
  harga: bigint
}

export function parseSumberDaya(rows: readonly (readonly unknown[])[]): Hasil<SumberDayaImpor[]> {
  const { idx, galat } = petaKolom(rows, KOLOM_TEMPLATE.SUMBER_DAYA)
  if (galat.length) return { data: [], galat }
  const data: SumberDayaImpor[] = []
  const lihat = new Set<string>()
  for (const { r, no } of barisIsi(rows)) {
    const kode = teks(r[idx.Kode])
    const jenisTeks = teks(r[idx.Jenis])
    const jenis = JENIS[norm(jenisTeks)]
    const hargaMentah = r[idx.Harga]
    const harga = parseDes(typeof hargaMentah === 'number' ? hargaMentah : teks(hargaMentah))
    const g0 = galat.length
    if (!kode) galat.push({ baris: no, pesan: 'Kode wajib diisi' })
    else if (lihat.has(kode)) galat.push({ baris: no, pesan: `Kode ${kode} ganda` })
    if (!teks(r[idx.Uraian])) galat.push({ baris: no, pesan: 'Uraian wajib diisi' })
    if (!jenis) galat.push({ baris: no, pesan: `Jenis '${jenisTeks}' tidak dikenal (bahan, upah, alat)` })
    if (!teks(r[idx.Satuan])) galat.push({ baris: no, pesan: 'Satuan wajib diisi' })
    if (harga === null || harga < 0n) galat.push({ baris: no, pesan: `Harga '${teks(hargaMentah)}' tidak terbaca` })
    if (kode) lihat.add(kode)
    if (galat.length === g0) {
      data.push({ kode, nama: teks(r[idx.Uraian]), jenis: jenis!, satuan: teks(r[idx.Satuan]), harga: keRupiah(harga!) })
    }
  }
  return { data, galat }
}

export interface AhspImpor {
  kode: string
  uraian: string
  satuan: string
  komponen: { kode_sumber_daya: string; koefisien: Des }[]
}

export function parseAhsp(rows: readonly (readonly unknown[])[], kodeSumberDaya: Set<string>): Hasil<AhspImpor[]> {
  const { idx, galat } = petaKolom(rows, KOLOM_TEMPLATE.AHSP)
  if (galat.length) return { data: [], galat }
  const peta = new Map<string, AhspImpor>()
  for (const { r, no } of barisIsi(rows)) {
    const kode = teks(r[idx['Kode AHSP']])
    const kodeSd = teks(r[idx['Kode Sumber Daya']])
    const koefMentah = r[idx.Koefisien]
    const koef = parseDes(typeof koefMentah === 'number' ? koefMentah : teks(koefMentah))
    if (!kode) {
      galat.push({ baris: no, pesan: 'Kode AHSP wajib diisi' })
      continue
    }
    let a = peta.get(kode)
    if (!a) {
      a = { kode, uraian: teks(r[idx.Uraian]), satuan: teks(r[idx.Satuan]), komponen: [] }
      if (!a.uraian) galat.push({ baris: no, pesan: `Uraian AHSP ${kode} wajib diisi di baris pertamanya` })
      peta.set(kode, a)
    }
    const g0 = galat.length
    if (koef === null || koef <= 0n) galat.push({ baris: no, pesan: `Koefisien '${teks(koefMentah)}' harus angka lebih dari 0` })
    if (!kodeSumberDaya.has(kodeSd)) galat.push({ baris: no, pesan: `Kode sumber daya ${kodeSd || '(kosong)'} tidak ada di pustaka` })
    else if (a.komponen.some((k) => k.kode_sumber_daya === kodeSd)) galat.push({ baris: no, pesan: `Sumber daya ${kodeSd} ganda di AHSP ${kode}` })
    if (galat.length === g0) a.komponen.push({ kode_sumber_daya: kodeSd, koefisien: koef! })
  }
  return { data: [...peta.values()], galat }
}

export interface RabImpor {
  menu: { kategori: KategoriMenu; nama: string; jumlah: number; satuan: string }[]
  item: { menuIndex: number; kode_ahsp: string | null; uraian: string; satuan: string; volume: Des; harga_manual: bigint | null }[]
}

export function parseRab(rows: readonly (readonly unknown[])[], kodeAhsp: Set<string>): Hasil<RabImpor> {
  const { idx, galat } = petaKolom(rows, KOLOM_TEMPLATE.RAB)
  const data: RabImpor = { menu: [], item: [] }
  if (galat.length) return { data, galat }
  const indeksMenu = new Map<string, number>()
  for (const { r, no } of barisIsi(rows)) {
    const g0 = galat.length
    const katTeks = teks(r[idx.Kategori])
    const kategori = KATEGORI[norm(katTeks)]
    const namaMenu = teks(r[idx.Menu])
    const kode = teks(r[idx['Kode AHSP']])
    const hargaMentah = r[idx['Harga Lumpsum']]
    const adaHarga = teks(hargaMentah) !== ''
    const harga = adaHarga ? parseDes(typeof hargaMentah === 'number' ? hargaMentah : teks(hargaMentah)) : null
    const volMentah = r[idx.Volume]
    const volume = parseDes(typeof volMentah === 'number' ? volMentah : teks(volMentah))
    const jumlahMenu = Number(teks(r[idx['Jumlah Menu']]) || 1)

    if (!kategori) galat.push({ baris: no, pesan: `Kategori '${katTeks}' tidak dikenal (persiapan, bangun baru, rehabilitasi, perabot)` })
    if (!namaMenu) galat.push({ baris: no, pesan: 'Menu wajib diisi' })
    if (kode && adaHarga) galat.push({ baris: no, pesan: 'Isi Kode AHSP atau Harga Lumpsum, tidak keduanya' })
    else if (kode && !kodeAhsp.has(kode)) galat.push({ baris: no, pesan: `Kode AHSP ${kode} tidak ada di pustaka` })
    else if (!kode && !adaHarga) galat.push({ baris: no, pesan: 'Baris tanpa Kode AHSP wajib punya Harga Lumpsum' })
    else if (adaHarga && (harga === null || harga < 0n)) galat.push({ baris: no, pesan: `Harga lumpsum '${teks(hargaMentah)}' tidak terbaca` })
    if (volume === null || volume < 0n) galat.push({ baris: no, pesan: `Volume '${teks(volMentah)}' tidak terbaca` })
    if (!teks(r[idx.Uraian])) galat.push({ baris: no, pesan: 'Uraian wajib diisi' })
    if (!Number.isInteger(jumlahMenu) || jumlahMenu < 1) galat.push({ baris: no, pesan: 'Jumlah Menu harus bilangan bulat ≥ 1' })
    if (galat.length !== g0) continue

    const kunci = `${kategori}|${namaMenu}`
    const satuanMenu = teks(r[idx['Satuan Menu']]) || 'Ruang'
    let mi = indeksMenu.get(kunci)
    if (mi === undefined) {
      mi = data.menu.length
      indeksMenu.set(kunci, mi)
      data.menu.push({ kategori: kategori!, nama: namaMenu, jumlah: jumlahMenu, satuan: satuanMenu })
    } else if (data.menu[mi].jumlah !== jumlahMenu || data.menu[mi].satuan !== satuanMenu) {
      galat.push({ baris: no, pesan: 'Jumlah/Satuan Menu berbeda dengan baris sebelumnya untuk menu ini' })
      continue
    }
    data.item.push({
      menuIndex: mi,
      kode_ahsp: kode || null,
      uraian: teks(r[idx.Uraian]),
      satuan: teks(r[idx.Satuan]),
      volume: volume!,
      harga_manual: harga === null ? null : keRupiah(harga),
    })
  }
  return { data, galat }
}
