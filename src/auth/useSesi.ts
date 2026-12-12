import { createContext, createElement, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Pengguna } from '../lib/db-types'

export interface Sesi {
  status: 'memuat' | 'keluar' | 'masuk'
  pengguna: Pengguna | null
  /** Pesan untuk halaman masuk, mis. akun belum aktif. */
  pesan: string | null
  keluar(): Promise<void>
  /** Muat ulang profil pengguna (mis. setelah akun demo berganti mode) dan segarkan semua data. */
  muatUlang(): Promise<void>
}

type Keadaan = Pick<Sesi, 'status' | 'pengguna' | 'pesan'>

const PESAN_NONAKTIF = 'Akun belum aktif. Hubungi Team Leader.'
const KUNCI_SIMPAN = 'rs-pengguna'
const SesiContext = createContext<Sesi | null>(null)

function bacaTersimpan(uid: string): Pengguna | null {
  try {
    const p = JSON.parse(localStorage.getItem(KUNCI_SIMPAN) ?? 'null') as Pengguna | null
    return p && p.id === uid ? p : null
  } catch {
    return null
  }
}

/**
 * Baris pengguna hilang atau nonaktif = keluar. Gangguan jaringan bukan alasan keluar:
 * pakai keadaan sebelumnya atau data akun terakhir yang tersimpan (aplikasi tetap terbuka offline).
 */
async function muatPengguna(session: Session | null, sebelumnya: Keadaan): Promise<Keadaan> {
  if (!session) {
    localStorage.removeItem(KUNCI_SIMPAN)
    return { status: 'keluar', pengguna: null, pesan: null }
  }
  const uid = session.user.id
  const { data, error } = await supabase.from('pengguna').select('*').eq('id', uid).maybeSingle()
  if (error) {
    if (sebelumnya.pengguna?.id === uid) return sebelumnya
    const tersimpan = bacaTersimpan(uid)
    if (tersimpan) return { status: 'masuk', pengguna: tersimpan, pesan: null }
    return { status: 'keluar', pengguna: null, pesan: 'Gagal memuat akun. Periksa koneksi lalu coba lagi.' }
  }
  if (!data || !(data as Pengguna).aktif) {
    localStorage.removeItem(KUNCI_SIMPAN)
    return { status: 'keluar', pengguna: null, pesan: PESAN_NONAKTIF }
  }
  localStorage.setItem(KUNCI_SIMPAN, JSON.stringify(data))
  return { status: 'masuk', pengguna: data as Pengguna, pesan: null }
}

export function SesiProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [keadaan, setKeadaan] = useState<Keadaan>({ status: 'memuat', pengguna: null, pesan: null })
  const terakhir = useRef<Keadaan>(keadaan)
  const uidTerakhir = useRef<string | null | undefined>(undefined)

  const terapkanRef = useRef<(s: Session | null) => Promise<void>>(async () => {})

  useEffect(() => {
    let hidup = true
    const terapkan = async (session: Session | null) => {
      const uid = session?.user.id ?? null
      // Cache data milik pengguna lain tidak boleh terbaca oleh pengguna berikutnya di perangkat yang sama
      if (uidTerakhir.current !== undefined && uidTerakhir.current !== uid) queryClient.clear()
      uidTerakhir.current = uid
      const k = await muatPengguna(session, terakhir.current)
      if (!hidup) return
      terakhir.current = k
      setKeadaan(k)
    }
    terapkanRef.current = terapkan
    supabase.auth.getSession().then(({ data }) => terapkan(data.session))
    const { data: langganan } = supabase.auth.onAuthStateChange((_e, session) => {
      // Hindari panggilan Supabase langsung di dalam callback (anjuran supabase-js)
      setTimeout(() => void terapkan(session), 0)
    })
    return () => {
      hidup = false
      langganan.subscription.unsubscribe()
    }
  }, [queryClient])

  const sesi: Sesi = {
    ...keadaan,
    keluar: async () => {
      await supabase.auth.signOut()
    },
    muatUlang: async () => {
      const { data } = await supabase.auth.getSession()
      await terapkanRef.current(data.session)
      await queryClient.invalidateQueries()
    },
  }
  return createElement(SesiContext.Provider, { value: sesi }, children)
}

export function useSesi(): Sesi {
  const s = useContext(SesiContext)
  if (!s) throw new Error('useSesi harus dipakai di dalam SesiProvider')
  return s
}
