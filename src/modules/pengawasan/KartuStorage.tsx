import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { berkasYatim, hapusBerkas, pemakaianStorage } from './api-foto'
import { statusStorage } from './foto-core'

/** Batas storage paket Supabase (MB). Default paket Free: 1 GB. */
const BATAS_BYTE = Number(import.meta.env.VITE_BATAS_STORAGE_MB || 1024) * 1048576

const usePemakaianStorage = (aktif: boolean) =>
  useQuery({ queryKey: ['pemakaian-storage'], queryFn: pemakaianStorage, enabled: aktif, staleTime: 5 * 60 * 1000 })

const KUNCI_SAPU = 'rs-sapu-berkas'
const SEHARI = 24 * 60 * 60 * 1000

/** Hapus berkas foto tanpa baris (sisa unggahan yang dibuang, hapus yang gagal, proyek terhapus); maks sekali sehari per HP. */
function useSapuBerkasYatim(aktif: boolean) {
  const qc = useQueryClient()
  useEffect(() => {
    if (!aktif) return
    let terakhir = 0
    try {
      terakhir = Number(localStorage.getItem(KUNCI_SAPU) || 0)
    } catch {
      return
    }
    if (Date.now() - terakhir < SEHARI) return
    try {
      localStorage.setItem(KUNCI_SAPU, String(Date.now()))
    } catch {
      return
    }
    void berkasYatim()
      .then(async (paths) => {
        if (paths.length === 0) return
        await hapusBerkas(paths)
        await qc.invalidateQueries({ queryKey: ['pemakaian-storage'] })
      })
      .catch((e) => console.warn('Pembersihan berkas gagal:', e))
  }, [aktif, qc])
}

export function KartuStorage() {
  const tl = !!useSesi().pengguna?.team_leader
  const q = usePemakaianStorage(tl)
  useSapuBerkasYatim(tl)
  if (!tl || q.data === undefined) return null
  const s = statusStorage(q.data, BATAS_BYTE)
  return (
    <div className="card space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold mr-auto">Penyimpanan foto</h2>
        {s.tingkat === 'waspada' && <span className="badge warn">Hampir penuh</span>}
        {s.tingkat === 'bahaya' && <span className="badge bad">Segera naik ke Pro atau kosongkan</span>}
      </div>
      <div role="progressbar" aria-label="Penyimpanan foto" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(s.persen)}
        className="h-2 w-full overflow-hidden rounded" style={{ background: 'var(--bg-hover)' }}>
        <div className="h-full" style={{
          width: `${Math.min(100, s.persen)}%`,
          background: s.tingkat === 'bahaya' ? 'var(--danger)' : s.tingkat === 'waspada' ? 'var(--warning)' : 'var(--accent-primary)',
        }} />
      </div>
      <p className="text-sm num">{s.teks}</p>
    </div>
  )
}
