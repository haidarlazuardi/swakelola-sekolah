import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { formatTanggal } from '../../lib/format'
import { useRab } from '../ahsp-rab/api-rab'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import {
  bacaAntreanHarian, kirimAntreanHarian, LABEL_CUACA, simpanHarian, usePengawasan,
  type Cuaca, type DataPengawasan, type HarianKirim, type LaporanHarian,
} from './api-pengawasan'
import { JENIS_TENAGA, LABEL_TENAGA, mingguKe, type JenisTenaga } from './progres-core'
import { hariIniIso, num } from './ringkas'

const CUACA: Cuaca[] = ['cerah', 'berawan', 'hujan', 'hujan_lebat']

/** Jumlah laporan harian yang menunggu sinyal; ikut berubah saat antrean berubah. */
export function useAntreanHarian(): number {
  const [n, setN] = useState(() => bacaAntreanHarian().length)
  useEffect(() => {
    const segar = () => setN(bacaAntreanHarian().length)
    const kirim = () => void kirimAntreanHarian().then(segar)
    window.addEventListener('antrean-harian', segar)
    window.addEventListener('online', kirim)
    kirim()
    return () => {
      window.removeEventListener('antrean-harian', segar)
      window.removeEventListener('online', kirim)
    }
  }, [])
  return n
}

