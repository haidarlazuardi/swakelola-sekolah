// Jalur kritis dari jadwal yang sedang tampil: usulan, buatan tangan, atau yang sudah dikunci (murni, tanpa React/Supabase).
// Kelonggaran dihitung mundur dari pekerjaan lapangan terakhir memakai syarat urutan yang sama dengan usulan otomatis.
import type { JadwalBaru } from './api-pengawasan'
import { dariBaru, porsiMingguan } from './jadwal-core'
import { siapkanKegiatan, type ItemUsulan, type Kegiatan, type Tahap } from './usulan-jadwal-core'

export const NAMA_TAHAP: Record<Tahap, string> = {
  sepanjang: 'Sepanjang proyek', mobdemob: 'Mobilisasi', perabot: 'Perabot',
  siap: 'Persiapan', bongkar: 'Bongkaran', tanah: 'Galian tanah', pondasi: 'Pondasi', sloof: 'Sloof', kolom: 'Kolom', dinding: 'Dinding',
  balok: 'Balok dan ring balok', rangka_atap: 'Rangka atap', atap: 'Penutup atap', instalasi: 'Instalasi listrik dan pipa',
  utilitas: 'Sumur dan septictank', plester: 'Plesteran dan acian', rangka_plafon: 'Rangka plafon', plafon: 'Plafon', lantai: 'Lantai',
  kusen: 'Kusen, pintu dan jendela', lain: 'Pekerjaan lain', cat: 'Pengecatan', pasang: 'Lampu, saklar dan sanitair', luar: 'Pekerjaan luar',
  akhir: 'Pembersihan akhir',
}

export interface MataRantai { menuId: string; tahap: Tahap; mulai: number; selesai: number; longgar: number }
export interface JalurKritis {
  /** Kelonggaran per item lapangan (minggu penuh). 0 = kritis: mundur seminggu, tanggal selesai ikut mundur. */
  longgar: Map<string, number>
  /** Rangkaian yang menentukan tanggal selesai, dari pekerjaan pertama sampai terakhir. */
  rangkaian: MataRantai[]
}

interface Simpul { k: Kegiatan; mulai: number; selesai: number; mingguMulai: number; mingguSelesai: number; longgar: number }

/** Mulai dan selesai kegiatan dalam minggu; minggu tepi yang porsinya kecil dianggap terpakai sebagian. */
function rentangKegiatan(k: Kegiatan, porsi: Map<string, Map<number, number>>): Simpul | null {
  const per = new Map<number, number>()
  for (const i of k.item) for (const [m, f] of porsi.get(i.id) ?? []) if (f > 0) per.set(m, (per.get(m) ?? 0) + f * i.kerja)
  if (!per.size) return null
  const awal = Math.min(...per.keys())
  const akhir = Math.max(...per.keys())
  const penuh = Math.max(...per.values())
  const satu = awal === akhir
  return {
    k, mingguMulai: awal, mingguSelesai: akhir, longgar: 0,
    mulai: satu ? awal - 1 : awal - per.get(awal)! / penuh,
    selesai: satu ? akhir : akhir - 1 + per.get(akhir)! / penuh,
  }
}

export function jalurKritis(item: ItemUsulan[], jadwal: JadwalBaru[]): JalurKritis {
  const porsi = new Map(jadwal.map((j) => [j.rab_item_id, porsiMingguan(dariBaru(j))]))
  // Item yang belum dijadwalkan dilompati supaya rangkaiannya tidak terputus
  const { keg } = siapkanKegiatan(item.filter((i) => porsi.has(i.id)))
  const simpul = new Map(keg.flatMap((k) => { const s = rentangKegiatan(k, porsi); return s ? [[k, s] as const] : [] }))
  const longgar = new Map<string, number>()
  if (!simpul.size) return { longgar, rangkaian: [] }

  // Hitung mundur: paling lambat selesai tanpa menggeser kegiatan sesudahnya (kegiatan sudah berurutan per bangunan)
  const ujung = Math.max(...[...simpul.values()].map((s) => s.selesai))
  const palingLambat = new Map<Kegiatan, number>()
  for (const k of [...keg].reverse()) {
    const s = simpul.get(k)
    if (!s) continue
    const batas = Math.min(ujung, palingLambat.get(k) ?? ujung)
    s.longgar = Math.max(0, batas - s.selesai)
    for (const d of k.dahulu) {
      const p = simpul.get(d.k)
      if (!p) continue
      const mulaiLambat = batas - (s.selesai - s.mulai)
      palingLambat.set(d.k, Math.min(palingLambat.get(d.k) ?? ujung, batas, mulaiLambat - d.jeda + (1 - d.bagian) * (p.selesai - p.mulai)))
    }
    for (const i of k.item) longgar.set(i.id, Math.floor(s.longgar + 1e-9))
  }

  // Rangkaian penentu: dari pekerjaan terakhir, telusuri pendahulu yang paling akhir melepasnya
  const telusuri = (s: Simpul): Simpul[] => {
    const calon = s.k.dahulu.flatMap((d) => { const p = simpul.get(d.k); return p ? [{ p, lepas: p.mulai + d.bagian * (p.selesai - p.mulai) + d.jeda }] : [] })
    if (!calon.length) return [s]
    return [...telusuri(calon.reduce((a, b) => (b.lepas > a.lepas + 1e-9 || (Math.abs(b.lepas - a.lepas) <= 1e-9 && b.p.longgar < a.p.longgar) ? b : a)).p), s]
  }
  // Bila beberapa bangunan selesai di minggu yang sama, pakai rangkaian yang paling sempit kelonggarannya
  const sempit = (xs: Simpul[]) => xs.reduce((t, x) => t + x.longgar, 0) / xs.length
  const rangkaian = [...simpul.values()].filter((s) => s.mingguSelesai === Math.ceil(ujung - 1e-9)).map(telusuri)
    .reduce((a, b) => (sempit(b) < sempit(a) - 1e-9 || (Math.abs(sempit(b) - sempit(a)) <= 1e-9 && b.length > a.length) ? b : a))
  return {
    longgar,
    rangkaian: rangkaian.map((s) => ({ menuId: s.k.menu, tahap: s.k.tahap, mulai: s.mingguMulai, selesai: s.mingguSelesai, longgar: Math.floor(s.longgar + 1e-9) })),
  }
}
