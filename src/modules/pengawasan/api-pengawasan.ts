// Data pengawasan per proyek: laporan harian (+ rincian), jadwal rencana, MC 0%.
import { useQuery } from '@tanstack/react-query'
import { ambilSemua } from '../../lib/ambil-semua'
import { supabase } from '../../lib/supabase'
import type { JenisTenaga } from './progres-core'

const cek = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}

export type Cuaca = 'cerah' | 'berawan' | 'hujan' | 'hujan_lebat'
export const LABEL_CUACA: Record<Cuaca, string> = { cerah: 'Cerah', berawan: 'Berawan', hujan: 'Hujan', hujan_lebat: 'Hujan lebat' }

export interface LaporanHarian {
  id: string
  proyek_id: string
  tanggal: string
  cuaca_pagi: Cuaca | null
  cuaca_siang: Cuaca | null
  cuaca_sore: Cuaca | null
  catatan: string
  kendala: string
  dibuat_oleh: string | null
}
export interface HarianTenaga { laporan_id: string; jenis: JenisTenaga; jumlah: number }
export interface HarianAlat { id: string; laporan_id: string; nama: string; jumlah: number }
export interface HarianMaterial { id: string; laporan_id: string; nama: string; satuan: string; volume: number | string; keterangan: string }
export interface HarianKegiatan { laporan_id: string; rab_item_id: string; volume: number | string }
export interface JadwalItem { proyek_id: string; rab_item_id: string; minggu_mulai: number; minggu_selesai: number }
export interface Mc0 { proyek_id: string; tanggal: string; nomor: string; notulen: string }
export interface Mc0Item { proyek_id: string; rab_item_id: string; volume: number | string; keterangan: string }

export interface DataPengawasan {
  harian: LaporanHarian[]
  tenaga: HarianTenaga[]
  alat: HarianAlat[]
  material: HarianMaterial[]
  kegiatan: HarianKegiatan[]
  jadwal: JadwalItem[]
  mc0: Mc0 | null
  mc0Item: Mc0Item[]
}

const semua = <T>(tabel: string, proyekId: string, urut: string) =>
  ambilSemua<T>((a, z) => supabase.from(tabel).select('*').eq('proyek_id', proyekId).order(urut).range(a, z))

export async function ambilPengawasan(proyekId: string): Promise<DataPengawasan> {
  const [harian, tenaga, alat, material, kegiatan, jadwal, mc0, mc0Item] = await Promise.all([
    semua<LaporanHarian>('laporan_harian', proyekId, 'tanggal'),
    semua<HarianTenaga>('harian_tenaga', proyekId, 'laporan_id'),
    semua<HarianAlat>('harian_alat', proyekId, 'id'),
    semua<HarianMaterial>('harian_material', proyekId, 'id'),
    semua<HarianKegiatan>('harian_kegiatan', proyekId, 'laporan_id'),
    semua<JadwalItem>('jadwal_item', proyekId, 'rab_item_id'),
    supabase.from('mc0').select('*').eq('proyek_id', proyekId).maybeSingle(),
    semua<Mc0Item>('mc0_item', proyekId, 'rab_item_id'),
  ])
  return { harian, tenaga, alat, material, kegiatan, jadwal, mc0: cek(mc0) as Mc0 | null, mc0Item }
}

export const usePengawasan = (proyekId: string) =>
  useQuery({ queryKey: ['pengawasan', proyekId], queryFn: () => ambilPengawasan(proyekId) })

export interface HarianKirim {
  id: string
  proyek_id: string
  tanggal: string
  cuaca_pagi: Cuaca | null
  cuaca_siang: Cuaca | null
  cuaca_sore: Cuaca | null
  catatan: string
  kendala: string
  tenaga: { jenis: JenisTenaga; jumlah: number }[]
  alat: { nama: string; jumlah: number }[]
  material: { nama: string; satuan: string; volume: string; keterangan: string }[]
  kegiatan: { rab_item_id: string; volume: string }[]
}

// ---------- Antre offline: laporan yang gagal terkirim karena sinyal disimpan lalu dikirim ulang ----------
const KUNCI_ANTREAN = 'rs-antrean-harian'

export function bacaAntreanHarian(): HarianKirim[] {
  try {
    return JSON.parse(localStorage.getItem(KUNCI_ANTREAN) ?? '[]') as HarianKirim[]
  } catch {
    return []
  }
}
function tulisAntrean(a: HarianKirim[]) {
  localStorage.setItem(KUNCI_ANTREAN, JSON.stringify(a))
  window.dispatchEvent(new Event('antrean-harian'))
}

const gangguanJaringan = (e: unknown) =>
  !navigator.onLine || (e instanceof TypeError) || (e instanceof Error && /fetch|network|Failed to fetch/i.test(e.message))

async function kirim(p: HarianKirim) {
  cek(await supabase.rpc('simpan_harian', { p }))
}

/** Kirim laporan; bila sinyal putus, simpan ke antrean dan kembalikan 'antre'. Galat lain dilempar. */
export async function simpanHarian(p: HarianKirim): Promise<'terkirim' | 'antre'> {
  try {
    await kirim(p)
    return 'terkirim'
  } catch (e) {
    if (!gangguanJaringan(e)) throw e
    tulisAntrean([...bacaAntreanHarian().filter((x) => x.id !== p.id && !(x.proyek_id === p.proyek_id && x.tanggal === p.tanggal)), p])
    return 'antre'
  }
}

/** Kirim ulang semua antrean; yang masih gagal jaringan tetap tinggal. Kembalikan jumlah terkirim. */
export async function kirimAntreanHarian(): Promise<number> {
  const antre = bacaAntreanHarian()
  if (!antre.length) return 0
  const sisa: HarianKirim[] = []
  let n = 0
  for (const p of antre) {
    try {
      await kirim(p)
      n++
    } catch (e) {
      if (gangguanJaringan(e)) sisa.push(p)
      // galat data (mis. hak dicabut) dibuang supaya antrean tidak macet selamanya
    }
  }
  tulisAntrean(sisa)
  return n
}

export async function simpanJadwal(proyekId: string, rabItemId: string, mulai: number, selesai: number) {
  cek(await supabase.from('jadwal_item').upsert({ proyek_id: proyekId, rab_item_id: rabItemId, minggu_mulai: mulai, minggu_selesai: selesai }).select('rab_item_id'))
}
export async function hapusJadwal(rabItemId: string) {
  cek(await supabase.from('jadwal_item').delete().eq('rab_item_id', rabItemId))
}

export async function simpanMc0(m: Mc0, item: { rab_item_id: string; volume: string; keterangan: string }[]) {
  cek(await supabase.from('mc0').upsert(m).select('proyek_id'))
  if (item.length) {
    cek(await supabase.from('mc0_item').upsert(item.map((i) => ({ ...i, proyek_id: m.proyek_id }))).select('rab_item_id'))
  }
}
