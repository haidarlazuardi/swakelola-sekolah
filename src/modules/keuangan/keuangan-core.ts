// Logika murni keuangan. Buku resmi = hasil hitung dari transaksi; tidak pernah diisi tangan.
import type { JenisTenaga } from '../pengawasan/progres-core'

export type Kas = 'tunai' | 'bank'
export type JenisTrx = 'masuk' | 'keluar' | 'pindah'
export type KategoriTrx = 'dana_masuk' | 'bahan' | 'upah' | 'alat' | 'transport' | 'operasional' | 'pindah_buku' | 'lainnya'
export const LABEL_KATEGORI_TRX: Record<KategoriTrx, string> = {
  dana_masuk: 'Dana masuk', bahan: 'Bahan/material', upah: 'Upah tenaga', alat: 'Sewa alat', transport: 'Transport P2SP',
  operasional: 'Operasional', pindah_buku: 'Pindah buku', lainnya: 'Lainnya',
}
export type JenisPajak = 'ppn' | 'pph21' | 'pph22' | 'pph23' | 'pph4_2'
export const LABEL_PAJAK: Record<JenisPajak, string> = { ppn: 'PPN', pph21: 'PPh 21', pph22: 'PPh 22', pph23: 'PPh 23', pph4_2: 'PPh 4 ayat 2' }

export interface Trx {
  id: string
  tanggal: string
  uraian: string
  jenis: JenisTrx
  kas: Kas
  ke_kas: Kas | null
  kategori: KategoriTrx
  nominal: number
  penerima: string
  nomor_bukti: string
}
export interface Pajak { id: string; transaksi_id: string; jenis: JenisPajak; nominal: number; disetor_pada: string | null }

/** ≤ Rp10 juta nota, Rp10–50 juta kwitansi, > Rp50 juta SPK (spec §6). */
export function jenisBukti(nominal: number): 'nota' | 'kwitansi' | 'spk' {
  return nominal <= 10_000_000 ? 'nota' : nominal <= 50_000_000 ? 'kwitansi' : 'spk'
}

export interface BarisBuku { id: string; tanggal: string; uraian: string; nomor_bukti: string; debet: number; kredit: number; saldo: number }
export interface Buku { saldoAwal: number; baris: BarisBuku[]; totalDebet: number; totalKredit: number; saldoAkhir: number }

/** Pengaruh transaksi pada satu buku: [debet, kredit]. 'semua' = BKU (pindah buku saling meniadakan). */
function pengaruh(t: Trx, buku: Kas | 'semua'): [number, number] | null {
  if (buku === 'semua') {
    if (t.jenis === 'masuk') return [t.nominal, 0]
    if (t.jenis === 'keluar') return [0, t.nominal]
    return [t.nominal, t.nominal]
  }
  if (t.jenis === 'pindah') {
    if (t.kas === buku) return [0, t.nominal]
    if (t.ke_kas === buku) return [t.nominal, 0]
    return null
  }
  if (t.kas !== buku) return null
  return t.jenis === 'masuk' ? [t.nominal, 0] : [0, t.nominal]
}

const urut = (a: Trx, b: Trx) => a.tanggal.localeCompare(b.tanggal) || a.id.localeCompare(b.id)

export function bukuKas(trx: Trx[], buku: Kas | 'semua', dari: string, sampai: string): Buku {
  let saldo = 0
  const baris: BarisBuku[] = []
  let totalDebet = 0
  let totalKredit = 0
  for (const t of [...trx].sort(urut)) {
    const p = pengaruh(t, buku)
    if (!p || t.tanggal > sampai) continue
    if (t.tanggal < dari) {
      saldo += p[0] - p[1]
      continue
    }
    if (baris.length === 0) totalDebet = totalKredit = 0
    saldo += p[0] - p[1]
    totalDebet += p[0]
    totalKredit += p[1]
    baris.push({ id: t.id, tanggal: t.tanggal, uraian: t.uraian, nomor_bukti: t.nomor_bukti, debet: p[0], kredit: p[1], saldo })
  }
  const saldoAwal = saldo - totalDebet + totalKredit
  return { saldoAwal, baris, totalDebet, totalKredit, saldoAkhir: saldo }
}

