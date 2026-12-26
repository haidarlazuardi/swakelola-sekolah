// Ubah baris database RAB menjadi masukan mesin hitung (murni).
import type { RabItem, RabKomponen, RabMenu } from '../../lib/db-types'
import { hitungRab, type BarisRab, type Komponen } from './ahsp-core'
import { desDb, formatDesTetap } from './desimal'
import { tkdnDb } from './tkdn-core'

export function keBarisRab(item: RabItem[], komponen: RabKomponen[]): BarisRab[] {
  const per = new Map<string, Komponen[]>()
  for (const k of komponen) {
    const daftar = per.get(k.rab_item_id) ?? []
    daftar.push({
      sumber_daya_id: k.sumber_daya_id, kode: k.kode, nama: k.nama, jenis: k.jenis, satuan: k.satuan,
      koefisien: desDb(k.koefisien) ?? 0n,
      harga: k.harga === null ? null : BigInt(k.harga),
      tkdn: tkdnDb(k.tkdn_persen),
    })
    per.set(k.rab_item_id, daftar)
  }
  return [...item]
    .sort((a, b) => a.urutan - b.urutan)
    .map((i) => ({
      id: i.id,
      menu_id: i.menu_id,
      uraian: i.uraian,
      satuan: i.satuan,
      volume: desDb(i.volume) ?? 0n,
      harga_manual: i.harga_manual === null ? null : BigInt(i.harga_manual),
      komponen: per.get(i.id) ?? [],
      overhead: Number(i.overhead_persen ?? 0) || 0,
      tkdn: tkdnDb(i.tkdn_persen),
    }))
}

/** Nilai RAB per menu (rupiah bulat, sebelum CCO). */
export function nilaiPerMenu(item: RabItem[], komponen: RabKomponen[]): Map<string, number> {
  const baris = keBarisRab(item, komponen)
  const jumlah = new Map(hitungRab(baris).baris.map((h) => [h.id, h.jumlah]))
  const per = new Map<string, number>()
  for (const b of baris) per.set(b.menu_id, (per.get(b.menu_id) ?? 0) + Number(jumlah.get(b.id) ?? 0n))
  return per
}

/** Item semua bangunan Management beserta nilainya, urut seperti di RAB (rincian biaya administrasi RPD). */
export function itemManagement(menu: RabMenu[], item: RabItem[], komponen: RabKomponen[]) {
  const jumlah = new Map(hitungRab(keBarisRab(item, komponen)).baris.map((h) => [h.id, h.jumlah]))
  return [...menu].filter((m) => m.kategori === 'management').sort((a, b) => a.urutan - b.urutan).flatMap((m) =>
    item.filter((i) => i.menu_id === m.id).sort((a, b) => a.urutan - b.urutan)
      .map((i) => ({ id: i.id, uraian: i.persen_fisik == null ? i.uraian : `${i.uraian} (${formatDesTetap(desDb(i.persen_fisik) ?? 0n, 2, 3)}%)`, volume: Number(i.volume), satuan: i.satuan, jumlah: Number(jumlah.get(i.id) ?? 0n) })))
}
