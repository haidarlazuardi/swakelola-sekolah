import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { formatDes } from '../ahsp-rab/desimal'
import { useRab } from '../ahsp-rab/api-rab'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { simpanMc0, usePengawasan } from './api-pengawasan'
import { hariIniIso, num } from './ringkas'

const angka = (t: string) => {
  const s = t.trim().replace(/\s/g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(s) ? s : null
}

export function HalamanMc0() {
  const { id } = useParams()
  const proyekId = id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qG = usePengawasan(proyekId)
  const boleh = bisa({ teamLeader: !!pengguna?.team_leader, jabatan }, 'isi_harian') || !!pengguna?.team_leader

  if (qP.isLoading || qR.isLoading || qG.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat MC 0%" />
  if (!qP.data || !qR.data || !qG.data) return <p className="list-row text-sm" role="alert">MC 0% tidak bisa dimuat.</p>
  return <FormMc0 key={qG.dataUpdatedAt} proyekId={proyekId} nama={qP.data.proyek.nama_sekolah} boleh={boleh} rab={qR.data} pg={qG.data}
    segarkan={() => qc.invalidateQueries({ queryKey: ['pengawasan', proyekId] })} />
}

function FormMc0({ proyekId, nama, boleh, rab, pg, segarkan }: {
  proyekId: string
  nama: string
  boleh: boolean
  rab: NonNullable<ReturnType<typeof useRab>['data']>
  pg: NonNullable<ReturnType<typeof usePengawasan>['data']>
  segarkan: () => Promise<void>
}) {
  const ada = new Map(pg.mc0Item.map((i) => [i.rab_item_id, i]))
  const [tanggal, setTanggal] = useState(pg.mc0?.tanggal ?? hariIniIso())
  const [nomor, setNomor] = useState(pg.mc0?.nomor ?? '')
  const [notulen, setNotulen] = useState(pg.mc0?.notulen ?? '')
  const [vol, setVol] = useState<Record<string, string>>(() =>
    Object.fromEntries(rab.item.map((i) => [i.id, ada.has(i.id) ? String(num(ada.get(i.id)!.volume)) : String(num(i.volume))])))
  const [galat, setGalat] = useState<string | null>(null)
  const [pesan, setPesan] = useState<string | null>(null)
  const menu = [...rab.menu].sort((a, b) => a.urutan - b.urutan)

  async function simpan() {
    setGalat(null)
    setPesan(null)
    const salah = rab.item.find((i) => angka(vol[i.id] ?? '') === null)
    if (salah) return setGalat(`Volume MC "${salah.uraian}" tidak terbaca`)
    try {
      await simpanMc0({ proyek_id: proyekId, tanggal, nomor: nomor.trim(), notulen: notulen.trim() },
        rab.item.map((i) => ({ rab_item_id: i.id, volume: angka(vol[i.id])!, keterangan: '' })))
      await segarkan()
      setPesan('MC 0% tersimpan.')
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan MC 0%')
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">MC 0% · {nama}</h1>
        <Link to={`/proyek/${proyekId}/cetak/mc0`} className="btn btn-sm btn-ghost">Cetak BA MC 0%</Link>
        <Link to={`/proyek/${proyekId}`} className="btn btn-sm">Kembali ke proyek</Link>
      </div>
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
        Ukur ulang volume di lapangan sebelum pekerjaan dimulai. Selisih dengan RAB menjadi dasar CCO bila perlu.
      </p>
      <div className="card grid gap-3 sm:grid-cols-3">
        <div><label className="label" htmlFor="mc-tanggal">Tanggal MC</label>
          <input id="mc-tanggal" type="date" className="input" readOnly={!boleh} value={tanggal} onChange={(e) => setTanggal(e.target.value)} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="mc-nomor">Nomor berita acara</label>
          <input id="mc-nomor" className="input" readOnly={!boleh} value={nomor} onChange={(e) => setNomor(e.target.value)} /></div>
        <div className="sm:col-span-3"><label className="label" htmlFor="mc-notulen">Notulen rapat MC</label>
          <textarea id="mc-notulen" className="input" rows={4} readOnly={!boleh} value={notulen} onChange={(e) => setNotulen(e.target.value)} /></div>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: 'var(--bg-table-head)' }}>
              <th className="p-2 text-left">Item pekerjaan</th><th className="p-2">Sat</th><th className="p-2 text-right">Volume RAB</th>
              <th className="p-2 text-right">Volume MC</th><th className="p-2 text-right">Selisih</th>
            </tr>
          </thead>
          <tbody>
            {menu.map((m) => [
              <tr key={m.id} style={{ background: 'var(--bg-table-group)' }}><td colSpan={5} className="p-2 font-semibold">{m.nama}</td></tr>,
              ...rab.item.filter((i) => i.menu_id === m.id).sort((a, b) => a.urutan - b.urutan).map((i) => {
                const v = angka(vol[i.id] ?? '')
                const selisih = v === null ? null : Number(v) - num(i.volume)
                return (
                  <tr key={i.id} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                    <td className="p-2">{i.uraian}</td><td className="p-2 text-center">{i.satuan}</td>
                    <td className="p-2 num">{formatDes(BigInt(Math.round(num(i.volume) * 1e6)))}</td>
                    <td className="p-2">{boleh
                      ? <input aria-label={`Volume MC ${i.uraian}`} className="input num w-28 ml-auto" inputMode="decimal" value={vol[i.id] ?? ''}
                        onChange={(e) => setVol({ ...vol, [i.id]: e.target.value })} />
                      : <span className="num block">{vol[i.id]}</span>}</td>
                    <td className="p-2 num">{selisih === null ? '—' : selisih === 0 ? '0' : <span className={`badge ${selisih > 0 ? 'jump' : 'info'}`}>{selisih > 0 ? '+' : ''}{selisih.toLocaleString('id-ID', { maximumFractionDigits: 4 })}</span>}</td>
                  </tr>
                )
              }),
            ])}
          </tbody>
        </table>
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      {pesan && <p className="badge ok" role="status">{pesan}</p>}
      {boleh && <div className="flex justify-end"><button type="button" className="btn btn-primary" onClick={() => void simpan()}>Simpan MC 0%</button></div>}
    </section>
  )
}
