// Lembar RAB: RAB sebagai daftar baris datar seperti di Excel (bangunan → judul → sub judul → item).
// Baris `ruang` = satu bangunan, yang di layar menjadi satu tab. Semua perubahan
// tabel (ketik, jadikan judul, pindah, hapus, tempel, urungkan) adalah fungsi murni Lembar → Lembar; yang dikirim ke
// database hanya selisihnya (RPC simpan_lembar_rab).
import type { KategoriMenu, Numerik, RabItem, RabMenu } from '../../lib/db-types'
import { bulatkan, desDb, keTeksDb, parseDesKetik } from './desimal'
import { kategoriMenu } from './impor-pintar'
import { kelompokItem, kelompokOtomatis } from './kelompok-core'
import { hurufMenu, hurufSub, jalurKelompok, PEMISAH_KELOMPOK, susunBerjenjang } from './rab-tabel-core'
import { romawi } from '../../lib/romawi'

export interface BarisRuang { jenis: 'ruang'; id: string; nama: string; kategori: KategoriMenu; jumlah: number; satuan: string }
/** `id` = "<id ruang>:<jalur judul>", dihitung ulang oleh `normalkan`. */
export interface BarisJudul { jenis: 'judul'; id: string; tingkat: 1 | 2 | 3; nama: string }
export interface BarisItem {
  jenis: 'item'; id: string; uraian: string; satuan: string
  /** Teks baku numeric, mis. "12.5". */
  volume: string
  ahsp_id: string | null
  harga_manual: number | null
  /** TKDN (%) item berharga langsung; item beranalisa menghitungnya dari komponen. */
  tkdn_persen: Numerik | null
  /** Biaya manajemen: persen dari biaya fisik; null = harga dari analisa atau diketik. */
  persen_fisik: Numerik | null
}
export type BarisLembar = BarisRuang | BarisJudul | BarisItem
export type Lembar = BarisLembar[]
/** Hasil satu perubahan; `fokus` = id baris yang sebaiknya aktif sesudahnya. */
export interface Ubahan { lembar: Lembar; fokus: string | null }

export const MAKS_KELOMPOK = 250
const idBaru = () => crypto.randomUUID()
const bersih = (s: string) => s.replace(/›/g, '-').replace(/\s+/g, ' ').trim()
export const volumeBaku = (v: string | number) => keTeksDb(desDb(v) ?? 0n)
export const namaBaris = (b: BarisLembar) => (b.jenis === 'item' ? b.uraian : b.nama)
/** Pekerjaan lumpsum yang harga satuannya boleh diketik; di bangunan Mebeler satuan apa pun boleh. Aturan yang sama ada di ajukan_rab (database). */
export const satuanLumpsum = (satuan: string) => /^(ls|lump ?sum|paket)\.?$/i.test(satuan.trim())
/** Belum punya harga yang sah: analisanya harus dipilih dulu, kecuali biaya persen, serta lumpsum dan mebeler yang harganya sudah diketik. */
export const tanpaAnalisa = (b: { ahsp_id: string | null; satuan: string; harga_manual: number | null; persen_fisik?: Numerik | null }, kategori: KategoriMenu | undefined) =>
  b.ahsp_id === null && b.persen_fisik == null && !((kategori === 'perabot' || satuanLumpsum(b.satuan)) && Number(b.harga_manual ?? 0) > 0)
/** Item RAB yang belum punya harga yang sah, menurut kategori bangunannya. */
export function daftarTanpaAnalisa<T extends Parameters<typeof tanpaAnalisa>[0] & { menu_id: string }>(menu: Pick<RabMenu, 'id' | 'kategori'>[], item: T[]): T[] {
  const kategori = new Map(menu.map((m) => [m.id, m.kategori]))
  return item.filter((i) => tanpaAnalisa(i, kategori.get(i.menu_id)))
}

export type IsianHarga = Pick<BarisItem, 'ahsp_id' | 'satuan' | 'harga_manual'> & Partial<Pick<BarisItem, 'volume' | 'tkdn_persen' | 'persen_fisik'>>
/** Isi baris setelah memilih analisa: satuan dan harga mengikuti analisanya. */
export const isianAnalisa = (a: { id: string; satuan: string }): IsianHarga => ({ ahsp_id: a.id, satuan: a.satuan, harga_manual: null, tkdn_persen: null, persen_fisik: null })
/** Isi baris dengan harga ketikan. Volume yang masih kosong jadi 1; `tkdn` undefined = TKDN tidak dipakai; `satuan` diisi untuk mebeler. */
export const isianLumpsum = (b: Pick<BarisItem, 'satuan'> & { volume: string | number }, harga: number, o: { tkdn?: string | null; adaHitungan: boolean; satuan?: string }): IsianHarga => ({
  ahsp_id: null, satuan: o.satuan ?? (satuanLumpsum(b.satuan) ? b.satuan : 'Ls'), harga_manual: harga, persen_fisik: null,
  ...(Number(b.volume) === 0 && !o.adaHitungan ? { volume: '1' } : {}), ...(o.tkdn !== undefined ? { tkdn_persen: o.tkdn } : {}),
})

