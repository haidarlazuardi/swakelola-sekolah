// Isian realisasi volume hari ini. Laptop: tabel ringkas; HP: kartu per item. Item dari laporan terakhir selalu di atas,
// karena pekerjaan hari ini biasanya melanjutkan yang kemarin.
import { Fragment, useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { satuanTampil } from '../../lib/format'
import { bobotVolume, persenDariVolume, saringBaris, teksIsian, volumeDariPersen, volumeMenambah, type BarisRealisasi, type SaringanHarian } from './harian-form-core'

const desimal = (n: number, d = 3) => (Math.abs(n) < 10 ** -d / 2 ? '0' : n.toLocaleString('id-ID', { maximumFractionDigits: d }))
const bersih = (t: string) => t.replace(/[^\d.,]/g, '')

export function RealisasiVolume({ rows, menu, vol, volumeAngka, onVolume, terakhir, target, hp }: {
  rows: BarisRealisasi[]
  menu: { id: string; nama: string }[]
  vol: Record<string, string>
  volumeAngka: (id: string) => number
  onVolume: (id: string, v: string) => void
  /** Item dari laporan terakhir, ditaruh paling atas. */
  terakhir: ReadonlySet<string>
  /** Target hari ini per item (volume yang dimasukkan tombol Isi). */
  target?: ReadonlyMap<string, number>
  hp: boolean
}) {
  const [saring, setSaring] = useState<SaringanHarian>('aktif')
  const [cari, setCari] = useState('')
  const [pctKetik, setPctKetik] = useState<Record<string, string>>({})
  // Kartu HP yang dibalik dari bawaannya (item terakhir terbuka, lainnya tertutup)
  const [dibalik, setDibalik] = useState<ReadonlySet<string>>(new Set())
  const tampil = saringBaris(rows, saring, cari, new Map(Object.entries(vol)))
  const atas = tampil.filter((r) => terakhir.has(r.id))
  const lain = tampil.filter((r) => !terakhir.has(r.id))
  const namaMenu = new Map(menu.map((m) => [m.id, m.nama]))

  const buangKetik = (id: string) => setPctKetik(({ [id]: _, ...p }) => p)
  const isian = (r: BarisRealisasi) => ({
    volume: {
      value: vol[r.id] ?? '', inputMode: 'decimal' as const, 'aria-label': `Volume ${r.uraian}`, 'data-volume': r.id,
      onChange: (e: { target: { value: string } }) => { onVolume(r.id, bersih(e.target.value)); buangKetik(r.id) },
    },
    persen: {
      value: pctKetik[r.id] ?? persenDariVolume(vol[r.id] ?? '', r.volume), inputMode: 'decimal' as const, 'aria-label': `Persen ${r.uraian}`,
      onChange: (e: { target: { value: string } }) => { const p = bersih(e.target.value); setPctKetik((x) => ({ ...x, [r.id]: p })); onVolume(r.id, volumeDariPersen(p, r.volume)) },
      onBlur: () => buangKetik(r.id),
    },
    sisa: () => { onVolume(r.id, teksIsian(r.sisa)); buangKetik(r.id) },
  })
  const lebih = (r: BarisRealisasi) => !r.totalMinggu && volumeAngka(r.id) > r.sisa + 1e-9 && <span className="badge warn">Melebihi sisa {desimal(r.sisa)}</span>
  const catatan = (r: BarisRealisasi) => <>
    {target?.has(r.id) && !r.selesai && <span className="tanda-beda">Target hari ini {desimal(target.get(r.id)!, 2)} {satuanTampil(r.satuan)}</span>}
    {r.totalMinggu && <span className="tanda-beda">Total minggu ini {desimal(Number(r.totalMinggu.volume))} {satuanTampil(r.satuan)} sudah diisi di Isi mingguan, jadi volume harian tidak mengubah progres.</span>}
  </>

  const baris = (r: BarisRealisasi, denganRuang: boolean) => {
    const v = volumeAngka(r.id), i = isian(r)
    return (
      <tr key={r.id} className={target?.has(r.id) ? 'is-target' : undefined}>
        <td>{r.nomor}</td>
        <td className="kiri">
          <span className="block">{r.uraian}</span>{r.selesai && <span className="badge ok">100%</span>}
          {denganRuang && <span className="sel-ket block">{namaMenu.get(r.menu_id)}</span>}
          {catatan(r)}
        </td>
        <td>{satuanTampil(r.satuan)}</td>
        <td>{desimal(r.volume)}</td>
        <td>{desimal(r.bobot, 2)}%</td>
        <td className="p-1">{r.sisa > 0 ? <button type="button" className="btn btn-sm w-full num" style={{ padding: '0 4px' }} aria-label={`Isi sisa ${r.uraian}`} title="Isi semua sisanya" onClick={i.sisa}>{desimal(r.sisa)}</button> : '0'}</td>
        <td className="p-1"><span className="isian-berdua"><input className="input text-center" placeholder="0" {...i.volume} /><input className="input text-center" placeholder="%" {...i.persen} /></span>{lebih(r)}</td>
        <td>{desimal(bobotVolume(r, volumeMenambah(r, v)), 2)}%</td>
        <td>{desimal(bobotVolume(r, r.sdKemarin + volumeMenambah(r, v)), 2)}%</td>
      </tr>
    )
  }
  const kartu = (r: BarisRealisasi, denganRuang: boolean) => {
    const v = volumeAngka(r.id), i = isian(r)
    const buka = terakhir.has(r.id) !== dibalik.has(r.id)
    const IkonBuka = buka ? ChevronUp : ChevronDown
    return (
      <li key={r.id} className={`kartu-item${v > 0 ? ' is-isi' : ''}`}>
        <button type="button" className="kartu-item-kepala" aria-expanded={buka}
          onClick={() => setDibalik((s) => { const x = new Set(s); if (!x.delete(r.id)) x.add(r.id); return x })}>
          <span className="grow min-w-0">
            <span className="sel-ket block"><span className="num">{r.nomor}</span>{denganRuang && ` · ${namaMenu.get(r.menu_id) ?? ''}`}</span>
            <span className="block font-semibold">{r.uraian}</span>
            <span className="sel-ket block">Sisa {desimal(r.sisa)} {satuanTampil(r.satuan)}</span>
            {catatan(r)}
          </span>
          {r.selesai ? <span className="badge ok">100%</span> : v > 0 && <span className="badge ok num">{desimal(v)} {satuanTampil(r.satuan)}</span>}
          <IkonBuka aria-hidden="true" size={16} strokeWidth={1.75} className="shrink-0" />
        </button>
        {buka && (
          <div className="space-y-2 px-3 pb-3">
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label" htmlFor={`hr-v-${r.id}`}>Volume ({satuanTampil(r.satuan)})</label><input id={`hr-v-${r.id}`} className="input num" {...i.volume} /></div>
              <div><label className="label" htmlFor={`hr-p-${r.id}`}>Persen</label><input id={`hr-p-${r.id}`} className="input num" {...i.persen} /></div>
            </div>
            {lebih(r)}
            <div className="flex flex-wrap gap-2">
              {target?.has(r.id) && <button type="button" className="btn grow" onClick={() => { onVolume(r.id, teksIsian(target.get(r.id)!)); buangKetik(r.id) }}>Isi target {desimal(target.get(r.id)!, 2)}</button>}
              {r.sisa > 0 && <button type="button" className="btn grow" aria-label={`Isi sisa ${r.uraian}`} onClick={i.sisa}>Isi sisa {desimal(r.sisa)}</button>}
            </div>
          </div>
        )}
      </li>
    )
  }

  const kosong = !tampil.length && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{rows.length ? 'Tidak ada item yang cocok dengan saringan.' : 'RAB belum berisi item.'}</p>
  const kelompok = menu.map((m) => ({ ...m, isi: lain.filter((r) => r.menu_id === m.id) })).filter((m) => m.isi.length)
  const JUDUL_ATAS = 'Item terakhir dikerjakan', JUDUL_LAIN = atas.length ? 'Item lain' : 'Item pekerjaan'
  const jumlah = (f: (r: BarisRealisasi) => number) => desimal(rows.reduce((s, r) => s + f(r), 0), 2)

  return (
    <>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grow min-w-[12rem]">
          <label className="label" htmlFor="hr-cari">Cari item pekerjaan</label>
          <input id="hr-cari" className="input" type="search" value={cari} onChange={(e) => setCari(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Saring item">
          {([['aktif', 'Aktif & belum 100%', 'Aktif'], ['diisi', 'Diisi hari ini', 'Diisi'], ['semua', 'Semua (termasuk 100%)', 'Semua']] as const).map(([k, t, pendek]) => (
            <button key={k} type="button" aria-pressed={saring === k} aria-label={t} className={`seg-btn${saring === k ? ' is-active' : ''}`} style={hp ? { height: 40 } : undefined} onClick={() => setSaring(k)}>{hp ? pendek : t}</button>
          ))}
        </div>
      </div>
      {hp ? (
        <div className="space-y-3">
          {atas.length > 0 && <><h4 className="font-semibold text-sm">{JUDUL_ATAS}</h4><ul className="space-y-2" aria-label={JUDUL_ATAS}>{atas.map((r) => kartu(r, true))}</ul></>}
          {kelompok.length > 0 && <h4 className="font-semibold text-sm">{JUDUL_LAIN}</h4>}
          {kelompok.map((m) => <Fragment key={m.id}><p className="sel-ket">{m.nama}</p><ul className="space-y-2" aria-label={m.nama}>{m.isi.map((r) => kartu(r, false))}</ul></Fragment>)}
          {kosong}
        </div>
      ) : (
        <>
          <p className="form-ket">Tekan angka di kolom Sisa untuk mengisi sampai 100%. Volume dan persen saling mengisi.</p>
          <div className="lembar-gulir">
            <table className="tabel tabel-rupiah tabel-isian w-full text-sm" aria-label="Realisasi volume pekerjaan hari ini" style={{ tableLayout: 'fixed', minWidth: 760 }}>
              <colgroup><col style={{ width: 62 }} /><col /><col style={{ width: 46 }} /><col style={{ width: 72 }} /><col style={{ width: 66 }} /><col style={{ width: 78 }} /><col style={{ width: 138 }} /><col style={{ width: 64 }} /><col style={{ width: 80 }} /></colgroup>
              <thead>
                <tr>
                  <th scope="col">No</th><th scope="col" className="kiri">Uraian item pekerjaan</th><th scope="col">Sat</th><th scope="col">Vol. kontrak</th><th scope="col">Bobot</th><th scope="col">Sisa</th>
                  <th scope="col">Volume / % hari ini</th><th scope="col">Hari ini</th><th scope="col">Kumulatif</th>
                </tr>
              </thead>
              <tbody>
                {atas.length > 0 && <tr className="baris-ruang"><td colSpan={9} className="kiri">{JUDUL_ATAS}</td></tr>}
                {atas.map((r) => baris(r, true))}
                {atas.length > 0 && kelompok.length > 0 && <tr className="baris-ruang"><td colSpan={9} className="kiri">{JUDUL_LAIN}</td></tr>}
                {kelompok.map((m) => (
                  <Fragment key={m.id}>
                    <tr className={atas.length ? 'baris-judul' : 'baris-ruang'}><td colSpan={9} className="kiri">{m.nama}</td></tr>
                    {m.isi.map((r, n) => (
                      <Fragment key={r.id}>
                        {r.kelompok && r.kelompok !== m.isi[n - 1]?.kelompok && <tr className="baris-kelompok"><td colSpan={9} className="kiri">{r.kelompok}</td></tr>}
                        {baris(r, false)}
                      </Fragment>
                    ))}
                  </Fragment>
                ))}
                {kosong && <tr><td colSpan={9} className="kiri">{kosong}</td></tr>}
              </tbody>
              <tfoot>
                <tr className="baris-total">
                  <th scope="row" colSpan={7} className="kiri">Total</th>
                  <td>{jumlah((r) => bobotVolume(r, volumeMenambah(r, volumeAngka(r.id))))}%</td>
                  <td>{jumlah((r) => bobotVolume(r, r.sdKemarin + volumeMenambah(r, volumeAngka(r.id))))}%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </>
  )
}
