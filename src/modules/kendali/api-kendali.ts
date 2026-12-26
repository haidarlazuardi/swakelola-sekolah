// Data kendali Team Leader: usulan yang menunggu dan petugas semua proyek, masing-masing sekali ambil.
import { useQuery } from '@tanstack/react-query'
import { ambilSemua } from '../../lib/ambil-semua'
import type { Proyek } from '../../lib/db-types'
import { supabase } from '../../lib/supabase'
import { useAnggotaKantor, usePenugasanSemua } from '../tim/api'
import type { DataAdmin } from './beranda-core'
import { susunKeputusan, tandaPersiapan, timProyek, type Keputusan, type UsulanCco, type UsulanJadwal } from './kendali-core'

export function useKeputusan(proyek: Proyek[], aktif: boolean): { daftar: Keputusan[] | null; gagal: boolean } {
  const q = useQuery({
    queryKey: ['keputusan'],
    enabled: aktif,
    queryFn: async () => {
      const [cco, jadwal] = await Promise.all([
        ambilSemua<UsulanCco>((a, z) => supabase.from('cco').select('id, proyek_id, nomor, tanggal, alasan, dibuat_oleh').eq('status', 'usulan').order('id').range(a, z)),
        ambilSemua<UsulanJadwal>((a, z) => supabase.from('jadwal_revisi').select('id, proyek_id, nomor, alasan, dibuat_oleh, dibuat_pada').eq('status', 'usulan').order('id').range(a, z)),
      ])
      return { cco, jadwal }
    },
  })
  return { daftar: q.data ? susunKeputusan(proyek, q.data.cco, q.data.jadwal) : null, gagal: q.isError && !q.data }
}

/** Tim dan tanda persiapan per proyek; null selama belum dimuat, supaya "Belum ada tim" tidak muncul sesaat. */
export function useTimSemua(proyek: Proyek[], aktif: boolean) {
  const petugas = usePenugasanSemua(aktif).data
  const anggota = useAnggotaKantor().data
  if (!aktif || !petugas || !anggota) return null
  return new Map(proyek.map((p) => { const tim = timProyek(p.id, petugas, anggota); return [p.id, { tim, tanda: tandaPersiapan(p, tim) }] as const }))
}

/** Bahan realisasi Admin semua proyek; satu kali ambil per tabel, bukan per proyek. */
export const useDataAdmin = () => useQuery({
  queryKey: ['admin-semua'],
  queryFn: async (): Promise<DataAdmin> => {
    const ambil = <T,>(tabel: string, kolom: string) => ambilSemua<T>((a, z) => supabase.from(tabel).select(kolom).order('id').range(a, z) as never)
    const [transaksi, bayarUpah, transport, nota, tutup, dokumen] = await Promise.all([
      ambil<DataAdmin['transaksi'][number]>('transaksi', 'id, proyek_id, tanggal, jenis, kategori'),
      ambil<DataAdmin['bayarUpah'][number]>('bayar_upah', 'id, proyek_id, transaksi_id'),
      ambil<DataAdmin['transport'][number]>('transport', 'id, proyek_id, transaksi_id'),
      ambilSemua<DataAdmin['nota'][number]>((a, z) => supabase.from('berkas_proyek').select('id, proyek_id, transaksi_id').not('transaksi_id', 'is', null).order('id').range(a, z)),
      ambilSemua<DataAdmin['tutup'][number]>((a, z) => supabase.from('tutup_buku').select('proyek_id, bulan').order('proyek_id').order('bulan').range(a, z)),
      ambilSemua<DataAdmin['dokumen'][number]>((a, z) => supabase.from('dokumen_sekolah').select('proyek_id, jenis, nomor, tanggal').order('proyek_id').order('jenis').range(a, z)),
    ])
    return { transaksi, bayarUpah, transport, nota, tutup, dokumen }
  },
})
