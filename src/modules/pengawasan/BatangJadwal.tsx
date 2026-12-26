// Kurva S per tahap kerja: satu batang per tahap yang bisa ditarik. Tarik tengahnya = geser, tarik ujungnya = panjang/pendek.
// Tahap bisa dibuka untuk mengatur item satu per satu dengan cara yang sama.
import { Fragment, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { RabMenu } from '../../lib/db-types'
import type { JadwalBaru } from './api-pengawasan'
import { geserBatang, rentangJadwal, ubahRentang, type KelompokTahap } from './batang-core'
import { dariBaru, porsiMingguan } from './jadwal-core'
import { kurvaRencana } from './progres-core'
import type { ItemProgres } from './ringkas'

const angka = (n: number, d = 2) => (Math.abs(n) < 0.5 / 10 ** d ? '0' : n.toLocaleString('id-ID', { maximumFractionDigits: d }))
type Pegang = 'geser' | 'awal' | 'akhir'

export function BatangJadwal(p: {
  item: ItemProgres[]
  menu: RabMenu[]
  kelompok: KelompokTahap[]
  jadwal: JadwalBaru[]
  nMinggu: number
  baca: boolean
  /** Kelonggaran item (minggu penuh, 0 = kritis); diisi = jalur kritis ditandai. */
  longgar?: Map<string, number>
  /** Selama ditarik: jadwal sementara untuk grafik; null = batal. */
  onSeret: (js: JadwalBaru[] | null) => void
  onUbah: (js: JadwalBaru[]) => void
}) {
  const [buka, setBuka] = useState<Set<string>>(new Set())
  const n = p.nMinggu
  const item = useMemo(() => new Map(p.item.map((i) => [i.id, i])), [p.item])
  const per = useMemo(() => new Map(p.jadwal.map((j) => [j.rab_item_id, j])), [p.jadwal])
  const porsi = useMemo(() => new Map(p.jadwal.map((j) => [j.rab_item_id, porsiMingguan(dariBaru(j))])), [p.jadwal])
  const minggu = Array.from({ length: n }, (_, i) => i + 1)
  const kumulatif = kurvaRencana(p.item, p.jadwal.map(dariBaru), n)
  const kolom = { gridTemplateColumns: `repeat(${n}, minmax(var(--lebar-minggu), 1fr))` }
  const bobotMinggu = (ids: string[]) => minggu.map((m) => ids.reduce((s, id) => s + (item.get(id)?.bobot ?? 0) * (porsi.get(id)?.get(m) ?? 0), 0))

  const baris = (kunci: string, nama: string, ids: string[], anak?: { buka: boolean }) => {
    const js = ids.flatMap((id) => per.get(id) ?? [])
    const kosong = ids.filter((id) => !per.has(id))
    const nilai = ids.flatMap((id) => { const x = p.longgar?.get(id); return x === undefined ? [] : [x] })
    const longgar = nilai.length ? Math.min(...nilai) : undefined
    const r = rentangJadwal(js)
    return (
      <tr key={kunci} aria-label={nama} className={anak ? undefined : 'baris-anak'}>
        <th scope="row" className="kolom-nama">
          {anak ? (
            <button type="button" className="buka-tahap" aria-expanded={anak.buka}
              onClick={() => setBuka((b) => { const x = new Set(b); if (!x.delete(kunci)) x.add(kunci); return x })}>
              {anak.buka ? <ChevronDown aria-hidden="true" size={15} strokeWidth={1.75} /> : <ChevronRight aria-hidden="true" size={15} strokeWidth={1.75} />}
              <span>{nama} <span className="jumlah-item">{ids.length} item</span></span>
            </button>
          ) : <span>{nama}</span>}
          {r && kosong.length > 0 && (p.baca
            ? <span className="badge warn">{kosong.length} belum dijadwalkan</span>
            : <button type="button" className="btn btn-sm" data-kosong="" onClick={() => p.onUbah(kosong.map((id) => ({ rab_item_id: id, minggu: minggu.slice(r.awal - 1, r.akhir), porsi: null })))}>Isi {kosong.length} item kosong</button>)}
        </th>
        <td className="num kolom-lebar">{angka(ids.reduce((s, id) => s + (item.get(id)?.bobot ?? 0), 0))}</td>
        {p.longgar && <td className="text-center kolom-lebar">{longgar === undefined ? '—' : longgar === 0 ? <span className="badge bad">Kritis</span> : <span className="num">{longgar} minggu</span>}</td>}
        <td className="jalur-sel">
          <div className="jalur-minggu" style={kolom}>
            {minggu.map((m) => (r || p.baca
              ? <span key={m} className="petak" style={{ gridColumn: m }} />
              : <button key={m} type="button" className="petak petak-isi" style={{ gridColumn: m }} aria-label={`Jadwalkan ${nama} di minggu ${m}`}
                  onClick={() => p.onUbah(ids.map((id) => ({ rab_item_id: id, minggu: [m], porsi: null })))} />))}
            {!r && <span className="badge warn petak-kosong" data-kosong="">Belum dijadwalkan{p.baca ? '' : ', klik minggunya'}</span>}
            {r && <Batang nama={nama} js={js} nilai={bobotMinggu(ids)} n={n} baca={p.baca} kritis={longgar === 0} onSeret={p.onSeret} onUbah={p.onUbah} />}
          </div>
        </td>
      </tr>
    )
  }

  return (
    <div className="gulir card p-0" role="region" aria-label="Jadwal per tahap, geser ke samping" tabIndex={0}>
      <table className="tabel tabel-batang w-full text-sm" aria-label="Jadwal kurva S per tahap">
        <thead>
          <tr>
            <th scope="col" className="kolom-nama text-left">Tahap pekerjaan</th>
            <th scope="col" className="text-right kolom-lebar">Bobot (%)</th>
            {p.longgar && <th scope="col" className="text-center kolom-lebar">Longgar</th>}
            <th scope="col" className="jalur-sel"><div className="jalur-minggu" style={kolom}>{minggu.map((m) => <span key={m} className="num text-center">M{m}</span>)}</div></th>
          </tr>
        </thead>
        <tbody>
          {[...p.menu].sort((a, b) => a.urutan - b.urutan).map((mn) => {
            const isi = p.kelompok.filter((k) => k.menuId === mn.id)
            if (!isi.length) return null
            const ids = isi.flatMap((k) => k.itemIds)
            return (
              <Fragment key={mn.id}>
                <tr className="baris-ruang" aria-label={mn.nama}>
                  <th scope="row" className="kolom-nama text-left">{mn.nama}</th>
                  <td className="num kolom-lebar">{angka(ids.reduce((s, id) => s + (item.get(id)?.bobot ?? 0), 0))}</td>
                  {p.longgar && <td className="kolom-lebar" />}
                  <td className="jalur-sel"><div className="jalur-minggu" style={kolom}>{bobotMinggu(ids).map((v, i) => <span key={i} className="num text-xs text-center">{v > 0 ? angka(v) : ''}</span>)}</div></td>
                </tr>
                {isi.map((k) => (
                  <Fragment key={k.kunci}>
                    {baris(k.kunci, k.nama, k.itemIds, { buka: buka.has(k.kunci) })}
                    {buka.has(k.kunci) && k.itemIds.map((id) => baris(id, item.get(id)?.uraian ?? '', [id]))}
                  </Fragment>
                ))}
              </Fragment>
            )
          })}
        </tbody>
        <tfoot>
          {([['Rencana mingguan (%)', kumulatif.map((k, i) => k - (i ? kumulatif[i - 1] : 0))], ['Rencana kumulatif (%)', kumulatif]] as const).map(([t, xs]) => (
            <tr key={t}>
              <th scope="row" className="kolom-nama text-left">{t}</th><td className="kolom-lebar" />{p.longgar && <td className="kolom-lebar" />}
              <td className="jalur-sel"><div className="jalur-minggu" style={kolom}>{xs.map((v, i) => <span key={i} className="num text-xs text-center">{angka(v)}</span>)}</div></td>
            </tr>
          ))}
        </tfoot>
      </table>
    </div>
  )
}

function Batang({ nama, js, nilai, n, baca, kritis, onSeret, onUbah }: {
  nama: string; js: JadwalBaru[]; nilai: number[]; n: number; baca: boolean; kritis: boolean
  onSeret: (js: JadwalBaru[] | null) => void; onUbah: (js: JadwalBaru[]) => void
}) {
  // Selama ditarik, hitungan selalu dari jadwal saat mulai ditarik supaya bolak-balik tidak mengubah porsinya
  const seret = useRef<{ pegang: Pegang; x: number; lebar: number; js: JadwalBaru[]; geser: number; hasil: JadwalBaru[] } | null>(null)
  const [aktif, setAktif] = useState(false)
  const r = rentangJadwal(js)!

  const hitung = (asal: JadwalBaru[], pegang: Pegang, d: number) => {
    const q = rentangJadwal(asal)!
    if (pegang === 'geser') return geserBatang(asal, d, n)
    return ubahRentang(asal, pegang === 'awal' ? { awal: Math.min(q.akhir, q.awal + d), akhir: q.akhir } : { awal: q.awal, akhir: Math.max(q.awal, q.akhir + d) }, n)
  }
  const mulai = (e: PointerEvent<HTMLElement>) => {
    if (baca || e.button !== 0) return
    const pegang = ((e.target as HTMLElement).dataset.pegang as Pegang | undefined) ?? 'geser'
    e.currentTarget.setPointerCapture?.(e.pointerId)
    seret.current = { pegang, x: e.clientX, lebar: e.currentTarget.parentElement!.getBoundingClientRect().width / n || 1, js, geser: 0, hasil: js }
    setAktif(true)
  }
  const gerak = (e: PointerEvent) => {
    const s = seret.current
    if (!s) return
    const d = Math.round((e.clientX - s.x) / s.lebar)
    if (d === s.geser) return
    s.geser = d
    s.hasil = hitung(s.js, s.pegang, d)
    onSeret(s.hasil)
  }
  const selesai = (batal: boolean) => {
    const s = seret.current
    if (!s) return
    seret.current = null
    setAktif(false)
    onSeret(null)
    if (!batal && s.hasil !== s.js) onUbah(s.hasil)
  }
  const tombol = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && seret.current) { e.preventDefault(); return selesai(true) }
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (baca || !d || seret.current || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    const hasil = hitung(js, e.shiftKey ? 'akhir' : 'geser', d)
    if (hasil !== js) onUbah(hasil)
  }
  const teks = (r.awal === r.akhir ? `minggu ${r.awal}` : `minggu ${r.awal} sampai ${r.akhir}`) + (kritis ? ', kritis' : '')
  return (
    <div className={`batang${kritis ? ' is-kritis' : ''}${baca ? '' : ' bisa-tarik'}${aktif ? ' is-tarik' : ''}`} style={{ gridColumn: `${r.awal} / ${r.akhir + 1}` }}
      {...(baca ? { role: 'img', 'aria-label': `${nama}, ${teks}` } : {
        role: 'button', tabIndex: 0, 'aria-label': `${nama}, ${teks}. Panah kiri atau kanan menggeser, Shift dan panah mengubah akhirnya.`,
        title: 'Tarik untuk menggeser, tarik ujungnya untuk mengubah lama kerja',
      })}
      onPointerDown={mulai} onPointerMove={gerak} onPointerUp={() => selesai(false)} onPointerCancel={() => selesai(true)} onKeyDown={tombol}>
      {!baca && <span className="ujung ujung-awal" data-pegang="awal" />}
      {nilai.slice(r.awal - 1, r.akhir).map((v, i) => <span key={i} className={`num${v > 0 ? '' : ' is-jeda'}`}>{v > 0 ? angka(v) : ''}</span>)}
      {!baca && <span className="ujung ujung-akhir" data-pegang="akhir" />}
    </div>
  )
}
