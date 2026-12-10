import { useQuery } from '@tanstack/react-query'
import { ambilSemua } from '../../lib/ambil-semua'
import type { Foto } from '../../lib/db-types'
import type { TagFoto } from './antrean-foto'
import { supabase } from '../../lib/supabase'
import { GalatIzin, GalatJaringan, jenisGalat, type PengirimApi } from './antrean-foto'
import { terjemahGalat } from './foto-core'

const online = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false)

/** Ubah galat Supabase/fetch jadi GalatJaringan (coba lagi nanti) atau GalatIzin (jangan diulang otomatis). */
function petakan(e: unknown, pesanIzin: string): Error {
  const g = (e ?? {}) as { status?: number; statusCode?: string | number; code?: string; message?: string }
  const status = g.status ?? (g.statusCode !== undefined ? Number(g.statusCode) : undefined)
  const jenis = jenisGalat({ status, code: g.code, message: g.message ?? String(e) }, online())
  return jenis === 'jaringan'
    ? new GalatJaringan(g.message ?? 'Tidak ada sinyal')
    : new GalatIzin(`${pesanIzin}: ${terjemahGalat(g.message ?? 'ditolak server')}`)
}

export const apiPengirim: PengirimApi = {
  async unggahBerkas(path, blob) {
    let r
    try {
      r = await supabase.storage.from('foto').upload(path, blob, { upsert: true, contentType: blob.type })
    } catch (e) {
      throw petakan(e, 'Foto ditolak')
    }
    if (r.error) throw petakan(r.error, 'Foto ditolak')
  },
  async simpanBaris(baris) {
    const kirim = async (b: typeof baris) => {
      try {
        return await supabase.from('foto').upsert(b, { onConflict: 'id', ignoreDuplicates: true })
      } catch (e) {
        throw petakan(e, 'Data foto ditolak')
      }
    }
    let r = await kirim(baris)
    // Menu/item dihapus perencana selama foto masih di antrean: simpan fotonya tanpa tag itu daripada kehilangan foto.
    if (r.error?.code === '23503' && (baris.menu_id || baris.rab_item_id)) {
      r = await kirim({ ...baris, menu_id: null, rab_item_id: null, keterangan: `${baris.keterangan} (menu RAB sudah dihapus)`.trim() })
    }
    // postgrest-js menaruh status HTTP di respons, bukan di objek galat.
    if (r.error) throw petakan({ ...r.error, status: r.status }, 'Data foto ditolak')
  },
}

// ---- Galeri ----

export const daftarFoto = (proyekId: string) =>
  ambilSemua<Foto>((a, z) =>
    supabase.from('foto').select('*').eq('proyek_id', proyekId).order('dibuat_pada', { ascending: false }).order('id').range(a, z))

export const useFoto = (proyekId: string) => useQuery({ queryKey: ['foto', proyekId], queryFn: () => daftarFoto(proyekId) })

/** URL bertanda untuk berkas di bucket privat; satu permintaan untuk banyak berkas. */
export async function urlTanda(paths: string[], detik = 3600): Promise<Map<string, string>> {
  const peta = new Map<string, string>()
  if (paths.length === 0) return peta
  const { data, error } = await supabase.storage.from('foto').createSignedUrls(paths, detik)
  if (error) throw new Error(error.message)
  for (const d of data ?? []) if (d.path && d.signedUrl) peta.set(d.path, d.signedUrl)
  return peta
}

export const useUrlTanda = (paths: string[]) =>
  useQuery({
    queryKey: ['foto-url', [...paths].sort()],
    queryFn: () => urlTanda(paths),
    enabled: paths.length > 0,
    staleTime: 50 * 60 * 1000,
  })

export async function ubahTag(id: string, tag: TagFoto): Promise<void> {
  const { data, error } = await supabase.from('foto').update(tag).eq('id', id).select('id')
  if (error) throw new Error(error.message)
  if (!data || data.length === 0) throw new Error('Tidak tersimpan: Anda tidak berhak')
}

export async function hapusFoto(f: Pick<Foto, 'id' | 'path' | 'path_thumb'>): Promise<void> {
  const { data, error } = await supabase.from('foto').delete().eq('id', f.id).select('id')
  if (error) throw new Error(error.message)
  if (!data || data.length === 0) throw new Error('Tidak terhapus: Anda tidak berhak')
  const r = await supabase.storage.from('foto').remove([f.path, f.path_thumb])
  if (r.error) console.warn('Berkas foto tidak terhapus dari storage:', r.error.message)
}

/** Total byte di Storage (hanya Team Leader). */
export async function pemakaianStorage(): Promise<number> {
  const { data, error } = await supabase.rpc('pemakaian_storage')
  if (error) throw new Error(error.message)
  return Number(data ?? 0)
}

/** Berkas di Storage yang tidak dirujuk baris foto mana pun (hanya Team Leader). */
export async function berkasYatim(): Promise<string[]> {
  const { data, error } = await supabase.rpc('berkas_yatim', { batas: 200 })
  if (error) throw new Error(error.message)
  return ((data ?? []) as { name: string }[]).map((x) => x.name)
}

export async function hapusBerkas(paths: string[]): Promise<void> {
  for (let i = 0; i < paths.length; i += 100) {
    const r = await supabase.storage.from('foto').remove(paths.slice(i, i + 100))
    if (r.error) throw new Error(r.error.message)
  }
}
