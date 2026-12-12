// Logika murni pengawasan: minggu proyek, kurva S rencana/realisasi, progres, rekap tenaga.
// Persentase memakai number (untuk tampilan dan grafik); uang tetap bigint di modul RAB.

export type JenisTenaga = 'pekerja' | 'tukang' | 'kepala_tukang' | 'mandor'
export const JENIS_TENAGA: readonly JenisTenaga[] = ['pekerja', 'tukang', 'kepala_tukang', 'mandor']
export const LABEL_TENAGA: Record<JenisTenaga, string> = {
  pekerja: 'Pekerja', tukang: 'Tukang', kepala_tukang: 'Kepala tukang', mandor: 'Mandor',
}

const HARI = 86_400_000
const keUtc = (t: string) => {
  const [y, m, d] = t.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
const keIso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Minggu ke-n (mulai 1) sejak tanggal mulai; 0 bila sebelum mulai. */
export function mingguKe(tanggalMulai: string, tanggal: string): number {
  const selisih = Math.round((keUtc(tanggal) - keUtc(tanggalMulai)) / HARI)
  return selisih < 0 ? 0 : Math.floor(selisih / 7) + 1
}

export function jumlahMinggu(durasiHari: number): number {
  return Math.max(1, Math.ceil(durasiHari / 7))
}

export function rentangMinggu(tanggalMulai: string, minggu: number): { mulai: string; selesai: string } {
  const awal = keUtc(tanggalMulai) + (minggu - 1) * 7 * HARI
  return { mulai: keIso(awal), selesai: keIso(awal + 6 * HARI) }
}

const bulat = (n: number) => Math.round(n * 1e4) / 1e4

/** Kurva S rencana (kumulatif %, panjang nMinggu). Bobot item dibagi rata selama minggu jadwalnya. */
export function kurvaRencana(
  item: { id: string; bobot: number }[],
  jadwal: { rab_item_id: string; minggu_mulai: number; minggu_selesai: number }[],
  nMinggu: number,
): number[] {
  const per = new Array<number>(nMinggu).fill(0)
  const bobot = new Map(item.map((i) => [i.id, i.bobot]))
  for (const j of jadwal) {
    const b = bobot.get(j.rab_item_id)
    if (b === undefined) continue
    const lama = j.minggu_selesai - j.minggu_mulai + 1
    for (let m = j.minggu_mulai; m <= j.minggu_selesai; m++) if (m >= 1 && m <= nMinggu) per[m - 1] += b / lama
  }
  let kum = 0
  return per.map((x) => bulat((kum += x)))
}

/** Progres satu item (%) dari volume terealisasi kumulatif; tidak lebih dari 100. */
export function progresItem(volumeRab: number, volumeRealisasi: number): number {
  if (volumeRab <= 0) return 0
  return Math.min(100, (volumeRealisasi / volumeRab) * 100)
}

/** Kurva S realisasi (kumulatif %): Σ bobot × progres item sampai akhir tiap minggu. */
export function kurvaRealisasi(
  item: { id: string; bobot: number; volume: number }[],
  kegiatan: { rab_item_id: string; volume: number; minggu: number }[],
  nMinggu: number,
): number[] {
  const hasil: number[] = []
  for (let m = 1; m <= nMinggu; m++) {
    let total = 0
    for (const i of item) {
      const vol = kegiatan.filter((k) => k.rab_item_id === i.id && k.minggu <= m).reduce((s, k) => s + k.volume, 0)
      total += (i.bobot * progresItem(i.volume, vol)) / 100
    }
    hasil.push(bulat(total))
  }
  return hasil
}

/** Jumlah orang-hari per jenis tenaga dari beberapa laporan harian. */
export function rekapTenaga(perHari: { jenis: string; jumlah: number }[][]): Record<JenisTenaga, number> {
  const r: Record<JenisTenaga, number> = { pekerja: 0, tukang: 0, kepala_tukang: 0, mandor: 0 }
  for (const hari of perHari) for (const t of hari) if (t.jenis in r) r[t.jenis as JenisTenaga] += t.jumlah
  return r
}

/** Bobot item (%) dari jumlah harga tiap item terhadap total RAB. */
export function bobotDariJumlah(jumlah: { id: string; jumlah: bigint | null }[]): Map<string, number> {
  const total = jumlah.reduce((s, x) => s + (x.jumlah ?? 0n), 0n)
  return new Map(jumlah.map((x) => [x.id, total > 0n ? (Number(x.jumlah ?? 0n) / Number(total)) * 100 : 0]))
}
