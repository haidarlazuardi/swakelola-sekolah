// Target pekerjaan ala RumpakaSupervisor dari jadwal per item: yang harus dikejar, jadwal minggu ini, target hari ini.
// Hari kerja = Senin sampai Sabtu tanpa libur nasional. Murni, tanpa React/Supabase; hanya tampil di layar, tidak dicetak.
import { hariKerja } from '../../lib/libur-nasional'
import type { DataPengawasan } from './api-pengawasan'
import { dariBaru, keBaru, porsiMingguan } from './jadwal-core'
import { mingguKe, progresItem, rentangMinggu } from './progres-core'
import type { VolumeResmi } from './volume-minggu-core'

export interface ItemTarget { id: string; menu_id: string; uraian: string; satuan: string; volume: number; bobot: number }
export interface BarisTarget extends ItemTarget {
  /** Volume yang masih kurang dari rencana sampai tanggal ini. */
  kurang: number
  /** Kekurangan dari minggu-minggu sebelumnya. */
  tunggakan: number
  /** Rencana dan realisasi volume minggu ini. */
  rencanaMinggu: number
  realisasiMinggu: number
  /** Bagian hari ini dari sisa target minggu ini, tanpa tunggakan. */
  targetHari: number
  mulai: number
  selesai: number
  tuntas: boolean
}
export interface Target {
  minggu: number
  dari: string
  sampai: string
  /** Hari kerja minggu ini, dan yang tersisa termasuk tanggal acuan. */
  nHari: number
  sisaHari: number
  libur: boolean
  /** Kumulatif (% proyek) sampai tanggal acuan. */
  rencana: number
  realisasi: number
  item: BarisTarget[]
  kejar: BarisTarget[]
  mingguIni: BarisTarget[]
  mingguDepan: BarisTarget[]
  hariIni: BarisTarget[]
}

const HARI = 86_400_000
const geser = (t: string, n: number) => new Date(Date.parse(`${t}T00:00:00Z`) + n * HARI).toISOString().slice(0, 10)
const dua = (n: number) => Math.round(n * 100) / 100

