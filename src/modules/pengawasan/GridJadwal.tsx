// Grid kurva S rencana ala Rumpaka: baris item × kolom minggu. Klik sel menyalakan/mematikan minggu, atau ketik angkanya.
// Di kedua mode angka di sel sama: bobot item yang jatuh di minggu itu (persen dari total proyek); jumlah baris = bobot item.
import { Fragment, useMemo, useState } from 'react'
import { Gulir } from '../../layout/Gulir'
import type { RabMenu } from '../../lib/db-types'
import type { JadwalBaru } from './api-pengawasan'
import { dariBaru, polaJadwal, polaPorsi, porsiMingguan, terapkanBobot, toggleMinggu, type Pola } from './jadwal-core'
import { kurvaRencana } from './progres-core'
import type { ItemProgres } from './ringkas'

const dua = (n: number) => (Math.abs(n) < 0.005 ? '0' : n.toLocaleString('id-ID', { maximumFractionDigits: 2 }))
/** Angka sel: 3 desimal supaya bobot kecil (mis. 0,26 dibagi 5 minggu) tetap terbaca. */
const tiga = (n: number) => (Math.abs(n) < 0.0005 ? '0' : n.toLocaleString('id-ID', { maximumFractionDigits: 3 }))
const bacaAngka = (t: string) => { const s = t.trim().replace(',', '.'); return s === '' ? 0 : /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN }

