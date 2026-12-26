// Panel cetak per peran ala RumpakaSupervisor: tab jenis laporan, periode (mingguan boleh beberapa minggu sekaligus),
// kelompok "Isi bundel PDF", ukuran & arah kertas, pratinjau per lembar dengan centang "Ikut cetak", lalu satu tombol Cetak PDF.
import { lengkapDulu } from '../../layout/arahkan'
import { Fragment, memo, useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { GalatMuat } from '../../layout/GalatMuat'
import { useSesi } from '../../auth/useSesi'
import { formatTanggal } from '../../lib/format'
import { useIntip } from '../../layout/intip'
import { useCco } from '../cco/api-cco'
import { AreaCetak, cetakArea } from '../dokumen/AreaCetak'
import { daftarTabCetak, dokumenTab, LABEL_TAB_CETAK, lembarTerpilih, PERIODE_TAB, pilihanBundel, type TabCetak } from '../dokumen/cetak-core'
import { KERTAS, KODE_KERTAS, kodeKertas, type ArahKertas, type KodeKertas, type UkuranKertas } from '../dokumen/kertas-core'
import { MasterTtd } from '../dokumen/MasterTtd'
import { namaFileDokumen } from '../dokumen/nama-file'
import { IsiBundel } from '../dokumen/HalamanBundel'
import { PanelDokumenSekolah } from '../dokumen-sekolah/PanelDokumenSekolah'
import { useKerusakan } from '../perencanaan/api-kerusakan'
import { useFormKerusakan } from '../perencanaan/api-form-kerusakan'
import { useProyek } from '../proyek/api'
import { tanggalSelesai } from '../proyek/proyek-core'
import { useJabatan } from '../tim/useJabatan'
import { TombolEksporRab } from '../ahsp-rab/TombolEksporRab'
import { usePengawasan } from './api-pengawasan'
import { PilihMinggu } from './PilihMinggu'
import { daftarBulan, jumlahMinggu, mingguKe } from './progres-core'
import { MintaTanggalMulai } from '../proyek/MintaTanggalMulai'
import { hariIniIso } from './ringkas'

export { daftarBulan } from './progres-core'

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const namaBulan = (b: string) => { const [y, m] = b.split('-').map(Number); return `${BULAN[m - 1]} ${y}` }

const ARAH: [ArahKertas, string][] = [['auto', 'Ikut lembar'], ['p', 'Potret'], ['l', 'Lanskap']]

/** Isi satu lembar; di-memo supaya mencentang lembar lain tidak menghitung ulang semua dokumen. */
const IsiLembar = memo(function IsiLembar({ proyekId, path, ukuran, arah, tetap }: { proyekId: string; path: string; ukuran: UkuranKertas; arah: ArahKertas; tetap?: KodeKertas }) {
  const kertas = useCallback((o: 'portrait' | 'landscape') => tetap ?? kodeKertas(o, ukuran, arah), [ukuran, arah, tetap])
  return <IsiBundel proyekId={proyekId} path={[path]} kertas={kertas} />
})

export function HalamanLaporan() {
  const { id } = useParams()
  const proyekId = id!
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const [intip] = useIntip()
  const qP = useProyek(proyekId)
  const qG = usePengawasan(proyekId)
  const qC = useCco(proyekId)
  const qK = useKerusakan(proyekId)
  const qF = useFormKerusakan(proyekId)
  const [tabPilih, setTab] = useState<TabCetak | null>(null)
  const [minggu, setMinggu] = useState<number[] | null>(null)
  const [bulan, setBulan] = useState('')
  const [tanggal, setTanggal] = useState('')
  const [centang, setCentang] = useState<Record<string, boolean>>({})
  const [ukuran, setUkuran] = useState<UkuranKertas>('a4')
  const [arah, setArah] = useState<ArahKertas>('auto')
  const [kertasLembar, setKertasLembar] = useState<Record<string, KodeKertas>>({})
  const [asli, setAsli] = useState(false)
  const [master, setMaster] = useState(false)
  const [tanpaCetak, setTanpaCetak] = useState<Set<string>>(new Set())
  if (qP.isLoading || qG.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat laporan" />
  if (!qP.data || !qG.data) return <GalatMuat teks="Data tidak bisa dimuat." />

  const p = qP.data.proyek
  const tabs = daftarTabCetak({ teamLeader: !!pengguna?.team_leader, jabatan, intip })
  const tab = tabPilih && tabs.includes(tabPilih) ? tabPilih : tabs[0]
  const mulai = p.tanggal_mulai
  const n = jumlahMinggu(p.durasi_hari ?? 120)
  const sampai = mulai ? Math.min(n, Math.max(1, mingguKe(mulai, hariIniIso()))) : 0
  const bulanList = mulai ? daftarBulan(mulai, tanggalSelesai(mulai, p.durasi_hari ?? 120)) : []
  const harian = [...qG.data.harian].sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  const periode = {
    tanggal: tanggal || harian[0]?.tanggal || '',
    minggu: mulai ? (minggu ?? [sampai || 1]) : [],
    bulan: bulan || bulanList[0] || '',
    cco: (qC.data?.cco ?? []).map((c) => ({ id: c.id, nomor: c.nomor, status: c.status })),
    tanggalMulai: mulai,
    jumlahMinggu: n,
    harian: harian.map((h) => h.tanggal),
  }
  const dok = tab ? dokumenTab(tab, periode, { kerusakan: (qF.data ?? []).map((f) => ({ id: f.id, label: `${f.identitas.nama_bangunan || 'bangunan'} lantai ${f.lantai}` })), kerusakanLama: (qK.data?.length ?? 0) > 0 }) : []
  const pilihan = pilihanBundel(dok)
  const kunciPilihan = pilihan.flatMap((g) => g.pilihan.map((x) => x.kunci))
  const lembar = tab ? lembarTerpilih(tab, dok, centang) : []
  const aktif = new Set(lembar.map((d) => d.kunci))
  const jenisPeriode = tab ? PERIODE_TAB[tab] : undefined
  const ubahCentang = (kunci: string[], ya: boolean) => setCentang((c) => ({ ...c, ...Object.fromEntries(kunci.map((k) => [`${tab}|${k}`, ya])) }))
  const pilihanAwal = () => setCentang((c) => Object.fromEntries(Object.entries(c).filter(([k]) => !k.startsWith(`${tab}|`))))
  const ikut = lembar.filter((d) => !tanpaCetak.has(d.id))
  const ubahIkut = (id: string, ya: boolean) => { const s = new Set(tanpaCetak); if (ya) s.delete(id); else s.add(id); setTanpaCetak(s) }
  const ubahKertas = (id: string, k: KodeKertas | '') => setKertasLembar((x) => { const { [id]: _, ...sisa } = x; return k ? { ...sisa, [id]: k } : sisa })
  const judulBerkas = namaFileDokumen(`Bundel ${tab ? LABEL_TAB_CETAK[tab] : 'Dokumen'}`, p.nama_sekolah,
    jenisPeriode === 'minggu' && periode.minggu.length ? `Minggu ${periode.minggu.join(' ')}` : undefined).replace(/\.pdf$/, '')

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Cetak dokumen</h1>
      </div>
      {!tabs.length && <p className="list-row text-sm" role="status">Anda belum ditugaskan di proyek ini. Nyalakan "Intip pekerjaan peran lain" untuk melihat dokumen.</p>}
      <div role="tablist" aria-label="Jenis laporan" className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t} role="tab" type="button" aria-selected={tab === t} className={`seg-btn${tab === t ? ' is-active' : ''}`}
            onClick={() => { setTab(t); setTanpaCetak(new Set()); setKertasLembar({}) }}>{LABEL_TAB_CETAK[t]}</button>
        ))}
      </div>

      {tab === 'surat' && <PanelDokumenSekolah proyekId={proyekId} />}

      {tab && (
        <div className="card space-y-3">
          {jenisPeriode === 'tanggal' && (harian.length === 0
            ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada laporan harian.</p>
            : (
              <div className="max-w-xs"><label className="label" htmlFor="lp-tanggal">Tanggal</label>
                <select id="lp-tanggal" className="input" value={periode.tanggal} onChange={(e) => setTanggal(e.target.value)}>
                  {harian.map((h) => <option key={h.id} value={h.tanggal}>{formatTanggal(h.tanggal)}</option>)}
                </select></div>
            ))}
          {jenisPeriode === 'minggu' && (mulai ? (
            <PilihMinggu mulai={mulai} jumlah={n} sekarang={sampai} pilih={periode.minggu} onUbah={setMinggu} />
          ) : <MintaTanggalMulai proyekId={proyekId} supaya="laporan mingguan bisa dibuat" />)}
          {jenisPeriode === 'bulan' && (mulai ? (
            <div className="max-w-xs"><label className="label" htmlFor="lp-bulan">Bulan</label>
              <select id="lp-bulan" className="input" value={periode.bulan} onChange={(e) => setBulan(e.target.value)}>
                {bulanList.map((b) => <option key={b} value={b}>{namaBulan(b)}</option>)}
              </select></div>
          ) : <MintaTanggalMulai proyekId={proyekId} supaya="laporan bulanan bisa dibuat" />)}

          <details open className="grup-form">
            <summary className="flex flex-wrap items-center gap-2 cursor-pointer">
              <span className="font-semibold">Isi bundel PDF</span>
              <span className="badge num">{aktif.size}/{kunciPilihan.length} dipilih</span>
              <span className="form-ket">Ketuk untuk melipat</span>
            </summary>
            <div role="group" aria-label="Isi bundel PDF" className="space-y-2 mt-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="form-ket mr-auto">Centang dokumen yang ikut di bundel; pratinjaunya langsung tampil di bawah. Judul, surat, dan catatan bisa diketik langsung di kertas.</span>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => ubahCentang(kunciPilihan, true)}>Centang semua</button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => ubahCentang(kunciPilihan, false)}>Kosongkan</button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={pilihanAwal}>Pilihan awal</button>
              </div>
              {dok.length === 0 && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada dokumen untuk periode ini.</p>}
              {pilihan.map((g) => (
                <div key={g.grup} role="group" aria-label={g.grup} className="space-y-1">
                  <p className="label">{g.grup}</p>
                  <div className="flex flex-wrap gap-2">
                    {g.pilihan.map((x) => (
                      <label key={x.kunci} className={`chip-pilih${aktif.has(x.kunci) ? ' is-active' : ''}`}>
                        <input type="checkbox" checked={aktif.has(x.kunci)} onChange={(e) => ubahCentang([x.kunci], e.target.checked)} />
                        {x.label}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </details>

          <div className="flex flex-wrap items-center gap-2">
            {tab === 'perencanaan' && <TombolEksporRab proyekId={proyekId} jadwal={qG.data.jadwal} tanggalMulai={p.tanggal_mulai} durasiHari={p.durasi_hari} />}
            {tab === 'keuangan' && <Link to={`/proyek/${proyekId}/keuangan/cetak`} className="btn btn-sm btn-ghost">Kuitansi, bukti &amp; transport</Link>}
            {tab === 'keuangan' && <Link to={`/proyek/${proyekId}/pbj`} className="btn btn-sm btn-ghost">Dokumen PBJ</Link>}
            <button type="button" className="btn ml-auto" onClick={() => setMaster(true)}>Master TTD</button>
            <button type="button" className="btn btn-primary" onClick={() => {
              if (lengkapDulu([!dok.length, 'Belum ada dokumen untuk periode ini.', '[aria-label="Isi bundel PDF"]'],
                [!ikut.length, 'Centang dulu minimal satu dokumen yang mau dicetak', ['[aria-label="Isi bundel PDF"] .chip-pilih', '[aria-label^="Ikut cetak"]'], { salahSatu: true }])) void cetakArea(judulBerkas)
            }}>Cetak PDF</button>
          </div>
        </div>
      )}

      {tab && lembar.length > 0 && (
        <>
          <div className="no-print card flex flex-wrap items-end gap-3 text-sm">
            <span className="mr-auto num self-center">{`${ikut.length} dari ${lembar.length} lembar ikut dicetak`}</span>
            <div><label className="label" htmlFor="lp-kertas">Kertas</label>
              <select id="lp-kertas" className="input" value={ukuran} onChange={(e) => setUkuran(e.target.value as UkuranKertas)}>
                <option value="a4">A4</option><option value="f4">F4</option>
              </select></div>
            <div><label className="label" htmlFor="lp-arah">Arah</label>
              <select id="lp-arah" className="input" value={arah} onChange={(e) => setArah(e.target.value as ArahKertas)}>
                {ARAH.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select></div>
            <button type="button" className="btn btn-sm btn-ghost" aria-label="Centang semua lembar" onClick={() => setTanpaCetak(new Set())}>Centang semua</button>
            <button type="button" className="btn btn-sm btn-ghost" aria-label="Lepas semua lembar" onClick={() => setTanpaCetak(new Set(lembar.map((d) => d.id)))}>Lepas semua</button>
            <button type="button" className={`seg-btn lg:hidden${asli ? ' is-active' : ''}`} aria-pressed={asli} onClick={() => setAsli(!asli)}>Ukuran asli</button>
          </div>
          <AreaCetak keterangan={p.nama_sekolah} asli={asli}>
            {lembar.map((d, i) => {
              const ya = !tanpaCetak.has(d.id)
              return (
                <Fragment key={d.id}>
                  <div className="no-print lembar-kepala flex flex-wrap items-center gap-2">
                    <span className="text-xs num">{`Lembar ${i + 1}/${lembar.length}`}</span>
                    <span className="text-sm font-semibold mr-auto">{d.judul}</span>
                    <select className="input w-auto" aria-label={`Kertas ${d.judul}`} value={kertasLembar[d.id] ?? ''} onChange={(e) => ubahKertas(d.id, e.target.value as KodeKertas | '')}>
                      <option value="">Kertas: ikut atas</option>
                      {KODE_KERTAS.map((k) => <option key={k} value={k}>{KERTAS[k].label}</option>)}
                    </select>
                    <Link to={`/proyek/${proyekId}/${d.path}`} className="btn btn-sm btn-ghost" aria-label={`Buka ${d.judul}`}>Buka</Link>
                    <label className="inline-flex items-center gap-1 text-sm">
                      <input type="checkbox" aria-label={`Ikut cetak ${d.judul}`} checked={ya} onChange={(e) => ubahIkut(d.id, e.target.checked)} /> Ikut cetak
                    </label>
                  </div>
                  <div className={ya ? 'lembar-cetak' : 'lembar-lewat no-print'}>
                    {/* Sampul selalu potret, kecuali kertasnya dipilih sendiri */}
                    <IsiLembar proyekId={proyekId} path={d.path} ukuran={ukuran} arah={d.kunci === 'sampul' ? 'auto' : arah} tetap={kertasLembar[d.id]} />
                  </div>
                </Fragment>
              )
            })}
          </AreaCetak>
        </>
      )}
      {master && <MasterTtd proyekId={proyekId} onTutup={() => setMaster(false)} />}
    </section>
  )
}
