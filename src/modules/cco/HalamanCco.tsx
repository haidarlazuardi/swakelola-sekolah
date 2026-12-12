import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { formatRupiah, formatTanggal, parseRupiah } from '../../lib/format'
import { useRab } from '../ahsp-rab/api-rab'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { hariIniIso, ringkasProgres } from '../pengawasan/ringkas'
import { hapusCco, setujuiCco, simpanCco, useCco, type Cco, type CcoItem } from './api-cco'
import { cekPagu, nilaiCco } from './cco-core'

type Baris = { kunci: number; rab_item_id: string | null; uraian: string; satuan: string; volume_semula: string; volume_menjadi: string; harga: string }
let k = 0
const angka = (t: string) => Number(t.trim().replace(',', '.'))

export function HalamanCco() {
  const { id } = useParams()
  const proyekId = id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qR = useRab(proyekId)
  const qC = useCco(proyekId)
  const [ubah, setUbah] = useState<Cco | 'baru' | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const tl = !!pengguna?.team_leader
  const boleh = bisa({ teamLeader: tl, jabatan }, 'isi_harian') || tl

  if (qP.isLoading || qR.isLoading || qC.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat CCO" />
  if (!qP.data || !qR.data || !qC.data) return <p className="list-row text-sm" role="alert">CCO tidak bisa dimuat.</p>
  const proyek = qP.data.proyek
  const ring = ringkasProgres(qR.data, { harian: [], kegiatan: [], jadwal: [] }, proyek, hariIniIso())
  const hargaItem = new Map(ring.item.map((i) => [i.id, i.jumlah !== null && i.volume > 0 ? Math.round(Number(i.jumlah) / i.volume) : 0]))
  const segarkan = () => qc.invalidateQueries({ queryKey: ['cco', proyekId] })
  const jalankan = async (f: () => Promise<unknown>) => {
    setGalat(null)
    try { await f(); await segarkan() } catch (e) { setGalat(e instanceof Error ? e.message : 'Gagal') }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">CCO / adendum · {proyek.nama_sekolah}</h1>
        <Link to={`/proyek/${proyekId}`} className="btn btn-sm">Kembali ke proyek</Link>
      </div>
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Pengawas mengusulkan perubahan volume; Team Leader menyetujui. CCO yang disetujui terkunci.</p>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      {boleh && !ubah && <button type="button" className="btn btn-primary" onClick={() => setUbah('baru')}>Usulkan CCO</button>}
      {ubah && (
        <FormCco proyekId={proyekId} awal={ubah === 'baru' ? null : ubah} item={ubah === 'baru' ? [] : qC.data.item.filter((x) => x.cco_id === ubah.id)}
          rab={qR.data.item.map((i) => ({ id: i.id, uraian: i.uraian, satuan: i.satuan, volume: Number(i.volume), harga: hargaItem.get(i.id) ?? 0 }))}
          totalRab={Number(ring.total)} nilaiBantuan={proyek.nilai_bantuan}
          onBatal={() => setUbah(null)} onSimpan={async (c, it) => { await jalankan(() => simpanCco(c, it)); setUbah(null) }} />
      )}
      {qC.data.cco.length === 0 && !ubah && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada CCO.</p>}
      {qC.data.cco.map((c) => {
        const n = nilaiCco(qC.data.item.filter((x) => x.cco_id === c.id))
        return (
          <div key={c.id} className="list-row flex flex-wrap items-center gap-2">
            <span className={`badge ${c.status === 'disetujui' ? 'ok' : 'warn'}`}>{c.status === 'disetujui' ? 'Disetujui' : 'Usulan'}</span>
            <span className="mr-auto">{c.nomor || 'CCO'} · {formatTanggal(c.tanggal)} · {c.alasan}</span>
            <span className="num text-sm">+{formatRupiah(n.tambah)} / −{formatRupiah(n.kurang)}</span>
            <Link to={`/proyek/${proyekId}/cetak/cco/${c.id}`} className="btn btn-sm btn-ghost">Cetak</Link>
            {c.status === 'usulan' && boleh && <button type="button" className="btn btn-sm" onClick={() => setUbah(c)}>Ubah</button>}
            {c.status === 'usulan' && tl && <button type="button" className="btn btn-sm" onClick={() => { if (window.confirm('Setujui CCO ini? Setelah disetujui tidak bisa diubah.')) void jalankan(() => setujuiCco(c.id)) }}>Setujui</button>}
            {c.status === 'usulan' && boleh && <button type="button" className="btn btn-sm btn-ghost btn-danger" onClick={() => { if (window.confirm('Hapus usulan CCO ini?')) void jalankan(() => hapusCco(c.id)) }}>Hapus</button>}
          </div>
        )
      })}
    </section>
  )
}

function FormCco({ proyekId, awal, item, rab, totalRab, nilaiBantuan, onBatal, onSimpan }: {
  proyekId: string
  awal: Cco | null
  item: CcoItem[]
  rab: { id: string; uraian: string; satuan: string; volume: number; harga: number }[]
  totalRab: number
  nilaiBantuan: number
  onBatal: () => void
  onSimpan: (c: Omit<Cco, 'id' | 'status'> & { id?: string }, item: Omit<CcoItem, 'id' | 'cco_id' | 'proyek_id'>[]) => Promise<void>
}) {
  const [nomor, setNomor] = useState(awal?.nomor ?? '')
  const [tanggal, setTanggal] = useState(awal?.tanggal ?? hariIniIso())
  const [alasan, setAlasan] = useState(awal?.alasan ?? '')
  const [baris, setBaris] = useState<Baris[]>(item.map((x) => ({ kunci: ++k, rab_item_id: x.rab_item_id, uraian: x.uraian, satuan: x.satuan,
    volume_semula: String(x.volume_semula), volume_menjadi: String(x.volume_menjadi), harga: String(x.harga_satuan) })))
  const [pilih, setPilih] = useState('')
  const [galat, setGalat] = useState<string | null>(null)
  const n = nilaiCco(baris.map((b) => ({ volume_semula: angka(b.volume_semula) || 0, volume_menjadi: angka(b.volume_menjadi) || 0, harga_satuan: parseRupiah(b.harga) ?? (angka(b.harga) || 0) })))
  const pagu = cekPagu(totalRab, n.bersih, nilaiBantuan)
  const set = (i: number, o: Partial<Baris>) => setBaris(baris.map((b, j) => (j === i ? { ...b, ...o } : b)))

  async function simpan() {
    setGalat(null)
    if (!alasan.trim()) return setGalat('Tulis alasan perubahan')
    if (!baris.length) return setGalat('Tambahkan minimal satu item')
    const salah = baris.find((b) => !b.uraian.trim() || !(angka(b.volume_menjadi) >= 0) || Number.isNaN(angka(b.volume_menjadi)))
    if (salah) return setGalat('Setiap baris perlu uraian dan volume menjadi')
    await onSimpan({ id: awal?.id, proyek_id: proyekId, nomor: nomor.trim(), tanggal, alasan: alasan.trim() },
      baris.map((b) => ({ rab_item_id: b.rab_item_id, uraian: b.uraian.trim(), satuan: b.satuan.trim(), volume_semula: angka(b.volume_semula) || 0,
        volume_menjadi: angka(b.volume_menjadi), harga_satuan: parseRupiah(b.harga) ?? Math.round(angka(b.harga) || 0) })))
  }

  return (
    <div className="card space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div><label className="label" htmlFor="cco-nomor">Nomor</label><input id="cco-nomor" className="input" value={nomor} onChange={(e) => setNomor(e.target.value)} /></div>
        <div><label className="label" htmlFor="cco-tanggal">Tanggal</label><input id="cco-tanggal" type="date" className="input" value={tanggal} onChange={(e) => setTanggal(e.target.value)} /></div>
        <div><label className="label" htmlFor="cco-alasan">Alasan perubahan</label><input id="cco-alasan" className="input" value={alasan} onChange={(e) => setAlasan(e.target.value)} /></div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="grow">
          <label className="label" htmlFor="cco-pilih">Item RAB yang berubah</label>
          <select id="cco-pilih" className="input" value={pilih} onChange={(e) => setPilih(e.target.value)}>
            <option value="">Pilih item</option>
            {rab.filter((r) => !baris.some((b) => b.rab_item_id === r.id)).map((r) => <option key={r.id} value={r.id}>{r.uraian} ({r.satuan})</option>)}
          </select>
        </div>
        <button type="button" className="btn btn-sm" disabled={!pilih} onClick={() => {
          const r = rab.find((x) => x.id === pilih)!
          setBaris([...baris, { kunci: ++k, rab_item_id: r.id, uraian: r.uraian, satuan: r.satuan, volume_semula: String(r.volume), volume_menjadi: String(r.volume), harga: String(r.harga) }])
          setPilih('')
        }}>Tambah item RAB</button>
        <button type="button" className="btn btn-sm" onClick={() => setBaris([...baris, { kunci: ++k, rab_item_id: null, uraian: '', satuan: '', volume_semula: '0', volume_menjadi: '', harga: '' }])}>Tambah pekerjaan baru</button>
      </div>
      {baris.map((b, i) => (
        <div key={b.kunci} className="grid gap-2 grid-cols-2 sm:grid-cols-[2fr_5rem_6rem_6rem_8rem_auto] items-end">
          <div><label className="label" htmlFor={`cco-u-${b.kunci}`}>Uraian</label><input id={`cco-u-${b.kunci}`} className="input" readOnly={!!b.rab_item_id} value={b.uraian} onChange={(e) => set(i, { uraian: e.target.value })} /></div>
          <div><label className="label" htmlFor={`cco-s-${b.kunci}`}>Sat</label><input id={`cco-s-${b.kunci}`} className="input" readOnly={!!b.rab_item_id} value={b.satuan} onChange={(e) => set(i, { satuan: e.target.value })} /></div>
          <div><label className="label" htmlFor={`cco-vs-${b.kunci}`}>Semula</label><input id={`cco-vs-${b.kunci}`} className="input num" readOnly value={b.volume_semula} /></div>
          <div><label className="label" htmlFor={`cco-vm-${b.kunci}`}>Menjadi</label><input id={`cco-vm-${b.kunci}`} className="input num" inputMode="decimal" value={b.volume_menjadi} onChange={(e) => set(i, { volume_menjadi: e.target.value })} /></div>
          <div><label className="label" htmlFor={`cco-h-${b.kunci}`}>Harga satuan</label><input id={`cco-h-${b.kunci}`} className="input num" inputMode="numeric" readOnly={!!b.rab_item_id} value={b.harga} onChange={(e) => set(i, { harga: e.target.value })} /></div>
          <button type="button" className="btn btn-icon btn-ghost" aria-label={`Hapus baris ${b.uraian || 'baru'}`} onClick={() => setBaris(baris.filter((_, j) => j !== i))}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
      ))}
      <p className="text-sm num">Tambah {formatRupiah(n.tambah)} · Kurang {formatRupiah(n.kurang)} · Nilai baru {formatRupiah(pagu.baru)}
        {pagu.melebihi && <span className="badge bad ml-2">Melebihi nilai bantuan {formatRupiah(nilaiBantuan)}</span>}</p>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onBatal}>Batal</button>
        <button type="button" className="btn btn-primary" onClick={() => void simpan()}>Simpan usulan</button>
      </div>
    </div>
  )
}
