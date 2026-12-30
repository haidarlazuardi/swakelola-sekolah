// MC 0%: ukur ulang volume sebelum pekerjaan dimulai. Semua volume sudah terisi sama dengan RAB, jadi pengawas hanya
// mengubah yang hasil ukurnya beda. Satu tab satu bangunan, sama seperti RAB.
import { arahkan } from '../../layout/arahkan'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { formatTanggal, satuanTampil } from '../../lib/format'
import { usePenjagaKeluar } from '../../lib/penjaga-keluar'
import { GalatMuat } from '../../layout/GalatMuat'
import { useLayarHp } from '../../layout/useLayarHp'
import { useToast } from '../../layout/Toast'
import { useSesi } from '../../auth/useSesi'
import { useRab } from '../ahsp-rab/api-rab'
import { daftarBangunan, isiBangunan, keLembar, susunTampilan } from '../ahsp-rab/lembar-core'
import { SEMUA, TabBangunan } from '../ahsp-rab/TabBangunan'
import { hurufMenu } from '../ahsp-rab/rab-tabel-core'
import { hitungRab } from '../ahsp-rab/ahsp-core'
import { keBarisRab } from '../ahsp-rab/rab-data'
import { ringkasCcoTabel } from '../cco/backup-core'
import { KartuNilai } from '../cco/KartuNilai'
import { bacaAngka } from '../../lib/angka-ketik'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { simpanMc0, usePengawasan } from './api-pengawasan'
import { bedaMc0, ringkasMc0, selisihMc0 } from './mc0-core'
import { hariIniIso, num } from './ringkas'

const desimal = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4 })
const teksVol = (n: number) => String(n).replace('.', ',')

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
  if (!qP.data || !qR.data || !qG.data) return <GalatMuat teks="MC 0% tidak bisa dimuat." />
  // key = proyek (bukan waktu muat) supaya isian volume tidak hilang saat data disegarkan di latar
  return <FormMc0 key={proyekId} proyekId={proyekId} boleh={boleh} rab={qR.data} pg={qG.data}
    segarkan={() => qc.invalidateQueries({ queryKey: ['pengawasan', proyekId] })} />
}

