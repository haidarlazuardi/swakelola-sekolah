import { Link } from 'react-router-dom'

/** Sama dengan penjagaan di database: laporan pertama menunggu RAB dikunci. */
export const rabBelumDikunci = (o: { statusRab?: string | null; harian: number; mc0: boolean; cco: number }) =>
  o.statusRab === 'draf' && !o.harian && !o.mc0 && !o.cco

export function RabBelumDikunci({ proyekId }: { proyekId: string }) {
  return (
    <div className="card space-y-2" role="status">
      <p className="font-semibold">RAB belum dikunci</p>
      <p className="text-sm">Laporan harian dan mingguan bisa diisi setelah RAB dikunci, supaya volume dan bobot pekerjaannya sudah pasti.</p>
      <Link to={`/proyek/${proyekId}/rab`} className="btn btn-sm">Buka RAB</Link>
    </div>
  )
}
