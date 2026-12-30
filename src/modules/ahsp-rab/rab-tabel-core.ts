// RAB satu tabel ala RumpakaSupervisor: bangunan (A, B, …) → judul (I) → sub judul (a) → judul kecil (a.1) → item (1, 2, …),
// plus rekap per menu dengan PPN opsional. Murni, tanpa React/Supabase.
import type { KategoriMenu, RabMenu } from '../../lib/db-types'
import { terbilang } from '../../lib/terbilang'
import type { HasilRab } from './ahsp-core'
import { susunHierarki } from './kelompok-core'
import { romawi } from '../../lib/romawi'

export const LABEL_KATEGORI: Record<KategoriMenu, string> = {
  persiapan: 'Persiapan',
  bangun_baru: 'Bangunan baru',
  rehabilitasi: 'Rehabilitasi',
  sanitasi: 'Sanitasi',
  management: 'Management',
  perabot: 'Mebeler',
}

/** 0 → A, 25 → Z, 26 → AA. */
export function hurufMenu(i: number): string {
  let n = i + 1
  let s = ''
  while (n > 0) {
    const r = (n - 1) % 26
    s = String.fromCharCode(65 + r) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

/** Nomor sub judul: 0 → a. Huruf kecil supaya tidak tertukar dengan huruf bangunan di tab dan rekap. */
export const hurufSub = (i: number): string => hurufMenu(i).toLowerCase()

/** Pemisah tingkat di kolom kelompok: "Pekerjaan beton › Sloof › Sloof S1" (maksimal 3 tingkat). */
export const PEMISAH_KELOMPOK = ' › '
export const jalurKelompok = (k: string) => k.split('›').map((x) => x.trim()).filter(Boolean).slice(0, 3)
const gabung = (xs: string[]) => xs.join(PEMISAH_KELOMPOK)

export function judulMenu(m: Pick<RabMenu, 'kategori' | 'nama' | 'jumlah' | 'satuan'>): string {
  return `${LABEL_KATEGORI[m.kategori]} · ${m.nama} (${m.jumlah} ${m.satuan.toLowerCase()})`
}

export interface KepalaJenjang<B> { tingkat: 1 | 2 | 3; nomor: string; nama: string; jalur: string; anggota: B[] }
/** Satu kelompok terdalam: judul-judul yang perlu ditulis sebelum itemnya (berurutan), lalu itemnya. */
export interface GrupJenjang<B> { kepala: KepalaJenjang<B>[]; jalur: string; item: B[] }

/**
 * Bangunan → judul (I) → sub judul (a) → judul kecil (a.1) → item (1) dari kolom kelompok "Judul › Sub judul › Judul kecil".
 * Judul yang sama selalu berkumpul (urut kemunculan pertama). `urutJudul` = urutan jalur judul yang dipaksakan per menu,
 * termasuk judul yang belum berisi item (rab_menu.judul_draf); tanpa itu judul kosong tidak ikut.
 * Dipakai tabel RAB, cetak, dan ekspor Excel supaya penomorannya sama.
 */
export function susunBerjenjang<M extends { id: string; urutan: number }, B extends { menu_id: string; uraian: string; kelompok?: string | null; urutan?: number }>(
  menu: M[], item: B[], urutJudul?: (m: M) => string[],
): { menu: M; grup: GrupJenjang<B>[] }[] {
  return susunHierarki(menu, item).map(({ menu: m, kelompok }) => {
    const isi = new Map<string, B[]>()
    for (const j of urutJudul?.(m) ?? []) { const k = gabung(jalurKelompok(j)); if (k) isi.set(k, []) }
    for (const k of kelompok) { const j = gabung(jalurKelompok(k.nama)) || k.nama; isi.set(j, [...(isi.get(j) ?? []), ...k.baris]) }
    const urutPrefix = new Map<string, number>()
    for (const jalur of isi.keys()) jalurKelompok(jalur).forEach((_, t, xs) => { const k = gabung(xs.slice(0, t + 1)); if (!urutPrefix.has(k)) urutPrefix.set(k, urutPrefix.size) })
    const kunciUrut = (jalur: string) => { const xs = jalurKelompok(jalur); return [0, 1, 2].map((t) => (t < xs.length ? urutPrefix.get(gabung(xs.slice(0, t + 1)))! : -1)) }
    const jalurUrut = [...isi.keys()].sort((a, b) => { const x = kunciUrut(a), y = kunciUrut(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] })
    const anggota = (pre: string) => [...isi].filter(([j]) => j === pre || j.startsWith(pre + PEMISAH_KELOMPOK)).flatMap(([, xs]) => xs)
    const nomor = [0, 0, 0]
    let sebelum: string[] = []
    const grup = jalurUrut.map((jalur) => {
      const xs = jalurKelompok(jalur)
      const kepala: KepalaJenjang<B>[] = []
      xs.forEach((nama, t) => {
        if (sebelum[t] === nama && sebelum.slice(0, t).join('|') === xs.slice(0, t).join('|')) return
        nomor[t]++
        for (let u = t + 1; u < 3; u++) nomor[u] = 0
        const no = t === 0 ? romawi(nomor[0]) : t === 1 ? hurufSub(nomor[1] - 1) : `${hurufSub(nomor[1] - 1)}.${nomor[2]}`
        const pre = gabung(xs.slice(0, t + 1))
        kepala.push({ tingkat: (t + 1) as 1 | 2 | 3, nomor: no, nama, jalur: pre, anggota: anggota(pre) })
        sebelum = xs.slice(0, t + 1)
      })
      sebelum = xs
      return { kepala, jalur, item: isi.get(jalur)! }
    })
    return { menu: m, grup }
  })
}

export interface Rekap {
  baris: { menuId: string; nomor: string; judul: string; jumlah: bigint; bobot: number }[]
  jumlah: bigint
  ppn: bigint
  total: bigint
  dibulatkan: bigint
  terbilang: string
}

/** PPN = round(jumlah × persen / 100) bila aktif; dibulatkan = ke bawah kelipatan 1.000. */
export function rekapRab(menu: RabMenu[], hasil: HasilRab, ppn: { aktif: boolean; persen: number }): Rekap {
  const urut = [...menu].sort((a, b) => a.urutan - b.urutan)
  const jumlah = hasil.total
  const baris = urut.map((m, i) => {
    const j = hasil.perMenu[m.id] ?? 0n
    return { menuId: m.id, nomor: hurufMenu(i), judul: judulMenu(m), jumlah: j, bobot: jumlah === 0n ? 0 : (Number(j) / Number(jumlah)) * 100 }
  })
  const pajak = ppn.aktif ? BigInt(Math.round((Number(jumlah) * ppn.persen) / 100)) : 0n
  const total = jumlah + pajak
  const dibulatkan = (total / 1000n) * 1000n
  return { baris, jumlah, ppn: pajak, total, dibulatkan, terbilang: terbilang(Number(dibulatkan)) }
}

/** Nomor lengkap tiap item seperti di RAB: bangunan, judul, lalu nomor item ("B.II.3"). Unik di seluruh RAB. */
export function nomorItem<B extends { id: string; menu_id: string; uraian: string; kelompok?: string | null; urutan?: number }>(menu: { id: string; urutan: number }[], item: B[]): Map<string, string> {
  const hasil = new Map<string, string>()
  susunBerjenjang(menu, item).forEach(({ grup }, m) => {
    let judul: string[] = []
    for (const g of grup) {
      // Judul kecil sudah memuat huruf sub judulnya ("a.1")
      for (const k of g.kepala) judul = [...judul.slice(0, k.tingkat === 3 ? 1 : k.tingkat - 1), k.nomor]
      g.item.forEach((b, i) => hasil.set(b.id, [hurufMenu(m), ...judul, i + 1].join('.')))
    }
  })
  return hasil
}