/** Isi baris biaya manajemen; rupiahnya dihitung dari biaya fisik oleh isiPersenFisik. */
export const isianPersen = (persen: string): IsianHarga => ({ ahsp_id: null, satuan: 'Ls', harga_manual: 0, volume: '1', tkdn_persen: null, persen_fisik: persen })

export const itemBaru = (uraian: string, o: Partial<BarisItem> = {}): BarisItem =>
  ({ jenis: 'item', id: idBaru(), uraian: uraian.trim(), satuan: '', volume: '0', ahsp_id: null, harga_manual: 0, tkdn_persen: null, persen_fisik: null, ...o })
/** Satu bangunan = satu tab, jadi jumlah tidak diisi dan satuannya mengikuti kategori. */
const SATUAN_RUANG: Record<KategoriMenu, string> = { persiapan: 'Ls', management: 'Ls', sanitasi: 'Ls', perabot: 'Paket', rehabilitasi: 'Ruang', bangun_baru: 'Ruang' }
export function ruangBaru(nama: string, kategori: KategoriMenu = kategoriMenu(nama)): BarisRuang {
  return { jenis: 'ruang', id: idBaru(), nama: nama.trim(), kategori, jumlah: 1, satuan: SATUAN_RUANG[kategori] }
}

// ---------- Database ↔ lembar ----------
type MenuDb = Pick<RabMenu, 'id' | 'urutan' | 'nama' | 'kategori' | 'jumlah' | 'satuan'> & { judul_draf?: string[] }
type ItemDb = Pick<RabItem, 'id' | 'menu_id' | 'urutan' | 'uraian' | 'satuan' | 'volume' | 'ahsp_id' | 'harga_manual' | 'tkdn_persen' | 'persen_fisik'> & { kelompok?: string }
export interface IsiRabDb { menu: MenuDb[]; item: ItemDb[] }

export function keLembar(db: IsiRabDb): Lembar {
  return susunBerjenjang(db.menu, db.item, (m) => m.judul_draf ?? []).flatMap(({ menu: m, grup }) => [
    { jenis: 'ruang' as const, id: m.id, nama: m.nama, kategori: m.kategori, jumlah: m.jumlah, satuan: m.satuan },
    ...grup.flatMap((g): Lembar => [
      ...g.kepala.map((k) => ({ jenis: 'judul' as const, id: `${m.id}:${k.jalur}`, tingkat: k.tingkat, nama: k.nama })),
      ...g.item.map((i) => ({ jenis: 'item' as const, id: i.id, uraian: i.uraian, satuan: i.satuan, volume: volumeBaku(i.volume), ahsp_id: i.ahsp_id, harga_manual: i.harga_manual, tkdn_persen: i.tkdn_persen ?? null, persen_fisik: i.persen_fisik ?? null })),
    ]),
  ])
}

/**
 * Lembar → isi database. Urutan dan kelompok lama dipertahankan selama masih benar, supaya mengubah satu baris
 * tidak ikut menulis ulang baris lain. Item tanpa judul di atasnya masuk judul yang ditebak dari uraiannya.
 */
