import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'

const cek = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}

export interface Cco { id: string; proyek_id: string; nomor: string; tanggal: string; alasan: string; status: 'usulan' | 'disetujui' }
export interface CcoItem {
  id: string; cco_id: string; proyek_id: string; rab_item_id: string | null; uraian: string; satuan: string
  volume_semula: number; volume_menjadi: number; harga_satuan: number
}

export async function ambilCco(proyekId: string): Promise<{ cco: Cco[]; item: CcoItem[] }> {
  const [c, i] = await Promise.all([
    supabase.from('cco').select('*').eq('proyek_id', proyekId).order('tanggal'),
    supabase.from('cco_item').select('*').eq('proyek_id', proyekId).order('id'),
  ])
  return {
    cco: cek(c) as Cco[],
    item: (cek(i) as CcoItem[]).map((x) => ({ ...x, volume_semula: Number(x.volume_semula), volume_menjadi: Number(x.volume_menjadi), harga_satuan: Number(x.harga_satuan) })),
  }
}
export const useCco = (proyekId: string) => useQuery({ queryKey: ['cco', proyekId], queryFn: () => ambilCco(proyekId) })

export async function simpanCco(c: Omit<Cco, 'id' | 'status'> & { id?: string }, item: Omit<CcoItem, 'id' | 'cco_id' | 'proyek_id'>[]) {
  const r = c.id
    ? await supabase.from('cco').update({ nomor: c.nomor, tanggal: c.tanggal, alasan: c.alasan }).eq('id', c.id).select('id').single()
    : await supabase.from('cco').insert({ proyek_id: c.proyek_id, nomor: c.nomor, tanggal: c.tanggal, alasan: c.alasan }).select('id').single()
  const id = cek<{ id: string }>(r).id
  cek(await supabase.from('cco_item').delete().eq('cco_id', id))
  if (item.length) cek(await supabase.from('cco_item').insert(item.map((x) => ({ ...x, cco_id: id, proyek_id: c.proyek_id }))).select('id'))
}
export async function setujuiCco(id: string) {
  const r = await supabase.from('cco').update({ status: 'disetujui' }).eq('id', id).select('id')
  if (!cek<unknown[]>(r).length) throw new Error('Tidak tersimpan: hanya Team Leader yang bisa menyetujui')
}
export async function hapusCco(id: string) {
  cek(await supabase.from('cco').delete().eq('id', id).select('id'))
}
