// Mesin hitung AHSP & RAB — murni (tanpa React/Supabase), aritmetika desimal tepat. Spec §5 modul ahsp-rab.
import type { JenisSumberDaya } from '../../lib/db-types'
import { dariRupiah, jumlah, kali, keRupiah, persen, type Des } from './desimal'

export interface Komponen {
  sumber_daya_id: string
  kode: string
  nama: string
  jenis: JenisSumberDaya
  satuan: string
  koefisien: Des
  harga: bigint | null
}

/** Harga satuan = round(Σ koefisien × harga dasar). Tanpa overhead/keuntungan (swakelola) dan tanpa PPN. */
export function hargaSatuanAhsp(k: Komponen[]): { harga: bigint | null; kurang: string[] } {
  const kurang = k.filter((x) => x.harga === null).map((x) => x.kode)
  if (kurang.length) return { harga: null, kurang }
  return { harga: keRupiah(jumlah(k.map((x) => kali(x.koefisien, dariRupiah(x.harga!))))), kurang: [] }
}

export interface BarisRab {
  id: string
  menu_id: string
  uraian: string
  satuan: string
  volume: Des
  harga_manual: bigint | null
  komponen: Komponen[]
}

export interface HasilBaris {
  id: string
  hargaSatuan: bigint | null
  jumlah: bigint | null
  kurang: string[]
}

export interface HasilRab {
  baris: HasilBaris[]
  perMenu: Record<string, bigint>
  total: bigint
  lengkap: boolean
  /** bobot (%) per id baris */
  bobot: Record<string, Des>
}

export function hitungRab(baris: BarisRab[]): HasilRab {
  const hasil: HasilBaris[] = baris.map((b) => {
    const { harga, kurang } =
      b.harga_manual !== null
        ? { harga: b.harga_manual, kurang: [] }
        : b.komponen.length === 0
          ? { harga: null, kurang: ['(AHSP tanpa komponen)'] }
          : hargaSatuanAhsp(b.komponen)
    return {
      id: b.id,
      hargaSatuan: harga,
      jumlah: harga === null ? null : keRupiah(kali(b.volume, dariRupiah(harga))),
      kurang,
    }
  })
  const perMenu: Record<string, bigint> = {}
  let total = 0n
  baris.forEach((b, i) => {
    const j = hasil[i].jumlah ?? 0n
    perMenu[b.menu_id] = (perMenu[b.menu_id] ?? 0n) + j
    total += j
  })
  const bobot: Record<string, Des> = {}
  for (const h of hasil) bobot[h.id] = persen(dariRupiah(h.jumlah ?? 0n), dariRupiah(total))
  return { baris: hasil, perMenu, total, lengkap: hasil.every((h) => h.jumlah !== null), bobot }
}

export interface Kebutuhan {
  sumber_daya_id: string
  kode: string
  nama: string
  jenis: JenisSumberDaya
  satuan: string
  /** Untuk upah: HOK (orang-hari) */
  kuantitas: Des
  harga: bigint | null
  biaya: bigint | null
}

const URUT_JENIS: Record<JenisSumberDaya, number> = { bahan: 0, upah: 1, alat: 2 }

/** Kebutuhan sumber daya seluruh RAB. Baris lumpsum diabaikan. */
export function kebutuhanSumberDaya(baris: BarisRab[]): Kebutuhan[] {
  const peta = new Map<string, Kebutuhan>()
  for (const b of baris) {
    if (b.harga_manual !== null) continue
    for (const k of b.komponen) {
      const q = kali(b.volume, k.koefisien)
      const ada = peta.get(k.sumber_daya_id)
      if (ada) ada.kuantitas += q
      else peta.set(k.sumber_daya_id, { sumber_daya_id: k.sumber_daya_id, kode: k.kode, nama: k.nama, jenis: k.jenis, satuan: k.satuan, kuantitas: q, harga: k.harga, biaya: null })
    }
  }
  const hasil = [...peta.values()].map((x) => ({
    ...x,
    biaya: x.harga === null ? null : keRupiah(kali(x.kuantitas, dariRupiah(x.harga))),
  }))
  return hasil.sort((a, b) => URUT_JENIS[a.jenis] - URUT_JENIS[b.jenis] || a.kode.localeCompare(b.kode))
}