export function keIsiDb(l: Lembar, lama: IsiRabDb = { menu: [], item: [] }): IsiRabDb {
  const menuLama = new Map(lama.menu.map((m) => [m.id, m]))
  const itemLama = new Map(lama.item.map((i) => [i.id, i]))
  const menu: MenuDb[] = []
  const item: ItemDb[] = []
  let jalur: string[] = []
  let urutItem = 0
  let judul = new Map<string, number>()
  const tutup = () => {
    const m = menu.at(-1)
    if (m) m.judul_draf = [...judul].some(([j, n]) => n === 0 && ![...judul.keys()].some((x) => x.startsWith(j + PEMISAH_KELOMPOK))) ? [...judul.keys()] : []
  }
  const pakaiJudul = () => { const j = jalur.join(PEMISAH_KELOMPOK); if (!judul.has(j)) judul.set(j, 0); return j }
  const bukaRuang = (r: BarisRuang) => {
    tutup()
    const l0 = menuLama.get(r.id)
    const sebelum = menu.at(-1)?.urutan ?? 0
    menu.push({ id: r.id, urutan: l0 && l0.urutan > sebelum ? l0.urutan : sebelum + 1, nama: r.nama, kategori: r.kategori, jumlah: r.jumlah, satuan: r.satuan, judul_draf: [] })
    jalur = []; urutItem = 0; judul = new Map()
  }
  for (const b of l) {
    if (b.jenis === 'ruang') { bukaRuang(b); continue }
    if (!menu.length) bukaRuang(ruangBaru('Pekerjaan'))
    if (b.jenis === 'judul') {
      const induk = jalur.slice(0, Math.min(b.tingkat - 1, jalur.length))
      jalur = [...induk, bersih(b.nama) || 'Tanpa judul']
      pakaiJudul()
      continue
    }
    if (!jalur.length) jalur = [kelompokOtomatis(b.uraian)]
    const j = pakaiJudul()
    judul.set(j, judul.get(j)! + 1)
    const i0 = itemLama.get(b.id)
    const menu_id = menu.at(-1)!.id
    urutItem = i0 && i0.menu_id === menu_id && i0.urutan > urutItem ? i0.urutan : urutItem + 1
    // Kelompok kosong = ditebak dari uraian; biarkan kosong selama tebakannya sama dengan judul di lembar
    const tetap = i0 && jalurKelompok(kelompokItem({ uraian: b.uraian, kelompok: i0.kelompok })).join(PEMISAH_KELOMPOK) === j
    item.push({ id: b.id, menu_id, urutan: urutItem, kelompok: tetap ? i0.kelompok ?? '' : j, uraian: b.uraian, satuan: b.satuan, volume: b.volume, ahsp_id: b.ahsp_id, harga_manual: b.harga_manual, tkdn_persen: b.tkdn_persen, persen_fisik: b.persen_fisik })
  }
  tutup()
  return { menu, item }
}

/** Bentuk baku: judul kembar di satu ruang digabung, tingkat judul dirapikan, tiap item punya ruang dan judul. */
export const normalkan = (l: Lembar): Lembar => keLembar(keIsiDb(l))

/** Normalkan sambil mengikuti baris `i` (id judul berubah bila namanya berubah). */
function rapikan(l: Lembar, i: number | null): Ubahan {
  const lembar = normalkan(l)
  if (i === null || !l[i]) return { lembar, fokus: null }
  const b = l[i]
  if (b.jenis !== 'judul') return { lembar, fokus: b.id }
  const db = keIsiDb(l.slice(0, i + 1))
  return { lembar, fokus: keLembar(db).filter((x) => x.jenis === 'judul').at(-1)?.id ?? null }
}

// ---------- Selisih untuk disimpan ----------
export interface UbahanDb {
  menu: Record<string, unknown>[]
  item: Record<string, unknown>[]
  hapus_item: string[]
  hapus_menu: string[]
}
const sama = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

export function selisihDb(lama: IsiRabDb, baru: IsiRabDb): UbahanDb {
  const beda = <T extends { id: string }>(xs: T[], ys: T[], kolom: (keyof T)[], baku: (x: T, k: keyof T) => unknown) => {
    const per = new Map(xs.map((x) => [x.id, x]))
    return ys.flatMap((y): Record<string, unknown>[] => {
      const x = per.get(y.id)
      if (!x) return [{ baru: true, id: y.id, ...Object.fromEntries(kolom.map((k) => [k, baku(y, k)])) }]
      const ubah = kolom.filter((k) => !sama(baku(x, k), baku(y, k)))
      return ubah.length ? [{ id: y.id, ...Object.fromEntries(ubah.map((k) => [k, baku(y, k)])) }] : []
    })
  }
  const hilang = (xs: { id: string }[], ys: { id: string }[]) => { const ada = new Set(ys.map((y) => y.id)); return xs.filter((x) => !ada.has(x.id)).map((x) => x.id) }
  return {
    menu: beda(lama.menu, baru.menu, ['urutan', 'kategori', 'nama', 'jumlah', 'satuan', 'judul_draf'], (m, k) => (k === 'judul_draf' ? m.judul_draf ?? [] : m[k])),
    item: beda(lama.item, baru.item, ['menu_id', 'urutan', 'kelompok', 'uraian', 'satuan', 'volume', 'ahsp_id', 'harga_manual', 'tkdn_persen', 'persen_fisik'],
      (i, k) => (k === 'volume' ? volumeBaku(i.volume) : k === 'kelompok' ? i.kelompok ?? '' : i[k])),
    hapus_item: hilang(lama.item, baru.item),
    hapus_menu: hilang(lama.menu, baru.menu),
  }
}
/** Terapkan selisih ke isi database lain (dipakai Urungkan: hanya perubahan itu yang dibalik, bukan seluruh RAB). */
export function terapkanSelisih(db: IsiRabDb, u: UbahanDb): IsiRabDb {
  const gabung = <T extends { id: string }>(xs: T[], ubah: Record<string, unknown>[], hapus: string[]): T[] => {
    const buang = new Set(hapus)
    const per = new Map(ubah.map(({ baru: _, ...x }) => [x.id as string, x]))
    const ada = new Set(xs.map((x) => x.id))
    return [
      ...xs.filter((x) => !buang.has(x.id)).map((x) => (per.has(x.id) ? { ...x, ...per.get(x.id) } : x)),
      ...ubah.filter((x) => x.baru && !ada.has(x.id as string)).map((x) => per.get(x.id as string) as unknown as T),
    ]
  }
  const hapusMenu = new Set(u.hapus_menu)
  const item = gabung(db.item, u.item, u.hapus_item)
  return { menu: gabung(db.menu, u.menu, u.hapus_menu), item: item.filter((i) => !hapusMenu.has(i.menu_id)) }
}
export const adaSelisih = (u: UbahanDb) => u.menu.length + u.item.length + u.hapus_item.length + u.hapus_menu.length > 0

