// Logika murni form laporan harian ala Rumpaka: tabel realisasi volume hari ini (sisa, volume ↔ persen, saringan),
// laporan sebelumnya untuk isi otomatis, dan teks ringkas WhatsApp.
import { formatTanggal } from '../../lib/format'
import { totalMenang, volumeResmi, type VolumeMinggu } from './volume-minggu-core'

export interface ItemHarian { id: string; menu_id: string; uraian: string; satuan: string; volume: number; bobot: number; /** Nomor lengkap di RAB, mis. B.II.3. */ nomor?: string; /** Judul pekerjaan di RAB. */ kelompok?: string }
export interface BarisRealisasi extends ItemHarian {
  /** Volume dari laporan lain bertanggal sebelum laporan ini. */
  sdKemarin: number
  /** Volume dari semua laporan lain (termasuk tanggal sesudahnya); dasar sisa supaya tidak melebihi kontrak. */
  lainSemua: number
  sisa: number
  selesai: boolean
  /** Total mingguan yang mengalahkan volume harian di tanggal ini; volume hari ini tidak menambah progres. */
  totalMinggu?: VolumeMinggu
}

const n = (v: number | string) => (typeof v === 'number' ? v : Number(v))
const r4 = (x: number) => Math.round(x * 1e4) / 1e4

export function barisRealisasi(
  item: ItemHarian[],
  harian: { id: string; tanggal: string }[],
  kegiatan: { laporan_id: string; rab_item_id: string; volume: number | string }[],
  laporanId: string,
  tanggal: string,
  mingguan?: VolumeMinggu[],
): BarisRealisasi[] {
  const sd = new Map<string, number>()
  const semua = new Map<string, number>()
  for (const v of volumeResmi({ harian, kegiatan: kegiatan.filter((k) => k.laporan_id !== laporanId), mingguan })) {
    semua.set(v.rab_item_id, (semua.get(v.rab_item_id) ?? 0) + v.volume)
    // Total mingguan yang berlaku di tanggal ini dihitung penuh: volume hari ini sudah termasuk di dalamnya
    if (v.tanggal < tanggal || totalMenang(mingguan, v.rab_item_id, tanggal)?.tanggal === v.tanggal) sd.set(v.rab_item_id, (sd.get(v.rab_item_id) ?? 0) + v.volume)
  }
  return item.map((i) => {
    const lain = r4(semua.get(i.id) ?? 0)
    const sisa = Math.max(0, r4(i.volume - lain))
    return { ...i, sdKemarin: r4(sd.get(i.id) ?? 0), lainSemua: lain, sisa, selesai: i.volume > 0 && sisa <= 0, totalMinggu: totalMenang(mingguan, i.id, tanggal) }
  })
}

const baca = (t: string) => {
  const s = t.trim().replace(/\s/g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null
}
/** Teks isian berkoma, sama dengan angka lain di aplikasi; dibaca kembali dengan koma maupun titik. */
export const teksIsian = (x: number) => String(r4(x)).replace('.', ',')

/** Persen volume kontrak → volume (teks berkoma); kosong bila tidak terbaca. */
export function volumeDariPersen(persen: string, volumeKontrak: number): string {
  const p = baca(persen)
  return p === null || !(volumeKontrak > 0) ? '' : teksIsian((p / 100) * volumeKontrak)
}
export function persenDariVolume(volume: string, volumeKontrak: number): string {
  const v = baca(volume)
  return v === null || !(volumeKontrak > 0) ? '' : teksIsian((v / volumeKontrak) * 100)
}

export type SaringanHarian = 'aktif' | 'diisi' | 'semua'
/** Aktif = belum 100% atau sudah diisi hari ini; Diisi = punya volume hari ini; Semua = termasuk yang 100%. */
export function saringBaris<T extends BarisRealisasi>(rows: T[], saring: SaringanHarian, cari: string, isi: Map<string, string>): T[] {
  const k = cari.trim().toLowerCase()
  const diisi = (id: string) => !!isi.get(id)?.trim()
  return rows.filter((r) => (!k || r.uraian.toLowerCase().includes(k))
    && (saring === 'semua' || (saring === 'diisi' ? diisi(r.id) : !r.selesai || diisi(r.id))))
}

/** Laporan terakhir sebelum tanggal ini (sumber isi otomatis tenaga, cuaca, jam kerja, alat). */
export const laporanSebelum = <T extends { tanggal: string }>(harian: T[], tanggal: string): T | undefined =>
  harian.filter((h) => h.tanggal < tanggal).sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0]

const angkaId = (v: string | number) => n(v).toLocaleString('id-ID', { maximumFractionDigits: 4 })

export function teksWaHarian(o: {
  namaProyek: string; tanggal: string
  cuaca: Record<'pagi' | 'siang' | 'sore' | 'malam', string | null>
  tenaga: { label: string; jumlah: number }[]
  pekerjaan: { uraian: string; volume: string; satuan: string }[]
  alat: { nama: string; jumlah: number }[]
  instruksi: string; rencanaBesok: string; kendala: string
}): string {
  const cuaca = (['pagi', 'siang', 'sore', 'malam'] as const).filter((w) => o.cuaca[w]).map((w) => `${w} ${o.cuaca[w]}`).join(', ')
  const tenaga = o.tenaga.filter((t) => t.jumlah > 0)
  const baris = [
    `*Laporan harian* · ${o.namaProyek}`,
    formatTanggal(o.tanggal),
    cuaca && `Cuaca: ${cuaca}`,
    tenaga.length && `Tenaga (${tenaga.reduce((s, t) => s + t.jumlah, 0)} orang): ${tenaga.map((t) => `${t.label} ${t.jumlah}`).join(', ')}`,
    o.pekerjaan.length && ['Pekerjaan:', ...o.pekerjaan.map((p) => `- ${p.uraian}: ${angkaId(p.volume)} ${p.satuan}`)].join('\n'),
    o.alat.length && `Alat: ${o.alat.map((a) => `${a.nama} ${a.jumlah}`).join(', ')}`,
    o.kendala.trim() && `Kendala: ${o.kendala.trim()}`,
    o.instruksi.trim() && `Instruksi: ${o.instruksi.trim()}`,
    o.rencanaBesok.trim() && `Rencana besok: ${o.rencanaBesok.trim()}`,
  ]
  return baris.filter(Boolean).join('\n')
}

/** Item yang ditaruh paling atas: yang dikerjakan di laporan terakhir sebelum tanggal ini, ditambah isi laporan ini yang sudah tersimpan. */
export function itemTerakhir(
  harian: { id: string; tanggal: string }[],
  kegiatan: { laporan_id: string; rab_item_id: string; volume: number | string }[],
  laporanId: string,
  tanggal: string,
): Set<string> {
  const sumber = harian.filter((h) => h.tanggal < tanggal && kegiatan.some((k) => k.laporan_id === h.id && n(k.volume) > 0))
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))[0]
  return new Set(kegiatan.filter((k) => (k.laporan_id === laporanId || k.laporan_id === sumber?.id) && n(k.volume) > 0).map((k) => k.rab_item_id))
}

/** Volume hari ini yang menambah progres: nol bila minggunya memakai total mingguan. */
export const volumeMenambah = (r: Pick<BarisRealisasi, 'totalMinggu'>, volume: number) => (r.totalMinggu ? 0 : volume)

/** Bobot (% proyek) dari volume tertentu sebuah item. */
export const bobotVolume = (r: { volume: number; bobot: number }, volume: number) => (r.volume > 0 ? (r.bobot * volume) / r.volume : 0)
