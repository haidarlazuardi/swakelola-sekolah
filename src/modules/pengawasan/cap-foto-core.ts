// Cap foto kamera ala RumpakaSupervisor: nama sekolah, waktu WIB, koordinat, dan nama pengawas di bagian bawah foto.
// Hanya untuk foto yang baru dipotret; foto lama dari galeri tidak pernah dicap. Murni, tanpa DOM.
import { formatTanggal } from '../../lib/format'

export interface Lokasi { lat: number; lng: number; akurasi: number | null }
export interface IsiCap { sekolah: string; pengawas: string }

/** File kamera HP selalu baru; yang lebih tua dari ini berarti foto lama yang dipilih lewat tombol Kamera. */
export const UMUR_FOTO_KAMERA = 10 * 60 * 1000

export function fotoBaru(o: { terakhirDiubah: number; diambilPada: string | null; kini: number }): boolean {
  const waktu = [o.terakhirDiubah || o.kini, o.diambilPada ? Date.parse(o.diambilPada) : o.kini]
  return waktu.every((w) => !Number.isFinite(w) || Math.abs(o.kini - w) <= UMUR_FOTO_KAMERA)
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const wib = (ms: number) => new Date(ms + 7 * 3_600_000)
export const jamWib = (ms: number) => wib(ms).getUTCHours()
export const tanggalWib = (ms: number) => wib(ms).toISOString().slice(0, 10)
/** "Rabu, 30 Desember 2026, 15.12 WIB", tidak bergantung pada zona waktu HP. */
export function waktuWib(ms: number): string {
  const d = wib(ms)
  const dua = (n: number) => String(n).padStart(2, '0')
  return `${HARI[d.getUTCDay()]}, ${formatTanggal(d.toISOString())}, ${dua(d.getUTCHours())}.${dua(d.getUTCMinutes())} WIB`
}

const derajat = (n: number) => n.toFixed(5).replace('.', ',')
export function barisCap(isi: IsiCap, waktu: number, lokasi: Lokasi | null): string[] {
  const letak = lokasi
    ? `${derajat(lokasi.lat)}; ${derajat(lokasi.lng)}${lokasi.akurasi === null ? '' : ` (± ${Math.max(1, Math.round(lokasi.akurasi))} m)`}`
    : 'Lokasi tidak tersedia'
  return [isi.sekolah, waktuWib(waktu), letak, isi.pengawas].filter((t) => t.trim())
}
