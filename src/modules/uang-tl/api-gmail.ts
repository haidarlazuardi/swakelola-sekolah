// Connector Gmail: satu akun per Team Leader. Tokennya hanya ada di server (Edge Function gmail).
import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ambilSemua } from '../../lib/ambil-semua'
import { panggilFungsi } from '../../lib/fungsi'
import { JALUR_GMAIL, supabase } from '../../lib/supabase'
import { perluBaca, type KoneksiGmail, type UangEmail } from './email-core'

const KUNCI = ['uang-tl', 'gmail']
const kembali = () => `${window.location.origin}${JALUR_GMAIL}`
const gmail = <T,>(aksi: string, isi: Record<string, string> = {}) => panggilFungsi<T>('gmail', { aksi, ...isi }, 'Gmail tidak bisa dihubungi. Coba lagi nanti.')

export async function mulaiGmail(): Promise<void> {
  window.location.assign((await gmail<{ alamat: string }>('mulai', { kembali: kembali() })).alamat)
}
export const selesaiGmail = (kode: string, state: string) => gmail<{ email: string }>('selesai', { kode, state, kembali: kembali() })
export const putusGmail = () => gmail('putus')

export function useGmail(aktif: boolean) {
  const qc = useQueryClient()
  const koneksi = useQuery({
    queryKey: KUNCI,
    enabled: aktif,
    queryFn: async () => {
      const r = await supabase.from('gmail_koneksi').select('email, terakhir_baca, galat').maybeSingle()
      if (r.error) throw new Error(r.error.message)
      return r.data as KoneksiGmail | null
    },
  })
  const baca = useMutation({ mutationFn: () => gmail<{ baru: number }>('baca'), onSettled: () => qc.invalidateQueries({ queryKey: ['uang-tl'] }) })
  // Email baru dibaca sendiri saat Keuangan dibuka
  const sudah = useRef(false)
  const k = koneksi.data
  useEffect(() => {
    if (sudah.current || !k || !perluBaca(k, Date.now())) return
    sudah.current = true
    baca.mutate()
  }, [k, baca])
  return { koneksi, baca }
}

export const useUangEmail = (aktif: boolean) => useQuery({
  queryKey: ['uang-tl', 'email'],
  enabled: aktif,
  queryFn: async () => (await ambilSemua<UangEmail>((a, z) => supabase.from('uang_email').select('id, sumber, subjek, jenis, nominal, tanggal, jam, uraian, pihak, diabaikan').order('id').range(a, z)))
    .map((e) => ({ ...e, nominal: e.nominal === null ? null : Number(e.nominal) })),
})

export async function abaikanEmail(id: string[], diabaikan: boolean): Promise<void> {
  const r = await supabase.from('uang_email').update({ diabaikan }).in('id', id).select('id')
  if (r.error) throw new Error(r.error.message)
  if (r.data?.length !== id.length) throw new Error('Sebagian usulan sudah tidak ada. Muat ulang halaman ini.')
}
