import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { JenisSumberDaya, SumberDaya } from '../../lib/db-types'
import { formatRupiah, parseRupiah } from '../../lib/format'
import { hargaSatuanAhsp, type Komponen } from './ahsp-core'
import { formatDes, keTeksDb, parseDes, parseDesKetik } from './desimal'
import { parseAhsp, parseSumberDaya } from './excel-core'
import { PanelImpor } from './PanelImpor'
import {
  imporAhsp, imporSumberDaya, simpanAhsp, simpanHargaDasar, useAhsp, useBolehKelolaPustaka, useDaerahTahun,
  useHargaDasar, useSumberDaya, type AhspLengkap,
} from './api-pustaka'

const LABEL_JENIS: Record<JenisSumberDaya, string> = { bahan: 'Bahan', upah: 'Upah', alat: 'Alat' }

export function HalamanPustaka() {
  const qc = useQueryClient()
  const boleh = useBolehKelolaPustaka()
  const qDt = useDaerahTahun()
  const [daerah, setDaerah] = useState('')
  const [tahun, setTahun] = useState(new Date().getFullYear())
  const [tab, setTab] = useState<'sd' | 'ahsp'>('sd')

  useEffect(() => {
    const pertama = qDt.data?.[0]
    if (pertama && !daerah) {
      setDaerah(pertama.daerah)
      setTahun(pertama.tahun)
    }
  }, [qDt.data, daerah])

  const qSd = useSumberDaya()
  const qH = useHargaDasar(daerah, tahun)
  const qA = useAhsp()
  const harga = useMemo(() => new Map((qH.data ?? []).map((h) => [h.sumber_daya_id, BigInt(h.harga)])), [qH.data])
  // RAB draf memakai harga & koefisien pustaka: ikut disegarkan supaya total (dan konfirmasi pengesahan) tidak basi.
  const segarkan = () => qc.invalidateQueries({ predicate: (q) => ['sumber_daya', 'harga_dasar', 'ahsp', 'rab'].includes(String(q.queryKey[0])) })

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <h1 className="text-lg font-semibold mr-auto">Pustaka AHSP</h1>
        <div>
          <label className="label" htmlFor="pk-daerah">Daerah harga</label>
          <input id="pk-daerah" className="input" list="pk-daerah-list" value={daerah} onChange={(e) => setDaerah(e.target.value)} />
          <datalist id="pk-daerah-list">
            {[...new Set((qDt.data ?? []).map((d) => d.daerah))].map((d) => <option key={d} value={d} />)}
          </datalist>
        </div>
        <div>
          <label className="label" htmlFor="pk-tahun">Tahun</label>
          <input id="pk-tahun" className="input num w-24" inputMode="numeric" value={tahun}
            onChange={(e) => setTahun(Number(e.target.value.replace(/\D/g, '')) || 0)} />
        </div>
      </div>

      <div role="tablist" className="flex gap-2">
        <button role="tab" type="button" aria-selected={tab === 'sd'} className={`seg-btn${tab === 'sd' ? ' is-active' : ''}`} onClick={() => setTab('sd')}>Sumber daya &amp; harga</button>
        <button role="tab" type="button" aria-selected={tab === 'ahsp'} className={`seg-btn${tab === 'ahsp' ? ' is-active' : ''}`} onClick={() => setTab('ahsp')}>AHSP</button>
      </div>

      {tab === 'sd' ? (
        <TabSumberDaya sd={qSd.data ?? []} harga={harga} boleh={boleh} daerah={daerah} tahun={tahun} segarkan={segarkan} />
      ) : (
        <TabAhsp ahsp={qA.data ?? []} sd={qSd.data ?? []} harga={harga} boleh={boleh} segarkan={segarkan} />
      )}
    </section>
  )
}

