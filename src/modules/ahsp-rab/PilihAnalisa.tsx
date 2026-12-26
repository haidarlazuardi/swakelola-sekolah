// Pilih analisa dari sel Harga Satuan: sumbernya dulu (resmi atau custom), lalu cari, atau buat analisa baru.
// Pekerjaan lumpsum dan mebeler tidak punya analisa: harganya diketik di sini. Biaya manajemen bisa diisi persen dari biaya fisik.
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { KategoriMenu, Numerik } from '../../lib/db-types'
import { angkaRupiah, parseRupiah, satuanTampil } from '../../lib/format'
import { fokusGalat } from '../../lib/fokus-galat'
import { InputRupiah } from '../../layout/InputRupiah'
import { Popover } from '../../layout/Popover'
import { hargaSatuanAhsp } from './ahsp-core'
import { useHargaDasar, type AhspLengkap } from './api-pustaka'
import { cocokAhsp, saranDariUraian } from './cari-analisa-core'
import { desDb } from './desimal'
import { bacaPersenFisik, teksPersenFisik } from './persen-fisik-core'
import { PilihSatuan } from './PilihSatuan'
import { bacaPersenTkdn } from './tkdn-core'

export type SumberAnalisa = 'resmi' | 'custom'
const SUMBER: { kunci: SumberAnalisa; nama: string; ket: string }[] = [
  { kunci: 'resmi', nama: 'Analisa resmi', ket: 'Dari pemerintah daerah' },
  { kunci: 'custom', nama: 'Analisa custom', ket: 'Buatan kantor sendiri' },
]
const IKON = { 'aria-hidden': true, strokeWidth: 1.75, size: 15 } as const

/** Harga satuan tiap analisa pada daerah dan tahun RAB; null = ada harga dasar yang belum diisi. */
export function useHargaAnalisa(daerah: string, tahun: number) {
  const q = useHargaDasar(daerah, tahun)
  return useMemo(() => {
    const harga = new Map((q.data ?? []).map((h) => [h.sumber_daya_id, BigInt(h.harga)]))
    return (a: AhspLengkap): bigint | null => (a.komponen.length === 0 ? null : hargaSatuanAhsp(
      a.komponen.map((k) => ({ sumber_daya_id: k.sumber_daya_id, kode: '', nama: '', jenis: 'bahan', satuan: '', koefisien: desDb(k.koefisien) ?? 0n, harga: harga.get(k.sumber_daya_id) ?? null })),
      Number(a.overhead_persen ?? 0),
    ).harga)
  }, [q.data])
}

