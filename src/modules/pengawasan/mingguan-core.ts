// Inti isi mingguan: pengawas mengisi volume seminggu sekali; item yang belum punya volume harian dibagi ke hari kerja.
// Total yang beda dari harian disimpan terpisah (volume-minggu-core.ts).
import { desDb, keTeksDb, parseDes, parseDesKetik, SKALA, type Des } from '../ahsp-rab/desimal'
import type { Cuaca, HarianKirim } from './api-pengawasan'
import { rentangMinggu, type JenisTenagaHarian } from './progres-core'

const HARI = 86_400_000
const keUtc = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
const keIso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4 })
const empat = (n: number) => Math.round(n * 1e4) / 1e4

/** Tujuh tanggal (ISO) minggu ke-n sejak tanggal mulai proyek. */
export function tanggalMinggu(tanggalMulai: string, n: number): string[] {
  const awal = keUtc(rentangMinggu(tanggalMulai, n).mulai)
  return Array.from({ length: 7 }, (_, i) => keIso(awal + i * HARI))
}

/** Bagi volume rata ke tanggal kerja (4 desimal); sisa pembulatan ke tanggal terakhir. "0" → kosong. */
export function bagiVolume(total: string, tanggal: string[]): Map<string, string> {
  const hasil = new Map<string, string>()
  const t = parseDesKetik(total)
  if (t === null || t <= 0n || !tanggal.length) return hasil
  const satuan: Des = SKALA / 10_000n
  const n = BigInt(tanggal.length)
  const dasar = (t / n / satuan) * satuan
  tanggal.forEach((tg, i) => hasil.set(tg, keTeksDb(i === tanggal.length - 1 ? t - dasar * (n - 1n) : dasar)))
  return hasil
}

/** Volume item: s.d. minggu lalu, minggu ini, kumulatif, sisa terhadap kontrak, persen. */
export function ringkasItemMinggu(o: {
  itemId: string
  kontrak: number
  kegiatan: { rab_item_id: string; volume: number; tanggal: string }[]
  tanggalMinggu: string[]
}): { sdLalu: number; mingguIni: number; kumulatif: number; sisa: number; persen: number } {
  const awal = o.tanggalMinggu[0]
  const minggu = new Set(o.tanggalMinggu)
  let sdLalu = 0
  let mingguIni = 0
  for (const k of o.kegiatan) {
    if (k.rab_item_id !== o.itemId) continue
    if (k.tanggal < awal) sdLalu += k.volume
    else if (minggu.has(k.tanggal)) mingguIni += k.volume
  }
  sdLalu = empat(sdLalu)
  mingguIni = empat(mingguIni)
  const kumulatif = empat(sdLalu + mingguIni)
  return { sdLalu, mingguIni, kumulatif, sisa: empat(o.kontrak - kumulatif), persen: o.kontrak > 0 ? (kumulatif / o.kontrak) * 100 : 0 }
}

/** Volume dari persen volume kontrak (4 desimal, teks baku); '' bila persen tak terbaca. */
export function volumeDariPersen(persen: string, kontrak: number): string {
  const p = parseDesKetik(persen)
  if (p === null || p < 0n) return ''
  return keTeksDb(parseDes(empat((kontrak * Number(p)) / Number(SKALA) / 100))!)
}

const normalVol = (v: string | number) => { const d = desDb(v); return d === null ? String(v) : keTeksDb(d) }
const sidik = (h: Pick<HarianKirim, 'cuaca_pagi' | 'cuaca_siang' | 'cuaca_sore' | 'tenaga' | 'alat' | 'kegiatan'>) => JSON.stringify([
  h.cuaca_pagi, h.cuaca_siang, h.cuaca_sore, h.tenaga, h.alat,
  [...h.kegiatan].map((k) => ({ rab_item_id: k.rab_item_id, volume: normalVol(k.volume) })).sort((a, b) => a.rab_item_id.localeCompare(b.rab_item_id)),
])