// ---------- Tampilan ----------
export interface BarisTampil { baris: BarisLembar; nomor: string; jumlah: bigint; ruang: string }

/** Nomor (A, I, a, a.1, 1) dan jumlah harga tiap baris; ruang dan judul menjumlahkan isinya. */
export function susunTampilan(l: Lembar, jumlahItem: Map<string, bigint>): BarisTampil[] {
  const out: BarisTampil[] = []
  let nRuang = 0
  let nItem = 0
  const nJudul = [0, 0, 0]
  let ruang: BarisTampil | null = null
  let judul: { t: number; b: BarisTampil }[] = []
  for (const b of l) {
    const x: BarisTampil = { baris: b, nomor: '', jumlah: 0n, ruang: ruang?.baris.id ?? '' }
    if (b.jenis === 'ruang') {
      x.nomor = hurufMenu(nRuang++); x.ruang = b.id
      ruang = x; judul = []; nJudul.fill(0); nItem = 0
    } else if (b.jenis === 'judul') {
      const t = b.tingkat - 1
      nJudul[t]++
      nJudul.fill(0, t + 1)
      const huruf = hurufSub(Math.max(0, nJudul[1] - 1))
      x.nomor = t === 0 ? romawi(nJudul[0]) : t === 1 ? huruf : `${huruf}.${nJudul[2]}`
      judul = [...judul.filter((j) => j.t < t), { t, b: x }]
      nItem = 0
    } else {
      x.nomor = String(++nItem)
      x.jumlah = jumlahItem.get(b.id) ?? 0n
      if (ruang) ruang.jumlah += x.jumlah
      for (const j of judul) j.b.jumlah += x.jumlah
    }
    out.push(x)
  }
  return out
}

// ---------- Perubahan ----------
const cari = (l: Lembar, id: string) => l.findIndex((b) => b.id === id)
/** Akhir (eksklusif) blok milik baris i: ruang beserta isinya, judul beserta isinya, atau item itu saja. */
function akhirBlok(l: Lembar, i: number): number {
  const b = l[i]
  if (b.jenis === 'item') return i + 1
  let j = i + 1
  while (j < l.length) {
    const x = l[j]
    if (x.jenis === 'ruang' || (b.jenis === 'judul' && x.jenis === 'judul' && x.tingkat <= b.tingkat)) break
    j++
  }
  return j
}

export function ubahNama(l: Lembar, id: string, teks: string): Ubahan | null {
  const i = cari(l, id)
  if (i < 0 || !teks.trim() || teks.trim() === namaBaris(l[i])) return null
  const b = l[i]
  return rapikan(l.map((x, j) => (j !== i ? x : b.jenis === 'item' ? { ...b, uraian: teks.trim() } : { ...b, nama: b.jenis === 'judul' ? bersih(teks) : teks.trim() })), i)
}

export function ubahItem(l: Lembar, id: string, u: Partial<Omit<BarisItem, 'jenis' | 'id'>>): Ubahan | null {
  const i = cari(l, id)
  const b = l[i]
  if (!b || b.jenis !== 'item' || !Object.entries(u).some(([k, v]) => !sama(b[k as keyof BarisItem], v))) return null
  return rapikan(l.map((x, j) => (j === i ? { ...b, ...u } : x)), i)
}

