// Antrean foto offline di IndexedDB. Foto dikirim ulang otomatis; id dibuat di HP supaya kirim ulang tidak menggandakan.
import type { Foto, SumberFoto, TahapFoto } from '../../lib/db-types'
import { pathFoto, type MetaExif } from './foto-core'
import type { FotoSiap } from './kompres'

export interface TagFoto {
  menu_id: string | null
  rab_item_id: string | null
  tahap: TahapFoto
  arah: number | null
  keterangan: string
}

export interface ItemAntrean {
  id: string
  proyek_id: string
  /** Akun yang memotret; hanya akun ini yang mengirim, supaya pengunggah tercatat benar di HP bersama. */
  pengguna_id: string
  tag: TagFoto
  sumber: SumberFoto
  meta: MetaExif
  penuh: Blob
  thumb: Blob
  dibuat: number
  status: 'menunggu' | 'gagal'
  pesan: string | null
  percobaan: number
}

export type BarisFoto = Omit<Foto, 'dibuat_oleh' | 'dibuat_pada'>

export interface PengirimApi {
  unggahBerkas(path: string, blob: Blob): Promise<void>
  simpanBaris(baris: BarisFoto): Promise<void>
}

/** Sinyal hilang / server tidak terjangkau: coba lagi nanti. */
export class GalatJaringan extends Error {}
/** Ditolak server (hak, data tidak sah): jangan dicoba ulang otomatis. */
export class GalatIzin extends Error {}

/** Isi antrean berubah (tambah, buang, terkirim, gagal): perbarui hitungan. */
/** 'jaringan' = coba lagi nanti; 'izin' = ditolak server (hak, data tidak sah). */
export function jenisGalat(e: { status?: number; code?: string; message?: string }, online: boolean): 'jaringan' | 'izin' {
  if (!online) return 'jaringan'
  if (e.status !== undefined && (e.status === 0 || e.status >= 500)) return 'jaringan'
  if (/failed to fetch|load failed|network|timeout|timed out|fetch failed/i.test(e.message ?? '')) return 'jaringan'
  return 'izin'
}

export const EVENT_BERUBAH = 'antrean-foto-berubah'
/** Foto baru masuk antrean: coba kirim sekarang. */
export const EVENT_TAMBAH = 'antrean-foto-tambah'

const NAMA_DB = 'revit-sekolah'
const STORE = 'antrean-foto'

function bukaDb(): Promise<IDBDatabase> {
  return new Promise((ok, gagal) => {
    const r = indexedDB.open(NAMA_DB, 1)
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' })
    }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => gagal(r.error)
  })
}

async function dalamStore<T>(mode: IDBTransactionMode, kerja: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await bukaDb()
  try {
    return await new Promise<T | undefined>((ok, gagal) => {
      const tx = db.transaction(STORE, mode)
      const req = kerja(tx.objectStore(STORE))
      let hasil: T | undefined
      if (req) req.onsuccess = () => (hasil = req.result)
      tx.oncomplete = () => ok(hasil)
      tx.onerror = () => gagal(tx.error)
      tx.onabort = () => gagal(tx.error)
    })
  } finally {
    db.close()
  }
}

function umumkan(nama = EVENT_BERUBAH) {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(nama))
}

let terakhir = 0
/** Waktu masuk yang selalu naik, supaya urutan kirim tetap sesuai urutan ambil walau dalam milidetik yang sama. */
function waktuMasuk() {
  terakhir = Math.max(Date.now(), terakhir + 1)
  return terakhir
}

export async function tambahKeAntrean(proyekId: string, foto: FotoSiap, tag: TagFoto, sumber: SumberFoto, penggunaId: string): Promise<string> {
  const item: ItemAntrean = {
    id: crypto.randomUUID(),
    proyek_id: proyekId,
    pengguna_id: penggunaId,
    tag,
    sumber,
    meta: foto.meta,
    penuh: foto.penuh,
    thumb: foto.thumb,
    dibuat: waktuMasuk(),
    status: 'menunggu',
    pesan: null,
    percobaan: 0,
  }
  await dalamStore('readwrite', (s) => s.put(item))
  umumkan()
  umumkan(EVENT_TAMBAH)
  return item.id
}

export async function daftarAntrean(proyekId?: string): Promise<ItemAntrean[]> {
  const xs = ((await dalamStore<ItemAntrean[]>('readonly', (s) => s.getAll())) ?? []).sort((a, b) => a.dibuat - b.dibuat)
  return proyekId ? xs.filter((x) => x.proyek_id === proyekId) : xs
}

export async function buangDariAntrean(id: string): Promise<void> {
  await dalamStore('readwrite', (s) => s.delete(id))
  umumkan()
}

const simpanItem = (x: ItemAntrean) => dalamStore('readwrite', (s) => s.put(x))

/** Kembalikan item gagal ke antrean untuk dikirim lagi. */
export async function cobaLagi(id: string): Promise<void> {
  const x = (await daftarAntrean()).find((i) => i.id === id)
  if (!x) return
  await simpanItem({ ...x, status: 'menunggu', pesan: null })
  umumkan()
  umumkan(EVENT_TAMBAH)
}

export function barisDariItem(x: ItemAntrean): BarisFoto {
  return {
    id: x.id,
    proyek_id: x.proyek_id,
    ...x.tag,
    sumber: x.sumber,
    diambil_pada: x.meta.diambilPada,
    lat: x.meta.lat,
    lng: x.meta.lng,
    ...pathFoto(x.proyek_id, x.id),
    ukuran_byte: x.penuh.size + x.thumb.size,
  }
}

let berjalan: Promise<{ terkirim: number; menunggu: number; gagal: number }> | null = null

/** Satu pengiriman pada satu waktu; pemanggil kedua menunggu yang sedang berjalan lalu menjalankan putaran baru. */
export async function kirimAntrean(api: PengirimApi, penggunaId: string): Promise<{ terkirim: number; menunggu: number; gagal: number }> {
  while (berjalan) await berjalan.catch(() => undefined)
  berjalan = putaran(api, penggunaId)
  try {
    return await berjalan
  } finally {
    berjalan = null
  }
}

async function putaran(api: PengirimApi, penggunaId: string) {
  let terkirim = 0
  let jadiGagal = 0
  let putus = false
  for (const x of await daftarAntrean()) {
    if (x.pengguna_id !== penggunaId || x.status !== 'menunggu' || putus) continue
    const b = barisDariItem(x)
    try {
      await api.unggahBerkas(b.path, x.penuh)
      await api.unggahBerkas(b.path_thumb, x.thumb)
      await api.simpanBaris(b)
      await dalamStore('readwrite', (s) => s.delete(x.id))
      terkirim++
    } catch (e) {
      if (e instanceof GalatJaringan) {
        await simpanItem({ ...x, percobaan: x.percobaan + 1 })
        putus = true
      } else {
        await simpanItem({ ...x, status: 'gagal', pesan: e instanceof Error ? e.message : 'Gagal dikirim', percobaan: x.percobaan + 1 })
        jadiGagal++
      }
    }
  }
  const sisa = (await daftarAntrean()).filter((x) => x.pengguna_id === penggunaId)
  // Hanya bila ada yang berubah, supaya pendengar tidak memicu putaran tanpa henti saat offline.
  if (terkirim > 0 || jadiGagal > 0) umumkan()
  return {
    terkirim,
    menunggu: sisa.filter((x) => x.status === 'menunggu').length,
    gagal: sisa.filter((x) => x.status === 'gagal').length,
  }
}