export function PilihAnalisa(p: {
  jangkar: HTMLElement
  uraian: string
  /** Kategori bangunannya: Mebeler boleh berharga ketik dengan satuan apa pun, Management boleh berupa persen. */
  kategori?: KategoriMenu
  /** Satuan baris ini, isi awal satuan mebeler. */
  satuan?: string
  /** Persen dari biaya fisik yang sekarang dipakai baris ini. */
  persen?: Numerik | null
  onPersen?: (persen: string) => void
  ahsp: AhspLengkap[]
  sumber: (a: AhspLengkap) => SumberAnalisa
  daerah: string
  tahun: number
  /** Analisa yang sedang dipakai baris ini. */
  sekarang?: AhspLengkap
  onLihat?: () => void
  onPilih: (a: AhspLengkap) => void
  onBuatBaru: (uraian: string) => void
  /** Harga lumpsum yang sekarang dipakai baris ini. */
  ls?: { harga: number; tkdn: string }
  /** Isian TKDN ikut ditampilkan untuk harga lumpsum. */
  tkdn: boolean
  onHargaLs: (harga: number, tkdn: string | null, satuan?: string) => void
  onTutup: () => void
}) {
  const [sumber, setSumber] = useState<SumberAnalisa | null>(null)
  const [ketik, setKetik] = useState<'harga' | 'persen' | null>(p.persen != null ? 'persen' : p.ls ? 'harga' : null)
  const mebeler = p.kategori === 'perabot'
  const [cari, setCari] = useState('')
  const [aktif, setAktif] = useState(0)
  const harga = useHargaAnalisa(p.daerah, p.tahun)
  const daftar = useMemo(() => p.ahsp.filter((a) => p.sumber(a) === sumber), [p, sumber])
  const saran = cari.trim() ? [] : saranDariUraian(daftar, p.uraian, 12)
  const hasil = cari.trim() ? cocokAhsp(daftar, cari, 30) : saran.length ? saran : daftar.slice(0, 12)
  const kotak = useRef<HTMLDivElement>(null)

  const panah = (e: KeyboardEvent<HTMLDivElement>) => {
    if (sumber || ketik || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
    e.preventDefault()
    const xs = [...(kotak.current?.querySelectorAll('button') ?? [])]
    const i = xs.indexOf(document.activeElement as HTMLButtonElement)
    xs[(i + (e.key === 'ArrowDown' ? 1 : -1) + xs.length) % xs.length]?.focus()
  }
  const tombolCari = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAktif((i) => Math.min(i + 1, hasil.length - 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAktif((i) => Math.max(i - 1, 0)) }
    if (e.key === 'Enter') { e.preventDefault(); if (hasil[aktif]) p.onPilih(hasil[aktif]) }
  }
  const tombolKetik = (
    <button type="button" className="popover-pilihan" autoFocus={mebeler} onClick={() => setKetik('harga')}>
      <span className="grow"><strong className="block">{mebeler ? 'Harga mebeler' : 'Harga lumpsum (Ls)'}</strong><span className="popover-ket">Tanpa analisa, harganya diketik</span></span>
      <ChevronRight {...IKON} />
    </button>
  )
  const judul = SUMBER.find((s) => s.kunci === sumber)?.nama
  return (
    <Popover jangkar={p.jangkar} label="Pilih analisa" lebar={sumber ? 420 : 320} rata="kanan" onTutup={p.onTutup} onKeyDown={panah}>
      <div ref={kotak}>
        {ketik === 'persen' ? <PersenFisik awal={p.persen} onKembali={() => setKetik(null)} onSimpan={(x) => p.onPersen?.(x)} />
          : ketik ? <HargaLs awal={p.ls} satuan={mebeler ? p.satuan || 'bh' : undefined} tkdn={p.tkdn} onKembali={() => setKetik(null)} onSimpan={p.onHargaLs} /> : !sumber ? (
          <>
            {p.sekarang && (
              <div className="popover-kepala">
                <span className="grow min-w-0 text-xs">Dipakai: <strong>{p.sekarang.uraian}</strong> ({p.sekarang.kode})</span>
                {p.onLihat && <button type="button" className="btn btn-sm" onClick={p.onLihat}>Lihat rincian</button>}
              </div>
            )}
            {p.onPersen && p.kategori === 'management' && (
              <button type="button" className="popover-pilihan" autoFocus onClick={() => setKetik('persen')}>
                <span className="grow"><strong className="block">Persen dari biaya fisik</strong><span className="popover-ket">Rupiahnya ikut berubah bila biaya fisik berubah</span></span>
                <ChevronRight {...IKON} />
              </button>
            )}
            {mebeler && tombolKetik}
            {SUMBER.map((s, i) => (
              <button key={s.kunci} type="button" className="popover-pilihan" autoFocus={i === 0 && !mebeler && !(p.onPersen && p.kategori === 'management')} onClick={() => { setSumber(s.kunci); setAktif(0) }}>
                <span className="grow"><strong className="block">{s.nama}</strong><span className="popover-ket">{s.ket}</span></span>
                <ChevronRight {...IKON} />
              </button>
            ))}
            {!mebeler && tombolKetik}
          </>
        ) : (
          <>
            <div className="popover-kepala">
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setSumber(null); setCari('') }}><ChevronLeft {...IKON} /> Kembali</button>
              <strong className="mr-auto">{judul}</strong>
            </div>
            <div className="p-2">
              <label className="label" htmlFor="pilih-analisa">Cari nama atau kode</label>
              <input id="pilih-analisa" className="input" autoFocus autoComplete="off" value={cari} role="combobox" aria-expanded={hasil.length > 0} aria-controls="pilih-analisa-daftar"
                aria-activedescendant={hasil[aktif] ? `pa-${hasil[aktif].id}` : undefined}
                onChange={(e) => { setCari(e.target.value); setAktif(0) }} onKeyDown={tombolCari} />
              {saran.length > 0 && <p className="form-ket mt-1">Mirip dengan "{p.uraian}"</p>}
            </div>
            <div role="listbox" id="pilih-analisa-daftar" aria-label={judul}>
              {hasil.map((a, i) => {
                const h = harga(a)
                return (
                  <button key={a.id} id={`pa-${a.id}`} type="button" role="option" aria-selected={i === aktif} className={`popover-pilihan${i === aktif ? ' is-active' : ''}`} onClick={() => p.onPilih(a)}>
                    <span className="grow min-w-0"><span className="block">{a.uraian}</span><span className="popover-ket">{a.kode}</span></span>
                    <span className="num whitespace-nowrap">{h === null ? <span className="belum-diisi">Harga belum lengkap</span> : `${angkaRupiah(h)} / ${satuanTampil(a.satuan)}`}</span>
                  </button>
                )
              })}
              {hasil.length === 0 && <p className="p-3 text-sm">{daftar.length ? 'Tidak ada yang cocok.' : `Belum ada ${judul?.toLowerCase()}.`}</p>}
            </div>
            <div className="popover-kaki">
              <span className="text-xs mr-auto">Tidak ada yang cocok?</span>
              <button type="button" className="btn btn-sm" onClick={() => p.onBuatBaru(cari.trim() || p.uraian)}><Plus {...IKON} /> Buat analisa baru</button>
            </div>
          </>
        )}
      </div>
    </Popover>
  )
}

