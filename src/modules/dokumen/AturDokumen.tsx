// Penyedia "atur dokumen" untuk halaman cetak: susunan tanda tangan tersimpan, teks yang diubah di kertas, dan panel Atur TTD.
// Dokumen yang dirender tanpa penyedia ini (mis. di tes) tampil apa adanya dan tidak bisa diubah.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Outlet, useLocation } from 'react-router-dom'
import { useSesi } from '../../auth/useSesi'
import { useToast } from '../../layout/Toast'
import { proyekDariPath } from '../../layout/nav-core'
import { useProyek } from '../proyek/api'
import { useAnggotaKantor, usePenugasan } from '../tim/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { kunciTeks, simpanTeksDokumen, ubahCatatanHarian, ubahKeteranganFoto, useAturanDokumen, usePenandaTangan } from './api-ttd'
import { bolehAtur, lokasiDokumen, petugasTtd, type LokasiDokumen, type SumberNama, type SusunanTtd } from './atur-core'
import { PanelTtd, type SasaranTtd } from './PanelTtd'

interface Atur {
  proyekId: string
  muat: boolean
  sumber: SumberNama
  boleh: (dokumen: string) => boolean
  /** Boleh mengubah laporan harian & keterangan foto. */
  bolehLapangan: boolean
  susunan: (dokumen: string) => SusunanTtd | undefined
  sedangDiatur: string | null
  aturTtd: (s: SasaranTtd) => void
  teks: (l: LokasiDokumen, kunci: string) => string | undefined
  simpanTeks: (l: LokasiDokumen, kunci: string, teks: string | null) => Promise<void>
  simpanCatatan: typeof ubahCatatanHarian
  simpanFoto: typeof ubahKeteranganFoto
}
const Konteks = createContext<Atur | null>(null)
export const useAtur = () => useContext(Konteks)

/** Lembar yang sedang dirender, dari alamatnya (di dalam bundel alamatnya milik tiap dokumen). */
export function useLokasiDokumen(): LokasiDokumen | null {
  const { pathname } = useLocation()
  return useMemo(() => lokasiDokumen(pathname), [pathname])
}

export function AturDokumen({ proyekId, children }: { proyekId: string; children: ReactNode }) {
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const aturan = useAturanDokumen(proyekId)
  const daftar = usePenandaTangan()
  const tugas = usePenugasan(proyekId)
  const anggota = useAnggotaKantor()
  const proyek = useProyek(proyekId)
  const toast = useToast()
  const [panel, setPanel] = useState<SasaranTtd | null>(null)
  const [draf, setDraf] = useState<SusunanTtd | null>(null)
  const tutup = useCallback(() => { setPanel(null); setDraf(null) }, [])

  const teamLeader = !!pengguna?.team_leader
  const kunciJabatan = jabatan.join()
  const nilai = useMemo<Atur>(() => {
    const nama = (j: string) => { const id = (tugas.data ?? []).find((x) => x.jabatan === j)?.pengguna_id; return (anggota.data ?? []).find((x) => x.id === id)?.nama }
    // Perencana/pengawas: isian Pejabat sekolah dulu, kalau kosong akun yang ditugaskan
    const petugas = (j: 'perencana' | 'pengawas') => petugasTtd(proyek.data?.pejabat ?? [], j, nama(j))
    const hak = { teamLeader, jabatan }
    // Tanpa data tersimpan (masih memuat atau gagal) tidak ada yang bisa diubah, supaya susunan lama tidak tertimpa bawaan
    const siap = !!aturan.data
    return {
      proyekId,
      muat: aturan.isLoading || daftar.isLoading,
      sumber: { daftar: daftar.data ?? [], perencana: petugas('perencana'), pengawas: petugas('pengawas') },
      boleh: (d) => siap && bolehAtur(d, hak),
      bolehLapangan: bisa(hak, 'unggah_foto'),
      susunan: (d) => (panel?.dokumen === d && draf ? draf : aturan.data?.ttd[d]),
      sedangDiatur: panel?.dokumen ?? null,
      aturTtd: (s) => {
        if (draf) { if (panel?.dokumen !== s.dokumen) toast.tampilkan({ teks: 'Simpan atau tutup dulu Atur TTD yang sedang diubah.', durasi: 4000 }); return }
        setPanel(s)
      },
      teks: (l, k) => aturan.data?.teks[kunciTeks(l.dokumen, l.lembar, k)],
      simpanTeks: async (l, kunci, teks) => {
        await simpanTeksDokumen(proyekId, { ...l, kunci }, teks)
        await qc.invalidateQueries({ queryKey: ['atur-dokumen', proyekId] })
      },
      simpanCatatan: async (id, isi) => { await ubahCatatanHarian(id, isi); await qc.invalidateQueries({ queryKey: ['pengawasan', proyekId] }) },
      simpanFoto: async (id, k) => { await ubahKeteranganFoto(id, k); await qc.invalidateQueries({ queryKey: ['foto', proyekId] }) },
    }
    // jabatan dibaca lewat kunciJabatan: useJabatan membuat larik baru tiap render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proyekId, teamLeader, kunciJabatan, aturan.data, aturan.isLoading, daftar.data, daftar.isLoading, tugas.data, anggota.data, proyek.data, panel, draf, qc, toast])

  return (
    <Konteks.Provider value={nilai}>
      {(aturan.isError || daftar.isError) && (
        <p className="no-print field-error mb-3" role="alert">
          Tanda tangan dan teks yang pernah diatur gagal dimuat; dokumen di bawah memakai isi bawaan. Muat ulang halaman sebelum mencetak.
        </p>
      )}
      {children}
      {/* Ruang gulir supaya blok di lembar terakhir pun bisa naik ke atas panel */}
      {panel && <div className="no-print panel-ttd-ruang" aria-hidden="true" />}
      {panel && (
        <PanelTtd key={panel.dokumen} proyekId={proyekId} sasaran={panel} awal={aturan.data?.ttd[panel.dokumen]} draf={draf} setDraf={setDraf} sumber={nilai.sumber}
          boleh={nilai.boleh} onTutup={tutup} />
      )}
    </Konteks.Provider>
  )
}

/** Rute induk halaman cetak: semua dokumen di bawahnya bisa diatur. */
export function RuteDokumen() {
  const id = proyekDariPath(useLocation().pathname)
  return id ? <AturDokumen key={id} proyekId={id}><Outlet /></AturDokumen> : <Outlet />
}
