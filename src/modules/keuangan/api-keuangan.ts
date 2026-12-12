import { useQuery } from '@tanstack/react-query'
import { ambilSemua } from '../../lib/ambil-semua'
import { supabase } from '../../lib/supabase'
import type { JenisTenaga } from '../pengawasan/progres-core'
import type { HariKerja, JenisPajak, Pajak, Pekerja, Trx } from './keuangan-core'

const cek = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}

export interface MaterialMutasi { id: string; proyek_id: string; tanggal: string; nama: string; satuan: string; jenis: 'masuk' | 'keluar'; volume: number; keterangan: string }
export interface Transport { id: string; proyek_id: string; tanggal: string; kegiatan: string; nominal_per_orang: number }
export interface TransportPenerima { id: string; transport_id: string; nama: string; jabatan: string }
export interface Pelaksana { id: string; proyek_id: string; nama: string; plafon: number }
export interface Aktual { id: string; proyek_id: string; pelaksana_id: string; tanggal: string; uraian: string; kategori: string; nominal: number }

export interface DataKeuangan {
  transaksi: Trx[]
  pajak: Pajak[]
  pekerja: Pekerja[]
  hariKerja: HariKerja[]
  material: MaterialMutasi[]
  transport: Transport[]
  penerima: TransportPenerima[]
  pelaksana: Pelaksana[]
  aktual: Aktual[]
}

const semua = <T>(tabel: string, proyekId: string, urut: string) =>
  ambilSemua<T>((a, z) => supabase.from(tabel).select('*').eq('proyek_id', proyekId).order(urut).order('proyek_id').range(a, z))
const angka = <T extends object>(rows: T[], ...kolom: (keyof T)[]) =>
  rows.map((r) => ({ ...r, ...Object.fromEntries(kolom.map((k) => [k, Number(r[k])])) }) as T)

export async function ambilKeuangan(proyekId: string): Promise<DataKeuangan> {
  const [transaksi, pajak, pekerja, hariKerja, material, transport, penerima, pelaksana, aktual] = await Promise.all([
    semua<Trx>('transaksi', proyekId, 'tanggal'),
    semua<Pajak>('transaksi_pajak', proyekId, 'id'),
    semua<Pekerja>('pekerja', proyekId, 'nama'),
    semua<HariKerja>('hari_kerja', proyekId, 'tanggal'),
    semua<MaterialMutasi>('material_mutasi', proyekId, 'tanggal'),
    semua<Transport>('transport', proyekId, 'tanggal'),
    semua<TransportPenerima>('transport_penerima', proyekId, 'id'),
    semua<Pelaksana>('pelaksana', proyekId, 'nama'),
    semua<Aktual>('pengeluaran_aktual', proyekId, 'tanggal'),
  ])
  return {
    transaksi: angka(transaksi, 'nominal'), pajak: angka(pajak, 'nominal'), pekerja: angka(pekerja, 'upah_harian'),
    hariKerja: angka(hariKerja, 'hari'), material: angka(material, 'volume'), transport: angka(transport, 'nominal_per_orang'),
    penerima, pelaksana: angka(pelaksana, 'plafon'), aktual: angka(aktual, 'nominal'),
  }
}

export const useKeuangan = (proyekId: string) => useQuery({ queryKey: ['keuangan', proyekId], queryFn: () => ambilKeuangan(proyekId) })

export interface TrxSimpan extends Omit<Trx, 'id'> {
  id?: string
  proyek_id: string
  pajak: { jenis: JenisPajak; nominal: number; disetor_pada: string | null }[]
}
export async function simpanTransaksi(t: TrxSimpan) {
  cek(await supabase.rpc('simpan_transaksi', { p: t }))
}
const hapusDari = (tabel: string) => async (id: string) => {
  const r = await supabase.from(tabel).delete().eq('id', id).select('id')
  if (!cek<unknown[]>(r).length) throw new Error('Tidak terhapus: Anda tidak berhak')
}
export const hapusTransaksi = hapusDari('transaksi')
export const hapusPekerja = hapusDari('pekerja')
export const hapusMaterial = hapusDari('material_mutasi')
export const hapusTransport = hapusDari('transport')
export const hapusAktual = hapusDari('pengeluaran_aktual')

const tambah = (tabel: string) => async (isi: Record<string, unknown>) => {
  const r = await supabase.from(tabel).insert(isi).select('id').single()
  return cek<{ id: string }>(r).id
}
export const tambahPekerja = (p: { proyek_id: string; nama: string; jenis: JenisTenaga; upah_harian: number }) => tambah('pekerja')(p)
export const tambahMaterial = (m: Omit<MaterialMutasi, 'id'>) => tambah('material_mutasi')({ ...m })
export const tambahPelaksana = (p: Omit<Pelaksana, 'id'>) => tambah('pelaksana')({ ...p })
export const tambahAktual = (a: Omit<Aktual, 'id'>) => tambah('pengeluaran_aktual')({ ...a })

export async function tambahTransport(t: Omit<Transport, 'id'>, penerima: { nama: string; jabatan: string }[]) {
  const id = await tambah('transport')({ ...t })
  if (penerima.length) cek(await supabase.from('transport_penerima').insert(penerima.map((p) => ({ ...p, transport_id: id, proyek_id: t.proyek_id }))).select('id'))
}

export async function setHariKerja(pekerjaId: string, proyekId: string, tanggal: string, hari: number | null) {
  if (hari === null) cek(await supabase.from('hari_kerja').delete().eq('pekerja_id', pekerjaId).eq('tanggal', tanggal))
  else cek(await supabase.from('hari_kerja').upsert({ pekerja_id: pekerjaId, proyek_id: proyekId, tanggal, hari }).select('pekerja_id'))
}