// ---------- Bangunan (tab) ----------
/** Baris satu bangunan: baris bangunannya lalu semua isinya. */
export function isiBangunan(l: Lembar, id: string): Lembar {
  const i = cari(l, id)
  return i < 0 ? [] : l.slice(i, akhirBlok(l, i))
}
export const daftarBangunan = (l: Lembar): BarisRuang[] => l.filter((b): b is BarisRuang => b.jenis === 'ruang')

/** Persen bawaan tiga biaya manajemen, dipakai saat bangunan Management dibuat. */
export interface PersenManajemen { perencanaan: number; pengawasan: number; pengelolaan: number }

/** Tab baru. Bangunan Management langsung berisi tiga biaya persennya bila `persen` diberikan. */
export function tambahBangunan(l: Lembar, nama: string, kategori: KategoriMenu, persen?: PersenManajemen): Ubahan | null {
  if (!nama.trim()) return null
  const baru = ruangBaru(nama, kategori)
  const isi: Lembar = kategori !== 'management' || !persen ? [] : [
    { jenis: 'judul', id: '', tingkat: 1, nama: 'Biaya manajemen' },
    ...([['Perencanaan', persen.perencanaan], ['Pengawasan', persen.pengawasan], ['Pengelolaan', persen.pengelolaan]] as const).map(([u, p]) => itemBaru(u, isianPersen(String(p)))),
  ]
  return { lembar: normalkan([...l, baru, ...isi]), fokus: baru.id }
}

/** Isi bangunan sebagai salinan lepas: item mendapat id baru, jadi perubahannya tidak saling memengaruhi. */
const salinIsi = (isi: Lembar): Lembar => isi.map((b) => (b.jenis === 'item' ? { ...b, id: idBaru() } : b))

/** "Ruang Kelas 1" → "Ruang Kelas 2" (nomor berikutnya yang belum dipakai); tanpa nomor → "Toilet 2". */
export function namaSalinan(l: Lembar, nama: string): string {
  const [, dasar, angka] = /^(.*?)\s*(\d+)?$/.exec(nama.trim())!
  const ada = new Set(daftarBangunan(l).map((b) => b.nama.toLowerCase()))
  let n = Number(angka ?? 1) + 1
  while (ada.has(`${dasar} ${n}`.trim().toLowerCase())) n++
  return `${dasar} ${n}`.trim()
}

/** Salinan bangunan beserta isinya, tepat di sebelah kanan aslinya. */
export function duplikatBangunan(l: Lembar, id: string): Ubahan | null {
  const [b, ...isi] = isiBangunan(l, id)
  if (b?.jenis !== 'ruang') return null
  const k = cari(l, id) + isi.length + 1
  const baru: BarisRuang = { ...b, id: idBaru(), nama: namaSalinan(l, b.nama) }
  return { lembar: normalkan([...l.slice(0, k), baru, ...salinIsi(isi), ...l.slice(k)]), fokus: baru.id }
}

/** Ganti seluruh isi bangunan `id` dengan salinan isi `sumber` (sekali salin); nama dan kategorinya tetap. */
export function samakanBangunan(l: Lembar, id: string, sumber: string): Ubahan | null {
  const i = cari(l, id)
  const isi = isiBangunan(l, sumber).slice(1)
  if (i < 0 || id === sumber || !isi.length) return null
  return { lembar: normalkan([...l.slice(0, i + 1), ...salinIsi(isi), ...l.slice(akhirBlok(l, i))]), fokus: id }
}

export function ubahBangunan(l: Lembar, id: string, nama: string, kategori: KategoriMenu): Ubahan | null {
  const a = ubahNama(l, id, nama)
  return ubahKategori(a?.lembar ?? l, id, kategori) ?? a
}

/** Satuan ikut kategori, kecuali yang ditentukan sendiri (mis. dari Excel). Jumlah tidak disentuh. */
export function ubahKategori(l: Lembar, id: string, kategori: KategoriMenu): Ubahan | null {
  const i = cari(l, id)
  const b = l[i]
  if (!b || b.jenis !== 'ruang' || b.kategori === kategori) return null
  return rapikan(l.map((x, j) => (j === i ? { ...b, kategori, satuan: b.satuan === SATUAN_RUANG[b.kategori] ? SATUAN_RUANG[kategori] : b.satuan } : x)), i)
}

