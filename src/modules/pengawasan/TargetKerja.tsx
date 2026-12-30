// Target pekerjaan ala Rumpaka di laporan harian: yang harus dikejar minggu ini dan yang dikerjakan hari ini.
import { useState } from 'react'
import { ChevronDown, ChevronRight, Target as IkonTarget } from 'lucide-react'
import { formatTanggal, satuanTampil } from '../../lib/format'
import { formatPersen } from './ringkas'
import { isiTarget, type BarisTarget, type Target } from './target-core'

export const angkaTarget = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })
const tandaMinus = (n: number) => `${n < 0 ? '−' : n > 0 ? '+' : ''}${formatPersen(Math.abs(n))}`

function Kelompok({ judul, isi, warna, teks, kosong }: { judul: string; isi: BarisTarget[]; warna: string; teks: (b: BarisTarget) => string; kosong: string }) {
  const [semua, setSemua] = useState(false)
  return (
    <div className="target-kelompok">
      <p className="target-judul"><span aria-hidden="true" style={{ background: warna }} /><strong>{judul}</strong><span className="num">{isi.length}</span></p>
      {isi.length ? (
        <ul className="daftar-tipis" aria-label={judul}>
          {(semua ? isi : isi.slice(0, 5)).map((b) => <li key={b.id}><span style={{ overflowWrap: 'anywhere' }}>{b.uraian}</span><span className="num sel-ket">{teks(b)}</span></li>)}
        </ul>
      ) : <p className="form-ket">{kosong}</p>}
      {isi.length > 5 && <button type="button" className="btn btn-ghost btn-sm" aria-expanded={semua} onClick={() => setSemua(!semua)}>{semua ? 'Ringkas' : `Lihat semua (${isi.length})`}</button>}
    </div>
  )
}

export function TargetMinggu({ target: t, hp }: { target: Target; hp: boolean }) {
  const [buka, setBuka] = useState(!hp)
  const selisih = Math.round((t.realisasi - t.rencana) * 100) / 100
  const Panah = buka ? ChevronDown : ChevronRight
  return (
    <section className="card space-y-2" aria-label="Target minggu ini">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="tombol-lipat" aria-expanded={buka} onClick={() => setBuka(!buka)}>
          <Panah aria-hidden="true" size={16} strokeWidth={1.75} /><span className="font-semibold">Target minggu ini</span>
        </button>
        {!hp && <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>{formatTanggal(t.dari)} – {formatTanggal(t.sampai)}</span>}
        <span className={`badge ml-auto ${t.kejar.length ? 'bad' : 'ok'}`}>{t.kejar.length ? `${t.kejar.length} item tertinggal` : 'Sesuai rencana'}</span>
      </div>
      <p className="text-sm num text-left" style={{ color: 'var(--text-secondary)' }}>
        {hp && !buka ? <>{selisih < 0 ? <>Sampai tanggal ini kurang <strong style={{ color: 'var(--danger)' }}>{formatPersen(-selisih)}</strong> dari rencana.</> : 'Realisasi tidak tertinggal dari rencana.'} Sisa {t.sisaHari} hari kerja.</>
          : <>Rencana s.d. tanggal ini <strong>{formatPersen(t.rencana)}</strong> · Realisasi <strong>{formatPersen(t.realisasi)}</strong> · Selisih <strong style={{ color: selisih < 0 ? 'var(--danger)' : 'var(--success)' }}>{tandaMinus(selisih)}</strong> · Sisa <strong>{t.sisaHari} dari {t.nHari}</strong> hari kerja</>}
      </p>
      {buka && (
        <div className="target-kisi">
          <Kelompok judul="Harus dikejar" isi={t.kejar} warna="var(--danger)" teks={(b) => `kurang ${angkaTarget(b.kurang)} ${satuanTampil(b.satuan)}`} kosong="Tidak ada item yang tertinggal." />
          <Kelompok judul="Jadwal minggu ini" isi={t.mingguIni} warna="var(--accent-primary)" teks={(b) => `${angkaTarget(b.realisasiMinggu)} / ${angkaTarget(b.rencanaMinggu)} ${satuanTampil(b.satuan)}`} kosong="Tidak ada item yang dijadwalkan." />
          <Kelompok judul="Mulai minggu depan" isi={t.mingguDepan} warna="var(--text-muted)" teks={(b) => `M${b.mulai}${b.selesai > b.mulai ? `–M${b.selesai}` : ''} · ${angkaTarget(b.volume)} ${satuanTampil(b.satuan)}`} kosong="Tidak ada item baru minggu depan." />
        </div>
      )}
    </section>
  )
}

/** Item yang sebaiknya dikerjakan hari ini; tombol Isi memasukkan angka target ke kolom volume. */
export function TargetHari({ target: t, tanggal, nomor, terisi, hp, onIsi }: {
  target: Target; tanggal: string; nomor: (id: string) => string | undefined
  /** Volume yang sudah diketik untuk item itu. */
  terisi: (id: string) => number
  hp: boolean
  onIsi: (id: string, volume: number) => void
}) {
  const [semua, setSemua] = useState(false)
  const awal = hp ? 3 : 5
  if (!t.hariIni.length) return null
  return (
    <section className="card" aria-label="Target hari ini">
      <div className="flex flex-wrap items-center gap-2 pb-2">
        <IkonTarget aria-hidden="true" size={16} strokeWidth={1.75} style={{ color: 'var(--accent-primary)' }} />
        <h2 className="font-semibold">Target hari ini</h2>
        <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>{formatTanggal(tanggal)}</span>
      </div>
      <ul className="target-hari">
        {(semua ? t.hariIni : t.hariIni.slice(0, awal)).map((b) => {
          const isi = isiTarget(b), sudah = terisi(b.id)
          return (
            <li key={b.id}>
              <div className="min-w-0 mr-auto">
                <p className="text-sm font-semibold"><span className="num" style={{ color: 'var(--text-secondary)' }}>{nomor(b.id)}</span> {b.uraian}</p>
                <p className="form-ket">{b.targetHari > 0 && <>Target <strong>{angkaTarget(b.targetHari)} {satuanTampil(b.satuan)}</strong></>}{b.targetHari > 0 && b.tunggakan > 0 && ' · '}
                  {b.tunggakan > 0 && <span style={{ color: 'var(--danger)' }}>tunggakan {angkaTarget(b.tunggakan)} {satuanTampil(b.satuan)}</span>}</p>
              </div>
              {sudah > 0 ? <span className="badge ok num">Terisi {angkaTarget(sudah)}</span>
                : <button type="button" className="btn btn-sm" aria-label={`Isi target ${b.uraian}`} onClick={() => onIsi(b.id, isi)}>Isi {angkaTarget(isi)}</button>}
            </li>
          )
        })}
      </ul>
      <p className="form-ket pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
        {t.hariIni.length > awal && <button type="button" className="btn btn-ghost btn-sm" aria-expanded={semua} onClick={() => setSemua(!semua)}>{semua ? 'Ringkas' : `${t.hariIni.length - awal} item lain`}</button>}
        {' '}Tombol Isi memasukkan angka target ke kolom volume. Angkanya masih bisa diubah sebelum disimpan.
      </p>
    </section>
  )
}
