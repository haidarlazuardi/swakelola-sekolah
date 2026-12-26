// "Belum diisi minggu ini": pintasan pengawas ke minggu berjalan di sekolah yang ia awasi. Sekolah lainnya ada di daftar proyek di bawahnya.
import { Link } from 'react-router-dom'
import type { Proyek } from '../../lib/db-types'
import { statusMingguIni } from '../pengawasan/harian-core'

export interface RingkasSekolah { tanggalHarian?: string[]; ring?: { progresFisik: number } }

export function SekolahSaya({ proyek, ringkas, hariIni, memuat = false }: { proyek: Proyek[]; ringkas: Map<string, RingkasSekolah>; hariIni: string; memuat?: boolean }) {
  // Yang ringkasannya belum termuat dilewati (supaya tidak ditebak belum diisi), begitu juga yang pekerjaannya sudah selesai
  const berjalan = proyek.flatMap((p) => {
    const r = ringkas.get(p.id)
    const s = r && (r.ring?.progresFisik ?? 0) < 100 && statusMingguIni({ tanggalMulai: p.tanggal_mulai, durasiHari: p.durasi_hari, hariIni, tanggalLaporan: r.tanggalHarian ?? [] })
    return s ? [{ p, s }] : []
  })
  if (memuat) return <div className="animate-pulse h-14 rounded-lg" style={{ background: 'var(--bg-hover)' }} aria-label="Memuat yang belum diisi minggu ini" />
  if (!berjalan.length) return null
  const belum = berjalan.filter((b) => !b.s.sudahDiisi).sort((a, b) => a.p.nama_sekolah.localeCompare(b.p.nama_sekolah))
  return (
    <section className="space-y-2" aria-label="Belum diisi minggu ini">
      <h2 className="font-semibold">Belum diisi minggu ini</h2>
      {belum.length === 0 ? <p className="text-sm" role="status"><span className="badge ok">Semua sekolah yang Anda awasi sudah diisi</span></p> : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {belum.map(({ p, s }, i) => (
            <li key={p.id} className="list-row flex items-center gap-2">
              <div className="mr-auto min-w-0">
                <p className="text-sm font-semibold" style={{ overflowWrap: 'anywhere' }}>{p.nama_sekolah}</p>
                <p className="form-ket">Minggu ke-{s.minggu} dari {s.nMinggu}</p>
              </div>
              <Link to={`/proyek/${p.id}/harian/minggu/${s.minggu}`} aria-label={`Isi minggu ke-${s.minggu} ${p.nama_sekolah}`} className={`btn btn-sm${i === 0 ? ' btn-primary' : ''}`}>Isi minggu ini</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