/** Jenis baris di dalam satu bangunan. */
export type JenisPilihan = 'judul' | 'sub' | 'item'
export const jenisPilihan = (b: BarisJudul | BarisItem): JenisPilihan => (b.jenis === 'judul' ? (b.tingkat === 1 ? 'judul' : 'sub') : 'item')
const kepalaBaru = (ke: 'judul' | 'sub', nama: string): BarisJudul => ({ jenis: 'judul', id: '', tingkat: ke === 'judul' ? 1 : 2, nama: bersih(nama) })

/**
 * Tempat judul baru yang diminta di posisi k. Di antara item, tepat di situ (item di bawahnya ikut).
 * Di akhir isi satu judul, dilewatkan dulu ke belakang bagian yang lebih dalam supaya tidak merebut isinya.
 */
function tempatKepala(l: Lembar, k: number, b: BarisJudul): number {
  if (l[k]?.jenis === 'item') return k
  while (k < l.length) {
    const x = l[k]
    if (x.jenis === 'ruang' || (x.jenis === 'judul' && x.tingkat <= b.tingkat)) break
    k++
  }
  return k
}

/** Ketikan di baris kosong, masuk tepat di bawah baris `setelah` (null = paling bawah). */
export function tambahBaris(l: Lembar, setelah: string | null, teks: string, ke: JenisPilihan = 'item'): Ubahan | null {
  if (!teks.trim()) return null
  const i = setelah === null ? l.length - 1 : cari(l, setelah)
  const baru = ke === 'item' ? itemBaru(teks) : kepalaBaru(ke, teks)
  let k = i + 1
  if (baru.jenis !== 'item') k = tempatKepala(l, k, baru)
  // Menyisip di awal bangunan yang sudah punya judul: masuk ke judul pertamanya, bukan membuat judul lain
  else if (l[i]?.jenis === 'ruang') while (l[k]?.jenis === 'judul') k++
  return rapikan([...l.slice(0, k), baru, ...l.slice(k)], k)
}

/**
 * Baris terakhir tiap judul → judul (atau ruang tanpa judul) pemiliknya: di bawahnya ada baris kosong untuk menambah item.
 * Judul yang isinya hanya sub judul tidak dapat; bagian paling akhir memakai baris kosong terbawah.
 */
export function ujungJudul(l: Lembar): Map<string, BarisRuang | BarisJudul> {
  const ujung = new Map<string, BarisRuang | BarisJudul>()
  let kepala: BarisRuang | BarisJudul | null = null
  l.slice(0, -1).forEach((b, i) => {
    if (b.jenis !== 'item') kepala = b
    const x = l[i + 1]
    const berisiJudul = x.jenis === 'judul' && (b.jenis === 'ruang' || (b.jenis === 'judul' && x.tingkat > b.tingkat))
    if (kepala && x.jenis !== 'item' && !berisiJudul) ujung.set(b.id, kepala)
  })
  return ujung
}

/** Alasan baris tidak bisa dijadikan jenis itu, atau null bila boleh. */
export function larangan(l: Lembar, id: string, ke: JenisPilihan): string | null {
  return ke === 'sub' && !adaJudul(l, cari(l, id) - 1) ? 'Sub judul perlu judul di atasnya' : null
}
/** Ada judul di bangunan yang sama, dari baris `i` ke atas. */
function adaJudul(l: Lembar, i: number): boolean {
  for (let j = i; j >= 0 && l[j].jenis !== 'ruang'; j--) if (l[j].jenis === 'judul') return true
  return false
}
/** Sub judul hanya bisa ditambahkan di bawah `setelah` (null = paling bawah) bila sudah ada judul di bangunannya. */
export const bolehSub = (l: Lembar, setelah: string | null) => adaJudul(l, setelah === null ? l.length - 1 : cari(l, setelah))

const nomorFokus = (u: Ubahan | null): string => (u && susunTampilan(u.lembar, new Map()).find((x) => x.baris.id === u.fokus)?.nomor) || ''
/** Nomor yang didapat ketikan baru di bawah `setelah` untuk tiap jenis; '' bila jenis itu tidak bisa dipilih. */
export function nomorBaru(l: Lembar, setelah: string | null): Record<JenisPilihan, string> {
  const no = (ke: JenisPilihan) => nomorFokus(tambahBaris(l, setelah, 'Baris baru', ke))
  return { judul: no('judul'), sub: bolehSub(l, setelah) ? no('sub') : '', item: no('item') }
}
/** Nomor yang didapat baris `id` bila dijadikan jenis itu; '' bila tidak bisa. */
export const nomorJadi = (l: Lembar, id: string, ke: JenisPilihan) => nomorFokus(jadikan(l, id, ke))

