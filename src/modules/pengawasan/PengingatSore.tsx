// Kartu pengingat di dashboard sekolah: laporan hari ini belum diisi. "Nanti" menyembunyikannya sampai besok.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import type { Proyek } from '../../lib/db-types'
import { tanggalSelesai } from '../proyek/proyek-core'
import { bacaAntreanHarian } from './api-pengawasan'
import { waktuWib } from './cap-foto-core'
import { kunciNanti, perluIngat } from './pengingat-core'

export function PengingatSore({ proyek, tanggalLaporan, belumDikunci, progres }: { proyek: Proyek; tanggalLaporan: string[]; belumDikunci: boolean; progres: number }) {
  const [kini, setKini] = useState(() => Date.now())
  const [, segar] = useState(0)
  // Halaman yang dibiarkan terbuka tetap mengingatkan begitu lewat pukul 15.00
  useEffect(() => { const t = setInterval(() => setKini(Date.now()), 60_000); return () => clearInterval(t) }, [])
  const kunci = kunciNanti(proyek.id, kini)
  let ditunda = false
  try { ditunda = localStorage.getItem(kunci) === '1' } catch { /* abaikan */ }
  const antre = bacaAntreanHarian().filter((a) => a.proyek_id === proyek.id).map((a) => a.tanggal)
  if (!perluIngat({ kini, mulai: proyek.tanggal_mulai, selesai: proyek.tanggal_mulai && proyek.durasi_hari ? tanggalSelesai(proyek.tanggal_mulai, proyek.durasi_hari) : null,
    tanggalLaporan: [...tanggalLaporan, ...antre], belumDikunci, progres, ditunda })) return null
  return (
    <section className="pita-status is-perhatian items-center" role="status" aria-label="Pengingat laporan">
      <div className="flex grow min-w-0 gap-3">
        <Bell size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0 mt-1" style={{ color: 'var(--warning)' }} />
        <div className="min-w-0">
          <p className="font-semibold">Laporan hari ini belum diisi</p>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{proyek.nama_sekolah} · {waktuWib(kini)}</p>
        </div>
      </div>
      <Link to={`/proyek/${proyek.id}/harian?isi=hari-ini`} className="btn btn-primary">Isi sekarang</Link>
      <button type="button" className="btn" onClick={() => { try { localStorage.setItem(kunci, '1') } catch { /* abaikan */ } segar((n) => n + 1) }}>Nanti</button>
    </section>
  )
}
