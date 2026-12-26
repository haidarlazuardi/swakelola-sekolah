import { useQuery } from '@tanstack/react-query'
import { ambilSemua } from '../../lib/ambil-semua'
import type { StatusCcoDok } from '../../lib/db-types'
import { pesanServer } from '../../lib/pesan-server'
import { supabase } from '../../lib/supabase'

const cek = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}

export interface Cco { id: string; proyek_id: string; nomor: string; tanggal: string; alasan: string; status: StatusCcoDok; /** Catatan Team Leader saat CCO dikembalikan. */ catatan?: string }
export interface CcoItem {
  id: string; cco_id: string; proyek_id: string; rab_item_id: string | null; uraian: string; satuan: string
  volume_semula: number; volume_menjadi: number; harga_satuan: number
  /** Bangunan tempat pekerjaan baru; kosong untuk perubahan volume item yang sudah ada. */
  menu_id?: string | null
}

export async function ambilCco(proyekId: string): Promise<{ cco: Cco[]; item: CcoItem[] }> {
  const [c, i] = await Promise.all([
    supabase.from('cco').select('*').eq('proyek_id', proyekId).order('tanggal'),
    ambilSemua<CcoItem>((a, z) => supabase.from('cco_item').select('*').eq('proyek_id', proyekId).order('id').range(a, z)),
  ])
  return {
    cco: cek(c) as Cco[],
    item: i.map((x) => ({ ...x, volume_semula: Number(x.volume_semula), volume_menjadi: Number(x.volume_menjadi), harga_satuan: Number(x.harga_satuan) })),
  }
}
export const useCco = (proyekId: string) => useQuery({ queryKey: ['cco', proyekId], queryFn: () => ambilCco(proyekId) })

/** Isian CCO yang disimpan; `foto` = semua id foto lampiran, tidak dikirim = foto lama dibiarkan. */
export type CcoSimpan = Omit<Cco, 'id' | 'status' | 'catatan'> & { id?: string; status: 'draf' | 'usulan'; foto?: string[] }
/** CCO beserta item dan fotonya dalam satu transaksi database (simpan_cco); mengembalikan id CCO. */
export async function simpanCco(c: CcoSimpan, item: Omit<CcoItem, 'id' | 'cco_id' | 'proyek_id'>[]): Promise<string> {
  const r = await supabase.rpc('simpan_cco', { p: { ...c, item } })
  if (r.error) throw new Error(pesanServer(r.error.message))
  return r.data as string
}
export async function setujuiCco(id: string) {
  const r = await supabase.from('cco').update({ status: 'disetujui' }).eq('id', id).select('id')
  if (!cek<unknown[]>(r).length) throw new Error('Tidak tersimpan: hanya Team Leader yang bisa menyetujui')
}
/** CCO yang diajukan kembali ke Draf; catatannya tampil untuk pengawas. */
export async function kembalikanCco(id: string, catatan: string): Promise<void> {
  cek(await supabase.rpc('kembalikan_cco', { p: id, p_catatan: catatan }))
}
export async function hapusCco(id: string) {
  cek(await supabase.from('cco').delete().eq('id', id).select('id'))
}
