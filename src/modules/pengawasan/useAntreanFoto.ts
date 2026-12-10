import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { daftarAntrean, EVENT_BERUBAH, EVENT_TAMBAH, kirimAntrean } from './antrean-foto'
import { apiPengirim } from './api-foto'

const SELANG_MS = 30_000

export interface KeadaanAntrean {
  menunggu: number
  gagal: number
  mengirim: boolean
  online: boolean
  /** Proyek dari foto gagal pertama, untuk tautan ke galerinya. */
  proyekGagal: string | null
  kirimSekarang(): void
}

export function useAntreanFoto(): KeadaanAntrean {
  const qc = useQueryClient()
  const penggunaId = useSesi().pengguna?.id ?? null
  const [hitung, setHitung] = useState({ menunggu: 0, gagal: 0, proyekGagal: null as string | null })
  const [mengirim, setMengirim] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  const hidup = useRef(true)

  const segarkan = useCallback(async () => {
    const xs = penggunaId ? (await daftarAntrean().catch(() => [])).filter((x) => x.pengguna_id === penggunaId) : []
    if (!hidup.current) return
    const gagal = xs.filter((x) => x.status === 'gagal')
    setHitung({ menunggu: xs.length - gagal.length, gagal: gagal.length, proyekGagal: gagal[0]?.proyek_id ?? null })
  }, [penggunaId])

  const kirimSekarang = useCallback(() => {
    if (navigator.onLine === false || !penggunaId) return
    setMengirim(true)
    kirimAntrean(apiPengirim, penggunaId)
      .then((r) => {
        if (r.terkirim > 0) void qc.invalidateQueries({ queryKey: ['foto'] })
      })
      .catch(() => undefined)
      .finally(() => {
        if (hidup.current) setMengirim(false)
        void segarkan()
      })
  }, [qc, segarkan, penggunaId])

  useEffect(() => {
    hidup.current = true
    void segarkan()
    kirimSekarang()
    const naik = () => {
      setOnline(true)
      kirimSekarang()
    }
    const turun = () => setOnline(false)
    const berubah = () => void segarkan()
    window.addEventListener('online', naik)
    window.addEventListener('offline', turun)
    window.addEventListener(EVENT_BERUBAH, berubah)
    window.addEventListener(EVENT_TAMBAH, kirimSekarang)
    return () => {
      hidup.current = false
      window.removeEventListener('online', naik)
      window.removeEventListener('offline', turun)
      window.removeEventListener(EVENT_BERUBAH, berubah)
      window.removeEventListener(EVENT_TAMBAH, kirimSekarang)
    }
  }, [kirimSekarang, segarkan])

  useEffect(() => {
    if (hitung.menunggu === 0) return
    const t = window.setInterval(kirimSekarang, SELANG_MS)
    return () => window.clearInterval(t)
  }, [hitung.menunggu, kirimSekarang])

  return { ...hitung, mengirim, online, kirimSekarang }
}
