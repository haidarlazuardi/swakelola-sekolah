import { useQuery } from '@tanstack/react-query'
import { ambilSemua } from '../../lib/ambil-semua'
import { supabase } from '../../lib/supabase'
import type { Ahsp, AhspKomponen, HargaDasar, Pustaka, SumberDaya } from '../../lib/db-types'
import { keTeksDb } from './desimal'
import type { AhspImpor, SumberDayaImpor } from './excel-core'

const cek = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}

export type AhspLengkap = Ahsp & { komponen: AhspKomponen[] }

export const daftarSumberDaya = () =>
  ambilSemua<SumberDaya>((a, z) => supabase.from('sumber_daya').select('*').order('kode').order('id').range(a, z))

export const daftarHargaDasar = (daerah: string, tahun: number) =>
  ambilSemua<HargaDasar>((a, z) =>
    supabase.from('harga_dasar').select('*').eq('daerah', daerah).eq('tahun', tahun).order('sumber_daya_id').range(a, z))

export async function daftarDaerahTahun(): Promise<{ daerah: string; tahun: number }[]> {
  const rows = await ambilSemua<{ daerah: string; tahun: number }>((a, z) =>
    supabase.from('harga_dasar').select('daerah, tahun').order('daerah').order('tahun').order('sumber_daya_id').range(a, z))
  const unik = new Map(rows.map((r) => [`${r.daerah}|${r.tahun}`, r]))
  return [...unik.values()].sort((a, b) => b.tahun - a.tahun || a.daerah.localeCompare(b.daerah))
}

export const daftarAhsp = () =>
  ambilSemua<AhspLengkap>((a, z) => supabase.from('ahsp').select('*, komponen:ahsp_komponen(*)').order('kode').order('id').range(a, z))

export async function simpanHargaDasar(sumberDayaId: string, daerah: string, tahun: number, harga: bigint) {
  const r = await supabase
    .from('harga_dasar')
    .upsert({ sumber_daya_id: sumberDayaId, daerah, tahun, harga: Number(harga) }, { onConflict: 'sumber_daya_id,daerah,tahun' })
    .select('sumber_daya_id')
  if (!cek<unknown[]>(r).length) throw new Error('Tidak tersimpan: Anda tidak berhak mengelola pustaka')
}

/** Simpan satu AHSP beserta komponennya (satu transaksi lewat impor_ahsp). Komponen dirujuk dengan id sumber daya. */
export async function simpanAhsp(
  a: { kode: string; uraian: string; satuan: string; komponen: { sumber_daya_id: string; koefisien: string }[] },
  pustakaId: string,
) {
  cek(await supabase.rpc('impor_ahsp', { p: [a], p_pustaka: pustakaId }))
}

export async function imporSumberDaya(data: SumberDayaImpor[], daerah: string, tahun: number, pustakaId: string) {
  cek(await supabase.rpc('impor_sumber_daya', { p: data.map((d) => ({ ...d, harga: Number(d.harga) })), p_daerah: daerah, p_tahun: tahun, p_pustaka: pustakaId }))
}

export async function imporAhsp(data: AhspImpor[], pustakaId: string) {
  cek(await supabase.rpc('impor_ahsp', {
    p: data.map((a) => ({ ...a, komponen: a.komponen.map((k) => ({ kode_sumber_daya: k.kode_sumber_daya, koefisien: keTeksDb(k.koefisien) })) })),
    p_pustaka: pustakaId,
  }))
}

export async function daftarPustaka(): Promise<Pustaka[]> {
  const r = await supabase.from('pustaka').select('*').order('jenis').order('nama')
  return cek<Pustaka[]>(r)
}

export async function buatPustaka(kantorId: string, nama: string): Promise<Pustaka> {
  const r = await supabase.from('pustaka').insert({ kantor_id: kantorId, nama, jenis: 'acuan' }).select('*').single()
  return cek<Pustaka>(r)
}

export const usePustaka = () => useQuery({ queryKey: ['pustaka'], queryFn: daftarPustaka })

export const useSumberDaya = () => useQuery({ queryKey: ['sumber_daya'], queryFn: daftarSumberDaya })
export const useHargaDasar = (daerah: string, tahun: number) =>
  useQuery({ queryKey: ['harga_dasar', daerah, tahun], queryFn: () => daftarHargaDasar(daerah, tahun), enabled: !!daerah && !!tahun })
export const useDaerahTahun = () => useQuery({ queryKey: ['harga_dasar', 'daerah'], queryFn: daftarDaerahTahun })
export const useAhsp = () => useQuery({ queryKey: ['ahsp'], queryFn: daftarAhsp })
export function useBolehKelolaPustaka(): boolean {
  const q = useQuery({
    queryKey: ['boleh_kelola_pustaka'],
    queryFn: async () => cek<boolean>(await supabase.rpc('boleh_kelola_pustaka')),
  })
  return q.data === true
}
