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
  /** Tipe berkas foto penuh (menentukan ekstensi path). */
  tipe: string
  ukuran_byte: number
  dibuat: number
  status: 'menunggu' | 'gagal'
  pesan: string | null
  percobaan: number
}

/** Data foto disimpan terpisah supaya menghitung/menampilkan antrean tidak memuat semua foto ke memori. */
export interface BerkasAntrean {
  id: string
  penuh: Blob
  thumb: Blob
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
const VERSI_DB = 2
const STORE = 'antrean-foto'
const BERKAS = 'antrean-berkas'
/** Setelah sekian kali gagal jaringan, foto dilewati supaya tidak menahan foto lain (tetap dicoba tiap putaran). */
const BATAS_PENAHAN = 3

function bukaDb(): Promise<IDBDatabase> {
  return new Promise((ok, gagal) => {
    const r = indexedDB.open(NAMA_DB, VERSI_DB)
    r.onupgradeneeded = (e) => {
      const db = r.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(BERKAS)) db.createObjectStore(BERKAS, { keyPath: 'id' })
      if (e.oldVersion === 1) {
        // Versi 1 menyimpan foto di dalam item: pindahkan ke store berkas.
        const tx = r.transaction!
        const berkas = tx.objectStore(BERKAS)
        const kursor = tx.objectStore(STORE).openCursor()
        kursor.onsuccess = () => {
          const c = kursor.result
          if (!c) return
          const { penuh, thumb, ...x } = c.value as ItemAntrean & { penuh?: Blob; thumb?: Blob }
          if (penuh && thumb) {
            berkas.put({ id: x.id, penuh, thumb })
            c.update({ ...x, tipe: penuh.type || 'image/webp', ukuran_byte: penuh.size + thumb.size })
          }
          c.continue()
        }
      }
    }
    r.onsuccess = () => {
      // Versi baru dibuka di tab lain: lepaskan koneksi supaya tab itu bisa memperbarui antrean.
      r.result.onversionchange = () => r.result.close()
      ok(r.result)
    }
    r.onerror = () => gagal(r.error)
    r.onblocked = () => gagal(new Error('Tutup tab aplikasi ini yang lain, lalu coba lagi'))
  })
}

async function dalamTx<T>(stores: string[], mode: IDBTransactionMode, kerja: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await bukaDb()
  try {
    return await new Promise<T | undefined>((ok, gagal) => {
      const tx = db.transaction(stores, mode)
      const req = kerja(tx)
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
    tipe: foto.penuh.type || 'image/webp',
    ukuran_byte: foto.penuh.size + foto.thumb.size,
    dibuat: waktuMasuk(),
    status: 'menunggu',
    pesan: null,
    percobaan: 0,
  }
  // Minta browser tidak menghapus antrean saat ruang HP sempit (tanpa menunggu jawabannya).
  if (typeof navigator !== 'undefined') void navigator.storage?.persist?.().catch(() => undefined)
  await dalamTx([STORE, BERKAS], 'readwrite', (tx) => {
    tx.objectStore(STORE).put(item)
    tx.objectStore(BERKAS).put({ id: item.id, penuh: foto.penuh, thumb: foto.thumb } satisfies BerkasAntrean)
  })
  umumkan()
  umumkan(EVENT_TAMBAH)
  return item.id
}

export async function daftarAntrean(proyekId?: string): Promise<ItemAntrean[]> {
  const xs = ((await dalamTx<ItemAntrean[]>([STORE], 'readonly', (tx) => tx.objectStore(STORE).getAll())) ?? [])
    .sort((a, b) => a.dibuat - b.dibuat)
  return proyekId ? xs.filter((x) => x.proyek_id === proyekId) : xs
}

export async function ambilBerkas(id: string): Promise<BerkasAntrean | null> {
  return (await dalamTx<BerkasAntrean>([BERKAS], 'readonly', (tx) => tx.objectStore(BERKAS).get(id))) ?? null
}

export async function buangDariAntrean(id: string): Promise<void> {
  await hapusItem(id)
  umumkan()
}

const hapusItem = (id: string) =>
  dalamTx([STORE, BERKAS], 'readwrite', (tx) => {
    tx.objectStore(STORE).delete(id)
    tx.objectStore(BERKAS).delete(id)
  })

/** Ubah item hanya bila masih ada (tab lain mungkin sudah mengirim atau membuangnya). */
function perbaruiJikaAda(id: string, ubah: (x: ItemAntrean) => ItemAntrean) {
  return dalamTx([STORE], 'readwrite', (tx) => {
    const s = tx.objectStore(STORE)
    const req = s.get(id)
    req.onsuccess = () => {
      if (req.result) s.put(ubah(req.result as ItemAntrean))
    }
  })
}

/** Kembalikan item gagal ke antrean untuk dikirim lagi. */
export async function cobaLagi(id: string): Promise<void> {
  await perbaruiJikaAda(id, (x) => ({ ...x, status: 'menunggu', pesan: null, percobaan: 0 }))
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
    ...pathFoto(x.proyek_id, x.id, x.tipe),
    ukuran_byte: x.ukuran_byte,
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
      const berkas = await ambilBerkas(x.id)
      if (!berkas) throw new GalatIzin('Data foto hilang dari HP ini')
      await api.unggahBerkas(b.path, berkas.penuh)
      await api.unggahBerkas(b.path_thumb, berkas.thumb)
      await api.simpanBaris(b)
      await hapusItem(x.id)
      terkirim++
    } catch (e) {
      if (e instanceof GalatJaringan) {
        await perbaruiJikaAda(x.id, (y) => ({ ...y, percobaan: y.percobaan + 1 }))
        // Foto yang baru gagal: anggap sinyal putus, hentikan putaran. Yang sudah berkali-kali gagal: lewati saja.
        if (x.percobaan < BATAS_PENAHAN) putus = true
      } else {
        await perbaruiJikaAda(x.id, (y) => ({ ...y, status: 'gagal', pesan: e instanceof Error ? e.message : 'Gagal dikirim', percobaan: y.percobaan + 1 }))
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
