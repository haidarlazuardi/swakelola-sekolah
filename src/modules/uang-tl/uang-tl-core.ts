// Buku uang Team Leader (murni): uang masuk dan keluar per proyek dan di luar proyek, terpisah dari buku resmi sekolah.
import { parseRupiah } from '../../lib/format'

export type JenisUang = 'masuk' | 'keluar'
export const LABEL_JENIS_UANG: Record<JenisUang, string> = { masuk: 'Uang masuk', keluar: 'Uang keluar' }

/** Pilihan di isian dan saringan untuk uang pribadi di luar proyek; di database proyek_id-nya null. */
export const LAINNYA = 'lainnya'
export const asalUang = (u: Pick<UangTl, 'proyek_id'>) => u.proyek_id ?? LAINNYA

export interface UangTl {
  id: string; /** null = Lainnya: uang pribadi, hanya terbaca pencatatnya. */ proyek_id: string | null; tanggal: string; jenis: JenisUang; nominal: number; uraian: string; pihak: string
  bukti_path: string | null; bukti_nama: string; /** Rencana yang terjadi lewat catatan ini. */ rencana_id?: string | null; /** Email bank yang jadi asal catatan ini. */ email_id?: string | null; dibuat_oleh: string | null; dibuat_pada: string
}
export type IsiUang = Pick<UangTl, 'proyek_id' | 'tanggal' | 'jenis' | 'nominal' | 'uraian' | 'pihak'> & { rencana_id?: string; email_id?: string }
export interface FormUang { proyek_id: string; tanggal: string; jenis: JenisUang; nominal: string; uraian: string; pihak: string }

export function jumlahUang(xs: Pick<UangTl, 'jenis' | 'nominal'>[]) {
  let masuk = 0, keluar = 0
  for (const x of xs) if (x.jenis === 'masuk') masuk += x.nominal; else keluar += x.nominal
  return { masuk, keluar, sisa: masuk - keluar }
}

/** Satu baris per proyek (Lainnya ikut bila ada di daftar); proyek arsip hanya ikut bila sudah punya catatan uang. */
export function uangPerProyek<P extends { id: string; diarsipkan_pada?: string | null }>(proyek: P[], uang: UangTl[]) {
  return proyek.flatMap((p) => {
    const xs = uang.filter((u) => asalUang(u) === p.id)
    return p.diarsipkan_pada && !xs.length ? [] : [{ proyek: p, catatan: xs.length, ...jumlahUang(xs) }]
  })
}

export interface SaringUang { proyek: string; jenis: '' | JenisUang; bulan: string; cari: string }
export function saringUang(uang: UangTl[], s: SaringUang): UangTl[] {
  const kata = s.cari.trim().toLowerCase()
  return uang.filter((u) => (!s.proyek || asalUang(u) === s.proyek) && (!s.jenis || u.jenis === s.jenis) && (!s.bulan || u.tanggal.startsWith(s.bulan))
    && (!kata || `${u.uraian} ${u.pihak}`.toLowerCase().includes(kata)))
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.dibuat_pada.localeCompare(a.dibuat_pada))
}

export type GalatUang = Partial<Record<keyof FormUang, string>>
export function periksaUang(f: FormUang): { isi: IsiUang | null; galat: GalatUang } {
  const nominal = parseRupiah(f.nominal)
  const galat: GalatUang = {}
  if (!f.proyek_id) galat.proyek_id = 'Pilih proyek atau Lainnya'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.tanggal)) galat.tanggal = 'Isi tanggal'
  if (!nominal) galat.nominal = 'Isi nominal lebih dari 0'
  if (!f.uraian.trim()) galat.uraian = 'Isi keterangan'
  if (Object.keys(galat).length || !nominal) return { isi: null, galat }
  return { isi: { proyek_id: f.proyek_id === LAINNYA ? null : f.proyek_id, tanggal: f.tanggal, jenis: f.jenis, nominal, uraian: f.uraian.trim(), pihak: f.pihak.trim() }, galat }
}

/** Keterangan yang paling sering dipakai untuk jenis ini, supaya tinggal diketuk; `pihak` diambil dari pemakaian terakhirnya. */
export function saranUraian(uang: UangTl[], jenis: JenisUang, maks = 5): { uraian: string; pihak: string }[] {
  const per = new Map<string, { uraian: string; pihak: string; n: number; terakhir: string }>()
  for (const u of uang) {
    if (u.jenis !== jenis) continue
    const k = u.uraian.trim().toLowerCase(), x = per.get(k)
    if (!x) per.set(k, { uraian: u.uraian, pihak: u.pihak, n: 1, terakhir: u.dibuat_pada })
    else { x.n++; if (u.dibuat_pada > x.terakhir) Object.assign(x, { uraian: u.uraian, pihak: u.pihak, terakhir: u.dibuat_pada }) }
  }
  return [...per.values()].sort((a, b) => b.n - a.n || b.terakhir.localeCompare(a.terakhir)).slice(0, maks).map(({ uraian, pihak }) => ({ uraian, pihak }))
}
