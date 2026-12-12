// Gabungkan RAB + data pengawasan jadi ringkasan progres proyek (murni, tanpa React/Supabase).
import { hitungRab } from '../ahsp-rab/ahsp-core'
import type { DataRab } from '../ahsp-rab/api-rab'
import { keBarisRab } from '../ahsp-rab/rab-data'
import type { DataPengawasan } from './api-pengawasan'
import { bobotDariJumlah, jumlahMinggu, kurvaRealisasi, kurvaRencana, mingguKe, progresItem } from './progres-core'

export interface ItemProgres {
  id: string
  menu_id: string
  uraian: string
  satuan: string
  volume: number
  jumlah: bigint | null
  bobot: number
  realisasi: number
  progres: number
  mulai: number | null
  selesai: number | null
}

export interface Ringkasan {
  item: ItemProgres[]
  total: bigint
  nMinggu: number
  rencana: number[]
  realisasi: number[]
  mingguSekarang: number
  progresFisik: number
  rencanaSekarang: number
  /** Positif = lebih cepat dari rencana. */
  deviasi: number
}

export const num = (v: number | string) => (typeof v === 'number' ? v : Number(v))

export function ringkasProgres(
  rab: Pick<DataRab, 'item' | 'komponen'>,
  pg: Pick<DataPengawasan, 'harian' | 'kegiatan' | 'jadwal'>,
  proyek: { tanggal_mulai: string | null; durasi_hari: number | null },
  hariIni: string,
): Ringkasan {
  const baris = keBarisRab(rab.item, rab.komponen)
  const hasil = hitungRab(baris)
  const jumlahPer = new Map(hasil.baris.map((h) => [h.id, h.jumlah]))
  const bobot = bobotDariJumlah(hasil.baris.map((h) => ({ id: h.id, jumlah: h.jumlah })))
  const mulai = proyek.tanggal_mulai
  const tanggalLap = new Map(pg.harian.map((h) => [h.id, h.tanggal]))
  const nMinggu = jumlahMinggu(proyek.durasi_hari ?? 120)
  const keg = pg.kegiatan.map((k) => ({
    rab_item_id: k.rab_item_id, volume: num(k.volume),
    minggu: mulai ? mingguKe(mulai, tanggalLap.get(k.laporan_id) ?? mulai) : 1,
  }))
  const jadwal = new Map(pg.jadwal.map((j) => [j.rab_item_id, j]))
  const item: ItemProgres[] = baris.map((b) => {
    const vol = Number(b.volume) / 1e6
    const real = keg.filter((k) => k.rab_item_id === b.id).reduce((s, k) => s + k.volume, 0)
    const j = jadwal.get(b.id)
    return {
      id: b.id, menu_id: b.menu_id, uraian: b.uraian, satuan: b.satuan, volume: vol,
      jumlah: jumlahPer.get(b.id) ?? null, bobot: bobot.get(b.id) ?? 0,
      realisasi: real, progres: progresItem(vol, real), mulai: j?.minggu_mulai ?? null, selesai: j?.minggu_selesai ?? null,
    }
  })
  const rencana = kurvaRencana(item, pg.jadwal, nMinggu)
  const realisasi = kurvaRealisasi(item, keg, nMinggu)
  const mingguSekarang = mulai ? Math.min(nMinggu, Math.max(0, mingguKe(mulai, hariIni))) : 0
  const progresFisik = Math.round(item.reduce((s, i) => s + (i.bobot * i.progres) / 100, 0) * 100) / 100
  const rencanaSekarang = mingguSekarang > 0 ? rencana[mingguSekarang - 1] : 0
  return {
    item, total: hasil.total, nMinggu, rencana, realisasi, mingguSekarang, progresFisik, rencanaSekarang,
    deviasi: Math.round((progresFisik - rencanaSekarang) * 100) / 100 || 0,
  }
}

export const hariIniIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** -0 dan sisa pembulatan kecil ditampilkan sebagai 0%. */
export const formatPersen = (n: number) => `${(Math.abs(n) < 0.005 ? 0 : n).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`
