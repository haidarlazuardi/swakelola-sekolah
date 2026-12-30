// Total volume mingguan yang disimpan terpisah dari laporan harian (ala Rumpaka). Total mingguan menang untuk progres,
// kurva S, dan cetak mingguan/bulanan; angka di laporan harian tidak diubah dan tetap dipakai cetak harian.
import { desDb, keTeksDb } from '../ahsp-rab/desimal'
import { bagiVolume } from './mingguan-core'

export interface VolumeMinggu {
  proyek_id: string
  rab_item_id: string
  /** Hari pertama minggu saat total ini diisi; menempel di sini walau tanggal mulai proyek diganti. */
  mulai: string
  /** Hari kerja terakhir yang diisi; total berlaku mulai tanggal ini. */
  tanggal: string
  volume: number | string
  /** true = item belum punya volume harian, jadi totalnya dibagikan ke laporan harian. Hariannya yang dihitung. */
  dibagi: boolean
}
type Harian = { id: string; tanggal: string }
type Kegiatan = { laporan_id: string; rab_item_id: string; volume: number | string }
export interface VolumeResmi { rab_item_id: string; tanggal: string; volume: number }
export interface SumberVolume { harian: Harian[]; kegiatan: Kegiatan[]; mingguan?: VolumeMinggu[] }

const HARI = 86_400_000
const geser = (t: string, n: number) => new Date(Date.parse(`${t}T00:00:00Z`) + n * HARI).toISOString().slice(0, 10)
const bulat = (n: number) => Math.round(n * 1e4) / 1e4
export const akhirMinggu = (v: Pick<VolumeMinggu, 'mulai'>) => geser(v.mulai, 6)
const samaVolume = (a: string | number, b: string | number) => (desDb(a) ?? 0n) === (desDb(b) ?? 0n)

/** Total mingguan yang mengalahkan volume harian item ini di tanggal itu. */
export const totalMenang = (mingguan: VolumeMinggu[] | undefined, itemId: string, tanggal: string): VolumeMinggu | undefined =>
  mingguan?.find((v) => !v.dibagi && v.rab_item_id === itemId && tanggal >= v.mulai && tanggal <= akhirMinggu(v))

/** Satu-satunya hitungan volume resmi: harian, kecuali item yang punya total mingguan di minggu itu. Dihitung sampai `sampai`. */
export function volumeResmi(pg: SumberVolume, sampai = '9999-12-31'): VolumeResmi[] {
  const tanggal = new Map(pg.harian.map((h) => [h.id, h.tanggal]))
  const total = new Map<string, VolumeMinggu[]>()
  for (const v of pg.mingguan ?? []) if (!v.dibagi && v.tanggal <= sampai) total.set(v.rab_item_id, [...(total.get(v.rab_item_id) ?? []), v])
  const hasil: VolumeResmi[] = []
  for (const k of pg.kegiatan) {
    const t = tanggal.get(k.laporan_id)
    if (t === undefined || t > sampai) continue
    if (total.get(k.rab_item_id)?.some((v) => t >= v.mulai && t <= akhirMinggu(v))) continue
    hasil.push({ rab_item_id: k.rab_item_id, tanggal: t, volume: Number(k.volume) })
  }
  for (const xs of total.values()) for (const v of xs) hasil.push({ rab_item_id: v.rab_item_id, tanggal: v.tanggal, volume: Number(v.volume) })
  return hasil
}

/** Volume resmi per item di satu periode = kumulatif akhir periode dikurangi kumulatif sebelum periode. */
export function volumePeriode(pg: SumberVolume, dari: string, sampai: string): Map<string, number> {
  const per = new Map<string, number>()
  const tambah = (xs: VolumeResmi[], tanda: 1 | -1) => { for (const x of xs) per.set(x.rab_item_id, (per.get(x.rab_item_id) ?? 0) + tanda * x.volume) }
  tambah(volumeResmi(pg, sampai), 1)
  tambah(volumeResmi(pg, geser(dari, -1)), -1)
  return new Map([...per].map(([id, v]) => [id, bulat(v)] as const).filter(([, v]) => v !== 0))
}

export interface UbahVolumeMinggu {
  /** Volume harian baru untuk item ini per tanggal; null = harian tidak disentuh. */
  harian: Map<string, string> | null
  /** Baris total yang disimpan; null = hapus; undefined = tidak berubah. */
  simpan: Pick<VolumeMinggu, 'tanggal' | 'volume' | 'dibagi'> | null | undefined
}

/**
 * Isian total satu item → apa yang disimpan. Item tanpa volume harian: total dibagi ke hari kerja supaya lembar harian terisi.
 * Item yang hariannya sudah diisi: harian dibiarkan, totalnya disimpan terpisah. Kosong atau sama dengan harian = ikut harian.
 */
export function ubahVolumeMinggu(o: {
  total: string | null
  harian: Map<string, string | number>
  tersimpan?: VolumeMinggu
  kerja: string[]
}): UbahVolumeMinggu {
  const isi = [...o.harian].filter(([, v]) => Number(v) > 0).sort(([a], [b]) => a.localeCompare(b))
  const lama = o.tersimpan
  // Pembagian otomatis yang belum disentuh boleh dibagi ulang; begitu ada harian yang diperbaiki, hariannya dianggap isian pengawas
  const bagianLama = lama?.dibagi ? bagiVolume(String(lama.volume), isi.map(([t]) => t)) : null
  const utuh = !!bagianLama && isi.length > 0 && isi.every(([t, v]) => samaVolume(v, bagianLama.get(t) ?? 0))
  if (!isi.length || utuh) {
    if (o.total === null || Number(o.total) <= 0) return { harian: isi.length ? new Map() : null, simpan: lama ? null : undefined }
    if (!o.kerja.length) return { harian: null, simpan: undefined }
    return { harian: bagiVolume(o.total, o.kerja), simpan: { tanggal: o.kerja[o.kerja.length - 1], volume: o.total, dibagi: true } }
  }
  const jumlah = isi.reduce((s, [, v]) => s + (desDb(v) ?? 0n), 0n)
  if (o.total === null || samaVolume(o.total, keTeksDb(jumlah))) return { harian: null, simpan: lama ? null : undefined }
  return { harian: null, simpan: { tanggal: [o.kerja[o.kerja.length - 1] ?? '', isi[isi.length - 1][0]].sort()[1], volume: o.total, dibagi: false } }
}

/** Hubungan total mingguan yang sedang diketik dengan volume harian item itu (untuk tanda di bawah isiannya). */
export type TandaTotal = { jenis: 'sama' } | { jenis: 'dibagi' } | { jenis: 'beda'; harian: number; selisih: number } | null
export function tandaTotal(total: number, harian: Map<string, string | number>, ubah: UbahVolumeMinggu): TandaTotal {
  const jumlah = bulat([...harian.values()].reduce<number>((s, v) => s + Number(v), 0))
  const selisih = bulat(total - jumlah)
  if (jumlah > 0 && selisih === 0) return { jenis: 'sama' }
  if (ubah.harian !== null) return ubah.harian.size ? { jenis: 'dibagi' } : null
  return jumlah > 0 ? { jenis: 'beda', harian: jumlah, selisih } : null
}
