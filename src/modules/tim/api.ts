import { useQuery } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { supabase } from '../../lib/supabase'
import type { Jabatan, Pengguna, Penugasan } from '../../lib/db-types'

export async function daftarAnggotaKantor(): Promise<Pengguna[]> {
  const { data, error } = await supabase.from('pengguna').select('*').order('nama')
  if (error) throw new Error(error.message)
  return data as Pengguna[]
}

export async function daftarPenugasan(proyekId: string): Promise<Penugasan[]> {
  const { data, error } = await supabase.from('penugasan').select('*').eq('proyek_id', proyekId)
  if (error) throw new Error(error.message)
  return data as Penugasan[]
}

/** Samakan jabatan seseorang di proyek dengan daftar baru: tambah yang baru, hapus yang dicabut. */
export async function setJabatan(proyekId: string, penggunaId: string, jabatan: Jabatan[]): Promise<void> {
  const { data, error } = await supabase.from('penugasan').select('jabatan').eq('proyek_id', proyekId).eq('pengguna_id', penggunaId)
  if (error) throw new Error(error.message)
  const lama = (data as { jabatan: Jabatan }[]).map((r) => r.jabatan)
  const tambah = jabatan.filter((j) => !lama.includes(j))
  const cabut = lama.filter((j) => !jabatan.includes(j))
  if (tambah.length) {
    const r = await supabase.from('penugasan').insert(tambah.map((j) => ({ proyek_id: proyekId, pengguna_id: penggunaId, jabatan: j })))
    if (r.error) throw new Error(r.error.message)
  }
  if (cabut.length) {
    const r = await supabase.from('penugasan').delete().eq('proyek_id', proyekId).eq('pengguna_id', penggunaId).in('jabatan', cabut)
    if (r.error) throw new Error(r.error.message)
  }
}

export async function tambahAnggota(i: { email: string; nama: string; passwordSementara: string }): Promise<void> {
  const { error } = await supabase.functions.invoke('tambah-anggota', { body: i })
  if (error) {
    let pesan = 'Gagal menambah anggota'
    const ctx = (error as { context?: Response }).context
    if (ctx && typeof ctx.json === 'function') {
      const b = (await ctx.json().catch(() => null)) as { pesan?: string } | null
      if (b?.pesan) pesan = b.pesan
    }
    throw new Error(pesan)
  }
}

export async function setAktif(penggunaId: string, aktif: boolean): Promise<void> {
  const { error } = await supabase.from('pengguna').update({ aktif }).eq('id', penggunaId)
  if (error) throw new Error(error.message)
}

export const useAnggotaKantor = () => useQuery({ queryKey: ['anggota'], queryFn: daftarAnggotaKantor })
export const usePenugasan = (proyekId: string) =>
  useQuery({ queryKey: ['penugasan', proyekId], queryFn: () => daftarPenugasan(proyekId) })

/** Semua jabatan pengguna yang login, di proyek mana pun (untuk label peran di header). */
export function useJabatanSaya(): Jabatan[] {
  const { pengguna } = useSesi()
  const q = useQuery({
    queryKey: ['penugasan', 'saya', pengguna?.id],
    enabled: !!pengguna,
    queryFn: async () => {
      const { data, error } = await supabase.from('penugasan').select('jabatan').eq('pengguna_id', pengguna!.id)
      if (error) throw new Error(error.message)
      return (data as { jabatan: Jabatan }[]).map((r) => r.jabatan)
    },
  })
  return q.data ?? []
}

export type ModeDemo = 'team_leader' | 'perencana' | 'pengawas' | 'admin'

/** Hanya untuk akun demo: hak sungguhan diganti di database (lihat demo_ganti_mode). */
export async function gantiModeDemo(mode: ModeDemo): Promise<void> {
  const { error } = await supabase.rpc('demo_ganti_mode', { p_mode: mode })
  if (error) throw new Error(error.message)
}
