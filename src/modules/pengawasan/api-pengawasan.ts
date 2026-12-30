// Data pengawasan per proyek: laporan harian (+ rincian), jadwal rencana, MC 0%.
import { useQuery } from '@tanstack/react-query'
import { ambilSemua } from '../../lib/ambil-semua'
import { pesanServer } from '../../lib/pesan-server'
import { supabase } from '../../lib/supabase'
import type { JenisTenagaHarian } from './progres-core'
import type { VolumeMinggu } from './volume-minggu-core'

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
  /** Kolom ala Rumpaka (migrasi harian_rumpaka); opsional supaya data lama/tes tanpa kolom ini tetap terbaca. */
  cuaca_malam?: Cuaca | null
  /** Instruksi pengawas / catatan lapangan. */
  catatan: string
  /** Alasan hambatan; terisi = hari sebagian tidak dapat dipergunakan untuk bekerja. */
  kendala: string
  jam_kerja_siang?: string
  jam_kerja_malam?: string
  rencana_besok?: string
  dibuat_oleh: string | null
}
export interface HarianTenaga { laporan_id: string; jenis: JenisTenagaHarian; jumlah: number }
export interface HarianAlat { id: string; laporan_id: string; nama: string; jumlah: number }
export interface HarianMaterial { id: string; laporan_id: string; nama: string; satuan: string; volume: number | string; keterangan: string }
export interface HarianKegiatan { laporan_id: string; rab_item_id: string; volume: number | string }
export interface JadwalItem {
  proyek_id: string
  rab_item_id: string
  minggu_mulai: number
  minggu_selesai: number
  /** Minggu kerja (boleh tidak berurutan); null = berurutan minggu_mulai..minggu_selesai. */
  minggu?: number[] | null
  /** Porsi bobot per minggu (%), sepanjang `minggu`, jumlah 100; null = rata. */
  porsi?: (number | string)[] | null
}
/** Isi jadwal satu item seperti yang disimpan atau diusulkan lewat revisi. */
export interface JadwalBaru { rab_item_id: string; minggu: number[]; porsi: number[] | null }
export interface JadwalRevisi {
  id: string
  proyek_id: string
  nomor: number
  alasan: string
  isi: JadwalBaru[]
  sebelum: JadwalBaru[] | null
  status: 'usulan' | 'disetujui' | 'ditolak' | 'ditarik'
  dibuat_oleh: string | null
  dibuat_pada: string
  diputus_oleh: string | null
  diputus_pada: string | null
  /** Alasan Team Leader menolak. */
  catatan?: string
}
export interface Mc0 { proyek_id: string; tanggal: string; nomor: string; notulen: string }
export interface Mc0Item { proyek_id: string; rab_item_id: string; volume: number | string; keterangan: string }

export interface DataPengawasan {
  harian: LaporanHarian[]
  tenaga: HarianTenaga[]
  alat: HarianAlat[]
  material: HarianMaterial[]
  kegiatan: HarianKegiatan[]
  /** Total volume mingguan yang disimpan terpisah; dibaca lewat volumeResmi. */
  mingguan?: VolumeMinggu[]
  jadwal: JadwalItem[]
  /** Revisi jadwal yang diajukan pengawas (kosong bila belum ada). */
  revisi?: JadwalRevisi[]
  mc0: Mc0 | null
  mc0Item: Mc0Item[]
}

/** Urutan baca berhalaman harus unik (kunci primer), kalau tidak baris bisa dobel/hilang antar halaman. */
export const URUT_PENGAWASAN: Record<string, string[]> = {
  laporan_harian: ['tanggal', 'id'], harian_tenaga: ['laporan_id', 'jenis'], harian_alat: ['id'], harian_material: ['id'],
  harian_kegiatan: ['laporan_id', 'rab_item_id'], volume_minggu: ['rab_item_id', 'mulai'], jadwal_item: ['rab_item_id'], jadwal_revisi: ['nomor'], mc0_item: ['rab_item_id'],
}
const semua = <T>(tabel: string, proyekId: string) =>
  ambilSemua<T>((a, z) => URUT_PENGAWASAN[tabel].reduce((q, k) => q.order(k), supabase.from(tabel).select('*').eq('proyek_id', proyekId)).range(a, z))

