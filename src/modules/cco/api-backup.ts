import { useQuery } from '@tanstack/react-query'
import { ambilSemua } from '../../lib/ambil-semua'
import { pesanServer } from '../../lib/pesan-server'
import { supabase } from '../../lib/supabase'
import type { Segmen } from './backup-core'

export type JenisBackup = 'rencana' | 'realisasi'
export interface SegmenDb extends Segmen { id: string; rab_item_id: string; jenis: JenisBackup; urutan: number; label: string; rumus?: string | null }

const nilai = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))

export async function ambilBackup(proyekId: string): Promise<SegmenDb[]> {
  // Berhalaman: simpanBackup mengganti seluruh baris satu item, jadi daftar yang terpotong akan menghapus sisanya.
  const rows = await ambilSemua<Record<string, unknown>>((a, z) =>
    supabase.from('backup_segmen').select('id, rab_item_id, jenis, urutan, label, qty, p, l, t, koef, rumus').eq('proyek_id', proyekId)
      .order('rab_item_id').order('jenis').order('urutan').order('id').range(a, z))
  return rows.map((x) => ({
    id: String(x.id), rab_item_id: String(x.rab_item_id), jenis: x.jenis as JenisBackup, urutan: Number(x.urutan), label: String(x.label ?? ''),
    qty: nilai(x.qty), p: nilai(x.p), l: nilai(x.l), t: nilai(x.t), koef: nilai(x.koef), rumus: x.rumus == null ? null : String(x.rumus),
  }))
}

export const useBackup = (proyekId: string) => useQuery({ queryKey: ['backup', proyekId], queryFn: () => ambilBackup(proyekId) })

/** Ganti seluruh segmen satu item (satu jenis) dalam satu transaksi. */
export async function simpanBackup(proyekId: string, rabItemId: string, jenis: JenisBackup, segmen: (Segmen & { label: string; rumus?: string })[]) {
  const r = await supabase.rpc('simpan_backup', { p: { proyek_id: proyekId, rab_item_id: rabItemId, jenis, segmen } })
  if (r.error) throw new Error(pesanServer(r.error.message))
}

/** Catatan cara menghitung volume satu pekerjaan. */
export async function simpanKeteranganVolume(proyekId: string, rabItemId: string, keterangan: string) {
  const r = await supabase.from('rab_item').update({ keterangan_volume: keterangan }).eq('id', rabItemId).eq('proyek_id', proyekId).select('id')
  if (r.error) throw new Error(pesanServer(r.error.message))
  if (!r.data?.length) throw new Error('Keterangan tidak bisa disimpan. Muat ulang halaman.')
}

/** Segmen per item untuk satu jenis. */
export function segmenPerItem(semua: SegmenDb[], jenis: JenisBackup): Map<string, SegmenDb[]> {
  const m = new Map<string, SegmenDb[]>()
  for (const s of semua) if (s.jenis === jenis) m.set(s.rab_item_id, [...(m.get(s.rab_item_id) ?? []), s])
  return m
}
