// Batang jadwal per tahap: menggeser dan memanjangkan beberapa item sekaligus (murni, tanpa React/Supabase).
import type { JadwalBaru } from './api-pengawasan'
import { dariBaru, porsiMingguan } from './jadwal-core'
import { rapikanPorsi, tahapItem, type ItemUsulan, type Tahap } from './usulan-jadwal-core'
import { NAMA_TAHAP } from './jalur-kritis-core'

export interface KelompokTahap { kunci: string; menuId: string; tahap: Tahap; nama: string; itemIds: string[] }
export interface Rentang { awal: number; akhir: number }

/** Item per bangunan dan tahap, urut kerja lapangan; perabot paling akhir. */
export function kelompokTahap(item: ItemUsulan[]): KelompokTahap[] {
  const urut = Object.keys(NAMA_TAHAP) as Tahap[]
  const posisi = (t: Tahap) => (t === 'perabot' ? urut.length : urut.indexOf(t))
  const per = new Map<string, KelompokTahap & { menuUrutan: number }>()
  for (const i of [...item].sort((a, b) => a.urutan - b.urutan)) {
    const tahap = tahapItem(i)
    const kunci = `${i.menuId}|${tahap}`
    const k = per.get(kunci) ?? { kunci, menuId: i.menuId, menuUrutan: i.menuUrutan, tahap, nama: NAMA_TAHAP[tahap], itemIds: [] }
    k.itemIds.push(i.id)
    per.set(kunci, k)
  }
  return [...per.values()].sort((a, b) => a.menuUrutan - b.menuUrutan || posisi(a.tahap) - posisi(b.tahap))
}

export function rentangJadwal(js: JadwalBaru[]): Rentang | null {
  const m = js.flatMap((j) => j.minggu)
  return m.length ? { awal: Math.min(...m), akhir: Math.max(...m) } : null
}

/** Geser semua item sejauh `geser` minggu; berhenti di minggu 1 dan minggu terakhir. Porsi tidak berubah. */
export function geserBatang(js: JadwalBaru[], geser: number, nMinggu: number): JadwalBaru[] {
  const r = rentangJadwal(js)
  if (!r) return js
  const d = Math.max(1 - r.awal, Math.min(nMinggu - r.akhir, geser))
  return d ? js.map((j) => ({ ...j, minggu: j.minggu.map((m) => m + d) })) : js
}

/** Panjangkan atau pendekkan: seluruh isi batang diskalakan ke rentang baru, urutan item di dalamnya tetap. */
export function ubahRentang(js: JadwalBaru[], baru: Rentang, nMinggu: number): JadwalBaru[] {
  const r = rentangJadwal(js)
  if (!r) return js
  const awal = Math.max(1, Math.min(nMinggu, baru.awal))
  const akhir = Math.max(awal, Math.min(nMinggu, baru.akhir))
  if (awal === r.awal && akhir === r.akhir) return js
  const skala = (akhir - awal + 1) / (r.akhir - r.awal + 1)
  const pindah = (x: number) => awal - 1 + (x - (r.awal - 1)) * skala
  return js.map((j) => {
    const bagian = new Array<number>(nMinggu).fill(0)
    for (const [m, f] of porsiMingguan(dariBaru(j))) {
      const a = pindah(m - 1)
      const b = pindah(m)
      for (let w = Math.floor(a + 1e-9); w < nMinggu && w < b - 1e-9; w++) bagian[w] += (f * Math.max(0, Math.min(b, w + 1) - Math.max(a, w))) / (b - a)
    }
    return rapikanPorsi(j.rab_item_id, bagian)
  })
}

/** Ganti jadwal item yang ada di `baru`; item lain tetap. */
export function gabungJadwal(semua: JadwalBaru[], baru: JadwalBaru[]): JadwalBaru[] {
  const per = new Map(baru.map((j) => [j.rab_item_id, j]))
  const sisa = semua.map((j) => { const b = per.get(j.rab_item_id); per.delete(j.rab_item_id); return b ?? j })
  return [...sisa, ...per.values()]
}
