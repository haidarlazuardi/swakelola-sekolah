// Analisa yang boleh dipakai proyek: kumpulan resmi pilihannya + custom (RAB lama tanpa pilihan: semua).
import { useAhsp, usePustaka, type AhspLengkap } from './api-pustaka'
import type { SumberAnalisa } from './PilihAnalisa'

export function useAnalisaProyek(acuan: string | null) {
  const qA = useAhsp()
  const qP = usePustaka()
  const pustaka = qP.data ?? []
  const semua = qA.data ?? []
  const custom = new Set(pustaka.filter((x) => x.jenis === 'custom').map((x) => x.id))
  return {
    pustaka, semua,
    ahsp: semua.filter((a) => !acuan || a.pustaka_id === acuan || custom.has(a.pustaka_id)),
    sumber: (a: AhspLengkap): SumberAnalisa => (custom.has(a.pustaka_id) ? 'custom' : 'resmi'),
    siap: !!qA.data,
    memuat: qA.isLoading || qP.isLoading,
    gagal: (qA.isError && !qA.data) || (qP.isError && !qP.data),
  }
}
