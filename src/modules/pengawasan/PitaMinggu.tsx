// Pita tujuh hari di atas formulir harian: status tiap hari, dan langsung pindah tanggal saat ditekan.
import { useState } from 'react'
import { JudulLipat, useLipat } from '../../layout/KartuLipat'
import { formatTanggal } from '../../lib/format'
import { hariBelumLengkap, hariKe, type StatusHari } from './harian-core'
import { formatPersen } from './ringkas'

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const KELAS: Record<StatusHari['jenis'], string> = { lengkap: 'ok', kurang: 'warn', kosong: 'bad', 'hari-ini': 'info', akan: '', libur: '' }

export function PitaMinggu({ hari, aktif, hp, minggu, rencana, realisasi, deviasi, onPilih }: {
  hari: StatusHari[]
  aktif: string
  hp: boolean
  /** Nomor minggu proyek; null bila proyek belum mulai di tanggal itu. */
  minggu: number | null
  rencana: number | null
  realisasi: number | null
  /** null = tidak ditampilkan (bukan pengisi laporan). */
  deviasi: number | null
  onPilih: (tanggal: string) => void
}) {
  const [bukaHp, setBuka] = useState(false)
  const l = useLipat('pita-minggu')
  const buka = hp ? bukaHp : !l.lipat
  const belum = hariBelumLengkap(hari)
  const kosong = hari.find((h) => h.jenis === 'kosong' && h.tanggal !== aktif)
  const ringkas = belum ? `${belum} hari minggu ini belum lengkap` : 'Laporan minggu ini lengkap'
  return (
    <section className="card space-y-2" aria-label="Minggu ini" style={hp ? { padding: 'var(--space-2) var(--space-3)' } : undefined}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {hp ? (
          <button type="button" className="btn btn-ghost" style={{ minHeight: 40, padding: 0 }} aria-expanded={buka} onClick={() => setBuka(!buka)}>
            <span className={`badge ${belum ? 'warn' : 'ok'}`}>{ringkas}</span> {buka ? 'Tutup' : 'Lihat'}
          </button>
        ) : <><JudulLipat judul="Minggu ini" l={l} /><span className={`badge ${belum ? 'warn' : 'ok'}`}>{ringkas}</span></>}
        {hp && !buka && kosong && <button type="button" className="btn btn-sm ml-auto" onClick={() => onPilih(kosong.tanggal)}>Isi {HARI[hariKe(kosong.tanggal)]} {Number(kosong.tanggal.slice(8))}</button>}
        {(!hp || buka) && minggu !== null && rencana !== null && (
          <p className="num ml-auto text-left">
            Minggu ke-{minggu} · Rencana <strong>{formatPersen(rencana)}</strong>{realisasi !== null && <> · Realisasi <strong>{formatPersen(realisasi)}</strong></>}
            {deviasi !== null && <> · <span style={{ color: deviasi < 0 ? 'var(--warning)' : 'var(--success)' }}>Deviasi <strong>{deviasi > 0 ? '+' : ''}{formatPersen(deviasi)}</strong></span></>}
          </p>
        )}
      </div>
      {(!hp || buka) && (
        <ul className="pita-minggu" id={hp ? undefined : l.idIsi} hidden={!buka}>
          {hari.map((h) => (
            <li key={h.tanggal}>
              <button type="button" className={`pita-hari${h.tanggal === aktif ? ' is-active' : ''}`} aria-current={h.tanggal === aktif ? 'date' : undefined}
                aria-label={`${formatTanggal(h.tanggal)}: ${h.teks}`} disabled={h.jenis === 'akan' || h.teks === 'Belum mulai'} onClick={() => onPilih(h.tanggal)}>
                <span className="font-semibold num">{HARI[hariKe(h.tanggal)]} {Number(h.tanggal.slice(8))}</span>
                <span className={`badge ${KELAS[h.jenis]}`}>{h.teks}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
