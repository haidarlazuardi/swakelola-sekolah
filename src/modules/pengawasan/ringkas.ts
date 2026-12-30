// Gabungkan RAB + data pengawasan jadi ringkasan progres proyek (murni, tanpa React/Supabase).
import { hitungRab } from '../ahsp-rab/ahsp-core'
import type { DataRab } from '../ahsp-rab/api-rab'
import { keBarisRab } from '../ahsp-rab/rab-data'
import type { DataPengawasan } from './api-pengawasan'
import { volumeResmi } from './volume-minggu-core'
import type { RabItem, StatusCcoDok } from '../../lib/db-types'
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

/**
 * Item yang dikerjakan di lapangan: RAB awal + pekerjaan baru dari CCO yang berlaku.
 * CCO yang tidak ada di `kontrak` (mis. laporan untuk tanggal sebelum CCO) tidak ikut.
 */
export function itemPelaksanaan(rab: Pick<DataRab, 'item' | 'itemCco'>, kontrak?: Map<string, number>): RabItem[] {
  return [...rab.item, ...(rab.itemCco ?? []).filter((i) => kontrak?.has(i.id) || kontrak?.has(i.cco_item_id ?? ''))]
}

/** Volume kontrak satu item: dari CCO terakhir yang memuatnya, atau volume RAB. */
export const volumeItem = (i: Pick<RabItem, 'id' | 'volume' | 'cco_item_id'>, kontrak?: Map<string, number>): number =>
  kontrak?.get(i.id) ?? (i.cco_item_id ? kontrak?.get(i.cco_item_id) : undefined) ?? num(i.volume)

export function ringkasProgres(
  rab: Pick<DataRab, 'item' | 'itemCco' | 'komponen'>,
  pg: Pick<DataPengawasan, 'harian' | 'kegiatan' | 'mingguan' | 'jadwal'>,
  proyek: { tanggal_mulai: string | null; durasi_hari: number | null },
  hariIni: string,
  /** Volume kontrak per item setelah CCO disetujui (lihat volumeKontrak); kosong = volume RAB. */
  kontrak?: Map<string, number>,
): Ringkasan {
  const semua = itemPelaksanaan(rab, kontrak)
  const volPer = new Map(semua.map((i) => [i.id, volumeItem(i, kontrak)]))
  const baris = keBarisRab(semua, rab.komponen)
  const volRab = new Map(baris.map((b) => [b.id, Number(b.volume) / 1e6]))
  // Nilai dan bobot mengikuti kontrak setelah CCO; item yang volumenya tidak berubah memakai hitungan RAB apa adanya.
  const jumlahPer = new Map(hitungRab(baris).baris.map((h) => {
    const vol = volPer.get(h.id)!
    return [h.id, h.hargaSatuan === null || Math.abs(vol - volRab.get(h.id)!) < 1e-9 ? h.jumlah : BigInt(Math.round(vol * Number(h.hargaSatuan)))]
  }))
  const bobot = bobotDariJumlah([...jumlahPer].map(([id, jumlah]) => ({ id, jumlah })))
  const total = [...jumlahPer.values()].reduce<bigint>((s, j) => s + (j ?? 0n), 0n)
  const mulai = proyek.tanggal_mulai
  // Hanya laporan sampai tanggal acuan, supaya cetakan periode lalu tidak memakai progres hari ini
  const nMinggu = jumlahMinggu(proyek.durasi_hari ?? 120)
  const keg = volumeResmi(pg, hariIni).map((k) => ({ rab_item_id: k.rab_item_id, volume: k.volume, minggu: mulai ? mingguKe(mulai, k.tanggal) : 1 }))
  const jadwal = new Map(pg.jadwal.map((j) => [j.rab_item_id, j]))
  const item: ItemProgres[] = baris.map((b) => {
    const vol = volPer.get(b.id)!
    const real = keg.filter((k) => k.rab_item_id === b.id).reduce((s, k) => s + k.volume, 0)
    const j = jadwal.get(b.id)
    return {
      id: b.id, menu_id: b.menu_id, uraian: b.uraian, satuan: b.satuan, volume: vol,
      jumlah: jumlahPer.get(b.id) ?? null, bobot: bobot.get(b.id) ?? 0,
      realisasi: real, progres: progresItem(vol, real),
      mulai: j ? (j.minggu?.length ? Math.min(...j.minggu) : j.minggu_mulai) : null,
      selesai: j ? (j.minggu?.length ? Math.max(...j.minggu) : j.minggu_selesai) : null,
    }
  })
  const rencana = kurvaRencana(item, pg.jadwal, nMinggu)
  const realisasi = kurvaRealisasi(item, keg, nMinggu)
  const mingguSekarang = mulai ? Math.min(nMinggu, Math.max(0, mingguKe(mulai, hariIni))) : 0
  const progresFisik = Math.round(item.reduce((s, i) => s + (i.bobot * i.progres) / 100, 0) * 100) / 100
  const rencanaSekarang = mingguSekarang > 0 ? rencana[mingguSekarang - 1] : 0
  return {
    item, total, nMinggu, rencana, realisasi, mingguSekarang, progresFisik, rencanaSekarang,
    deviasi: Math.round((progresFisik - rencanaSekarang) * 100) / 100 || 0,
  }
}

