import { useQuery } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { ambilSemua } from '../../lib/ambil-semua'
import { panggilFungsi } from '../../lib/fungsi'
import { supabase } from '../../lib/supabase'
import type { Jabatan, Pengguna, Penugasan } from '../../lib/db-types'
import type { Petugas } from './petugas-core'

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

/** Petugas semua proyek yang terlihat (Team Leader: semua proyek kantor). */
export const usePenugasanSemua = (aktif: boolean) => useQuery({
  queryKey: ['penugasan', 'semua'],
  enabled: aktif,
  queryFn: () => ambilSemua<Petugas>((a, z) => supabase.from('penugasan').select('proyek_id, pengguna_id, jabatan').order('proyek_id').order('pengguna_id').order('jabatan').range(a, z)),
})

/** Terapkan perubahan petugas; tambah dulu baru cabut, supaya jabatan tidak sempat kosong. */
export async function ubahPetugas(tambah: Petugas[], cabut: Petugas[]): Promise<void> {
  if (tambah.length) {
    const r = await supabase.from('penugasan').insert(tambah)
    if (r.error) throw new Error(r.error.message)
  }
  for (const t of cabut) {
    const r = await supabase.from('penugasan').delete().eq('proyek_id', t.proyek_id).eq('pengguna_id', t.pengguna_id).eq('jabatan', t.jabatan)
    if (r.error) throw new Error(r.error.message)
  }
}

export type JabatanBawaan = 'pengawas' | 'admin'
/** Pengawas dan admin yang otomatis ditugaskan di proyek baru. */
export const useTimBawaan = () => useQuery({
  queryKey: ['tim-bawaan'],
  queryFn: async () => {
    const { data, error } = await supabase.from('tim_bawaan').select('jabatan, pengguna_id')
    if (error) throw new Error(error.message)
    return Object.fromEntries((data as { jabatan: JabatanBawaan; pengguna_id: string }[]).map((r) => [r.jabatan, r.pengguna_id])) as Partial<Record<JabatanBawaan, string>>
  },
})
export async function setTimBawaan(kantorId: string, jabatan: JabatanBawaan, penggunaId: string | null): Promise<void> {
  const r = penggunaId
    ? await supabase.from('tim_bawaan').upsert({ kantor_id: kantorId, jabatan, pengguna_id: penggunaId }, { onConflict: 'kantor_id,jabatan' })
    : await supabase.from('tim_bawaan').delete().eq('kantor_id', kantorId).eq('jabatan', jabatan)
  if (r.error) throw new Error(r.error.message)
}

/** Pindahkan semua tugas seseorang di proyek berjalan ke orang lain, termasuk posisinya di tim bawaan; mengembalikan jumlah tugasnya. */
export async function gantiPetugas(dari: string, ke: string): Promise<number> {
  const { data, error } = await supabase.rpc('ganti_petugas', { p_dari: dari, p_ke: ke })
  if (error) throw new Error(error.message)
  const b = await supabase.from('tim_bawaan').update({ pengguna_id: ke }).eq('pengguna_id', dari)
  if (b.error) throw new Error(`Tugasnya sudah pindah, tetapi tim bawaan belum: ${b.error.message}`)
  return Number(data)
}

/** Kapan tiap anggota terakhir mengisi data (khusus Team Leader). */
export const useAktivitasAnggota = (aktif: boolean) => useQuery({
  queryKey: ['aktivitas-anggota'],
  enabled: aktif,
  queryFn: async () => {
    const { data, error } = await supabase.rpc('aktivitas_anggota')
    if (error) throw new Error(error.message)
    return new Map((data as { pengguna_id: string; terakhir: string | null }[]).map((r) => [r.pengguna_id, r.terakhir]))
  },
})

export async function setTeamLeader(penggunaId: string, teamLeader: boolean): Promise<void> {
  const { data, error } = await supabase.from('pengguna').update({ team_leader: teamLeader }).eq('id', penggunaId).select('id')
  if (error) throw new Error(error.message)
  if (!data?.length) throw new Error('Tidak tersimpan: hanya Team Leader yang bisa mengubah peran ini')
}

export async function setPeranUtama(penggunaId: string, jabatan: Jabatan | null): Promise<void> {
  const { data, error } = await supabase.from('pengguna').update({ jabatan_utama: jabatan }).eq('id', penggunaId).select('id')
  if (error) throw new Error(error.message)
  if (!data?.length) throw new Error('Tidak tersimpan: hanya Team Leader yang bisa mengatur peran')
}

export async function tambahAnggota({ jabatan, ...i }: { email: string; nama: string; passwordSementara: string; jabatan: Jabatan }): Promise<void> {
  await panggilFungsi('tambah-anggota', i, 'Gagal menambah anggota')
  // Akunnya sudah jadi; kalau perannya gagal tersimpan, orangnya tetap ada di "Belum ada peran"
  const { data } = await supabase.from('pengguna').select('id').ilike('email', i.email.replace(/[%_\\]/g, '\\$&')).maybeSingle()
  if (data) await setPeranUtama((data as { id: string }).id, jabatan)
}
/** Kata sandi sementara baru untuk anggota yang lupa (khusus Team Leader). */
export const aturSandi = (penggunaId: string, sandi: string) => panggilFungsi<void>('atur-sandi', { penggunaId, sandi }, 'Gagal mengatur kata sandi')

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