/** Biaya manajemen: persennya diketik, rupiahnya dihitung dari biaya fisik. */
function PersenFisik(p: { awal?: Numerik | null; onKembali: () => void; onSimpan: (persen: string) => void }) {
  const [teks, setTeks] = useState(p.awal == null ? '' : teksPersenFisik(p.awal))
  const [galat, setGalat] = useState(false)
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); const x = bacaPersenFisik(teks); if (x) p.onSimpan(x); else { flushSync(() => setGalat(true)); fokusGalat(e.currentTarget) } }}>
      <div className="popover-kepala">
        <button type="button" className="btn btn-sm btn-ghost" onClick={p.onKembali}><ChevronLeft {...IKON} /> Kembali</button>
        <strong className="mr-auto">Persen dari biaya fisik</strong>
      </div>
      <div className="p-3 space-y-3">
        <div>
          <label className="label" htmlFor="pf-persen">Persen (%)</label>
          <input id="pf-persen" className="input num" inputMode="decimal" autoComplete="off" autoFocus value={teks} placeholder="Mis. 2,07" aria-invalid={galat} aria-describedby={galat ? 'pf-persen-g' : 'pf-persen-k'}
            onChange={(e) => { setTeks(e.target.value); setGalat(false) }} />
          {galat ? <p id="pf-persen-g" className="field-error">Isi angka lebih dari 0 sampai 100</p>
            : <p id="pf-persen-k" className="form-ket mt-1">Biaya fisik = jumlah semua bangunan selain Management dan Mebeler, tanpa PPN.</p>}
        </div>
        <div className="flex justify-end"><button type="submit" className="btn btn-primary">Pakai persen ini</button></div>
      </div>
    </form>
  )
}

function HargaLs(p: { awal?: { harga: number; tkdn: string }; /** Terisi = mebeler, satuannya bisa dipilih. */ satuan?: string; tkdn: boolean; onKembali: () => void; onSimpan: (harga: number, tkdn: string | null, satuan?: string) => void }) {
  const mebeler = p.satuan !== undefined
  const [satuan, setSatuan] = useState(p.satuan ?? '')
  const [harga, setHarga] = useState(p.awal?.harga ? String(p.awal.harga) : '')
  const [tkdn, setTkdn] = useState(p.awal?.tkdn ?? '')
  const [galat, setGalat] = useState<{ harga?: string; tkdn?: string; satuan?: string }>({})
  const form = useRef<HTMLFormElement>(null)
  const simpan = () => {
    const n = parseRupiah(harga)
    const t = bacaPersenTkdn(tkdn)
    const kurangSatuan = mebeler && !satuan.trim()
    if (!n || t === undefined || kurangSatuan) {
      flushSync(() => setGalat({ satuan: kurangSatuan ? 'Pilih satuannya' : undefined, harga: n ? undefined : 'Isi harga lebih dari 0', tkdn: t === undefined ? 'Isi angka 0 sampai 100' : undefined }))
      if (kurangSatuan) document.getElementById('ls-satuan')?.focus()
      else fokusGalat(form.current)
      return
    }
    p.onSimpan(n, t, mebeler ? satuan.trim() : undefined)
  }
  return (
    <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); simpan() }}>
      <div className="popover-kepala">
        <button type="button" className="btn btn-sm btn-ghost" onClick={p.onKembali}><ChevronLeft {...IKON} /> Kembali</button>
        <strong className="mr-auto">{mebeler ? 'Harga mebeler' : 'Harga lumpsum'}</strong>
      </div>
      <div className="p-3 space-y-3">
        {mebeler && (
          <div>
            <label className="label" htmlFor="ls-satuan">Satuan</label>
            <PilihSatuan id="ls-satuan" jenis="pekerjaan" value={satuan} onChange={(v) => { setSatuan(v); setGalat({}) }} />
            {galat.satuan && <p className="field-error">{galat.satuan}</p>}
          </div>
        )}
        <div>
          <label className="label" htmlFor="ls-harga">{mebeler ? `Harga per ${satuan ? satuanTampil(satuan) : 'satuan'}` : 'Harga untuk 1 Ls'}</label>
          <InputRupiah id="ls-harga" autoFocus value={harga} aria-invalid={!!galat.harga} aria-describedby={galat.harga ? 'ls-harga-g' : undefined} onChange={(e) => { setHarga(e.target.value); setGalat({}) }} />
          {galat.harga && <p id="ls-harga-g" className="field-error">{galat.harga}</p>}
        </div>
        {p.tkdn && (
          <div>
            <label className="label" htmlFor="ls-tkdn">TKDN (%), boleh dikosongkan</label>
            <input id="ls-tkdn" className="input num" inputMode="decimal" autoComplete="off" value={tkdn} aria-invalid={!!galat.tkdn} aria-describedby={galat.tkdn ? 'ls-tkdn-g' : undefined} onChange={(e) => { setTkdn(e.target.value); setGalat({}) }} />
            {galat.tkdn && <p id="ls-tkdn-g" className="field-error">{galat.tkdn}</p>}
          </div>
        )}
        <div className="flex justify-end"><button type="submit" className="btn btn-primary">Pakai harga ini</button></div>
      </div>
    </form>
  )
}
