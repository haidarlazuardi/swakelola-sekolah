// Panduan langkah berikutnya: setelah aksi penting, toast bertautan menunjukkan pekerjaan selanjutnya.
// Bisa dimatikan per perangkat (saklar di sidebar).
import { useCallback, useSyncExternalStore } from 'react'
import { useToast } from './Toast'

export const LANGKAH_BERIKUT = {
  'rab-disahkan': { teks: 'RAB dikunci. Berikutnya: susun dan kunci kurva S rencana.', label: 'Buka kurva S', ke: (p: string) => `/proyek/${p}/jadwal` },
  'foto-eksisting': { teks: 'Foto kondisi eksisting terunggah. Berikutnya: pilih foto tampak depan, belakang, kanan, kiri.', label: 'Foto eksterior', ke: (p: string) => `/proyek/${p}/dokumen` },
  'transaksi-tersimpan': { teks: 'Transaksi tersimpan. Berikutnya: cetak kuitansinya.', label: 'Cetak kuitansi', ke: (p: string, id?: string) => `/proyek/${p}/keuangan/cetak/kuitansi/${id ?? ''}` },
  'backup-realisasi': { teks: 'Backup volume tersimpan. Berikutnya: pakai volume ini di CCO.', label: 'Buka CCO', ke: (p: string) => `/proyek/${p}/cco` },
} as const
export type KunciPanduan = keyof typeof LANGKAH_BERIKUT

const KUNCI = 'rs-panduan'
const pendengar = new Set<() => void>()
export function bacaPanduan(): boolean {
  try { return localStorage.getItem(KUNCI) !== '0' } catch { return true }
}
export function pasangPanduan(v: boolean) {
  try { localStorage.setItem(KUNCI, v ? '1' : '0') } catch { /* tetap berlaku di sesi ini */ }
  pendengar.forEach((f) => f())
}
export function usePanduanNyala(): [boolean, (v: boolean) => void] {
  const v = useSyncExternalStore((f) => { pendengar.add(f); return () => pendengar.delete(f) }, bacaPanduan)
  return [v, pasangPanduan]
}

/** panduan(kunci, proyekId, idBaris?) menampilkan toast 6 detik dengan tautan ke langkah berikutnya. */
export function usePanduan() {
  const toast = useToast()
  return useCallback((kunci: KunciPanduan, proyekId: string, id?: string) => {
    if (!bacaPanduan()) return
    const l = LANGKAH_BERIKUT[kunci]
    toast.tampilkan({ teks: l.teks, aksi: { label: l.label, ke: l.ke(proyekId, id) }, durasi: 6000 })
  }, [toast])
}