export function jadikan(l: Lembar, id: string, ke: JenisPilihan): Ubahan | null {
  const i = cari(l, id)
  const b = l[i]
  if (!b || b.jenis === 'ruang' || jenisPilihan(b) === ke || larangan(l, id, ke)) return null
  const nama = namaBaris(b)
  const baru: BarisLembar = ke === 'item' ? itemBaru(nama) : kepalaBaru(ke, nama)
  return rapikan(l.map((x, j) => (j === i ? baru : x)), i)
}

export function hapusBaris(l: Lembar, id: string): Ubahan | null {
  const i = cari(l, id)
  if (i < 0) return null
  const sisa = [...l.slice(0, i), ...l.slice(akhirBlok(l, i))]
  return rapikan(sisa, sisa.length ? Math.min(i, sisa.length - 1) : null)
}
/** Id baris terpilih beserta seluruh isi judulnya. */
function denganIsi(l: Lembar, ids: Iterable<string>): Set<string> {
  const s = new Set<string>()
  for (const id of ids) {
    const i = cari(l, id)
    if (i >= 0) for (const b of l.slice(i, akhirBlok(l, i))) s.add(b.id)
  }
  return s
}
/** Item yang ikut terhapus bila semua baris ini dihapus, tanpa dihitung dobel. */
export const itemDalam = (l: Lembar, ids: Iterable<string>): string[] => {
  const s = denganIsi(l, ids)
  return l.filter((b) => b.jenis === 'item' && s.has(b.id)).map((b) => b.id)
}
/** Hapus beberapa baris sekaligus; judul terhapus beserta isinya. Bangunan (tab) tidak ikut terhapus. */
export function hapusBanyakBaris(l: Lembar, ids: Iterable<string>): Ubahan | null {
  const s = denganIsi(l, [...ids].filter((id) => l.some((b) => b.id === id && b.jenis !== 'ruang')))
  return s.size ? rapikan(l.filter((b) => !s.has(b.id)), null) : null
}
/** Banyaknya item yang ikut terhapus bersama baris ini (0 untuk item biasa). */
export function isiBlok(l: Lembar, id: string): number {
  const i = cari(l, id)
  return i < 0 ? 0 : l.slice(i + 1, akhirBlok(l, i)).filter((b) => b.jenis === 'item').length
}

export function pindahBaris(l: Lembar, id: string, arah: -1 | 1): Ubahan | null {
  const i = cari(l, id)
  if (i < 0) return null
  const b = l[i]
  if (b.jenis === 'item') {
    const sisa = l.filter((_, j) => j !== i)
    const k = i + arah
    // Item tidak pernah pindah ke bangunan (tab) lain
    if (k <= 0 || k > sisa.length || sisa[k - (arah === 1 ? 1 : 0)].jenis === 'ruang') return null
    if (arah === -1 && sisa[k - 1].jenis === 'ruang') return null
    return rapikan([...sisa.slice(0, k), b, ...sisa.slice(k)], k)
  }
  const akhir = akhirBlok(l, i)
  const setara = (x: BarisLembar | undefined) => !!x && x.jenis === b.jenis && (b.jenis === 'ruang' || (x as BarisJudul).tingkat === (b as BarisJudul).tingkat)
  if (arah === 1) {
    if (!setara(l[akhir])) return null
    const akhir2 = akhirBlok(l, akhir)
    return rapikan([...l.slice(0, i), ...l.slice(akhir, akhir2), ...l.slice(i, akhir), ...l.slice(akhir2)], i + akhir2 - akhir)
  }
  let j = i - 1
  while (j >= 0 && !(setara(l[j]) && akhirBlok(l, j) === i)) {
    if (l[j].jenis === 'ruang' && b.jenis !== 'ruang') return null
    j--
  }
  if (j < 0) return null
  return rapikan([...l.slice(0, j), ...l.slice(i, akhir), ...l.slice(j, i), ...l.slice(akhir)], j)
}

// ---------- Tempel dari Excel ----------
const ROMAWI = /^[IVX]+$/
const NOMOR = /^(\d+([.,]\d+)*|[A-Za-z]|[IVX]+)[.)]?$/
const angkaTempel = (t: string) => { const d = parseDesKetik(t.trim()); return d === null || d < 0n ? null : keTeksDb(bulatkan(d, 4)) }

