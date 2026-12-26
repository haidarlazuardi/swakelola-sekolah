import { Link } from 'react-router-dom'
import { useAntreanFoto } from './useAntreanFoto'

/** Status antrean foto di header: tidak tampil bila antrean kosong. */
export function ChipAntrean() {
  const a = useAntreanFoto()
  if (a.menunggu === 0 && a.gagal === 0) return null
  return (
    <span className="flex items-center gap-2 text-sm" role="status">
      {a.menunggu > 0 && (
        <span className="badge info">{a.online ? `Mengirim ${a.menunggu} foto…` : `Offline · ${a.menunggu} foto menunggu`}</span>
      )}
      {a.gagal > 0 && (
        <Link to={a.proyekGagal ? `/proyek/${a.proyekGagal}/galeri` : '/proyek'} className="badge warn">
          {a.gagal} foto gagal dikirim
        </Link>
      )}
    </span>
  )
}