function FormMc0({ proyekId, boleh, rab, pg, segarkan }: {
  proyekId: string
  boleh: boolean
  rab: NonNullable<ReturnType<typeof useRab>['data']>
  pg: NonNullable<ReturnType<typeof usePengawasan>['data']>
  segarkan: () => Promise<void>
}) {
  const awal = useMemo(() => {
    const ada = new Map(pg.mc0Item.map((i) => [i.rab_item_id, i]))
    return Object.fromEntries(rab.item.map((i) => [i.id, teksVol(num(ada.get(i.id)?.volume ?? i.volume))]))
  }, [pg.mc0Item, rab.item])
  const [tanggal, setTanggal] = useState(pg.mc0?.tanggal ?? hariIniIso())
  const [nomor, setNomor] = useState(pg.mc0?.nomor ?? '')
  const [notulen, setNotulen] = useState(pg.mc0?.notulen ?? '')
  /** Hanya volume yang diketik; sisanya memakai MC tersimpan atau volume RAB. */
  const [ketik, setKetik] = useState<Record<string, string>>({})
  const [bedaSaja, setBedaSaja] = useState(false)
  const [tab, setTab] = useState<string | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const toast = useToast()
  const [proses, setProses] = useState(false)
  const hp = useLayarHp()
  const kotor = Object.keys(ketik).some((k) => bacaAngka(ketik[k]).nilai !== bacaAngka(awal[k] ?? '').nilai) || tanggal !== (pg.mc0?.tanggal ?? tanggal) || nomor !== (pg.mc0?.nomor ?? '') || notulen !== (pg.mc0?.notulen ?? '')
  usePenjagaKeluar(boleh && kotor, { simpan: () => simpan() })

  const isian = (id: string) => ketik[id] ?? awal[id] ?? ''
  const lembar = keLembar(rab)
  const bangunan = daftarBangunan(lembar)
  const semua = tab === SEMUA && bangunan.length > 0
  const dibuka = bangunan.find((b) => b.id === tab) ?? bangunan[0]
  const beda = new Map<string, number>()
  for (const i of rab.item) if (bedaMc0(num(i.volume), isian(i.id))) beda.set(i.menu_id, (beda.get(i.menu_id) ?? 0) + 1)
  const r = ringkasMc0(rab.item.map((i) => ({ volumeRab: num(i.volume), isian: isian(i.id) })))
  // Baris yang sedang diketik tetap tampil walau angkanya sempat sama dengan RAB
  const harga = useMemo(() => new Map(hitungRab(keBarisRab(rab.item, rab.komponen)).baris.map((h) => [h.id, Number(h.hargaSatuan ?? 0n)])), [rab.item, rab.komponen])
  const nilai = ringkasCcoTabel(rab.item.map((i) => ({ baru: false, kontrak: num(i.volume), cco: bacaAngka(isian(i.id)).nilai ?? num(i.volume), harga: harga.get(i.id) ?? 0 })))
  const tampil = (semua ? bangunan : dibuka ? [dibuka] : [])
    .flatMap((x) => susunTampilan(isiBangunan(lembar, x.id), new Map()).map((t) => (t.baris.jenis === 'ruang' ? { ...t, nomor: hurufMenu(bangunan.indexOf(x)) } : t)).slice(semua ? 0 : 1))
    .filter(({ baris: b }) => !bedaSaja || (b.jenis === 'item' && (b.id in ketik || bedaMc0(num(b.volume), isian(b.id)))))

  async function simpan(): Promise<boolean> {
    setGalat(null)
    const salah = rab.item.find((i) => bacaAngka(isian(i.id)).nilai === null)
    if (salah) { setTab(salah.menu_id); arahkan(`Volume lapangan "${salah.uraian}" kosong atau tidak terbaca`, `#mc-v-${salah.id}`); return false }
    setProses(true)
    try {
      await simpanMc0({ proyek_id: proyekId, tanggal, nomor: nomor.trim(), notulen: notulen.trim() },
        rab.item.map((i) => ({ rab_item_id: i.id, volume: String(bacaAngka(isian(i.id)).nilai), keterangan: '' })))
      await segarkan()
      toast.tampilkan({ teks: 'MC 0% tersimpan.' })
      return true
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan MC 0%')
      return false
    } finally {
      setProses(false)
    }
  }

  const selisih = (id: string, volume: number) => {
    const s = selisihMc0(volume, isian(id))
    if (s === null) return <span className="badge bad">Belum benar</span>
    return s === 0 ? '0' : <span className={`badge num ${s > 0 ? 'jump' : 'info'}`}>{s > 0 ? '+' : '−'}{desimal(Math.abs(s))}</span>
  }
  const isianVolume = (id: string, uraian: string) => (boleh
    ? <input id={`mc-v-${id}`} aria-label={`Volume lapangan ${uraian}`} className={`input ${hp ? 'num' : 'text-center'}`} inputMode="decimal" value={isian(id)} disabled={proses}
      aria-invalid={bacaAngka(isian(id)).nilai === null || undefined} onChange={(e) => setKetik({ ...ketik, [id]: e.target.value })} />
    : <span className="num">{isian(id)}</span>)

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">MC 0%</h1>
        <Link to={`/proyek/${proyekId}/cetak/mc0`} className="btn btn-sm">Cetak berita acara</Link>
      </div>
      <p className="form-ket">Digunakan untuk: mengukur ulang volume sebelum pekerjaan dimulai. Ubah hanya yang hasil ukurnya beda dari RAB.</p>
      <KartuNilai kunci="nilai-mc0" judul="Nilai MC 0%" label={['Nilai RAB', 'Nilai hasil ukur']} nilai={nilai} />
      <div className="card panel">
        <TabBangunan adaSemua lembar={lembar} aktif={semua ? SEMUA : dibuka?.id ?? null} kurang={beda} ketKurang="item beda dari RAB" onPilih={setTab} />
        <div className="bilah-alat">
          <div className="flex gap-1" role="group" aria-label="Saring item">
            {([[false, 'Semua'], [true, 'Yang beda saja']] as const).map(([k, t]) => (
              <button key={t} type="button" aria-pressed={bedaSaja === k} className={`seg-btn${bedaSaja === k ? ' is-active' : ''}`} style={hp ? { height: 40 } : undefined} onClick={() => setBedaSaja(k)}>{t}</button>
            ))}
          </div>
        </div>
        {!tampil.length ? <p className="panel-isi text-sm">{!rab.item.length ? 'RAB belum berisi item.' : bedaSaja ? `Volume ${semua ? 'semua bangunan' : dibuka?.nama ?? ''} sama semua dengan RAB.` : 'Belum ada pekerjaan di bangunan ini.'}</p>
          : hp ? (
            <ul className="space-y-2 p-3" aria-label="Volume lapangan">
              {tampil.map(({ baris: b }) => (b.jenis !== 'item' ? <li key={b.id} className={b.jenis === 'ruang' ? 'pt-2 font-semibold' : 'sel-ket pt-1'}>{b.nama}</li> : (
                <li key={b.id} className={`kartu-item space-y-2 p-3${bedaMc0(num(b.volume), isian(b.id)) ? ' is-isi' : ''}`}>
                  <p className="font-semibold text-sm">{b.uraian}</p>
                  <div className="grid grid-cols-2 items-end gap-3">
                    <p className="sel-ket">RAB <span className="num">{desimal(num(b.volume))}</span> {satuanTampil(b.satuan)}<span className="block pt-1">Selisih {selisih(b.id, num(b.volume))}</span></p>
                    <div><label className="label" htmlFor={`mc-v-${b.id}`}>Volume lapangan</label>{isianVolume(b.id, b.uraian)}</div>
                  </div>
                </li>
              )))}
            </ul>
          ) : (
            <div className="lembar-gulir">
              <table className="tabel tabel-rupiah tabel-isian w-full text-sm" aria-label="Volume lapangan" style={{ tableLayout: 'fixed', minWidth: 640 }}>
                <colgroup><col style={{ width: 52 }} /><col /><col style={{ width: 72 }} /><col style={{ width: 120 }} /><col style={{ width: 140 }} /><col style={{ width: 120 }} /></colgroup>
                <thead><tr>
                  <th scope="col">No</th><th scope="col" className="kiri">Uraian item</th><th scope="col">Sat</th><th scope="col">Volume RAB</th><th scope="col">Volume lapangan</th><th scope="col">Selisih</th>
                </tr></thead>
                <tbody>
                  {tampil.map(({ baris: b, nomor: no }) => (b.jenis !== 'item' ? (
                    <tr key={b.id} className={b.jenis === 'ruang' ? 'baris-ruang' : 'baris-judul'} data-tingkat={b.jenis === 'judul' ? b.tingkat : 1}><td>{no}</td><th scope="row" colSpan={5} className="kiri">{b.nama}</th></tr>
                  ) : (
                    <tr key={b.id}>
                      <td>{no}</td><td className="kiri">{b.uraian}</td><td>{satuanTampil(b.satuan)}</td><td>{desimal(num(b.volume))}</td>
                      <td className="p-1">{isianVolume(b.id, b.uraian)}</td>
                      <td>{selisih(b.id, num(b.volume))}</td>
                    </tr>
                  )))}
                </tbody>
              </table>
            </div>
          )}
      </div>
      <details className="card">
        <summary className="cursor-pointer font-semibold">Data berita acara <span className="font-normal text-sm" style={{ color: 'var(--text-secondary)' }}>{[tanggal && formatTanggal(tanggal), nomor].filter(Boolean).join(' · ')}</span></summary>
        <div className="grid gap-3 pt-3 sm:grid-cols-[11rem_16rem_minmax(0,1fr)]">
        <div><label className="label" htmlFor="mc-tanggal">Tanggal MC</label>
          <input id="mc-tanggal" type="date" className="input" readOnly={!boleh} value={tanggal} onChange={(e) => setTanggal(e.target.value)} /></div>
        <div><label className="label" htmlFor="mc-nomor">Nomor berita acara</label>
          <input id="mc-nomor" className="input" readOnly={!boleh} value={nomor} onChange={(e) => setNomor(e.target.value)} /></div>
        <div><label className="label" htmlFor="mc-notulen">Notulen rapat MC</label>
          <textarea id="mc-notulen" className="input" rows={2} readOnly={!boleh} value={notulen} onChange={(e) => setNotulen(e.target.value)} /></div>
      </div>
      </details>
      <div className="bar-simpan is-susun">
        <p className="text-sm mr-auto" role="status" aria-label="Ringkasan MC 0%">
          <strong className="num">{r.bertambah}</strong> bertambah · <strong className="num">{r.berkurang}</strong> berkurang · <strong className="num">{r.sama}</strong> sama
          {r.salah > 0 && <> · <span className="badge bad">{r.salah} belum benar</span></>}
        </p>
        {galat && <p className="field-error w-full" role="alert">{galat}</p>}
        <Link to={`/proyek/${proyekId}/cco`} className="btn">Lanjut ke CCO</Link>
        {boleh && <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan…' : 'Simpan MC 0%'}</button>}
      </div>
    </section>
  )
}