/**
 * Susun laporan harian yang perlu dikirim dari isian mingguan. Item yang diubah diganti seluruhnya di minggu itu
 * (simpan ulang tidak menggandakan volume); isian lain di laporan lama (item lain, catatan, kendala, material) tetap.
 */
export function susunKirimMingguan(o: {
  proyekId: string
  tanggalMinggu: string[]
  tanggalKerja: string[]
  ada: Map<string, HarianKirim>
  /** Total baru per item, dibagi rata ke tanggalKerja. */
  ubahItem: Map<string, string>
  /** Volume per tanggal yang sudah ditentukan (dari ubahVolumeMinggu); item lain di laporan tidak disentuh. */
  gantiHarian?: Map<string, Map<string, string>>
  cuaca: Map<string, Cuaca | null>
  tenaga: Map<string, { jenis: JenisTenagaHarian; jumlah: number }[]>
  alat: { nama: string; jumlah: number }[] | null
  buatId: () => string
}): HarianKirim[] {
  const kerja = new Set(o.tanggalKerja)
  const bagian = new Map([...[...o.ubahItem].map(([id, total]) => [id, bagiVolume(total, o.tanggalKerja)] as const), ...(o.gantiHarian ?? [])])
  const hasil: HarianKirim[] = []
  for (const tgl of o.tanggalMinggu) {
    const lama = o.ada.get(tgl)
    const kegiatan = [
      ...(lama?.kegiatan ?? []).filter((k) => !bagian.has(k.rab_item_id)).map((k) => ({ rab_item_id: k.rab_item_id, volume: normalVol(k.volume) })),
      ...[...bagian].flatMap(([id, per]) => (per.has(tgl) ? [{ rab_item_id: id, volume: per.get(tgl)! }] : [])),
    ]
    const c = o.cuaca.has(tgl) ? o.cuaca.get(tgl)! : undefined
    // Isian mingguan hanya satu cuaca per hari: rincian pagi dan sore laporan yang sudah ada dibiarkan
    const rinci = !!lama && !!(lama.cuaca_pagi || lama.cuaca_siang || lama.cuaca_sore)
    const calon: HarianKirim = {
      id: lama?.id ?? '',
      proyek_id: o.proyekId,
      tanggal: tgl,
      cuaca_pagi: c !== undefined && !rinci ? c : lama?.cuaca_pagi ?? null,
      cuaca_siang: c !== undefined ? c : lama?.cuaca_siang ?? null,
      cuaca_sore: c !== undefined && !rinci ? c : lama?.cuaca_sore ?? null,
      cuaca_malam: lama?.cuaca_malam ?? null,
      catatan: lama?.catatan ?? '',
      kendala: lama?.kendala ?? '',
      jam_kerja_siang: lama?.jam_kerja_siang ?? '',
      jam_kerja_malam: lama?.jam_kerja_malam ?? '',
      rencana_besok: lama?.rencana_besok ?? '',
      tenaga: o.tenaga.get(tgl) ?? lama?.tenaga ?? [],
      alat: o.alat !== null && kerja.has(tgl) ? o.alat : lama?.alat ?? [],
      material: lama?.material ?? [],
      kegiatan,
    }
    if (lama) {
      if (sidik(calon) === sidik(lama)) continue
    } else if (!kegiatan.length && !calon.tenaga.length && !calon.alat.length && !calon.cuaca_pagi) continue
    hasil.push({ ...calon, id: lama?.id ?? o.buatId() })
  }
  return hasil
}

/** Peringatan bila kumulatif melebihi volume kontrak (bukan larangan: bisa jadi memang perlu CCO). */
export function peringatanLebih(kumulatif: number, kontrak: number): string | null {
  if (kumulatif <= kontrak + 1e-9) return null
  return `Kumulatif jadi ${angka(kumulatif)}, lebih dari volume kontrak ${angka(kontrak)}. Periksa angkanya, atau usulkan CCO bila memang bertambah.`
}
