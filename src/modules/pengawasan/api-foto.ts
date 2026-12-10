import { supabase } from '../../lib/supabase'
import { GalatIzin, GalatJaringan, jenisGalat, type PengirimApi } from './antrean-foto'

const online = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false)

/** Ubah galat Supabase/fetch jadi GalatJaringan (coba lagi nanti) atau GalatIzin (jangan diulang otomatis). */
function petakan(e: unknown, pesanIzin: string): Error {
  const g = (e ?? {}) as { status?: number; statusCode?: string | number; code?: string; message?: string }
  const status = g.status ?? (g.statusCode !== undefined ? Number(g.statusCode) : undefined)
  const jenis = jenisGalat({ status, code: g.code, message: g.message ?? String(e) }, online())
  return jenis === 'jaringan' ? new GalatJaringan(g.message ?? 'Tidak ada sinyal') : new GalatIzin(`${pesanIzin}: ${g.message ?? 'ditolak server'}`)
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
    let r
    try {
      r = await supabase.from('foto').upsert(baris, { onConflict: 'id', ignoreDuplicates: true })
    } catch (e) {
      throw petakan(e, 'Data foto ditolak')
    }
    if (r.error) throw petakan(r.error, 'Data foto ditolak')
  },
}