/** Isi papan klip Excel → tabel sel (kutip ganda untuk sel berisi baris baru). */
export function bacaPapanKlip(teks: string): string[][] {
  const hasil: string[][] = [['']]
  let kutip = false
  const t = teks.replace(/\r\n?/g, '\n').replace(/\n+$/, '')
  for (let i = 0; i < t.length; i++) {
    const baris = hasil.at(-1)!
    const c = t[i]
    if (kutip) {
      if (c === '"' && t[i + 1] === '"') { baris[baris.length - 1] += '"'; i++ } else if (c === '"') kutip = false
      else baris[baris.length - 1] += c === '\n' ? ' ' : c
    } else if (c === '"' && baris.at(-1) === '') kutip = true
    else if (c === '\t') baris.push('')
    else if (c === '\n') hasil.push([''])
    else baris[baris.length - 1] += c
  }
  return hasil.map((r) => r.map((s) => s.trim())).filter((r) => r.some(Boolean))
}

/**
 * Tempel banyak baris. Di baris kosong (`id` null) tiap baris Excel menjadi baris RAB baru: kolom nomor di depan
 * dikenali (I = judul, A = sub judul, angka = item) dan baris tanpa satuan dan volume dianggap judul. Di baris yang sudah
 * ada (`id`), uraian dan satuannya menimpa item ke bawah;
 * volumenya tidak, karena volume diubah di backup volume. Kolom harga diabaikan: harga satuan selalu dari analisa.
 * `setelah` = tempat baris kosong yang disisipkan; null = paling bawah.
 */
export function tempel(l: Lembar, id: string | null, sel: string[][], setelah: string | null = null): (Ubahan & { baris: number; dilewati: number; volumeLama?: boolean }) | null {
  if (!sel.length) return null
  let dilewati = 0
  if (id !== null) {
    let i = cari(l, id)
    if (i < 0) return null
    const baru = [...l]
    let n = 0
    for (const r of sel) {
      while (baru[i]?.jenis === 'judul') i++
      const b = baru[i]
      if (b?.jenis !== 'item') { dilewati++; continue }
      const [uraian, satuan] = r
      baru[i++] = { ...b, ...(uraian ? { uraian } : {}), ...(satuan && b.ahsp_id === null ? { satuan } : {}) }
      n++
    }
    return { ...rapikan(baru, cari(l, id)), baris: n, dilewati, volumeLama: sel.some((r) => !!r[2]) }
  }
  const bernomor = sel.every((r) => r.length > 1 && (r[0] === '' || NOMOR.test(r[0]))) && sel.some((r) => r[0] !== '')
  const adaRincian = sel.some((r) => r.slice(bernomor ? 2 : 1).some(Boolean))
  let k = setelah === null ? l.length : cari(l, setelah) + 1
  const baru: (BarisJudul | BarisItem)[] = []
  let adaInduk = adaJudul(l, k - 1)
  for (const r of sel) {
    const no = bernomor ? r[0].replace(/[.)]$/, '') : ''
    const [uraian = '', satuan = '', volume = ''] = bernomor ? r.slice(1) : r
    if (!uraian) { dilewati++; continue }
    const kepala = adaRincian && !satuan && !volume
    if (kepala) {
      baru.push({ jenis: 'judul', id: '', tingkat: adaInduk && /^[A-Za-z]$/.test(no) && !ROMAWI.test(no) ? 2 : 1, nama: bersih(uraian) })
      adaInduk = true
    } else {
      // Volume dan satuan sering bertukar kolom antar format Excel
      const tukar = angkaTempel(volume) === null && angkaTempel(satuan) !== null
      const v = angkaTempel(tukar ? satuan : volume)
      if (v === null && (tukar ? satuan : volume)) dilewati++
      baru.push(itemBaru(uraian, { satuan: tukar ? volume : satuan, volume: v ?? '0' }))
    }
  }
  if (!baru.length) return null
  if (l[k - 1]?.jenis === 'ruang') while (l[k]?.jenis === 'judul') k++
  // Item di depan tetap masuk judul tempat menempel; judul sesudahnya tidak merebut bagian yang sudah ada
  const n = baru.findIndex((b) => b.jenis !== 'item')
  const kepala = baru.reduce<BarisJudul | null>((a, b) => (b.jenis === 'item' || (a && b.tingkat >= a.tingkat) ? a : b), null)
  const k2 = kepala ? tempatKepala(l, k, kepala) : k
  const depan = n < 0 ? baru : baru.slice(0, n)
  const hasil = [...l.slice(0, k), ...depan, ...l.slice(k, k2), ...baru.slice(depan.length), ...l.slice(k2)]
  return { ...rapikan(hasil, k2 + baru.length - 1), baris: baru.length, dilewati }
}
