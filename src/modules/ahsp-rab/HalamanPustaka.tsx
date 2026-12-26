import { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { lengkapDulu } from '../../layout/arahkan'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { Pustaka } from '../../lib/db-types'
import { AnalisaTerpakai } from './AnalisaTerpakai'
import { TabAhsp } from './TabAhsp'
import { TabMaterialUpah } from './TabMaterialUpah'
import {
  buatPustaka, useAhsp, useBolehKelolaPustaka, useDaerahTahun,
  useHargaDasar, usePustaka, useSumberDaya,
} from './api-pustaka'

const KUNCI_TKDN = 'analisa-tampil-tkdn'
const bacaTampilTkdn = () => { try { return localStorage.getItem(KUNCI_TKDN) === '1' } catch { return false } }

const segarkanPustaka = (qc: ReturnType<typeof useQueryClient>) =>
  // RAB draf memakai harga & koefisien pustaka: ikut disegarkan supaya total (dan konfirmasi pengesahan) tidak basi.
  qc.invalidateQueries({ predicate: (q) => ['pustaka', 'sumber_daya', 'harga_dasar', 'ahsp', 'rab'].includes(String(q.queryKey[0])) })

/** /pustaka → daftar kumpulan analisa; /pustaka/:pustakaId → isi satu kumpulan. */
export function HalamanPustaka() {
  const { pustakaId } = useParams()
  return pustakaId ? <DetailPustaka pustakaId={pustakaId} /> : <DaftarPustaka />
}

/** Dari menu proyek (Analisa) tautan tetap di dalam proyek; dari menu utama di /pustaka. */
function useDasarPustaka() {
  const { id } = useParams()
  return id ? `/proyek/${id}/analisa` : '/pustaka'
}

/** Di dalam proyek: analisa yang dipakai RAB-nya dulu, lalu semua kumpulan. Di menu utama hanya kumpulan. */
function DaftarPustaka() {
  const { id: proyekId } = useParams()
  const dasar = useDasarPustaka()
  const qc = useQueryClient()
  const nav = useNavigate()
  const boleh = useBolehKelolaPustaka()
  const qP = usePustaka()
  const qSd = useSumberDaya()
  const qA = useAhsp()
  const daftar = [...(qP.data ?? [])].sort((a, b) => Number(a.jenis === 'custom') - Number(b.jenis === 'custom') || a.nama.localeCompare(b.nama))
  const hitung = (id: string, xs: { pustaka_id: string }[] | undefined) => (xs ?? []).filter((x) => x.pustaka_id === id).length
  return (
    <section className="space-y-4">
      <h1 className="text-lg font-semibold">{proyekId ? 'Analisa' : 'Master Analisa & Harga Satuan'}</h1>
      {proyekId && <h2 className="font-semibold">Dipakai di RAB</h2>}
      {proyekId && <AnalisaTerpakai key={proyekId} proyekId={proyekId} ahsp={qA.data} pustaka={daftar} />}
      {proyekId && <h2 className="font-semibold">Semua kumpulan analisa</h2>}
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
        Harga dasar upah, material, dan alat serta analisa harga satuannya. Setiap proyek memakai satu kumpulan analisa resmi; pekerjaan yang tidak ada di sana dibuatkan analisa custom.
      </p>
      {qP.isLoading && <div className="card animate-pulse h-20" aria-label="Memuat analisa" />}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {daftar.map((x) => (
          <Link key={x.id} to={`${dasar}/${x.id}`} className="list-row block space-y-1">
            <span className="flex items-start gap-2">
              <span className="font-semibold" style={{ overflowWrap: 'anywhere' }}>{x.jenis === 'custom' ? 'Analisa custom' : x.nama}</span>
              <span className={`badge ${x.jenis === 'custom' ? 'warn' : 'ok'} ml-auto`}>{x.jenis === 'custom' ? 'Custom' : 'Resmi'}</span>
            </span>
            <span className="block text-xs num" style={{ color: 'var(--text-secondary)' }}>
              {hitung(x.id, qA.data)} analisa, {hitung(x.id, qSd.data)} harga dasar
            </span>
            <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>
              {x.jenis === 'custom' ? 'Buatan kantor sendiri, dipakai bersama semua perencana. Harga mengikuti daerah dan tahun proyek.' : 'Dari pemerintah daerah.'}
            </span>
          </Link>
        ))}
      </div>
      {boleh && daftar.length > 0 && (
        <PustakaBaru kantorId={daftar[0].kantor_id} onDibuat={(x) => { void segarkanPustaka(qc); nav(`${dasar}/${x.id}`) }} />
      )}
    </section>
  )
}

function DetailPustaka({ pustakaId }: { pustakaId: string }) {
  const dasar = useDasarPustaka()
  const qc = useQueryClient()
  const boleh = useBolehKelolaPustaka()
  const qDt = useDaerahTahun()
  // Dari RAB: daerah, tahun, dan item yang harganya kurang sudah terisi
  const [sp] = useSearchParams()
  const [daerah, setDaerah] = useState(sp.get('daerah') ?? '')
  const [tahun, setTahun] = useState(Number(sp.get('tahun')) || new Date().getFullYear())
  const [tab, setTab] = useState<'sd' | 'ahsp'>('sd')
  const [tampilTkdn, setTampilTkdn] = useState(bacaTampilTkdn)
  const gantiTkdn = () => { const v = !tampilTkdn; setTampilTkdn(v); try { localStorage.setItem(KUNCI_TKDN, v ? '1' : '0') } catch { /* tetap berlaku di halaman ini */ } }
  const qP = usePustaka()
  const daftarPustaka = qP.data ?? []
  const pustaka = daftarPustaka.find((x) => x.id === pustakaId)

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
  const semuaSd = qSd.data ?? []
  const sdPustaka = useMemo(() => (qSd.data ?? []).filter((x) => x.pustaka_id === pustakaId), [qSd.data, pustakaId])
  const resmiId = useMemo(() => new Set((qP.data ?? []).filter((x) => x.jenis === 'acuan').map((x) => x.id)), [qP.data])
  const ahspPustaka = (qA.data ?? []).filter((x) => x.pustaka_id === pustaka?.id)
  const segarkan = () => segarkanPustaka(qc)
  // Kolomnya belum ada di database lama
  const adaTkdn = semuaSd.some((s) => s.tkdn_persen !== undefined)
  const tkdn = adaTkdn && tampilTkdn

  if (!qP.isLoading && !pustaka) {
    return (
      <section className="space-y-3">
        <p className="list-row text-sm" role="alert">Kumpulan analisa tidak ditemukan.</p>
        <Link to={dasar} className="btn btn-sm">Semua analisa</Link>
      </section>
    )
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto space-y-1">
          <Link to={dasar} className="btn btn-sm btn-ghost">Semua analisa</Link>
          <h1 className="text-lg font-semibold" style={{ overflowWrap: 'anywhere' }}>{pustaka ? (pustaka.jenis === 'custom' ? 'Analisa custom' : pustaka.nama) : 'Analisa'}</h1>
        </div>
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

      {pustaka && (
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          {pustaka.jenis === 'custom'
            ? 'Analisa buatan kantor untuk pekerjaan yang tidak ada di analisa resmi. Isinya boleh memakai harga dasar dari kumpulan mana pun.'
            : 'Analisa resmi dari pemerintah daerah. Setiap proyek memilih satu kumpulan analisa resmi di halaman RAB.'}
        </p>
      )}

      <div role="tablist" aria-label="Isi analisa" className="bilah-tab">
        <button role="tab" type="button" aria-selected={tab === 'sd'} className={`tab-garis${tab === 'sd' ? ' is-active' : ''}`} onClick={() => setTab('sd')}>Harga dasar</button>
        <button role="tab" type="button" aria-selected={tab === 'ahsp'} className={`tab-garis${tab === 'ahsp' ? ' is-active' : ''}`} onClick={() => setTab('ahsp')}>Analisa</button>
        {adaTkdn && (
          <span role="presentation" className="ml-auto flex items-center gap-2 text-sm">
            <button type="button" role="switch" aria-checked={tampilTkdn} aria-labelledby="pk-tkdn" className={`saklar${tampilTkdn ? ' is-on' : ''}`} onClick={gantiTkdn}><span /></button>
            <span id="pk-tkdn">Tampilkan TKDN</span>
          </span>
        )}
      </div>

      {!pustaka ? (
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Memuat analisa</p>
      ) : tab === 'sd' ? (
        <TabMaterialUpah cariAwal={sp.get('cari') ?? undefined} pustaka={pustaka} sd={sdPustaka} semuaSd={semuaSd} resmiId={resmiId} ahsp={qA.data ?? []} harga={harga} hargaSiap={!!qH.data && !qH.isPlaceholderData} boleh={boleh} daerah={daerah} tahun={tahun} tkdn={tkdn} segarkan={segarkan} />
      ) : (
        <TabAhsp pustaka={pustaka} ahsp={ahspPustaka} sd={semuaSd} harga={harga} boleh={boleh} daerah={daerah.trim()} tahun={tahun} tkdn={tkdn} segarkan={segarkan} />
      )}
    </section>
  )
}

function PustakaBaru({ kantorId, onDibuat }: { kantorId: string; onDibuat: (p: Pustaka) => void }) {
  const [buka, setBuka] = useState(false)
  const [nama, setNama] = useState('')
  const [galat, setGalat] = useState<string | null>(null)
  if (!buka) return <button type="button" className="btn btn-sm" onClick={() => setBuka(true)}>Tambah kumpulan analisa resmi</button>
  async function simpan() {
    if (!lengkapDulu([!nama.trim(), 'Nama wajib diisi, mis. SE 30/2025 Jawa Barat', '#pk-baru'])) return
    try {
      onDibuat(await buatPustaka(kantorId, nama.trim()))
      setBuka(false)
      setNama('')
      setGalat(null)
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal membuat kumpulan analisa')
    }
  }
  return (
    <div className="list-row flex flex-wrap items-end gap-2">
      <div className="grow">
        <label className="label" htmlFor="pk-baru">Nama kumpulan analisa resmi</label>
        <input id="pk-baru" className="input" value={nama} placeholder="SE 30/2025 Jawa Barat" onChange={(e) => setNama(e.target.value)} />
        {galat && <p className="field-error">{galat}</p>}
      </div>
      <button type="button" className="btn" onClick={() => setBuka(false)}>Batal</button>
      <button type="button" className="btn btn-primary" onClick={() => void simpan()}>Simpan</button>
    </div>
  )
}