export async function ambilPengawasan(proyekId: string): Promise<DataPengawasan> {
  const [harian, tenaga, alat, material, kegiatan, jadwal, mc0, mc0Item, revisi, mingguan] = await Promise.all([
    semua<LaporanHarian>('laporan_harian', proyekId),
    semua<HarianTenaga>('harian_tenaga', proyekId),
    semua<HarianAlat>('harian_alat', proyekId),
    semua<HarianMaterial>('harian_material', proyekId),
    semua<HarianKegiatan>('harian_kegiatan', proyekId),
    semua<JadwalItem>('jadwal_item', proyekId),
    supabase.from('mc0').select('*').eq('proyek_id', proyekId).maybeSingle(),
    semua<Mc0Item>('mc0_item', proyekId),
    semua<JadwalRevisi>('jadwal_revisi', proyekId),
    semua<VolumeMinggu>('volume_minggu', proyekId),
  ])
  return { harian, tenaga, alat, material, kegiatan, mingguan, jadwal, revisi, mc0: cek(mc0) as Mc0 | null, mc0Item }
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
  cuaca_malam?: Cuaca | null
  catatan: string
  kendala: string
  jam_kerja_siang?: string
  jam_kerja_malam?: string
  rencana_besok?: string
  tenaga: { jenis: JenisTenagaHarian; jumlah: number }[]
  alat: { nama: string; jumlah: number }[]
  material: { nama: string; satuan: string; volume: string; keterangan: string }[]
  kegiatan: { rab_item_id: string; volume: string }[]
}

// ---------- Antre offline: laporan yang gagal terkirim karena sinyal disimpan lalu dikirim ulang ----------
const KUNCI_ANTREAN = 'rs-antrean-harian'
const KUNCI_MINGGU = 'rs-antrean-minggu'
const KUNCI_GAGAL = 'rs-antrean-harian-gagal'

function baca<T>(kunci: string): T[] {
  try {
    return JSON.parse(localStorage.getItem(kunci) ?? '[]') as T[]
  } catch {
    return []
  }
}
export const bacaAntreanHarian = () => baca<HarianKirim>(KUNCI_ANTREAN)
/** Total mingguan satu proyek dan minggu; volume null = hapus totalnya. */
export interface MingguKirim { proyek_id: string; mulai: string; isi: { rab_item_id: string; tanggal: string; volume: string | null; dibagi: boolean }[] }
export const bacaAntreanMinggu = () => baca<MingguKirim>(KUNCI_MINGGU)
/** Laporan yang ditolak database (mis. tanggal bentrok); disimpan supaya bisa dilihat, tidak dibuang diam-diam. */
export const bacaGagalHarian = () => baca<{ laporan: HarianKirim; pesan: string }>(KUNCI_GAGAL)
function tulis(kunci: string, isi: unknown[]) {
  localStorage.setItem(kunci, JSON.stringify(isi))
  window.dispatchEvent(new Event('antrean-harian'))
}

class GalatKirim extends Error {
  constructor(pesan: string, readonly kode: string | undefined) { super(pesanServer(pesan)) }
}
const gangguanJaringan = (e: unknown) =>
  !navigator.onLine || (e instanceof TypeError) || (e instanceof Error && !(e instanceof GalatKirim) && /fetch|network/i.test(e.message))
/** Hanya galat data (kelas 22/23: nilai salah, bentrok) yang pasti tidak akan berhasil bila dikirim ulang. */
const galatData = (e: unknown) => e instanceof GalatKirim && /^2[23]/.test(e.kode ?? '')

async function kirim(p: HarianKirim | MingguKirim) {
  const r = await supabase.rpc('isi' in p ? 'simpan_volume_minggu' : 'simpan_harian', { p })
  // Status 0 = permintaan tidak pernah sampai (sinyal lemah), walau perangkat merasa online
  if (r.error && r.status === 0) throw new TypeError(r.error.message)
  if (r.error) throw new GalatKirim(r.error.message, (r.error as { code?: string }).code)
}

/** Kirim laporan; bila sinyal putus, simpan ke antrean dan kembalikan 'antre'. Galat lain dilempar. */
export async function simpanHarian(p: HarianKirim): Promise<'terkirim' | 'antre'> {
  try {
    await kirim(p)
    // Salinan lama hari yang sama di antrean (tersimpan saat tanpa sinyal) sudah usang: buang supaya tidak menimpa data ini.
    const sisa = bacaAntreanHarian()
    const bersih = sisa.filter((x) => x.id !== p.id && !(x.proyek_id === p.proyek_id && x.tanggal === p.tanggal))
    if (bersih.length !== sisa.length) tulis(KUNCI_ANTREAN, bersih)
    return 'terkirim'
  } catch (e) {
    if (!gangguanJaringan(e)) throw e
    tulis(KUNCI_ANTREAN, [...bacaAntreanHarian().filter((x) => x.id !== p.id && !(x.proyek_id === p.proyek_id && x.tanggal === p.tanggal)), p])
    return 'antre'
  }
}

