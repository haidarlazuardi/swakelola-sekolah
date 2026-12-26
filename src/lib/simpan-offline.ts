// Simpan sebagian cache data di HP supaya aplikasi yang dibuka tanpa sinyal tetap tahu proyek, jabatan, dan menu RAB
// (spec §3: foto harus bisa diambil offline). Dibersihkan otomatis saat akun berganti (SesiProvider memanggil clear()).
import { QueryClient, type QueryKey } from '@tanstack/react-query'
import { persistQueryClient } from '@tanstack/react-query-persist-client'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { removeOldestQuery } from '@tanstack/react-query-persist-client'

const UMUR_MAKS = 7 * 24 * 60 * 60 * 1000
// pengawasan: form laporan harian harus bisa dibuka tanpa sinyal (spec §3)
const KUNCI_OFFLINE = new Set(['proyek', 'urutan-proyek', 'penugasan', 'rab', 'foto', 'anggota', 'pengawasan'])

export function bolehSimpanOffline(queryKey: QueryKey): boolean {
  return typeof queryKey[0] === 'string' && KUNCI_OFFLINE.has(queryKey[0])
}

export function buatQueryClient(): QueryClient {
  // gcTime ≥ umur simpanan, supaya data yang dipulihkan tidak langsung dibuang.
  return new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, gcTime: UMUR_MAKS } } })
}

/** Pasang penyimpan cache ke storage. `pulih` selesai setelah data lama dimuat; perubahan sesudahnya ikut tersimpan. */
export function pasangSimpanOffline(qc: QueryClient, storage: Storage): { lepas: () => void; pulih: Promise<void> } {
  const persister = createSyncStoragePersister({ storage, key: 'rs-cache', throttleTime: 1000, retry: removeOldestQuery })
  const [lepas, pulih] = persistQueryClient({
    queryClient: qc,
    persister,
    maxAge: UMUR_MAKS,
    dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && bolehSimpanOffline(q.queryKey) },
  })
  return { lepas, pulih }
}
