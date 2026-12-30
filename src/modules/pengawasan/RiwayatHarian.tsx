// Panel riwayat laporan: per tanggal (dengan kelengkapan), per minggu, dan per bulan.
import { lengkapDulu } from '../../layout/arahkan'
import { KartuLipat } from '../../layout/KartuLipat'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { aksiAda } from '../../layout/MenuAksi'
import { PilihBaris } from '../../layout/PilihBaris'
import { formatTanggal } from '../../lib/format'
import { LABEL_CUACA, type LaporanHarian } from './api-pengawasan'
import { DaftarMinggu } from './DaftarMinggu'
import { kelengkapanHarian, rekapBulan } from './harian-core'
import { mingguKe } from './progres-core'

const LABEL_BAGIAN = { tenaga: 'tenaga', kegiatan: 'kegiatan', cuaca: 'cuaca', foto: 'foto' } as const
const namaBulan = (b: string) => new Date(`${b}-01T00:00:00Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export interface RekapHari { orang: number; keg: number; foto: number }
export const lengkapHari = (h: LaporanHarian, r: RekapHari) => kelengkapanHarian({ tenaga: r.orang, kegiatan: r.keg, cuaca: !!(h.cuaca_pagi || h.cuaca_siang || h.cuaca_sore), foto: r.foto })

export function RiwayatHarian({ proyekId, mulai, urut, rekap, aktif, hariIni, boleh, onBuka }: {
  proyekId: string
  mulai: string | null
  /** Laporan terbaru dulu. */
  urut: LaporanHarian[]
  rekap: (h: LaporanHarian) => RekapHari
  aktif: string
  hariIni: string
  boleh: boolean
  onBuka: (tanggal: string, salinDari?: string) => void
}) {
  const navigate = useNavigate()
  const [lihat, setLihat] = useState<'tanggal' | 'minggu' | 'bulan'>('tanggal')
  const [salinPilih, setSalinPilih] = useState('')
  const adaHariIni = urut.some((h) => h.tanggal === hariIni)
  const hariPer = new Map(urut.map((h) => [h.id, h]))
  return (
    <KartuLipat kunci="riwayat-harian" elemen="aside" judul="Riwayat" sebut="Riwayat" className="panel-riwayat" kanan={<span className="badge num ml-auto">{urut.length} laporan</span>}>
        <div className="flex gap-1" role="group" aria-label="Tampilan riwayat">
          {([['tanggal', 'Tanggal'], ['minggu', 'Mingguan'], ['bulan', 'Bulanan']] as const).map(([k, t]) => (
            <button key={k} type="button" aria-pressed={lihat === k} className={`seg-btn${lihat === k ? ' is-active' : ''}`} onClick={() => setLihat(k)}>{t}</button>
          ))}
        </div>
      {lihat === 'minggu' && <DaftarMinggu proyekId={proyekId} boleh={boleh} sempit />}
      {lihat === 'bulan' && (
        <ul className="space-y-2" aria-label="Riwayat per bulan">
          {rekapBulan(urut.map((h) => ({ tanggal: h.tanggal, ...rekap(h) }))).map((b) => (
            <li key={b.bulan} className="list-row">
              <p className="font-semibold">{namaBulan(b.bulan)}</p>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}><span className="num">{b.laporan}</span> laporan · <span className="num">{b.orang}</span> orang-hari · <span className="num">{b.foto}</span> foto</p>
            </li>
          ))}
          {!urut.length && <li className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada laporan harian.</li>}
        </ul>
      )}
      {lihat === 'tanggal' && <>
        {boleh && (
          <div className="flex flex-wrap items-end gap-2">
            <button type="button" className="btn btn-sm" onClick={() => onBuka(hariIni)}>Laporan hari ini</button>
            {urut.length > 0 && (
              <details className="w-full">
                <summary className="text-sm cursor-pointer" style={{ color: 'var(--text-secondary)' }}>Salin dari hari lain ke tanggal ini</summary>
                <div className="flex flex-wrap items-end gap-2 pt-2">
                  <div className="grow"><label className="label" htmlFor="hr-salin">Salin dari hari lain</label>
                    <select id="hr-salin" className="input" value={salinPilih} onChange={(e) => setSalinPilih(e.target.value)}>
                      <option value="">Pilih tanggal</option>
                      {urut.map((h) => <option key={h.id} value={h.tanggal}>{formatTanggal(h.tanggal)}</option>)}
                    </select></div>
                  <button type="button" className="btn btn-sm" onClick={() => { if (!lengkapDulu([!salinPilih, 'Pilih dulu tanggal yang mau disalin', '#hr-salin'])) return; onBuka(aktif, salinPilih); setSalinPilih('') }}>Salin</button>
                </div>
                <p className="form-ket pt-1">Mengisi tenaga, cuaca, jam kerja, dan alat ke tanggal yang sedang dibuka (bila belum ada laporannya).</p>
              </details>
            )}
          </div>
        )}
        {urut.length === 0 ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada laporan harian.</p> : (
          <PilihBaris urut={urut.map((h) => h.id)} sebutan="laporan" label={(id) => `laporan ${formatTanggal(hariPer.get(id)!.tanggal)}`}
            aksi={(id) => {
              const h = hariPer.get(id)!
              return aksiAda(boleh && { label: 'Ubah', jalankan: () => onBuka(h.tanggal) }, { label: 'Cetak', jalankan: () => navigate(`/proyek/${proyekId}/cetak/harian/${h.tanggal}`) },
                boleh && !adaHariIni && h.tanggal !== hariIni && { label: 'Salin ke hari ini', jalankan: () => onBuka(hariIni, h.tanggal) })
            }}
            salin={{ kepala: ['Tanggal', 'Tenaga', 'Kegiatan', 'Foto', 'Cuaca siang'], baris: (id) => { const h = hariPer.get(id)!; const r = rekap(h); return [formatTanggal(h.tanggal), r.orang, r.keg, r.foto, h.cuaca_siang && LABEL_CUACA[h.cuaca_siang]] } }}>
          {(t) => (<>
          <div className="flex justify-end">{t.tombol(true)}</div>
          <ul className="space-y-2" aria-label="Riwayat laporan harian">
            {urut.map((h) => {
              const r = rekap(h)
              const kl = lengkapHari(h, r)
              return (
                <li key={h.id} {...t.baris(h.id, 'list-row space-y-1')} aria-current={h.tanggal === aktif ? 'date' : undefined}
                  style={h.tanggal === aktif ? { outline: '2px solid var(--accent-primary)' } : undefined}>
                  <div className="flex flex-wrap items-center gap-2">
                    {t.centangan(h.id)}<p className="font-semibold mr-auto">{formatTanggal(h.tanggal)}</p>
                    {kl.lengkap ? <span className="badge ok">Lengkap</span> : <span className="badge warn">Belum: {kl.kurang.map((k) => LABEL_BAGIAN[k]).join(', ')}</span>}
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {mulai && <>Minggu ke-{mingguKe(mulai, h.tanggal)} · </>}
                    <span className="num">{r.orang}</span> tenaga · <span className="num">{r.keg}</span> kegiatan · <span className="num">{r.foto}</span> foto
                    {h.cuaca_siang && <> · {LABEL_CUACA[h.cuaca_siang]}</>}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {boleh && <button type="button" className="btn btn-sm" onClick={() => onBuka(h.tanggal)}>Ubah</button>}
                    <Link to={`/proyek/${proyekId}/cetak/harian/${h.tanggal}`} className="btn btn-sm btn-ghost">Cetak</Link>
                    {boleh && !adaHariIni && h.tanggal !== hariIni && <button type="button" className="btn btn-sm btn-ghost" onClick={() => onBuka(hariIni, h.tanggal)}>Salin ke hari ini</button>}
                  </div>
                </li>
              )
            })}
          </ul>
          </>)}
          </PilihBaris>
        )}
      </>}
    </KartuLipat>
  )
}