export function hitungTarget(o: { item: ItemTarget[]; jadwal: DataPengawasan['jadwal']; volume: VolumeResmi[]; mulai: string | null; tanggal: string }): Target | null {
  if (!o.mulai || o.tanggal < o.mulai || !o.jadwal.length) return null
  const minggu = mingguKe(o.mulai, o.tanggal)
  const { mulai: dari, selesai: sampai } = rentangMinggu(o.mulai, minggu)
  const kerja = Array.from({ length: 7 }, (_, i) => geser(dari, i)).filter((t) => t >= o.mulai! && hariKerja(t))
  const lewat = kerja.filter((t) => t <= o.tanggal).length
  const bagian = kerja.length ? lewat / kerja.length : 1
  const sisaHari = kerja.filter((t) => t >= o.tanggal).length
  const libur = !hariKerja(o.tanggal)
  const porsi = new Map(o.jadwal.map((j) => [j.rab_item_id, porsiMingguan(dariBaru(keBaru(j)))]))
  const per = new Map<string, VolumeResmi[]>()
  for (const v of o.volume) per.set(v.rab_item_id, [...(per.get(v.rab_item_id) ?? []), v])

  const item = o.item.flatMap((i): BarisTarget[] => {
    const p = porsi.get(i.id)
    if (!p?.size || !(i.volume > 0)) return []
    const sd = (m: number) => Math.min(1, [...p].reduce((s, [k, x]) => (k <= m ? s + x : s), 0)) * i.volume
    const real = (cocok: (t: string) => boolean) => (per.get(i.id) ?? []).reduce((s, v) => (cocok(v.tanggal) ? s + v.volume : s), 0)
    const batas = Math.max(0.005, i.volume * 0.0005)
    const bersih = (n: number) => (n > batas ? Math.round(n * 1e4) / 1e4 : 0)
    const lalu = sd(minggu - 1), akhir = sd(minggu)
    const kini = real((t) => t <= o.tanggal), sebelum = real((t) => t < o.tanggal)
    const sisaMinggu = Math.min(i.volume - sebelum, akhir - Math.max(sebelum, lalu))
    return [{
      ...i, kurang: bersih(lalu + (akhir - lalu) * bagian - kini), tunggakan: bersih(lalu - sebelum),
      rencanaMinggu: bersih(akhir - lalu), realisasiMinggu: Math.max(0, kini - real((t) => t < dari)),
      targetHari: libur || !sisaHari ? 0 : bersih(sisaMinggu / sisaHari),
      mulai: Math.min(...p.keys()), selesai: Math.max(...p.keys()), tuntas: kini >= i.volume - batas,
    }]
  })
  const berat = (b: BarisTarget, v: number) => (b.bobot * v) / b.volume
  const urut = (xs: BarisTarget[], nilai: (b: BarisTarget) => number) => [...xs].sort((a, b) => nilai(b) - nilai(a))
  // Item yang belum dijadwalkan tetap dihitung di realisasi, supaya sama dengan kurva S
  const realisasi = o.item.reduce((s, i) => s + (i.bobot * progresItem(i.volume, (per.get(i.id) ?? []).reduce((x, v) => (v.tanggal <= o.tanggal ? x + v.volume : x), 0))) / 100, 0)
  const rencana = item.reduce((s, i) => {
    const p = porsi.get(i.id)!
    const sd = (m: number) => Math.min(1, [...p].reduce((x, [k, n]) => (k <= m ? x + n : x), 0))
    return s + i.bobot * (sd(minggu - 1) + (sd(minggu) - sd(minggu - 1)) * bagian)
  }, 0)
  return {
    minggu, dari, sampai, nHari: kerja.length, sisaHari, libur, rencana: dua(rencana), realisasi: dua(realisasi), item,
    kejar: urut(item.filter((b) => b.kurang > 0), (b) => berat(b, b.kurang)),
    mingguIni: urut(item.filter((b) => b.rencanaMinggu > 0 && !b.tuntas), (b) => berat(b, b.rencanaMinggu)),
    mingguDepan: urut(item.filter((b) => b.mulai === minggu + 1 && !b.tuntas), (b) => b.bobot),
    hariIni: libur ? [] : urut(item.filter((b) => b.targetHari > 0 || b.tunggakan > 0), (b) => berat(b, b.targetHari + b.tunggakan)),
  }
}

/** Angka yang dimasukkan tombol Isi: target hari ini, atau tunggakannya bila minggu ini tidak punya target lagi. */
export const isiTarget = (b: Pick<BarisTarget, 'targetHari' | 'tunggakan'>) => dua(b.targetHari || b.tunggakan)

export interface TertinggalMenu { menuId: string; rencana: number; realisasi: number; kurang: number; jumlah: number }
/** Item tertinggal dijumlah per bangunan (% proyek); bangunan tanpa item tertinggal tidak ikut. */
export function tertinggalPerMenu(t: Target): TertinggalMenu[] {
  const per = new Map<string, TertinggalMenu>()
  for (const b of t.item) {
    const m = per.get(b.menu_id) ?? { menuId: b.menu_id, rencana: 0, realisasi: 0, kurang: 0, jumlah: 0 }
    const pct = (v: number) => (b.bobot * v) / b.volume
    per.set(b.menu_id, { menuId: b.menu_id, rencana: m.rencana + pct(b.rencanaMinggu), realisasi: m.realisasi + pct(b.realisasiMinggu), kurang: m.kurang + pct(b.kurang), jumlah: m.jumlah + (b.kurang > 0 ? 1 : 0) })
  }
  return [...per.values()].filter((m) => m.jumlah > 0).map((m) => ({ ...m, rencana: dua(m.rencana), realisasi: dua(m.realisasi), kurang: dua(m.kurang) }))
}
