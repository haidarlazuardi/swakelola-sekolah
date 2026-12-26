import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useSesi } from '../../auth/useSesi'
import { FormProyekBaru } from './FormProyekBaru'
import { bolehBuatProyek } from '../tim/akses-core'
import { useAnggotaKantor } from '../tim/api'
import { InfoTimBawaan } from '../tim/TimBawaan'
import { usePenugasanSaya } from '../tim/useJabatan'
import { izinkanPindah } from '../../lib/penjaga-keluar'
import { simpanProyek } from './api'
import type { ProyekInput } from './proyek-core'

export function HalamanProyekBaru() {
  const { pengguna } = useSesi()
  const nav = useNavigate()
  const qc = useQueryClient()
  const penugasan = usePenugasanSaya()
  const orang = useAnggotaKantor().data ?? []
  if (!bolehBuatProyek(!!pengguna?.team_leader, penugasan, pengguna?.jabatan_utama)) return <p className="text-sm">Hanya perencana atau Team Leader yang bisa membuat proyek.</p>
  const simpan = async (i: ProyekInput, tetap: boolean) => {
    const id = await simpanProyek(i)
    await Promise.all([qc.invalidateQueries({ queryKey: ['proyek'] }), qc.invalidateQueries({ queryKey: ['penugasan'] })])
    if (tetap) return
    izinkanPindah()
    nav(`/proyek/${id}`, { replace: true })
  }
  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">Proyek baru</h1>
      <InfoTimBawaan orang={orang} />
      <FormProyekBaru onSimpan={simpan} onBatal={() => nav('/proyek')} />
    </section>
  )
}
