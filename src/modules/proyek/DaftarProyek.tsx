import { Link } from 'react-router-dom'
import { useSesi } from '../../auth/useSesi'
import { useDaftarProyek } from './api'
import { KartuStorage } from '../pengawasan/KartuStorage'
import { KartuRingkasanProyek, TotalSemuaProyek } from '../dashboard/RingkasanProyek'

export function DaftarProyek() {
  const { pengguna } = useSesi()
  const q = useDaftarProyek()
  const tl = !!pengguna?.team_leader

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="text-lg font-semibold">Proyek</h1>
        {tl && <Link to="/proyek/baru" className="btn btn-primary ml-auto">Buat proyek</Link>}
      </div>
      {q.data && q.data.length > 0 && <TotalSemuaProyek proyek={q.data} />}
      <KartuStorage />
      {q.isLoading && <div className="card animate-pulse h-20" aria-label="Memuat daftar proyek" />}
      {q.isError && (
        <div className="list-row text-sm space-y-2" role="alert">
          <p>Gagal memuat proyek: {(q.error as Error).message}</p>
          <button type="button" className="btn btn-sm" onClick={() => void q.refetch()}>Coba lagi</button>
        </div>
      )}
      {q.data && q.data.length === 0 && (
        <div className="card text-sm" style={{ color: 'var(--text-secondary)' }}>
          {tl ? 'Belum ada proyek. Buat proyek pertama untuk mulai.' : 'Belum ada proyek yang ditugaskan kepada Anda.'}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {q.data?.map((p) => <KartuRingkasanProyek key={p.id} proyek={p} />)}
      </div>
    </section>
  )
}