export const hariIniIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** -0 dan sisa pembulatan kecil ditampilkan sebagai 0%. */
export const formatPersen = (n: number) => `${(Math.abs(n) < 0.005 ? 0 : n).toLocaleString('id-ID', { maximumFractionDigits: 2 })}%`

/**
 * Volume kontrak per item: volume_menjadi dari CCO disetujui terakhir (urut tanggal) yang memuat item itu.
 * Pekerjaan baru memakai id baris CCO-nya; dibaca lewat itemPelaksanaan/volumeItem.
 */
export function volumeKontrak(
  cco: { id: string; tanggal: string; status: StatusCcoDok }[],
  item: { id?: string; cco_id: string; rab_item_id: string | null; volume_menjadi: number }[],
): Map<string, number> {
  const hasil = new Map<string, number>()
  for (const c of [...cco].filter((x) => x.status === 'disetujui').sort((a, b) => a.tanggal.localeCompare(b.tanggal))) {
    for (const i of item) { const k = i.rab_item_id ?? i.id; if (i.cco_id === c.id && k) hasil.set(k, i.volume_menjadi) }
  }
  return hasil
}

export interface RekapMenu<M> { menu: M; biaya: number; bobot: number; progresLalu: number; progresIni: number; tercapaiLalu: number; tercapaiIni: number }

/** Per menu RAB: biaya, bobot (%), progres menu (% dari menu itu) dan bobot tercapai (% dari total) s.d. minggu lalu & s.d. minggu ini. */
export function rekapPerMenu<M extends { id: string; urutan: number }>(menu: M[], ini: ItemProgres[], lalu: ItemProgres[]): RekapMenu<M>[] {
  const b2 = (n: number) => Math.round(n * 100) / 100
  const tercapai = (xs: ItemProgres[], id: string) => xs.filter((i) => i.menu_id === id).reduce((s, i) => s + (i.bobot * i.progres) / 100, 0)
  return [...menu].sort((a, b) => a.urutan - b.urutan).map((m) => {
    const isi = ini.filter((i) => i.menu_id === m.id)
    const bobot = isi.reduce((s, i) => s + i.bobot, 0)
    const tLalu = tercapai(lalu, m.id)
    const tIni = tercapai(ini, m.id)
    return {
      menu: m, biaya: isi.reduce((s, i) => s + Number(i.jumlah ?? 0n), 0), bobot: b2(bobot),
      progresLalu: bobot ? b2((tLalu / bobot) * 100) : 0, progresIni: bobot ? b2((tIni / bobot) * 100) : 0,
      tercapaiLalu: b2(tLalu), tercapaiIni: b2(tIni),
    }
  })
}