const mingguSama = (a: MingguKirim, b: MingguKirim) => a.proyek_id === b.proyek_id && a.mulai === b.mulai

/** Kirim total mingguan; tanpa sinyal masuk antrean, digabung per item dengan isian minggu yang sama yang belum terkirim. */
export async function simpanVolumeMinggu(p: MingguKirim): Promise<'terkirim' | 'antre'> {
  const lama = bacaAntreanMinggu().find((x) => mingguSama(x, p))
  const gabung = lama ? { ...p, isi: [...lama.isi.filter((x) => !p.isi.some((y) => y.rab_item_id === x.rab_item_id)), ...p.isi] } : p
  const lain = () => bacaAntreanMinggu().filter((x) => !mingguSama(x, p))
  try {
    await kirim(gabung)
    if (lama) tulis(KUNCI_MINGGU, lain())
    return 'terkirim'
  } catch (e) {
    if (!gangguanJaringan(e)) throw e
    tulis(KUNCI_MINGGU, [...lain(), gabung])
    return 'antre'
  }
}

let sedangKirim: Promise<number> | null = null

/** Kirim ulang antrean (satu pengiriman pada satu waktu). Terkirim dan galat data dikeluarkan; sisanya tetap menunggu. */
export function kirimAntreanHarian(): Promise<number> {
  sedangKirim ??= (async () => {
    let n = 0
    for (const p of bacaAntreanHarian()) {
      try {
        await kirim(p)
        n++
        // hanya versi yang benar-benar terkirim; versi lebih baru yang masuk selagi menunggu tetap antre
        tulis(KUNCI_ANTREAN, bacaAntreanHarian().filter((x) => JSON.stringify(x) !== JSON.stringify(p)))
      } catch (e) {
        if (galatData(e)) {
          tulis(KUNCI_GAGAL, [...bacaGagalHarian(), { laporan: p, pesan: (e as Error).message }])
          tulis(KUNCI_ANTREAN, bacaAntreanHarian().filter((x) => x.id !== p.id))
        }
        // galat lain (sinyal, sesi kedaluwarsa, server sibuk): tetap di antrean untuk dicoba lagi
      }
    }
    // Total mingguan menyusul setelah laporan hariannya
    for (const p of bacaAntreanHarian().length ? [] : bacaAntreanMinggu()) {
      const buang = () => tulis(KUNCI_MINGGU, bacaAntreanMinggu().filter((x) => JSON.stringify(x) !== JSON.stringify(p)))
      try { await kirim(p); n++; buang() } catch (e) {
        if (!galatData(e)) continue
        const laporan = { id: `minggu-${p.proyek_id}-${p.mulai}`, proyek_id: p.proyek_id, tanggal: p.mulai } as HarianKirim
        tulis(KUNCI_GAGAL, [...bacaGagalHarian().filter((x) => x.laporan.id !== laporan.id), { laporan, pesan: `volume mingguan, ${(e as Error).message}` }])
        buang()
      }
    }
    return n
  })().finally(() => { sedangKirim = null })
  return sedangKirim
}

/** Hapus satu laporan harian beserta tenaga, alat, material, dan kegiatannya (berantai di database). */
export async function hapusHarian(id: string) {
  const r = await supabase.from('laporan_harian').delete().eq('id', id).select('id')
  if (r.error) throw new Error(pesanServer(r.error.message))
  if (!r.data?.length) throw new Error('Laporan tidak terhapus. Hanya Pengawas atau Team Leader proyek ini yang bisa menghapus.')
}

export function hapusGagalHarian(id: string) {
  tulis(KUNCI_GAGAL, bacaGagalHarian().filter((x) => x.laporan.id !== id))
}

export async function simpanJadwal(proyekId: string, rabItemId: string, mulai: number, selesai: number) {
  cek(await supabase.from('jadwal_item').upsert({ proyek_id: proyekId, rab_item_id: rabItemId, minggu_mulai: mulai, minggu_selesai: selesai }).select('rab_item_id'))
}
export async function hapusJadwal(rabItemId: string) {
  cek(await supabase.from('jadwal_item').delete().eq('rab_item_id', rabItemId))
}

export async function simpanMc0(m: Mc0, item: { rab_item_id: string; volume: string; keterangan: string }[]) {
  const cekSimpan = (r: { error: { message: string } | null }) => { if (r.error) throw new Error(pesanServer(r.error.message)) }
  cekSimpan(await supabase.from('mc0').upsert(m).select('proyek_id'))
  if (item.length) {
    cekSimpan(await supabase.from('mc0_item').upsert(item.map((i) => ({ ...i, proyek_id: m.proyek_id }))).select('rab_item_id'))
  }
}
