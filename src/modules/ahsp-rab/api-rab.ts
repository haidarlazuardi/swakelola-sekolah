import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { KategoriMenu, RabItem, RabKomponen, RabMenu, RabPengaturan, StatusRab } from '../../lib/db-types'
import { ambilSemua } from '../../lib/ambil-semua'
import { keTeksDb } from './desimal'
import type { RabImpor } from './excel-core'

const cek = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}
const PESAN_TERKUNCI = 'Tidak tersimpan: RAB terkunci atau Anda tidak berhak'
const wajibBaris = (rows: unknown[] | null) => {
  if (!rows || rows.length === 0) throw new Error(PESAN_TERKUNCI)
}

export interface DataRab {
  proyek: { id: string; nama_sekolah: string; status_rab: StatusRab }
  pengaturan: RabPengaturan | null
  menu: RabMenu[]
  item: RabItem[]
  komponen: RabKomponen[]
}

export async function ambilRab(proyekId: string): Promise<DataRab> {
  const [p, g, m, i, k] = await Promise.all([
    supabase.from('proyek').select('id, nama_sekolah, status_rab').eq('id', proyekId).single(),
    supabase.from('rab_pengaturan').select('*').eq('proyek_id', proyekId).maybeSingle(),
    supabase.from('rab_menu').select('*').eq('proyek_id', proyekId).order('urutan'),
    ambilSemua<RabItem>((a, z) => supabase.from('rab_item').select('*').eq('proyek_id', proyekId).order('urutan').order('id').range(a, z)),
    ambilSemua<RabKomponen>((a, z) =>
      supabase.from('v_rab_komponen').select('*').eq('proyek_id', proyekId).order('rab_item_id').order('sumber_daya_id').range(a, z)),
  ])
  return {
    proyek: cek(p) as DataRab['proyek'],
    pengaturan: cek(g) as RabPengaturan | null,
    menu: cek(m) as RabMenu[],
    item: i,
    komponen: k,
  }
}

export async function simpanPengaturan(proyekId: string, daerah: string, tahun: number) {
  const r = await supabase.from('rab_pengaturan').upsert({ proyek_id: proyekId, daerah, tahun }).select('proyek_id')
  wajibBaris(cek(r))
}

export async function simpanMenu(m: { id?: string; proyek_id: string; urutan: number; kategori: KategoriMenu; nama: string; jumlah: number; satuan: string }) {
  const { id, ...isi } = m
  const r = id ? await supabase.from('rab_menu').update(isi).eq('id', id).select('id') : await supabase.from('rab_menu').insert(isi).select('id')
  wajibBaris(cek(r))
}

export async function hapusMenu(id: string) {
  wajibBaris(cek(await supabase.from('rab_menu').delete().eq('id', id).select('id')))
}

export interface ItemSimpan {
  id?: string
  proyek_id: string
  menu_id: string
  urutan: number
  ahsp_id: string | null
  uraian: string
  satuan: string
  /** teks baku untuk numeric, mis. "12.5" */
  volume: string
  harga_manual: number | null
}

export async function simpanItem(i: ItemSimpan) {
  const { id, ...isi } = i
  const r = id ? await supabase.from('rab_item').update(isi).eq('id', id).select('id') : await supabase.from('rab_item').insert(isi).select('id')
  wajibBaris(cek(r))
}

export async function hapusItem(id: string) {
  wajibBaris(cek(await supabase.from('rab_item').delete().eq('id', id).select('id')))
}

/** Tukar urutan dengan tetangga (arah -1 naik, 1 turun) di dalam kelompok yang sama. */
export async function pindahUrutan(baris: { id: string; urutan: number }[], id: string, arah: -1 | 1, tabel: 'rab_menu' | 'rab_item') {
  const urut = [...baris].sort((a, b) => a.urutan - b.urutan)
  const i = urut.findIndex((b) => b.id === id)
  const j = i + arah
  if (i < 0 || j < 0 || j >= urut.length) return
  const a = urut[i]
  const b = urut[j]
  wajibBaris(cek(await supabase.from(tabel).update({ urutan: b.urutan }).eq('id', a.id).select('id')))
  wajibBaris(cek(await supabase.from(tabel).update({ urutan: a.urutan }).eq('id', b.id).select('id')))
}

export async function sahkanRab(proyekId: string) {
  cek(await supabase.rpc('sahkan_rab', { p: proyekId }))
}

export async function bukaKembaliRab(proyekId: string) {
  cek(await supabase.rpc('buka_kembali_rab', { p: proyekId }))
}

export const useRab = (proyekId: string | undefined) =>
  useQuery({ queryKey: ['rab', proyekId], queryFn: () => ambilRab(proyekId!), enabled: !!proyekId })

/** Impor RAB dari Excel (satu transaksi lewat impor_rab; RAB harus kosong). */
export async function imporRab(proyekId: string, data: RabImpor) {
  cek(await supabase.rpc('impor_rab', {
    p: proyekId,
    data: {
      menu: data.menu,
      item: data.item.map((i) => ({ ...i, volume: keTeksDb(i.volume), harga_manual: i.harga_manual === null ? null : Number(i.harga_manual) })),
    },
  }))
}
