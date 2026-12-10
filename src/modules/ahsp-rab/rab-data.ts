// Ubah baris database RAB menjadi masukan mesin hitung (murni).
import type { RabItem, RabKomponen } from '../../lib/db-types'
import type { BarisRab, Komponen } from './ahsp-core'
import { parseDes } from './desimal'

export function keBarisRab(item: RabItem[], komponen: RabKomponen[]): BarisRab[] {
  const per = new Map<string, Komponen[]>()
  for (const k of komponen) {
    const daftar = per.get(k.rab_item_id) ?? []
    daftar.push({
      sumber_daya_id: k.sumber_daya_id, kode: k.kode, nama: k.nama, jenis: k.jenis, satuan: k.satuan,
      koefisien: parseDes(k.koefisien) ?? 0n,
      harga: k.harga === null ? null : BigInt(k.harga),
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
      volume: parseDes(i.volume) ?? 0n,
      harga_manual: i.harga_manual === null ? null : BigInt(i.harga_manual),
      komponen: per.get(i.id) ?? [],
    }))
}
