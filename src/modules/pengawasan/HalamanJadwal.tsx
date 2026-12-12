import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { useRab } from '../ahsp-rab/api-rab'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { hapusJadwal, simpanJadwal, usePengawasan } from './api-pengawasan'
import { KurvaS } from './KurvaS'
import { formatPersen, hariIniIso, ringkasProgres } from './ringkas'

export function HalamanJadwal() {
  const { id } = useParams()
  const proyekId = id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qG = usePengawasan(proyekId)
  const [galat, setGalat] = useState<string | null>(null)
  const boleh = bisa({ teamLeader: !!pengguna?.team_leader, jabatan }, 'kelola_rab') || !!pengguna?.team_leader

  if (qP.isLoading || qR.isLoading || qG.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat jadwal" />
  if (!qP.data || !qR.data || !qG.data) return <p className="list-row text-sm" role="alert">Jadwal tidak bisa dimuat.</p>
  const proyek = qP.data.proyek
  const r = ringkasProgres(qR.data, qG.data, proyek, hariIniIso())
  const menu = [...qR.data.menu].sort((a, b) => a.urutan - b.urutan)

  async function ubah(itemId: string, mulai: string, selesai: string) {
    setGalat(null)
    const a = Number(mulai)
    const b = Number(selesai)
    try {
      if (!mulai && !selesai) await hapusJadwal(itemId)
      else if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < a || b > r.nMinggu) {
        return setGalat(`Minggu harus 1–${r.nMinggu}, dan minggu selesai tidak sebelum minggu mulai`)
      } else await simpanJadwal(proyekId, itemId, a, b)
      await qc.invalidateQueries({ queryKey: ['pengawasan', proyekId] })
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan jadwal')
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Jadwal &amp; kurva S · {proyek.nama_sekolah}</h1>
        <Link to={`/proyek/${proyekId}/cetak/kurva-s`} className="btn btn-sm btn-ghost">Cetak kurva S</Link>
        <Link to={`/proyek/${proyekId}`} className="btn btn-sm">Kembali ke proyek</Link>
      </div>
      {!proyek.tanggal_mulai && <p className="list-row text-sm" role="status">Isi tanggal mulai dan selesai proyek dulu supaya minggu bisa dihitung.</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Angka label="Progres fisik" nilai={formatPersen(r.progresFisik)} />
        <Angka label={`Rencana minggu ke-${r.mingguSekarang}`} nilai={formatPersen(r.rencanaSekarang)} />
        <Angka label="Deviasi" nilai={`${r.deviasi > 0 ? '+' : ''}${formatPersen(r.deviasi)}`} status={r.deviasi < -5 ? 'bad' : r.deviasi < 0 ? 'warn' : 'ok'} />
      </div>
      <div className="card"><KurvaS rencana={r.rencana} realisasi={r.realisasi} mingguSekarang={r.mingguSekarang} /></div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: 'var(--bg-table-head)' }}>
              <th className="p-2 text-left">Item pekerjaan</th><th className="p-2 text-right">Bobot</th><th className="p-2 text-right">Progres</th>
              <th className="p-2">Minggu mulai</th><th className="p-2">Minggu selesai</th>
            </tr>
          </thead>
          <tbody>
            {menu.map((m) => [
              <tr key={m.id} style={{ background: 'var(--bg-table-group)' }}><td colSpan={5} className="p-2 font-semibold">{m.nama}</td></tr>,
              ...r.item.filter((i) => i.menu_id === m.id).map((i) => (
                <tr key={i.id} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                  <td className="p-2">{i.uraian}</td>
                  <td className="p-2 num">{formatPersen(Math.round(i.bobot * 100) / 100)}</td>
                  <td className="p-2 num">{formatPersen(Math.round(i.progres * 100) / 100)}</td>
                  {boleh ? (
                    <>
                      <td className="p-2"><input aria-label={`Minggu mulai ${i.uraian}`} className="input num w-20" inputMode="numeric" defaultValue={i.mulai ?? ''}
                        key={`m${i.id}${i.mulai}`} onBlur={(e) => { if (e.target.value !== String(i.mulai ?? '')) void ubah(i.id, e.target.value, String(i.selesai ?? e.target.value)) }} /></td>
                      <td className="p-2"><input aria-label={`Minggu selesai ${i.uraian}`} className="input num w-20" inputMode="numeric" defaultValue={i.selesai ?? ''}
                        key={`s${i.id}${i.selesai}`} onBlur={(e) => { if (e.target.value !== String(i.selesai ?? '')) void ubah(i.id, String(i.mulai ?? e.target.value), e.target.value) }} /></td>
                    </>
                  ) : (
                    <><td className="p-2 text-center num">{i.mulai ?? '—'}</td><td className="p-2 text-center num">{i.selesai ?? '—'}</td></>
                  )}
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function Angka({ label, nilai, status }: { label: string; nilai: string; status?: 'ok' | 'warn' | 'bad' }) {
  return (
    <div className="card space-y-1">
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{label}</p>
      <p className="text-xl font-semibold num">{status ? <span className={`badge ${status}`}>{nilai}</span> : nilai}</p>
    </div>
  )
}
