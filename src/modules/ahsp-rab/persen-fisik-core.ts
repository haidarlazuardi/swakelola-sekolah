// Biaya manajemen sebagai persen dari biaya fisik (RAB tanpa Management dan Mebeler). Selama draf harganya selalu dihitung
// ulang dari isi RAB; saat diminta dicek dan dikunci, database menuliskannya dengan rumus yang sama (app.hitung_persen_fisik).
import type { KategoriMenu, Numerik, RabItem, RabKomponen, RabMenu } from '../../lib/db-types'
import { hitungRab } from './ahsp-core'
import { desDb, formatDesTetap, keRupiah, parseDesKetik } from './desimal'
import { keBarisRab } from './rab-data'

const BUKAN_FISIK: readonly KategoriMenu[] = ['management', 'perabot']
export const PERSEN_MAKS = 100

/** Jumlah harga semua bangunan fisik; baris persen tidak pernah ikut jadi dasarnya sendiri. */
export function biayaFisik(menu: Pick<RabMenu, 'id' | 'kategori'>[], item: RabItem[], komponen: RabKomponen[]): bigint {
  const fisik = new Set(menu.filter((m) => !BUKAN_FISIK.includes(m.kategori)).map((m) => m.id))
  return hitungRab(keBarisRab(item.filter((i) => fisik.has(i.menu_id) && i.persen_fisik == null), komponen)).total
}

/** Persen × biaya fisik, dibulatkan ke rupiah. */
export const nilaiPersen = (persen: Numerik, fisik: bigint): bigint => keRupiah(((desDb(persen) ?? 0n) * fisik) / 100n)

/** Item dengan harga baris persen yang sudah mengikuti biaya fisik terbaru; volumenya selalu 1. */
export function isiPersenFisik(menu: Pick<RabMenu, 'id' | 'kategori'>[], item: RabItem[], komponen: RabKomponen[]): RabItem[] {
  if (!item.some((i) => i.persen_fisik != null)) return item
  const fisik = biayaFisik(menu, item, komponen)
  return item.map((i) => (i.persen_fisik == null ? i : { ...i, volume: '1', harga_manual: Number(nilaiPersen(i.persen_fisik, fisik)) }))
}

/** Ketikan persen → teks baku numeric (sampai 3 desimal); null = kosong, nol, tidak terbaca, atau lebih dari 100. */
export function bacaPersenFisik(teks: string): string | null {
  const d = parseDesKetik(teks.replace(/%/g, '').trim())
  if (d === null) return null
  const n = Math.round(Number(d) / 1e3) / 1e3
  return n > 0 && n <= PERSEN_MAKS ? String(n) : null
}
/** "2.07" → "2,07". */
export const teksPersenFisik = (p: Numerik) => formatDesTetap(desDb(p) ?? 0n, 2, 3)
