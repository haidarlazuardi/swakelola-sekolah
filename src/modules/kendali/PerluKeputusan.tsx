// Daftar yang menunggu keputusan Team Leader: RAB, CCO, dan revisi jadwal; di beranda (semua proyek) dan di dashboard satu proyek.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { GalatMuat } from '../../layout/GalatMuat'
import { JudulLipat, type Lipat } from '../../layout/KartuLipat'
import type { Proyek } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'
import { DialogPeriksaCco } from '../cco/DialogPeriksaCco'
import { useAnggotaKantor } from '../tim/api'
import { useKeputusan } from './api-kendali'

export function PerluKeputusan({ proyek, satu = false, l }: { proyek: Proyek[]; /** Di dalam satu proyek: nama sekolah tidak diulang, dan panel hilang bila kosong. */ satu?: boolean; /** Diisi bila panelnya bisa dibuka-tutup. */ l?: Lipat }) {
  const { daftar, gagal } = useKeputusan(proyek, true)
  const nama = new Map((useAnggotaKantor().data ?? []).map((a) => [a.id, a.nama]))
  const [cco, setCco] = useState<{ id: string; proyekId: string } | null>(null)
  const dialog = cco && <DialogPeriksaCco proyekId={cco.proyekId} ccoId={cco.id} onTutup={() => setCco(null)} />
  if (satu && !daftar?.length && !gagal) return dialog
  return (
    <section className={l?.kelas ?? 'card panel'} aria-label="Perlu keputusan">
      <div className="panel-kepala">
        <div className="mr-auto min-w-0">{l ? <JudulLipat judul="Perlu keputusan" l={l} /> : <h2 className="font-semibold">Perlu keputusan</h2>}</div>
        {gagal && l?.lipat ? <span className="badge bad">Tidak bisa dimuat</span> : !!daftar?.length && <span className="badge warn">{daftar.length} menunggu</span>}
      </div>
      <div id={l?.idIsi} hidden={l?.lipat}>
      {gagal ? <div className="panel-isi"><GalatMuat teks="Daftar keputusan tidak bisa dimuat." /></div>
        : !daftar ? <div className="panel-isi animate-pulse h-16" aria-label="Memuat daftar keputusan" />
        : !daftar.length ? <p className="panel-isi text-sm" style={{ color: 'var(--text-secondary)' }}>Tidak ada yang menunggu keputusan.</p> : (
        <ul className="space-y-2 p-3">
          {daftar.map((k) => {
            const label = `Periksa ${k.judul}${satu ? '' : ` ${k.sekolah}`}`
            return (
              <li key={k.kunci} className="list-row flex flex-wrap items-center gap-2">
                <div className="grow min-w-0" style={{ flexBasis: 220 }}>
                  <p className="font-semibold text-sm">{satu ? k.judul : `${k.sekolah}: ${k.judul}`}</p>
                  {k.ket && <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>{k.ket}</p>}
                  <p className="form-ket">{k.oleh && nama.get(k.oleh) ? `${nama.get(k.oleh)} · ` : ''}{formatTanggal(k.sejak)}</p>
                </div>
                {k.ccoId ? <button type="button" className="btn btn-sm" aria-label={label} onClick={() => setCco({ id: k.ccoId!, proyekId: k.proyekId })}>Periksa</button>
                  : <Link to={`/proyek/${k.proyekId}/${k.jenis === 'rab' ? 'rab' : 'jadwal'}`} className="btn btn-sm" aria-label={label}>Periksa</Link>}
              </li>
            )
          })}
        </ul>
      )}
      </div>
      {dialog}
    </section>
  )
}
