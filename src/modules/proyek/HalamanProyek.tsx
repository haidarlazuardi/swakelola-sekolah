import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useSesi } from '../../auth/useSesi'
import { formatRupiah } from '../../lib/format'
import { FormProyek } from './FormProyek'
import { keProyekInput, simpanProyek, useProyek } from './api'
import type { ProyekInput } from './proyek-core'
import { PanelPenugasan } from '../tim/PanelPenugasan'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { RingkasanRab } from '../ahsp-rab/RingkasanRab'

export function HalamanProyekBaru() {
  const { pengguna } = useSesi()
  const nav = useNavigate()
  const qc = useQueryClient()
  if (!pengguna?.team_leader) return <p className="text-sm">Hanya Team Leader yang bisa membuat proyek.</p>
  const simpan = async (i: ProyekInput) => {
    const id = await simpanProyek(i)
    await qc.invalidateQueries({ queryKey: ['proyek'] })
    nav(`/proyek/${id}`, { replace: true })
  }
  return (
    <section className="space-y-4">
      <h1 className="text-lg font-semibold">Proyek baru</h1>
      <FormProyek bisaUbah onSimpan={simpan} onBatal={() => nav('/')} />
    </section>
  )
}

export function HalamanProyek() {
  const { id } = useParams()
  const { pengguna } = useSesi()
  const qc = useQueryClient()
  const q = useProyek(id)
  const jabatan = useJabatan(id ?? '')
  const hak = { teamLeader: !!pengguna?.team_leader, jabatan }

  if (q.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat proyek" />
  if (q.isError || !q.data) {
    return <p className="list-row text-sm" role="alert">{(q.error as Error | null)?.message ?? 'Proyek tidak ditemukan.'}</p>
  }
  const { proyek, pejabat } = q.data
  const simpan = async (i: ProyekInput) => {
    await simpanProyek(i, proyek.id)
    await qc.invalidateQueries({ queryKey: ['proyek'] })
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h1 className="text-lg font-semibold" style={{ overflowWrap: 'anywhere' }}>{proyek.nama_sekolah}</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            NPSN {proyek.npsn} · {proyek.jenjang} · <span className="num">{formatRupiah(Number(proyek.nilai_bantuan))}</span>
          </p>
        </div>
        <Link to={`/proyek/${proyek.id}/cetak/papan-nama`} className="btn ml-auto">Cetak papan nama</Link>
      </div>
      <nav aria-label="Modul proyek" className="flex flex-wrap gap-2">
        <Link to={`/proyek/${proyek.id}/rab`} className="btn btn-sm">RAB</Link>
        <Link to={`/proyek/${proyek.id}/jadwal`} className="btn btn-sm">Jadwal &amp; kurva S</Link>
        <Link to={`/proyek/${proyek.id}/mc0`} className="btn btn-sm">MC 0%</Link>
        <Link to={`/proyek/${proyek.id}/harian`} className="btn btn-sm">Laporan harian</Link>
        <Link to={`/proyek/${proyek.id}/cco`} className="btn btn-sm">CCO</Link>
        <Link to={`/proyek/${proyek.id}/keuangan`} className="btn btn-sm">Keuangan</Link>
        <Link to={`/proyek/${proyek.id}/galeri`} className="btn btn-sm">Galeri foto</Link>
        <Link to={`/proyek/${proyek.id}/laporan`} className="btn btn-sm">Cetak laporan</Link>
      </nav>
      <RingkasanRab proyekId={proyek.id} />
      <PanelPenugasan proyekId={proyek.id} bisaUbah={bisa(hak, 'atur_penugasan')} />
      <FormProyek key={proyek.diubah_pada} awal={keProyekInput(proyek, pejabat)} bisaUbah={bisa(hak, 'ubah_proyek')} onSimpan={simpan} />
    </section>
  )
}
