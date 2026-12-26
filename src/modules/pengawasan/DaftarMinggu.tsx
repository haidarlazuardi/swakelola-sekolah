// Daftar minggu kontrak sebagai kartu: minggu berjalan paling atas, lalu yang sudah lewat; yang belum tiba dilipat.
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { aksiAda } from '../../layout/MenuAksi'
import { PilihBaris } from '../../layout/PilihBaris'
import { formatTanggal } from '../../lib/format'
import { useRab } from '../ahsp-rab/api-rab'
import { useCco } from '../cco/api-cco'
import { useProyek } from '../proyek/api'
import { usePengawasan } from './api-pengawasan'
import { daftarMingguHarian, statusIsiMinggu, urutMinggu, type MingguHarian } from './harian-core'
import { jumlahMinggu } from './progres-core'
import { formatPersen, hariIniIso, ringkasProgres, volumeKontrak } from './ringkas'
import { MintaTanggalMulai } from '../proyek/MintaTanggalMulai'

const LABEL = { berjalan: 'Berjalan', terisi: 'Terisi', kosong: 'Kosong', akan: 'Akan datang' } as const
const KELAS = { berjalan: 'info', terisi: 'ok', kosong: 'warn', akan: '' } as const

export function DaftarMinggu({ proyekId, boleh, aktif, sempit = false }: {
  proyekId: string
  boleh: boolean
  /** Minggu yang sedang dibuka (panel samping halaman isi mingguan). */
  aktif?: number
  /** Satu kolom, untuk panel samping. */
  sempit?: boolean
}) {
  const navigate = useNavigate()
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qG = usePengawasan(proyekId)
  const qC = useCco(proyekId)
  const [akanBuka, setAkanBuka] = useState(false)
  const p = qP.data?.proyek
  if (!p || !qG.data) return null
  if (!p.tanggal_mulai) return <MintaTanggalMulai proyekId={proyekId} supaya="daftar minggu bisa dibuat" />
  const ring = qR.data?.komponen ? ringkasProgres(qR.data, qG.data, p, hariIniIso(), qC.data ? volumeKontrak(qC.data.cco, qC.data.item) : undefined) : null
  const minggu = daftarMingguHarian({
    mulai: p.tanggal_mulai, nMinggu: jumlahMinggu(p.durasi_hari ?? 120), hariIni: hariIniIso(),
    tanggalLaporan: qG.data.harian.map((h) => h.tanggal), rencana: ring?.rencana ?? [], realisasi: ring?.realisasi ?? [],
  })
  const { sekarang, akan } = urutMinggu(minggu)
  const bukaAkan = akanBuka || !sekarang.length || akan.some((m) => m.minggu === aktif)
  const tampil = bukaAkan ? [...sekarang, ...akan] : sekarang
  const per = new Map(minggu.map((m) => [String(m.minggu), m]))
  const isi = boleh ? 'Isi' : 'Lihat'
  const kartu = (m: MingguHarian, sifat: { className: string }, centang: ReactNode) => {
    const st = statusIsiMinggu(m)
    return (
      <li key={m.minggu} {...sifat} aria-current={m.minggu === aktif ? 'true' : undefined} style={m.minggu === aktif ? { outline: '2px solid var(--accent-line)' } : undefined}>
        <div className="flex flex-wrap items-center gap-2">
          {centang}
          <span className="font-semibold mr-auto">Minggu ke-{m.minggu}</span>
          <span className={`badge ${KELAS[st]}`}>{LABEL[st]}</span>
        </div>
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{formatTanggal(m.mulai)} – {formatTanggal(m.selesai)} · <span className="num">{m.hari}</span> laporan</p>
        <p className="text-sm num text-left">
          Rencana <strong>{formatPersen(m.rencana)}</strong>{m.realisasi !== null && <> · Realisasi <strong>{formatPersen(m.realisasi)}</strong></>}
          {boleh && m.deviasi !== null && <> · <span className="whitespace-nowrap" style={{ color: m.deviasi < 0 ? 'var(--warning)' : 'var(--success)' }}>Deviasi <strong>{m.deviasi > 0 ? '+' : ''}{formatPersen(m.deviasi)}</strong></span></>}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {(boleh || m.status !== 'akan') && m.minggu !== aktif && <Link to={`/proyek/${proyekId}/harian/minggu/${m.minggu}`} className="btn btn-sm" aria-label={`${isi} minggu ke-${m.minggu}`}>{isi}</Link>}
          {m.status !== 'akan' && <Link to={`/proyek/${proyekId}/cetak/mingguan/${m.minggu}`} className="btn btn-sm btn-ghost" aria-label={`Cetak minggu ke-${m.minggu}`}>Cetak</Link>}
        </div>
      </li>
    )
  }
  return (
    <PilihBaris urut={tampil.map((m) => String(m.minggu))} sebutan="minggu" label={(id) => `minggu ke-${id}`}
      aksi={(id) => {
        const belum = per.get(id)!.status === 'akan'
        return aksiAda((boleh || !belum) && { label: isi, jalankan: () => navigate(`/proyek/${proyekId}/harian/minggu/${id}`) }, !belum && { label: 'Cetak', jalankan: () => navigate(`/proyek/${proyekId}/cetak/mingguan/${id}`) })
      }}
      salin={{
        kepala: ['Minggu', 'Mulai', 'Selesai', 'Laporan', 'Rencana (%)', 'Realisasi (%)', ...(boleh ? ['Deviasi (%)'] : []), 'Status'],
        baris: (id) => { const m = per.get(id)!; return [m.minggu, formatTanggal(m.mulai), formatTanggal(m.selesai), m.hari, m.rencana, m.realisasi, ...(boleh ? [m.deviasi] : []), LABEL[statusIsiMinggu(m)]] },
      }}>
      {(t) => (
        <div className="space-y-2">
          <div className="flex justify-end">{t.tombol(true)}</div>
          <ul className={`grid gap-2 ${sempit ? '' : 'md:grid-cols-2 xl:grid-cols-3'}`} aria-label="Daftar minggu">
            {tampil.map((m) => kartu(m, t.baris(String(m.minggu), 'list-row space-y-1'), t.centangan(String(m.minggu))))}
          </ul>
          {akan.length > 0 && sekarang.length > 0 && !akan.some((m) => m.minggu === aktif) && (
            <button type="button" className="btn btn-sm" aria-expanded={bukaAkan} onClick={() => setAkanBuka(!akanBuka)}>Minggu yang akan datang ({akan.length})</button>
          )}
        </div>
      )}
    </PilihBaris>
  )
}