/** Buku pembantu pajak: pungutan (debet) pada tanggal transaksi, setoran (kredit) pada tanggal setor. */
export function bukuPajak(trx: Trx[], pajak: Pajak[], dari: string, sampai: string): Buku & { belumDisetor: number } {
  const tgl = new Map(trx.map((t) => [t.id, t]))
  const kejadian: { id: string; tanggal: string; uraian: string; nomor_bukti: string; debet: number; kredit: number }[] = []
  for (const p of pajak) {
    const t = tgl.get(p.transaksi_id)
    if (!t) continue
    kejadian.push({ id: `${p.id}-d`, tanggal: t.tanggal, uraian: `Dipungut ${LABEL_PAJAK[p.jenis]}: ${t.uraian}`, nomor_bukti: t.nomor_bukti, debet: p.nominal, kredit: 0 })
    if (p.disetor_pada) kejadian.push({ id: `${p.id}-k`, tanggal: p.disetor_pada, uraian: `Disetor ${LABEL_PAJAK[p.jenis]}: ${t.uraian}`, nomor_bukti: '', debet: 0, kredit: p.nominal })
  }
  kejadian.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.id.localeCompare(b.id))
  let saldo = 0
  let saldoAwal = 0
  const baris: BarisBuku[] = []
  for (const k of kejadian) {
    if (k.tanggal > sampai) continue
    saldo += k.debet - k.kredit
    if (k.tanggal < dari) { saldoAwal = saldo; continue }
    baris.push({ ...k, saldo })
  }
  const totalDebet = baris.reduce((s, b) => s + b.debet, 0)
  const totalKredit = baris.reduce((s, b) => s + b.kredit, 0)
  return { saldoAwal, baris, totalDebet, totalKredit, saldoAkhir: saldo, belumDisetor: saldo }
}

export interface Pekerja { id: string; nama: string; jenis: JenisTenaga; upah_harian: number }
export interface HariKerja { pekerja_id: string; tanggal: string; hari: number }

export function rekapUpah(pekerja: Pekerja[], hari: HariKerja[], dari: string, sampai: string) {
  const dalam = hari.filter((h) => h.tanggal >= dari && h.tanggal <= sampai)
  const hok: Record<JenisTenaga, number> = { pekerja: 0, tukang: 0, kepala_tukang: 0, mandor: 0 }
  const baris = pekerja.map((p) => {
    const h = dalam.filter((x) => x.pekerja_id === p.id).reduce((s, x) => s + x.hari, 0)
    hok[p.jenis] += h
    return { id: p.id, nama: p.nama, jenis: p.jenis, upah_harian: p.upah_harian, hari: h, upah: Math.round(h * p.upah_harian) }
  }).filter((b) => b.hari > 0)
  return { baris, hok, total: baris.reduce((s, b) => s + b.upah, 0) }
}

export function saldoMaterial(mutasi: { nama: string; satuan: string; jenis: 'masuk' | 'keluar'; volume: number }[]) {
  const peta = new Map<string, { nama: string; satuan: string; masuk: number; keluar: number; saldo: number }>()
  for (const m of mutasi) {
    const nama = m.nama.trim()
    const k = `${nama.toLowerCase()}|${m.satuan.trim().toLowerCase()}`
    const r = peta.get(k) ?? { nama: nama.charAt(0).toUpperCase() + nama.slice(1), satuan: m.satuan.trim(), masuk: 0, keluar: 0, saldo: 0 }
    if (m.jenis === 'masuk') r.masuk += m.volume
    else r.keluar += m.volume
    r.saldo = r.masuk - r.keluar
    peta.set(k, r)
  }
  return [...peta.values()].sort((a, b) => a.nama.localeCompare(b.nama))
}

export function sisaPlafon(p: { id: string; plafon: number }, aktual: { pelaksana_id: string; nominal: number }[]) {
  const terpakai = aktual.filter((a) => a.pelaksana_id === p.id).reduce((s, a) => s + a.nominal, 0)
  return { terpakai, sisa: p.plafon - terpakai, persen: p.plafon > 0 ? Math.round((terpakai / p.plafon) * 10000) / 100 : 0 }
}