function TabSumberDaya(p: { sd: SumberDaya[]; harga: Map<string, bigint>; boleh: boolean; daerah: string; tahun: number; segarkan: () => void }) {
  const [galat, setGalat] = useState<string | null>(null)
  const [baru, setBaru] = useState({ kode: '', nama: '', jenis: 'bahan' as JenisSumberDaya, satuan: '', harga: '' })
  const [tambah, setTambah] = useState(false)
  const siapDaerah = !!p.daerah.trim() && p.tahun >= 2000

  async function ubahHarga(s: SumberDaya, teks: string) {
    const n = parseRupiah(teks)
    if (n === null) return setGalat(`Harga ${s.kode} tidak terbaca`)
    setGalat(null)
    try {
      await simpanHargaDasar(s.id, p.daerah.trim(), p.tahun, BigInt(n))
      p.segarkan()
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan harga')
    }
  }

  async function simpanBaru() {
    const n = parseRupiah(baru.harga)
    if (!baru.kode.trim() || !baru.nama.trim() || !baru.satuan.trim() || n === null) return setGalat('Lengkapi kode, uraian, satuan, dan harga')
    try {
      await imporSumberDaya([{ kode: baru.kode.trim(), nama: baru.nama.trim(), jenis: baru.jenis, satuan: baru.satuan.trim(), harga: BigInt(n) }], p.daerah.trim(), p.tahun)
      setBaru({ kode: '', nama: '', jenis: 'bahan', satuan: '', harga: '' })
      setTambah(false)
      setGalat(null)
      p.segarkan()
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan')
    }
  }

  return (
    <div className="card space-y-3">
      {p.boleh && siapDaerah && (
        <PanelImpor label="sumber daya" sheet="SUMBER_DAYA" parse={parseSumberDaya}
          ringkasan={(d) => `${d.length} sumber daya (${p.daerah} ${p.tahun})`}
          simpan={async (d) => { await imporSumberDaya(d, p.daerah.trim(), p.tahun); p.segarkan() }} />
      )}
      {!siapDaerah && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Isi daerah dan tahun harga dulu.</p>}
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: 'var(--bg-table-head)' }}>
              <th className="p-2 text-left">Kode</th><th className="p-2 text-left">Uraian</th><th className="p-2">Jenis</th>
              <th className="p-2">Satuan</th><th className="p-2 text-right">Harga {p.daerah} {p.tahun}</th>
            </tr>
          </thead>
          <tbody>
            {p.sd.map((s) => {
              const h = p.harga.get(s.id)
              return (
                <tr key={s.id} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                  <td className="p-2">{s.kode}</td>
                  <td className="p-2" style={{ overflowWrap: 'anywhere' }}>{s.nama}</td>
                  <td className="p-2 text-center"><span className="badge">{LABEL_JENIS[s.jenis]}</span></td>
                  <td className="p-2 text-center">{s.satuan}</td>
                  <td className="p-2 num">
                    {p.boleh && siapDaerah ? (
                      <input key={`${s.id}|${p.daerah}|${p.tahun}|${h ?? ''}`} aria-label={`Harga ${s.kode}`} className="input num w-36" inputMode="numeric"
                        defaultValue={h === undefined ? '' : h.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}
                        placeholder="Belum ada"
                        onBlur={(e) => { if (e.target.value.trim() && e.target.value !== e.target.defaultValue) void ubahHarga(s, e.target.value) }} />
                    ) : h === undefined ? <span className="badge warn">Belum ada</span> : formatRupiah(Number(h))}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {p.boleh && siapDaerah && (tambah ? (
        <div className="grid gap-2 sm:grid-cols-6 items-end">
          <div><label className="label" htmlFor="sd-kode">Kode</label><input id="sd-kode" className="input" value={baru.kode} onChange={(e) => setBaru({ ...baru, kode: e.target.value })} /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="sd-nama">Uraian</label><input id="sd-nama" className="input" value={baru.nama} onChange={(e) => setBaru({ ...baru, nama: e.target.value })} /></div>
          <div><label className="label" htmlFor="sd-jenis">Jenis</label>
            <select id="sd-jenis" className="input" value={baru.jenis} onChange={(e) => setBaru({ ...baru, jenis: e.target.value as JenisSumberDaya })}>
              <option value="bahan">Bahan</option><option value="upah">Upah</option><option value="alat">Alat</option>
            </select></div>
          <div><label className="label" htmlFor="sd-satuan">Satuan</label><input id="sd-satuan" className="input" value={baru.satuan} onChange={(e) => setBaru({ ...baru, satuan: e.target.value })} /></div>
          <div><label className="label" htmlFor="sd-harga">Harga</label><input id="sd-harga" className="input num" inputMode="numeric" value={baru.harga} onChange={(e) => setBaru({ ...baru, harga: e.target.value })} /></div>
          <div className="sm:col-span-6 flex gap-2 justify-end">
            <button type="button" className="btn" onClick={() => setTambah(false)}>Batal</button>
            <button type="button" className="btn btn-primary" onClick={() => void simpanBaru()}>Simpan sumber daya</button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-sm" onClick={() => setTambah(true)}>Tambah sumber daya</button>
      ))}
    </div>
  )
}

function komponenAhsp(a: AhspLengkap, sd: Map<string, SumberDaya>, harga: Map<string, bigint>): Komponen[] {
  return a.komponen.flatMap((k) => {
    const s = sd.get(k.sumber_daya_id)
    if (!s) return []
    return [{ sumber_daya_id: s.id, kode: s.kode, nama: s.nama, jenis: s.jenis, satuan: s.satuan, koefisien: parseDes(k.koefisien)!, harga: harga.get(s.id) ?? null }]
  })
}

function TabAhsp(p: { ahsp: AhspLengkap[]; sd: SumberDaya[]; harga: Map<string, bigint>; boleh: boolean; segarkan: () => void }) {
  const [cari, setCari] = useState('')
  const [buka, setBuka] = useState<string | null>(null)
  const [ubah, setUbah] = useState<AhspLengkap | 'baru' | null>(null)
  const peta = useMemo(() => new Map(p.sd.map((s) => [s.id, s])), [p.sd])
  const kodeSd = useMemo(() => new Set(p.sd.map((s) => s.kode)), [p.sd])
  const q = cari.trim().toLowerCase()
  const tampil = p.ahsp.filter((a) => !q || a.kode.toLowerCase().includes(q) || a.uraian.toLowerCase().includes(q))

  return (
    <div className="card space-y-3">
      {p.boleh && (
        <PanelImpor label="AHSP" sheet="AHSP" parse={(rows) => parseAhsp(rows, kodeSd)} ringkasan={(d) => `${d.length} AHSP`}
          simpan={async (d) => { await imporAhsp(d); p.segarkan() }} />
      )}
      <div className="flex flex-wrap gap-2 items-end">
        <div className="grow">
          <label className="label" htmlFor="cari-ahsp">Cari AHSP</label>
          <input id="cari-ahsp" className="input" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Kode atau uraian" />
        </div>
        {p.boleh && <button type="button" className="btn" onClick={() => setUbah('baru')}>Tambah AHSP</button>}
      </div>
      {ubah && (
        <FormAhsp awal={ubah === 'baru' ? null : ubah} sd={p.sd} onBatal={() => setUbah(null)}
          onSimpan={async (a) => { await simpanAhsp(a); setUbah(null); p.segarkan() }} />
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: 'var(--bg-table-head)' }}>
              <th className="p-2 text-left">Kode</th><th className="p-2 text-left">Uraian</th><th className="p-2">Satuan</th><th className="p-2 text-right">Harga satuan</th>
            </tr>
          </thead>
          <tbody>
            {tampil.map((a) => {
              const k = komponenAhsp(a, peta, p.harga)
              const hs = hargaSatuanAhsp(k)
              const terbuka = buka === a.id
              return [
                <tr key={a.id} aria-label={`${a.kode} ${a.uraian}`} className="cursor-pointer" style={{ borderTop: '1px solid var(--border-subtle)' }}
                  onClick={() => setBuka(terbuka ? null : a.id)}>
                  <td className="p-2">{a.kode}</td>
                  <td className="p-2" style={{ overflowWrap: 'anywhere' }}>{a.uraian}</td>
                  <td className="p-2 text-center">{a.satuan}</td>
                  <td className="p-2 num">
                    {hs.harga === null ? <span className="badge warn">Harga belum lengkap: {hs.kurang.join(', ')}</span> : formatRupiah(Number(hs.harga))}
                  </td>
                </tr>,
                terbuka && (
                  <tr key={`${a.id}-detail`}>
                    <td colSpan={4} className="p-2">
                      <table className="w-full text-xs">
                        <tbody>
                          {k.map((x) => (
                            <tr key={x.sumber_daya_id}>
                              <td className="p-1">{x.kode}</td><td className="p-1">{x.nama}</td>
                              <td className="p-1 num">{formatDes(x.koefisien)} {x.satuan}</td>
                              <td className="p-1 num">{x.harga === null ? '—' : formatRupiah(Number(x.harga))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {p.boleh && <button type="button" className="btn btn-sm mt-2" onClick={(e) => { e.stopPropagation(); setUbah(a) }}>Ubah AHSP</button>}
                    </td>
                  </tr>
                ),
              ]
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

type KomponenForm = { kode_sumber_daya: string; koefisien: string }

function FormAhsp(p: {
  awal: AhspLengkap | null
  sd: SumberDaya[]
  onBatal: () => void
  onSimpan: (a: { kode: string; uraian: string; satuan: string; komponen: KomponenForm[] }) => Promise<void>
}) {
  const kodeDari = (id: string) => p.sd.find((s) => s.id === id)?.kode ?? ''
  const [kode, setKode] = useState(p.awal?.kode ?? '')
  const [uraian, setUraian] = useState(p.awal?.uraian ?? '')
  const [satuan, setSatuan] = useState(p.awal?.satuan ?? '')
  const [komp, setKomp] = useState<KomponenForm[]>(
    p.awal?.komponen.map((k) => ({ kode_sumber_daya: kodeDari(k.sumber_daya_id), koefisien: formatDes(parseDes(k.koefisien)!, 6) })) ?? [{ kode_sumber_daya: '', koefisien: '' }],
  )
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)

  async function simpan() {
    const isi = komp.filter((k) => k.kode_sumber_daya || k.koefisien)
    const salah = isi.find((k) => !k.kode_sumber_daya || (parseDesKetik(k.koefisien) ?? 0n) <= 0n)
    if (!kode.trim() || !uraian.trim() || !satuan.trim()) return setGalat('Lengkapi kode, uraian, dan satuan')
    if (!isi.length || salah) return setGalat('Setiap komponen perlu sumber daya dan koefisien lebih dari 0')
    if (new Set(isi.map((k) => k.kode_sumber_daya)).size !== isi.length) return setGalat('Sumber daya tidak boleh ganda')
    setProses(true)
    try {
      await p.onSimpan({
        kode: kode.trim(), uraian: uraian.trim(), satuan: satuan.trim(),
        komponen: isi.map((k) => ({ kode_sumber_daya: k.kode_sumber_daya, koefisien: keTeksDb(parseDesKetik(k.koefisien)!) })),
      })
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan')
    } finally {
      setProses(false)
    }
  }

  return (
    <div className="list-row space-y-2">
      <div className="grid gap-2 sm:grid-cols-4">
        <div><label className="label" htmlFor="ah-kode">Kode</label><input id="ah-kode" className="input" value={kode} readOnly={!!p.awal} onChange={(e) => setKode(e.target.value)} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="ah-uraian">Uraian</label><input id="ah-uraian" className="input" value={uraian} onChange={(e) => setUraian(e.target.value)} /></div>
        <div><label className="label" htmlFor="ah-satuan">Satuan</label><input id="ah-satuan" className="input" value={satuan} onChange={(e) => setSatuan(e.target.value)} /></div>
      </div>
      {komp.map((k, i) => (
        <div key={i} className="grid gap-2 grid-cols-[1fr_8rem_auto] items-end">
          <div>
            <label className="label" htmlFor={`ah-sd-${i}`}>Sumber daya</label>
            <select id={`ah-sd-${i}`} className="input" value={k.kode_sumber_daya}
              onChange={(e) => setKomp(komp.map((x, j) => (j === i ? { ...x, kode_sumber_daya: e.target.value } : x)))}>
              <option value="">Pilih</option>
              {p.sd.map((s) => <option key={s.id} value={s.kode}>{s.kode} · {s.nama} ({s.satuan})</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor={`ah-koef-${i}`}>Koefisien</label>
            <input id={`ah-koef-${i}`} className="input num" inputMode="decimal" value={k.koefisien}
              onChange={(e) => setKomp(komp.map((x, j) => (j === i ? { ...x, koefisien: e.target.value } : x)))} />
          </div>
          <button type="button" className="btn btn-icon btn-ghost btn-danger" aria-label="Hapus komponen"
            onClick={() => setKomp(komp.length > 1 ? komp.filter((_, j) => j !== i) : [{ kode_sumber_daya: '', koefisien: '' }])}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-sm" onClick={() => setKomp([...komp, { kode_sumber_daya: '', koefisien: '' }])}>Tambah komponen</button>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="flex gap-2 justify-end">
        <button type="button" className="btn" onClick={p.onBatal}>Batal</button>
        <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan…' : 'Simpan AHSP'}</button>
      </div>
    </div>
  )
}