export function GridJadwal(p: {
  item: ItemProgres[]
  menu: RabMenu[]
  jadwal: JadwalBaru[]
  nMinggu: number
  mode: 'klik' | 'angka' | 'baca'
  /** Kelonggaran item (minggu penuh, 0 = kritis); diisi = jalur kritis ditandai. */
  longgar?: Map<string, number>
  onUbah: (j: JadwalBaru) => void
  /** Item yang semua minggunya dimatikan (jadwalnya dihapus). */
  onHapus?: (itemId: string) => void
}) {
  const [ketik, setKetik] = useState<Record<string, Record<number, string>>>({})
  const [galat, setGalat] = useState<Record<string, string>>({})
  const per = useMemo(() => new Map(p.jadwal.map((j) => [j.rab_item_id, j])), [p.jadwal])
  const porsi = useMemo(() => new Map(p.jadwal.map((j) => [j.rab_item_id, porsiMingguan(dariBaru(j))])), [p.jadwal])
  const minggu = Array.from({ length: p.nMinggu }, (_, i) => i + 1)
  const menu = [...p.menu].sort((a, b) => a.urutan - b.urutan)
  const kumulatif = kurvaRencana(p.item, p.jadwal.map(dariBaru), p.nMinggu)
  const mingguan = kumulatif.map((k, i) => k - (i ? kumulatif[i - 1] : 0))

  const klik = (i: ItemProgres, m: number) => {
    const j = per.get(i.id)
    if (!j) return p.onUbah({ rab_item_id: i.id, minggu: [m], porsi: null })
    const baru = toggleMinggu(j, m)
    if (baru) p.onUbah(baru)
    else p.onHapus?.(i.id)
  }
  const nilaiKetik = (i: ItemProgres, m: number) => ketik[i.id]?.[m] ?? tiga(i.bobot * (porsi.get(i.id)?.get(m) ?? 0))
  const terapkan = (i: ItemProgres) => {
    const j = per.get(i.id)
    // Hanya baris yang benar-benar diketik; sel yang tidak disentuh memakai nilai persisnya (bukan tampilan 2 desimal)
    if (!j || !ketik[i.id]) return
    const peta = new Map<number, number>()
    for (const m of j.minggu) {
      const t = ketik[i.id]?.[m]
      const v = t === undefined ? i.bobot * (porsi.get(i.id)?.get(m) ?? 0) : bacaAngka(t)
      if (Number.isNaN(v)) return setGalat((g) => ({ ...g, [i.id]: 'Angka tidak terbaca' }))
      peta.set(m, v)
    }
    const r = terapkanBobot(j, i.bobot, peta)
    if ('galat' in r) return setGalat((g) => ({ ...g, [i.id]: r.galat }))
    setGalat(({ [i.id]: _, ...g }) => g)
    setKetik(({ [i.id]: _, ...k }) => k)
    if (r.jadwal.minggu.length) p.onUbah(r.jadwal)
    else p.onHapus?.(i.id)
  }

  return (
    <Gulir label="Jadwal kurva S, geser ke samping" className="card p-0">
      <table className="tabel tabel-jadwal w-full text-sm" aria-label="Jadwal kurva S rencana" style={{ minWidth: 600 + p.nMinggu * 56 }}>
        <thead>
          <tr>
            <th scope="col" className="p-2 text-left" style={{ minWidth: 240, width: '26%' }}>Item pekerjaan</th>
            <th scope="col" className="p-2 text-right">Bobot (%)</th>
            <th scope="col" className="p-2 text-center">Mulai</th>
            <th scope="col" className="p-2 text-center">Selesai</th>
            {p.longgar && <th scope="col" className="p-2 text-center">Longgar</th>}
            {minggu.map((m) => <th key={m} scope="col" className="p-1 text-center num tengah" style={{ minWidth: 56 }}>M{m}</th>)}
          </tr>
        </thead>
        <tbody>
          {menu.map((mn) => {
            const isi = p.item.filter((i) => i.menu_id === mn.id)
            if (!isi.length) return null
            const bobotMenu = isi.reduce((s, i) => s + i.bobot, 0)
            return (
              <Fragment key={mn.id}>
                <tr className="baris-ruang" aria-label={mn.nama}>
                  <th scope="row" className="p-2 text-left font-semibold">{mn.nama}</th>
                  <td className="p-2 num font-semibold">{dua(bobotMenu)}</td>
                  <td /><td />{p.longgar && <td />}
                  {minggu.map((m) => {
                    const v = isi.reduce((s, i) => s + i.bobot * (porsi.get(i.id)?.get(m) ?? 0), 0)
                    return <td key={m} className="p-1 num text-xs">{v > 0 ? tiga(v) : ''}</td>
                  })}
                </tr>
                {isi.map((i) => {
                  const j = per.get(i.id)
                  const pm = porsi.get(i.id)
                  const longgar = p.longgar?.get(i.id)
                  const kritis = longgar === 0 ? ' is-kritis' : ''
                  return (
                    <tr key={i.id} aria-label={i.uraian}>
                      <td className="p-2">
                        {i.uraian}
                        {!j && <> <span className="badge warn" data-kosong="">Belum dijadwalkan</span></>}
                        {j && p.mode !== 'baca' && j.minggu.length > 1 && (
                          <select className="input mt-1" aria-label={`Pola ${i.uraian}`} value={polaJadwal(j)}
                            onChange={(e) => { const pola = e.target.value as Pola; p.onUbah({ ...j, porsi: polaPorsi(j.minggu, pola) }) }}>
                            <option value="rata">Rata tiap minggu</option>
                            <option value="naik">Naik (awal sedikit)</option>
                            <option value="turun">Menurun (awal banyak)</option>
                            {polaJadwal(j) === 'atur' && <option value="atur" disabled>Diatur manual</option>}
                          </select>
                        )}
                        {galat[i.id] && <p className="field-error">{galat[i.id]}</p>}
                      </td>
                      <td className="p-2 num">{dua(i.bobot)}</td>
                      <td className="p-2 num text-center">{j ? Math.min(...j.minggu) : '—'}</td>
                      <td className="p-2 num text-center">{j ? Math.max(...j.minggu) : '—'}</td>
                      {p.longgar && <td className="p-2 text-center">{longgar === undefined ? '—' : longgar === 0 ? <span className="badge bad">Kritis</span> : <span className="num">{longgar} minggu</span>}</td>}
                      {minggu.map((m) => {
                        const nyala = !!pm?.has(m)
                        const nilai = nyala ? tiga(i.bobot * pm!.get(m)!) : ''
                        if (p.mode === 'klik') {
                          return (
                            <td key={m} className="p-0">
                              <button type="button" className={`sel-minggu${nyala ? ` is-on${kritis}` : ''}`} aria-pressed={nyala}
                                aria-label={`${i.uraian} minggu ${m}`} onClick={() => klik(i, m)}>{nilai}</button>
                            </td>
                          )
                        }
                        if (p.mode === 'angka' && nyala) {
                          return (
                            <td key={m} className="p-0">
                              <input className={`sel-minggu-isian num${kritis}`} inputMode="decimal" aria-label={`Bobot ${i.uraian} minggu ${m}`}
                                value={nilaiKetik(i, m)}
                                onChange={(e) => { const v = e.target.value.replace(/[^\d.,]/g, ''); setKetik((k) => ({ ...k, [i.id]: { ...k[i.id], [m]: v } })) }}
                                onBlur={() => terapkan(i)} onKeyDown={(e) => { if (e.key === 'Enter') terapkan(i) }} />
                            </td>
                          )
                        }
                        return <td key={m} className={`p-1 num text-xs text-center${nyala ? ` sel-minggu-baca${kritis}` : ''}`}>{nilai}</td>
                      })}
                    </tr>
                  )
                })}
              </Fragment>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="p-2 text-left" colSpan={p.longgar ? 5 : 4}>Rencana mingguan (%)</th>
            {mingguan.map((v, i) => <td key={i} className="p-1 num text-xs text-center">{dua(v)}</td>)}
          </tr>
          <tr>
            <th scope="row" className="p-2 text-left" colSpan={p.longgar ? 5 : 4}>Rencana kumulatif (%)</th>
            {kumulatif.map((v, i) => <td key={i} className="p-1 num text-xs text-center font-semibold">{dua(v)}</td>)}
          </tr>
        </tfoot>
      </table>
    </Gulir>
  )
}
