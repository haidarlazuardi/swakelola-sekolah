// Pesan untuk halaman yang butuh tanggal mulai proyek, selalu dengan jalan keluarnya.
import { Link } from 'react-router-dom'
import { useSesi } from '../../auth/useSesi'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'

export function MintaTanggalMulai({ proyekId, supaya, denganDurasi = false }: { proyekId: string; supaya: string; denganDurasi?: boolean }) {
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const boleh = bisa({ teamLeader: !!pengguna?.team_leader, jabatan }, 'ubah_proyek')
  return (
    <div className="list-row flex flex-wrap items-center gap-2" role="status">
      <p className="text-sm mr-auto">Tanggal mulai{denganDurasi && ' dan selesai'} proyek belum diisi. {boleh ? 'Isi dulu' : 'Minta perencana mengisinya'} supaya {supaya}.</p>
      {boleh && <Link to={`/proyek/${proyekId}/info`} className="btn btn-sm">Isi di Data sekolah</Link>}
    </div>
  )
}