export function HalamanHarian() {
  const { id } = useParams()
  const proyekId = id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qG = usePengawasan(proyekId)
  const antre = useAntreanHarian()
  const [form, setForm] = useState<string | null>(null)
  const [pesan, setPesan] = useState<string | null>(null)
  const boleh = bisa({ teamLeader: !!pengguna?.team_leader, jabatan }, 'isi_harian') || !!pengguna?.team_leader

  if (qP.isLoading || qG.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat laporan harian" />
  if (!qP.data || !qG.data) return <p className="list-row text-sm" role="alert">Laporan harian tidak bisa dimuat.</p>
  const proyek = qP.data.proyek
  const data = qG.data
  const segarkan = () => qc.invalidateQueries({ queryKey: ['pengawasan', proyekId] })
  const urut = [...data.harian].sort((a, b) => b.tanggal.localeCompare(a.tanggal))

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Laporan harian · {proyek.nama_sekolah}</h1>
        {antre > 0 && <span className="badge warn" role="status">{antre} laporan menunggu sinyal</span>}
        <Link to={`/proyek/${proyekId}/laporan`} className="btn btn-sm btn-ghost">Cetak laporan</Link>
        <Link to={`/proyek/${proyekId}`} className="btn btn-sm">Kembali ke proyek</Link>
      </div>
      {pesan && <p className="badge ok" role="status">{pesan}</p>}
      {boleh && !form && (
        <button type="button" className="btn btn-primary" onClick={() => { setPesan(null); setForm(hariIniIso()) }}>Isi laporan hari ini</button>
      )}
      {form && (
        <FormHarian proyekId={proyekId} tanggal={form} data={data} item={(qR.data?.item ?? []).map((i) => ({ id: i.id, uraian: i.uraian, satuan: i.satuan }))}
          onBatal={() => setForm(null)}
          onSelesai={(hasil) => {
            setForm(null)
            setPesan(hasil === 'antre' ? 'Tersimpan di HP. Terkirim otomatis begitu ada sinyal.' : 'Laporan harian tersimpan.')
            void segarkan()
          }} />
      )}
      {urut.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada laporan harian.</p>
      ) : (
        <div className="space-y-2">
          {urut.map((h) => {
            const orang = data.tenaga.filter((t) => t.laporan_id === h.id).reduce((s, t) => s + t.jumlah, 0)
            const keg = data.kegiatan.filter((k) => k.laporan_id === h.id).length
            return (
              <div key={h.id} className="list-row flex flex-wrap items-center gap-2">
                <div className="mr-auto">
                  <p className="font-semibold">{formatTanggal(h.tanggal)}</p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {proyek.tanggal_mulai && <>Minggu ke-{mingguKe(proyek.tanggal_mulai, h.tanggal)} · </>}
                    <span className="num">{orang}</span> tenaga · <span className="num">{keg}</span> kegiatan
                    {h.cuaca_siang && <> · {LABEL_CUACA[h.cuaca_siang]}</>}
                  </p>
                </div>
                {boleh && <button type="button" className="btn btn-sm" onClick={() => setForm(h.tanggal)}>Ubah</button>}
                <Link to={`/proyek/${proyekId}/cetak/harian/${h.tanggal}`} className="btn btn-sm btn-ghost">Cetak</Link>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

type Baris<T> = T & { kunci: number }
let urutKunci = 0
const kunci = () => ++urutKunci

function awalForm(proyekId: string, tanggal: string, data: DataPengawasan): HarianKirim {
  const ada: LaporanHarian | undefined = data.harian.find((h) => h.tanggal === tanggal)
  if (!ada) {
    return {
      id: crypto.randomUUID(), proyek_id: proyekId, tanggal, cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah',
      catatan: '', kendala: '', tenaga: JENIS_TENAGA.map((j) => ({ jenis: j, jumlah: 0 })), alat: [], material: [], kegiatan: [],
    }
  }
  return {
    id: ada.id, proyek_id: proyekId, tanggal, cuaca_pagi: ada.cuaca_pagi, cuaca_siang: ada.cuaca_siang, cuaca_sore: ada.cuaca_sore,
    catatan: ada.catatan, kendala: ada.kendala,
    tenaga: JENIS_TENAGA.map((j) => ({ jenis: j, jumlah: data.tenaga.find((t) => t.laporan_id === ada.id && t.jenis === j)?.jumlah ?? 0 })),
    alat: data.alat.filter((a) => a.laporan_id === ada.id).map((a) => ({ nama: a.nama, jumlah: a.jumlah })),
    material: data.material.filter((m) => m.laporan_id === ada.id).map((m) => ({ nama: m.nama, satuan: m.satuan, volume: String(num(m.volume)), keterangan: m.keterangan })),
    kegiatan: data.kegiatan.filter((k) => k.laporan_id === ada.id).map((k) => ({ rab_item_id: k.rab_item_id, volume: String(num(k.volume)) })),
  }
}

const angka = (t: string) => {
  const s = t.trim().replace(/\s/g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(s) ? s : null
}

export function FormHarian({ proyekId, tanggal, data, item, onBatal, onSelesai }: {
  proyekId: string
  tanggal: string
  data: DataPengawasan
  item: { id: string; uraian: string; satuan: string }[]
  onBatal: () => void
  onSelesai: (hasil: 'terkirim' | 'antre') => void
}) {
  const awal = useMemo(() => awalForm(proyekId, tanggal, data), [proyekId, tanggal, data])
  const [f, setF] = useState(awal)
  const [kegiatan, setKegiatan] = useState<Baris<{ rab_item_id: string; volume: string }>[]>(awal.kegiatan.map((k) => ({ ...k, kunci: kunci() })))
  const [material, setMaterial] = useState<Baris<{ nama: string; satuan: string; volume: string; keterangan: string }>[]>(awal.material.map((m) => ({ ...m, kunci: kunci() })))
  const [alat, setAlat] = useState<Baris<{ nama: string; jumlah: string }>[]>(awal.alat.map((a) => ({ nama: a.nama, jumlah: String(a.jumlah), kunci: kunci() })))
  const [galat, setGalat] = useState<string | null>(null)
  const [proses, setProses] = useState(false)

  async function simpan() {
    setGalat(null)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.tanggal)) return setGalat('Tanggal wajib diisi')
    const kg = kegiatan.filter((k) => k.rab_item_id || k.volume)
    if (kg.some((k) => !k.rab_item_id || angka(k.volume) === null || Number(angka(k.volume)) <= 0)) return setGalat('Setiap kegiatan perlu item pekerjaan dan volume lebih dari 0')
    if (new Set(kg.map((k) => k.rab_item_id)).size !== kg.length) return setGalat('Item pekerjaan yang sama ditulis dua kali; gabungkan volumenya')
    const mt = material.filter((m) => m.nama || m.volume)
    if (mt.some((m) => !m.nama.trim() || !m.satuan.trim() || angka(m.volume) === null || Number(angka(m.volume)) <= 0)) return setGalat('Setiap material perlu nama, satuan, dan volume')
    const al = alat.filter((a) => a.nama || a.jumlah)
    if (al.some((a) => !a.nama.trim() || !/^\d+$/.test(a.jumlah) || Number(a.jumlah) <= 0)) return setGalat('Setiap alat perlu nama dan jumlah')
    setProses(true)
    try {
      onSelesai(await simpanHarian({
        ...f,
        kegiatan: kg.map((k) => ({ rab_item_id: k.rab_item_id, volume: angka(k.volume)! })),
        material: mt.map((m) => ({ nama: m.nama.trim(), satuan: m.satuan.trim(), volume: angka(m.volume)!, keterangan: m.keterangan.trim() })),
        alat: al.map((a) => ({ nama: a.nama.trim(), jumlah: Number(a.jumlah) })),
      }))
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan laporan')
    } finally {
      setProses(false)
    }
  }

  const ubahTenaga = (j: JenisTenaga, v: string) =>
    setF({ ...f, tenaga: f.tenaga.map((t) => (t.jenis === j ? { ...t, jumlah: Number(v.replace(/\D/g, '')) || 0 } : t)) })

  return (
    <div className="card space-y-4">
      <h2 className="font-semibold">Laporan harian</h2>
      <div className="grid gap-3 sm:grid-cols-4">
        <div>
          <label className="label" htmlFor="hr-tanggal">Tanggal</label>
          <input id="hr-tanggal" type="date" className="input" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} />
        </div>
        {(['cuaca_pagi', 'cuaca_siang', 'cuaca_sore'] as const).map((k) => (
          <div key={k}>
            <label className="label" htmlFor={`hr-${k}`}>Cuaca {k.replace('cuaca_', '')}</label>
            <select id={`hr-${k}`} className="input" value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: (e.target.value || null) as Cuaca | null })}>
              {CUACA.map((c) => <option key={c} value={c}>{LABEL_CUACA[c]}</option>)}
            </select>
          </div>
        ))}
      </div>

      <fieldset className="space-y-2">
        <legend className="label">Tenaga kerja (orang)</legend>
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
          {f.tenaga.map((t) => (
            <div key={t.jenis}>
              <label className="label" htmlFor={`hr-t-${t.jenis}`}>{LABEL_TENAGA[t.jenis]}</label>
              <input id={`hr-t-${t.jenis}`} className="input num" inputMode="numeric" value={t.jumlah || ''} placeholder="0"
                onChange={(e) => ubahTenaga(t.jenis, e.target.value)} />
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="label">Kegiatan dan volume terpasang hari ini</legend>
        {kegiatan.map((k, i) => (
          <div key={k.kunci} className="grid gap-2 grid-cols-[1fr_8rem_auto] items-end">
            <div>
              <label className="label" htmlFor={`hr-k-${k.kunci}`}>Item pekerjaan</label>
              <select id={`hr-k-${k.kunci}`} className="input" value={k.rab_item_id}
                onChange={(e) => setKegiatan(kegiatan.map((x, j) => (j === i ? { ...x, rab_item_id: e.target.value } : x)))}>
                <option value="">Pilih</option>
                {item.map((it) => <option key={it.id} value={it.id}>{it.uraian} ({it.satuan})</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor={`hr-kv-${k.kunci}`}>Volume</label>
              <input id={`hr-kv-${k.kunci}`} className="input num" inputMode="decimal" value={k.volume}
                onChange={(e) => setKegiatan(kegiatan.map((x, j) => (j === i ? { ...x, volume: e.target.value } : x)))} />
            </div>
            <TombolHapus label="Hapus kegiatan" onClick={() => setKegiatan(kegiatan.filter((_, j) => j !== i))} />
          </div>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => setKegiatan([...kegiatan, { rab_item_id: '', volume: '', kunci: kunci() }])}>Tambah kegiatan</button>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="label">Material masuk</legend>
        {material.map((m, i) => (
          <div key={m.kunci} className="grid gap-2 grid-cols-[1fr_6rem_6rem_auto] items-end">
            <div>
              <label className="label" htmlFor={`hr-m-${m.kunci}`}>Nama material</label>
              <input id={`hr-m-${m.kunci}`} className="input" value={m.nama} onChange={(e) => setMaterial(material.map((x, j) => (j === i ? { ...x, nama: e.target.value } : x)))} />
            </div>
            <div>
              <label className="label" htmlFor={`hr-ms-${m.kunci}`}>Satuan</label>
              <input id={`hr-ms-${m.kunci}`} className="input" value={m.satuan} onChange={(e) => setMaterial(material.map((x, j) => (j === i ? { ...x, satuan: e.target.value } : x)))} />
            </div>
            <div>
              <label className="label" htmlFor={`hr-mv-${m.kunci}`}>Volume</label>
              <input id={`hr-mv-${m.kunci}`} className="input num" inputMode="decimal" value={m.volume} onChange={(e) => setMaterial(material.map((x, j) => (j === i ? { ...x, volume: e.target.value } : x)))} />
            </div>
            <TombolHapus label="Hapus material" onClick={() => setMaterial(material.filter((_, j) => j !== i))} />
          </div>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => setMaterial([...material, { nama: '', satuan: '', volume: '', keterangan: '', kunci: kunci() }])}>Tambah material</button>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="label">Peralatan</legend>
        {alat.map((a, i) => (
          <div key={a.kunci} className="grid gap-2 grid-cols-[1fr_6rem_auto] items-end">
            <div>
              <label className="label" htmlFor={`hr-a-${a.kunci}`}>Nama alat</label>
              <input id={`hr-a-${a.kunci}`} className="input" value={a.nama} onChange={(e) => setAlat(alat.map((x, j) => (j === i ? { ...x, nama: e.target.value } : x)))} />
            </div>
            <div>
              <label className="label" htmlFor={`hr-aj-${a.kunci}`}>Jumlah</label>
              <input id={`hr-aj-${a.kunci}`} className="input num" inputMode="numeric" value={a.jumlah} onChange={(e) => setAlat(alat.map((x, j) => (j === i ? { ...x, jumlah: e.target.value.replace(/\D/g, '') } : x)))} />
            </div>
            <TombolHapus label="Hapus alat" onClick={() => setAlat(alat.filter((_, j) => j !== i))} />
          </div>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => setAlat([...alat, { nama: '', jumlah: '1', kunci: kunci() }])}>Tambah alat</button>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="hr-catatan">Catatan pekerjaan</label>
          <textarea id="hr-catatan" className="input" rows={3} value={f.catatan} onChange={(e) => setF({ ...f, catatan: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="hr-kendala">Kendala</label>
          <textarea id="hr-kendala" className="input" rows={3} value={f.kendala} onChange={(e) => setF({ ...f, kendala: e.target.value })} />
        </div>
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onBatal}>Batal</button>
        <button type="button" className="btn btn-primary" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan…' : 'Simpan laporan'}</button>
      </div>
    </div>
  )
}

function TombolHapus({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn btn-icon btn-ghost btn-danger" aria-label={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>
  )
}
