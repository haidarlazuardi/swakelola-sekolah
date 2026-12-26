import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { RabItem, RabKomponen, RabMenu, RabPengaturan, StatusRab } from '../../lib/db-types'
import { ambilSemua } from '../../lib/ambil-semua'
import { keTeksDb } from './desimal'
import type { RabImpor } from './excel-core'
import type { UbahanDb } from './lembar-core'
import type { RabImporPintar } from './impor-pintar'
import { isiPersenFisik } from './persen-fisik-core'

const cek = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}
const PESAN_TERKUNCI = 'Tidak tersimpan: RAB terkunci atau Anda tidak berhak'
const wajibBaris = (rows: unknown[] | null) => {
  if (!rows || rows.length === 0) throw new Error(PESAN_TERKUNCI)
}

export interface DataRab {
  /** nilai_bantuan 0 = belum diisi; terisi dari total RAB saat disahkan. */
  proyek: { id: string; nama_sekolah: string; status_rab: StatusRab; nilai_bantuan?: number; tahun_anggaran?: number; rab_diajukan_pada?: string | null; rab_catatan?: string | null }
  pengaturan: RabPengaturan | null
  menu: RabMenu[]
  /** Pekerjaan RAB awal. */
  item: RabItem[]
  /** Pekerjaan baru dari CCO yang disetujui; hanya untuk pelaksanaan (lihat itemPelaksanaan). Tidak ada di cache versi lama. */
  itemCco?: RabItem[]
  komponen: RabKomponen[]
}

export async function ambilRab(proyekId: string): Promise<DataRab> {
  const [p, g, m, i, k] = await Promise.all([
    supabase.from('proyek').select('id, nama_sekolah, status_rab, nilai_bantuan, tahun_anggaran, rab_diajukan_pada, rab_catatan').eq('id', proyekId).single(),
    supabase.from('rab_pengaturan').select('*').eq('proyek_id', proyekId).maybeSingle(),
    supabase.from('rab_menu').select('*').eq('proyek_id', proyekId).order('urutan'),
    ambilSemua<RabItem & { ahsp?: { overhead_persen: number | string } | null }>((a, z) =>
      supabase.from('rab_item').select('*, ahsp:ahsp_id(overhead_persen)').eq('proyek_id', proyekId).order('urutan').order('id').range(a, z)),
    ambilSemua<RabKomponen>((a, z) =>
      supabase.from('v_rab_komponen').select('*').eq('proyek_id', proyekId).order('rab_item_id').order('sumber_daya_id').range(a, z)),
  ])
  const proyek = cek(p) as DataRab['proyek']
  // O&P yang berlaku: nilai AHSP terkini selama draf, nilai beku di rab_item setelah RAB disahkan.
  const semua: RabItem[] = i.map(({ ahsp, ...x }) => ({ ...x, overhead_persen: proyek.status_rab === 'draf' ? (ahsp?.overhead_persen ?? 0) : (x.overhead_persen ?? 0) }))
  const menu = cek(m) as RabMenu[]
  const awal = semua.filter((x) => !x.cco_item_id)
  return {
    proyek,
    pengaturan: cek(g) as RabPengaturan | null,
    menu,
    item: proyek.status_rab === 'draf' ? isiPersenFisik(menu, awal, k) : awal,
    itemCco: semua.filter((x) => x.cco_item_id),
    komponen: k,
  }
}

export async function simpanPengaturan(proyekId: string, daerah: string, tahun: number, pustakaId: string | null) {
  const r = await supabase.from('rab_pengaturan').upsert({ proyek_id: proyekId, daerah, tahun, pustaka_id: pustakaId }).select('proyek_id')
  wajibBaris(cek(r))
}

/** PPN di rekap; persen teks baku numeric, mis. "11". Terkunci bersama RAB setelah disahkan. */
export async function simpanPpn(proyekId: string, aktif: boolean, persen: string) {
  const r = await supabase.from('rab_pengaturan').update({ ppn_aktif: aktif, ppn_persen: persen }).eq('proyek_id', proyekId).select('proyek_id')
  wajibBaris(cek(r))
}

/** Tampilkan atau sembunyikan kolom TKDN di proyek ini; persen yang sudah diisi tidak disentuh. */
export async function simpanTkdnAktif(proyekId: string, aktif: boolean) {
  const r = await supabase.from('rab_pengaturan').update({ tkdn_aktif: aktif }).eq('proyek_id', proyekId).select('proyek_id')
  wajibBaris(cek(r))
}

/** Simpan perubahan lembar RAB (hanya selisihnya) dalam satu transaksi. */
export async function simpanLembarRab(proyekId: string, data: UbahanDb) {
  cek(await supabase.rpc('simpan_lembar_rab', { p: proyekId, data }))
}

/** Nilai kontrak proyek = total RAB (dengan PPN, dibulatkan) selama RAB terbuka. */
export async function sinkronNilaiKontrak(proyekId: string, nilai: number) {
  cek(await supabase.rpc('sinkron_nilai_kontrak', { p: proyekId, p_nilai: nilai }))
}

/** Kunci RAB (pengawas setelah mengecek, atau TL); `nilai` = total RAB dibulatkan, menjadi nilai kontrak. */
export async function sahkanRab(proyekId: string, nilai?: number) {
  cek(await supabase.rpc('sahkan_rab', { p: proyekId, ...(nilai ? { p_nilai: nilai } : {}) }))
}

/** Minta dicek: RAB jadi hanya-baca sampai dikunci, dikembalikan, atau ditarik; `nilai` = nilai kontrak saat dikirim. */
export async function ajukanRab(proyekId: string, nilai: number) {
  cek(await supabase.rpc('ajukan_rab', { p: proyekId, p_nilai: nilai }))
}
export async function tarikRab(proyekId: string) {
  cek(await supabase.rpc('tarik_rab', { p: proyekId }))
}
export async function kembalikanRab(proyekId: string, catatan: string) {
  cek(await supabase.rpc('kembalikan_rab', { p: proyekId, p_catatan: catatan }))
}

/** Pekerjaan lapangan sudah mulai (ada laporan harian, MC 0%, atau CCO): kunci hanya bisa dibuka Team Leader. */
export const useLapanganMulai = (proyekId: string, aktif: boolean) =>
  useQuery({ queryKey: ['lapangan_mulai', proyekId], queryFn: async () => cek<boolean>(await supabase.rpc('lapangan_mulai', { p: proyekId })), enabled: aktif })

export async function bukaKembaliRab(proyekId: string) {
  cek(await supabase.rpc('buka_kembali_rab', { p: proyekId }))
}

export const useRab = (proyekId: string | undefined) =>
  useQuery({ queryKey: ['rab', proyekId], queryFn: () => ambilRab(proyekId!), enabled: !!proyekId })

/** Impor RAB dari Excel (satu transaksi lewat impor_rab; ditambahkan setelah isi yang sudah ada). */
export async function imporRab(proyekId: string, data: RabImpor | RabImporPintar) {
  cek(await supabase.rpc('impor_rab', {
    p: proyekId,
    data: {
      menu: data.menu,
      item: data.item.map((i) => ({ ...i, volume: keTeksDb(i.volume), harga_manual: i.harga_manual === null ? null : Number(i.harga_manual) })),
    },
  }))
}
