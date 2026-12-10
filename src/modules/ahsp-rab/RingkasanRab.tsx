import { Link } from 'react-router-dom'
import { formatRupiah } from '../../lib/format'
import { hitungRab } from './ahsp-core'
import { useRab } from './api-rab'
import { keBarisRab } from './rab-data'

export function RingkasanRab({ proyekId }: { proyekId: string }) {
  const q = useRab(proyekId)
  const d = q.data
  const hasil = d ? hitungRab(keBarisRab(d.item, d.komponen)) : null
  const draf = d?.proyek.status_rab !== 'disahkan'
  return (
    <section className="card flex flex-wrap items-center gap-3">
      <h2 className="font-semibold">RAB</h2>
      {d && <span className={`badge ${draf ? 'warn' : 'ok'}`}>{draf ? 'Draf' : 'Disahkan'}</span>}
      {hasil && <span className="num">{formatRupiah(Number(hasil.total))}</span>}
      {hasil && !hasil.lengkap && <span className="badge warn">Belum lengkap</span>}
      <div className="ml-auto flex gap-2">
        <Link to={`/proyek/${proyekId}/kebutuhan`} className="btn btn-sm btn-ghost">Kebutuhan material</Link>
        <Link to={`/proyek/${proyekId}/rab`} className="btn btn-sm">Buka RAB</Link>
      </div>
    </section>
  )
}
