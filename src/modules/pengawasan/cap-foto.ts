// Bagian cap foto yang memakai perangkat: lokasi GPS, menggambar cap, dan pilihan "Cap foto kamera" per perangkat.
import { useState } from 'react'
import type { SumberFoto } from '../../lib/db-types'
import { barisCap, type IsiCap, type Lokasi } from './cap-foto-core'
import { siapkanFoto, type FotoSiap } from './kompres'

const KUNCI = 'rs-cap-foto'
const bacaCap = () => { try { return localStorage.getItem(KUNCI) !== '0' } catch { return true } }
export function useCapFoto(): [boolean, (v: boolean) => void] {
  const [v, set] = useState(bacaCap)
  return [v, (b) => { set(b); try { localStorage.setItem(KUNCI, b ? '1' : '0') } catch { /* abaikan */ } }]
}

let terakhir: { lokasi: Lokasi; pada: number } | null = null
let menunggu: Promise<Lokasi | null> | null = null
/** Lokasi saat ini, atau null bila ditolak, tidak ada, atau terlalu lama. Dipakai ulang selama satu menit. */
export function ambilLokasi(): Promise<Lokasi | null> {
  if (terakhir && Date.now() - terakhir.pada < 60_000) return Promise.resolve(terakhir.lokasi)
  if (!navigator.geolocation) return Promise.resolve(null)
  menunggu ??= new Promise<Lokasi | null>((ok) => {
    // Batas waktu peramban baru berjalan setelah izin dijawab, jadi ada batas sendiri supaya foto tidak tertahan
    const batas = setTimeout(() => ok(null), 20_000)
    const selesai = (l: Lokasi | null) => { clearTimeout(batas); ok(l) }
    navigator.geolocation.getCurrentPosition(({ coords: c }) => {
      const lokasi = { lat: c.latitude, lng: c.longitude, akurasi: Number.isFinite(c.accuracy) ? c.accuracy : null }
      terakhir = { lokasi, pada: Date.now() }
      selesai(lokasi)
    }, () => selesai(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 30_000 })
  }).finally(() => { menunggu = null })
  return menunggu
}

/** Foto siap unggah; foto kamera yang baru dipotret diberi cap bila `cap` diisi. */
export async function siapkanFotoCap(file: File, sumber: SumberFoto, cap: IsiCap | null): Promise<FotoSiap> {
  if (sumber !== 'kamera' || !cap) return siapkanFoto(file)
  return siapkanFoto(file, async (waktu) => {
    const lokasi = await ambilLokasi()
    return { baris: barisCap(cap, waktu, lokasi), lokasi }
  })
}
