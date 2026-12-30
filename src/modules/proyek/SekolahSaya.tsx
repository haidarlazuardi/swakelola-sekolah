// "Belum dilaporkan minggu ini": hari kerja yang masih kosong di sekolah yang diawasi, dengan tombol langsung ke isiannya.
import { Link } from 'react-router-dom'
import { formatTanggal } from '../../lib/format'
import type { Proyek } from '../../lib/db-types'
import { hariKe, statusMingguIni } from '../pengawasan/harian-core'

export interface RingkasSekolah { tanggalHarian?: string[]; ring?: { progresFisik: number }; belumDikunci?: boolean }

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const sebutHari = (t: string, hariIni: string) => (t === hariIni ? 'hari ini' : `${HARI[hariKe(t)]} ${Number(t.slice(8))}`)

export function SekolahSaya({ proyek, ringkas, hariIni, memuat = false }: { proyek: Proyek[]; ringkas: Map<string, RingkasSekolah>; hariIni: string; memuat?: boolean }) {
  // Yang ringkasannya belum termuat dilewati (supaya tidak ditebak belum diisi), begitu juga yang pekerjaannya sudah selesai
  const berjalan = proyek.flatMap((p) => {
    const r = ringkas.get(p.id)
    const s = r && (r.ring?.progresFisik ?? 0) < 100 && statusMingguIni({ tanggalMulai: p.tanggal_mulai, durasiHari: p.durasi_hari, hariIni, tanggalLaporan: r.tanggalHarian ?? [] })
    return s ? [{ p, s, kunci: !!r?.belumDikunci }] : []
  })
  if (memuat) return <div className="animate-pulse h-14 rounded-lg" style={{ background: 'var(--bg-hover)' }} role="status" aria-label="Memuat yang belum dilaporkan minggu ini" />
  if (!berjalan.length) return null
  const belum = berjalan.filter((b) => b.s.belum.length > 0).sort((a, b) => Number(a.kunci) - Number(b.kunci) || a.p.nama_sekolah.localeCompare(b.p.nama_sekolah))
  return (
    <section className="space-y-2" aria-label="Belum dilaporkan minggu ini">
      <h2 className="font-semibold">Belum dilaporkan minggu ini</h2>
      {belum.length === 0 ? <p className="text-sm" role="status"><span className="badge ok">Semua hari kerja minggu ini sudah dilaporkan</span></p> : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {belum.map(({ p, s, kunci }, i) => (
            <li key={p.id} className="list-row flex items-center gap-2">
              <div className="mr-auto min-w-0">
                <p className="text-sm font-semibold" style={{ overflowWrap: 'anywhere' }}>{p.nama_sekolah}</p>
                <p className="form-ket">Minggu ke-{s.minggu} dari {s.nMinggu}. {kunci ? 'RAB belum dikunci, jadi laporannya belum bisa diisi' : `Belum: ${s.belum.map((t) => sebutHari(t, hariIni)).join(', ')}`}</p>
              </div>
              {kunci ? <Link to={`/proyek/${p.id}/rab`} aria-label={`Buka RAB ${p.nama_sekolah}`} className="btn btn-sm shrink-0">Buka RAB</Link> : s.belum.length === 1
                ? <Link to={`/proyek/${p.id}/harian?tanggal=${s.belum[0]}`} aria-label={`Isi laporan ${s.belum[0] === hariIni ? 'hari ini' : formatTanggal(s.belum[0])} ${p.nama_sekolah}`} className={`btn btn-sm shrink-0${i === 0 ? ' btn-primary' : ''}`}>{s.belum[0] === hariIni ? 'Isi hari ini' : `Isi ${sebutHari(s.belum[0], hariIni)}`}</Link>
                : <Link to={`/proyek/${p.id}/harian/minggu/${s.minggu}`} aria-label={`Isi minggu ke-${s.minggu} ${p.nama_sekolah}`} className={`btn btn-sm shrink-0${i === 0 ? ' btn-primary' : ''}`}>Isi minggu ini</Link>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
