// Penjaga keluar: selama ada form kotor / penyimpanan tertunda, peramban meminta konfirmasi sebelum muat ulang atau menutup
// tab, dan <PenjagaPindah> menanyakan dulu sebelum pindah halaman di dalam aplikasi.
import { useEffect, useId, useRef } from 'react'

/** Menyimpan isian tanpa berpindah halaman sendiri; false = belum tersimpan (alasannya tampil di halamannya). */
export type SimpanDulu = () => Promise<boolean>

const aktif = new Set<string>()
/** Bagian dari `aktif` yang isiannya hilang bila pindah halaman (tidak punya draf di HP dan tidak tersimpan otomatis). */
const hilang = new Map<string, () => SimpanDulu | undefined>()
function cegah(e: BeforeUnloadEvent) {
  if (aktif.size === 0) return
  e.preventDefault()
  e.returnValue = ''
}
if (typeof window !== 'undefined') window.addEventListener('beforeunload', cegah)

export const pindahMenghilangkanIsian = () => hilang.size > 0
/** Semua isian yang akan hilang punya cara menyimpan, jadi pilihan Simpan bisa ditawarkan. */
export const bisaSimpanDulu = () => hilang.size > 0 && [...hilang.values()].every((ambil) => !!ambil())
/** Simpan semua isian yang akan hilang, satu per satu; berhenti di yang pertama gagal. */
export async function simpanDulu(): Promise<boolean> {
  for (const id of [...hilang.keys()]) {
    // Dibaca saat gilirannya: simpanan sebelumnya bisa sudah menutup atau memperbarui form ini
    const simpan = hilang.get(id)?.()
    if (simpan && !await simpan()) return false
  }
  return true
}
/** Dipanggil tepat sebelum pindah halaman karena isian sudah tersimpan. */
export const izinkanPindah = () => hilang.clear()

/** `pindah: false` untuk form yang drafnya tersimpan di HP atau tersimpan otomatis: pindah halaman tidak menghilangkan isian.
 * `simpan` dipakai pilihan Simpan di kotak peringatan pindah halaman. */
export function usePenjagaKeluar(kotor: boolean, { pindah = true, simpan }: { pindah?: boolean; simpan?: SimpanDulu } = {}) {
  const id = useId()
  const simpanRef = useRef(simpan)
  useEffect(() => { simpanRef.current = simpan })
  useEffect(() => {
    if (kotor) aktif.add(id)
    else aktif.delete(id)
    if (kotor && pindah) hilang.set(id, () => simpanRef.current)
    else hilang.delete(id)
    return () => { aktif.delete(id); hilang.delete(id) }
  }, [kotor, pindah, id])
}
