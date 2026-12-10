import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Pengguna } from '../lib/db-types'

export interface Sesi {
  status: 'memuat' | 'keluar' | 'masuk'
  pengguna: Pengguna | null
  /** Pesan untuk halaman masuk, mis. akun belum aktif. */
  pesan: string | null
  keluar(): Promise<void>
}

const PESAN_NONAKTIF = 'Akun belum aktif. Hubungi Team Leader.'
const SesiContext = createContext<Sesi | null>(null)

async function muatPengguna(session: Session | null): Promise<Pick<Sesi, 'status' | 'pengguna' | 'pesan'>> {
  if (!session) return { status: 'keluar', pengguna: null, pesan: null }
  const { data, error } = await supabase.from('pengguna').select('*').eq('id', session.user.id).maybeSingle()
  if (error) return { status: 'keluar', pengguna: null, pesan: 'Gagal memuat akun. Coba lagi.' }
  if (!data || !data.aktif) return { status: 'keluar', pengguna: null, pesan: PESAN_NONAKTIF }
  return { status: 'masuk', pengguna: data as Pengguna, pesan: null }
}

export function SesiProvider({ children }: { children: ReactNode }) {
  const [keadaan, setKeadaan] = useState<Pick<Sesi, 'status' | 'pengguna' | 'pesan'>>({
    status: 'memuat', pengguna: null, pesan: null,
  })

  useEffect(() => {
    let hidup = true
    supabase.auth.getSession().then(async ({ data }) => {
      const k = await muatPengguna(data.session)
      if (hidup) setKeadaan(k)
    })
    const { data: langganan } = supabase.auth.onAuthStateChange((_e, session) => {
      // Hindari panggilan Supabase langsung di dalam callback (anjuran supabase-js)
      setTimeout(async () => {
        const k = await muatPengguna(session)
        if (hidup) setKeadaan(k)
      }, 0)
    })
    return () => {
      hidup = false
      langganan.subscription.unsubscribe()
    }
  }, [])

  const sesi: Sesi = {
    ...keadaan,
    keluar: async () => {
      await supabase.auth.signOut()
    },
  }
  return createElement(SesiContext.Provider, { value: sesi }, children)
}

export function useSesi(): Sesi {
  const s = useContext(SesiContext)
  if (!s) throw new Error('useSesi harus dipakai di dalam SesiProvider')
  return s
}
