import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { useSesi } from '../../auth/useSesi'
import { formatRupiah, formatTanggal, parseRupiah } from '../../lib/format'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { JENIS_TENAGA, LABEL_TENAGA, type JenisTenaga } from '../pengawasan/progres-core'
import { hariIniIso } from '../pengawasan/ringkas'
import {
  hapusAktual, hapusMaterial, hapusPekerja, hapusTransaksi, hapusTransport, setHariKerja, simpanTransaksi, tambahAktual,
  tambahMaterial, tambahPekerja, tambahPelaksana, tambahTransport, useKeuangan, type DataKeuangan,
} from './api-keuangan'
import {
  bukuKas, bukuPajak, jenisBukti, LABEL_KATEGORI_TRX, LABEL_PAJAK, saldoMaterial, sisaPlafon,
  type JenisPajak, type JenisTrx, type Kas, type KategoriTrx,
} from './keuangan-core'

type Tab = 'transaksi' | 'upah' | 'material' | 'transport' | 'aktual'
const rp = (n: number) => formatRupiah(n)
const BUKTI = { nota: 'Nota', kwitansi: 'Kwitansi', spk: 'SPK' }

export function HalamanKeuangan() {
  const { id } = useParams()
  const proyekId = id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qK = useKeuangan(proyekId)
  const [tab, setTab] = useState<Tab>('transaksi')
  const [galat, setGalat] = useState<string | null>(null)
  const tl = !!pengguna?.team_leader
  const boleh = bisa({ teamLeader: tl, jabatan }, 'kelola_keuangan') || tl

  if (qP.isLoading || qK.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat keuangan" />
  if (!qP.data || !qK.data) return <p className="list-row text-sm" role="alert">Keuangan tidak bisa dimuat.</p>
  const proyek = qP.data.proyek
  const d = qK.data
  const hariIni = hariIniIso()
  const bank = bukuKas(d.transaksi, 'bank', '2000-01-01', hariIni).saldoAkhir
  const tunai = bukuKas(d.transaksi, 'tunai', '2000-01-01', hariIni).saldoAkhir
  const pajak = bukuPajak(d.transaksi, d.pajak, '2000-01-01', '2100-12-31').belumDisetor
  const masuk = d.transaksi.filter((t) => t.jenis === 'masuk').reduce((s, t) => s + t.nominal, 0)
  const jalankan = async (f: () => Promise<unknown>) => {
    setGalat(null)
    try {
      await f()
      await qc.invalidateQueries({ queryKey: ['keuangan', proyekId] })
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan')
    }
  }
  const tabs: [Tab, string][] = [['transaksi', 'Transaksi'], ['upah', 'Upah & HOK'], ['material', 'Material'], ['transport', 'Transport'],
    ...(boleh ? [['aktual', 'Aktual & plafon'] as [Tab, string]] : [])]

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Keuangan · {proyek.nama_sekolah}</h1>
        <Link to={`/proyek/${proyekId}/keuangan/cetak`} className="btn btn-sm btn-ghost">Cetak buku &amp; laporan</Link>
        <Link to={`/proyek/${proyekId}`} className="btn btn-sm">Kembali ke proyek</Link>
      </div>
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
        <Kartu label="Dana diterima" nilai={rp(masuk)} catatan={`dari ${rp(proyek.nilai_bantuan)}`} />
        <Kartu label="Saldo bank" nilai={rp(bank)} />
        <Kartu label="Saldo kas tunai" nilai={rp(tunai)} />
        <Kartu label="Pajak belum disetor" nilai={rp(pajak)} />
      </div>
      <div role="tablist" className="flex flex-wrap gap-2">
        {tabs.map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={tab === k} className={`seg-btn${tab === k ? ' is-active' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {galat && <p className="field-error" role="alert">{galat}</p>}
      {tab === 'transaksi' && <TabTransaksi proyekId={proyekId} d={d} boleh={boleh} jalankan={jalankan} />}
      {tab === 'upah' && <TabUpah proyekId={proyekId} d={d} boleh={boleh} jalankan={jalankan} />}
      {tab === 'material' && <TabMaterial proyekId={proyekId} d={d} boleh={boleh} jalankan={jalankan} />}
      {tab === 'transport' && <TabTransport proyekId={proyekId} d={d} boleh={boleh} jalankan={jalankan} />}
      {tab === 'aktual' && boleh && <TabAktual proyekId={proyekId} d={d} jalankan={jalankan} />}
    </section>
  )
}

function Kartu({ label, nilai, catatan }: { label: string; nilai: string; catatan?: string }) {
  return (
    <div className="card space-y-1">
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{label}</p>
      <p className="font-semibold num">{nilai}</p>
      {catatan && <p className="text-xs num" style={{ color: 'var(--text-secondary)' }}>{catatan}</p>}
    </div>
  )
}

function Bidang({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <div><label className="label" htmlFor={id}>{label}</label>{children}</div>
}

type Jalankan = (f: () => Promise<unknown>) => Promise<void>

function TombolHapus({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn btn-icon btn-ghost btn-danger" aria-label={label} onClick={() => { if (window.confirm(`${label}?`)) onClick() }}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
    </button>
  )
}

// ---------- Transaksi ----------
function TabTransaksi({ proyekId, d, boleh, jalankan }: { proyekId: string; d: DataKeuangan; boleh: boolean; jalankan: Jalankan }) {
  const kosong = { tanggal: hariIniIso(), jenis: 'keluar' as JenisTrx, kas: 'tunai' as Kas, ke_kas: 'tunai' as Kas, kategori: 'bahan' as KategoriTrx, uraian: '', penerima: '', nominal: '', nomor_bukti: '' }
  const [f, setF] = useState(kosong)
  const [pajak, setPajak] = useState<{ jenis: JenisPajak; nominal: string }[]>([])
  const [galat, setGalat] = useState<string | null>(null)
  const urut = [...d.transaksi].sort((a, b) => b.tanggal.localeCompare(a.tanggal))

  async function simpan() {
    setGalat(null)
    const n = parseRupiah(f.nominal)
    if (!f.uraian.trim() || !n || n <= 0) return setGalat('Isi uraian dan nominal')
    const pj = pajak.map((p) => ({ jenis: p.jenis, nominal: parseRupiah(p.nominal) ?? 0, disetor_pada: null }))
    if (pj.some((p) => p.nominal <= 0)) return setGalat('Nominal pajak harus diisi')
    if (f.jenis === 'pindah' && f.ke_kas === f.kas) return setGalat('Kas tujuan harus berbeda dengan kas asal')
    await jalankan(() => simpanTransaksi({
      proyek_id: proyekId, tanggal: f.tanggal, uraian: f.uraian.trim(), jenis: f.jenis, kas: f.kas,
      ke_kas: f.jenis === 'pindah' ? f.ke_kas : null,
      kategori: f.jenis === 'masuk' ? 'dana_masuk' : f.jenis === 'pindah' ? 'pindah_buku' : f.kategori,
      nominal: n, penerima: f.penerima.trim(), nomor_bukti: f.nomor_bukti.trim(), pajak: f.jenis === 'keluar' ? pj : [],
    }))
    setF({ ...kosong, tanggal: f.tanggal })
    setPajak([])
  }

  async function setor(pId: string, transaksiId: string) {
    const t = d.transaksi.find((x) => x.id === transaksiId)!
    const semua = d.pajak.filter((p) => p.transaksi_id === transaksiId)
    await jalankan(() => simpanTransaksi({ ...t, proyek_id: proyekId,
      pajak: semua.map((p) => ({ jenis: p.jenis, nominal: p.nominal, disetor_pada: p.id === pId ? hariIniIso() : p.disetor_pada })) }))
  }

  return (
    <div className="space-y-3">
      {boleh && (
        <div className="card space-y-3">
          <h2 className="font-semibold">Catat transaksi</h2>
          <div className="grid gap-3 sm:grid-cols-4">
            <Bidang id="tr-tanggal" label="Tanggal"><input id="tr-tanggal" type="date" className="input" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></Bidang>
            <Bidang id="tr-jenis" label="Jenis">
              <select id="tr-jenis" className="input" value={f.jenis} onChange={(e) => setF({ ...f, jenis: e.target.value as JenisTrx })}>
                <option value="keluar">Pengeluaran</option><option value="masuk">Dana masuk</option><option value="pindah">Pindah buku</option>
              </select>
            </Bidang>
            <Bidang id="tr-kas" label={f.jenis === 'pindah' ? 'Dari kas' : 'Kas'}>
              <select id="tr-kas" className="input" value={f.kas} onChange={(e) => setF({ ...f, kas: e.target.value as Kas })}>
                <option value="tunai">Tunai</option><option value="bank">Bank</option>
              </select>
            </Bidang>
            {f.jenis === 'pindah' ? (
              <Bidang id="tr-ke" label="Ke kas">
                <select id="tr-ke" className="input" value={f.ke_kas} onChange={(e) => setF({ ...f, ke_kas: e.target.value as Kas })}>
                  <option value="tunai">Tunai</option><option value="bank">Bank</option>
                </select>
              </Bidang>
            ) : f.jenis === 'keluar' ? (
              <Bidang id="tr-kategori" label="Kategori">
                <select id="tr-kategori" className="input" value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value as KategoriTrx })}>
                  {(['bahan', 'upah', 'alat', 'transport', 'operasional', 'lainnya'] as KategoriTrx[]).map((k) => <option key={k} value={k}>{LABEL_KATEGORI_TRX[k]}</option>)}
                </select>
              </Bidang>
            ) : <div />}
            <div className="sm:col-span-2"><Bidang id="tr-uraian" label="Uraian"><input id="tr-uraian" className="input" value={f.uraian} onChange={(e) => setF({ ...f, uraian: e.target.value })} /></Bidang></div>
            <Bidang id="tr-penerima" label={f.jenis === 'masuk' ? 'Dari' : 'Penerima/toko'}><input id="tr-penerima" className="input" value={f.penerima} onChange={(e) => setF({ ...f, penerima: e.target.value })} /></Bidang>
            <Bidang id="tr-nominal" label="Nominal (Rp)"><input id="tr-nominal" className="input num" inputMode="numeric" value={f.nominal} onChange={(e) => setF({ ...f, nominal: e.target.value })} /></Bidang>
            <Bidang id="tr-bukti" label="Nomor bukti"><input id="tr-bukti" className="input" value={f.nomor_bukti} onChange={(e) => setF({ ...f, nomor_bukti: e.target.value })} /></Bidang>
          </div>
          {f.jenis === 'keluar' && (
            <div className="space-y-2">
              {pajak.map((p, i) => (
                <div key={i} className="grid gap-2 grid-cols-[10rem_1fr_auto] items-end">
                  <Bidang id={`tr-pj-${i}`} label="Pajak">
                    <select id={`tr-pj-${i}`} className="input" value={p.jenis} onChange={(e) => setPajak(pajak.map((x, j) => (j === i ? { ...x, jenis: e.target.value as JenisPajak } : x)))}>
                      {(Object.keys(LABEL_PAJAK) as JenisPajak[]).map((k) => <option key={k} value={k}>{LABEL_PAJAK[k]}</option>)}
                    </select>
                  </Bidang>
                  <Bidang id={`tr-pjn-${i}`} label="Nominal pajak"><input id={`tr-pjn-${i}`} className="input num" inputMode="numeric" value={p.nominal} onChange={(e) => setPajak(pajak.map((x, j) => (j === i ? { ...x, nominal: e.target.value } : x)))} /></Bidang>
                  <button type="button" className="btn btn-icon btn-ghost" aria-label="Hapus pajak" onClick={() => setPajak(pajak.filter((_, j) => j !== i))}>
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </div>
              ))}
              <button type="button" className="btn btn-sm" onClick={() => setPajak([...pajak, { jenis: 'pph22', nominal: '' }])}>Tambah pajak dipungut</button>
            </div>
          )}
          {galat && <p className="field-error" role="alert">{galat}</p>}
          <div className="flex justify-end"><button type="button" className="btn btn-primary" onClick={() => void simpan()}>Simpan transaksi</button></div>
        </div>
      )}
      {urut.length === 0 ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada transaksi.</p> : urut.map((t) => {
        const pj = d.pajak.filter((p) => p.transaksi_id === t.id)
        return (
          <div key={t.id} className="list-row space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`badge ${t.jenis === 'masuk' ? 'ok' : t.jenis === 'pindah' ? 'info' : 'warn'}`}>{t.jenis === 'masuk' ? 'Masuk' : t.jenis === 'pindah' ? 'Pindah buku' : LABEL_KATEGORI_TRX[t.kategori]}</span>
              <span className="mr-auto">{t.uraian}</span>
              <span className="num font-semibold">{rp(t.nominal)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span>{formatTanggal(t.tanggal)} · {t.jenis === 'pindah' ? `${t.kas} → ${t.ke_kas}` : t.kas}{t.penerima && ` · ${t.penerima}`}</span>
              {pj.map((p) => (
                <span key={p.id} className="badge">{LABEL_PAJAK[p.jenis]} {rp(p.nominal)} · {p.disetor_pada ? `disetor ${formatTanggal(p.disetor_pada)}` : 'belum disetor'}
                  {boleh && !p.disetor_pada && <button type="button" className="btn btn-sm btn-ghost ml-1" onClick={() => void setor(p.id, t.id)}>Tandai disetor</button>}
                </span>
              ))}
              <span className="ml-auto flex gap-1">
                {t.jenis === 'keluar' && <Link className="btn btn-sm btn-ghost" to={`/proyek/${proyekId}/keuangan/cetak/bukti/${t.id}`}>Cetak {BUKTI[jenisBukti(t.nominal)]}</Link>}
                {t.jenis === 'masuk' && <Link className="btn btn-sm btn-ghost" to={`/proyek/${proyekId}/keuangan/cetak/dana-masuk/${t.id}`}>Surat dana masuk</Link>}
                {boleh && <TombolHapus label={`Hapus transaksi ${t.uraian}`} onClick={() => void jalankan(() => hapusTransaksi(t.id))} />}
              </span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ---------- Upah ----------
const tambahHari = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

function TabUpah({ proyekId, d, boleh, jalankan }: { proyekId: string; d: DataKeuangan; boleh: boolean; jalankan: Jalankan }) {
  const [baru, setBaru] = useState({ nama: '', jenis: 'pekerja' as JenisTenaga, upah: '' })
  const [awal, setAwal] = useState(tambahHari(hariIniIso(), -6))
  const tanggal = Array.from({ length: 7 }, (_, i) => tambahHari(awal, i))
  const hari = new Map(d.hariKerja.map((h) => [`${h.pekerja_id}|${h.tanggal}`, h.hari]))
  return (
    <div className="space-y-3">
      {boleh && (
        <div className="card grid gap-3 sm:grid-cols-4 items-end">
          <Bidang id="pk-nama" label="Nama pekerja"><input id="pk-nama" className="input" value={baru.nama} onChange={(e) => setBaru({ ...baru, nama: e.target.value })} /></Bidang>
          <Bidang id="pk-jenis" label="Jenis">
            <select id="pk-jenis" className="input" value={baru.jenis} onChange={(e) => setBaru({ ...baru, jenis: e.target.value as JenisTenaga })}>
              {JENIS_TENAGA.map((j) => <option key={j} value={j}>{LABEL_TENAGA[j]}</option>)}
            </select>
          </Bidang>
          <Bidang id="pk-upah" label="Upah harian (Rp)"><input id="pk-upah" className="input num" inputMode="numeric" value={baru.upah} onChange={(e) => setBaru({ ...baru, upah: e.target.value })} /></Bidang>
          <button type="button" className="btn" onClick={() => {
            const u = parseRupiah(baru.upah)
            if (!baru.nama.trim() || u === null) return
            void jalankan(() => tambahPekerja({ proyek_id: proyekId, nama: baru.nama.trim(), jenis: baru.jenis, upah_harian: u })).then(() => setBaru({ nama: '', jenis: baru.jenis, upah: baru.upah }))
          }}>Tambah pekerja</button>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <Bidang id="pk-awal" label="Minggu mulai tanggal"><input id="pk-awal" type="date" className="input" value={awal} onChange={(e) => setAwal(e.target.value)} /></Bidang>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: 'var(--bg-table-head)' }}>
              <th className="p-2 text-left">Pekerja</th>
              {tanggal.map((t) => <th key={t} className="p-2 num">{t.slice(8)}/{t.slice(5, 7)}</th>)}
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {d.pekerja.map((p) => (
              <tr key={p.id} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                <td className="p-2">{p.nama}<br /><span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{LABEL_TENAGA[p.jenis]} · {rp(p.upah_harian)}</span></td>
                {tanggal.map((t) => {
                  const v = hari.get(`${p.id}|${t}`)
                  return (
                    <td key={t} className="p-1">
                      <select aria-label={`Hari kerja ${p.nama} ${t}`} className="input" style={{ minWidth: '4.2rem' }} disabled={!boleh} value={v === undefined ? '' : String(v)}
                        onChange={(e) => void jalankan(() => setHariKerja(p.id, proyekId, t, e.target.value === '' ? null : Number(e.target.value)))}>
                        <option value="">–</option><option value="0.5">½</option><option value="1">1</option><option value="1.5">1½</option>
                      </select>
                    </td>
                  )
                })}
                <td className="p-2">{boleh && <TombolHapus label={`Hapus pekerja ${p.nama}`} onClick={() => void jalankan(() => hapusPekerja(p.id))} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {d.pekerja.length === 0 && <p className="text-sm p-2" style={{ color: 'var(--text-secondary)' }}>Belum ada pekerja.</p>}
      </div>
    </div>
  )
}

// ---------- Material ----------
function TabMaterial({ proyekId, d, boleh, jalankan }: { proyekId: string; d: DataKeuangan; boleh: boolean; jalankan: Jalankan }) {
  const [f, setF] = useState({ tanggal: hariIniIso(), nama: '', satuan: '', jenis: 'masuk' as 'masuk' | 'keluar', volume: '', keterangan: '' })
  const saldo = saldoMaterial(d.material)
  return (
    <div className="space-y-3">
      {boleh && (
        <div className="card grid gap-3 sm:grid-cols-6 items-end">
          <Bidang id="mt-tanggal" label="Tanggal"><input id="mt-tanggal" type="date" className="input" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></Bidang>
          <Bidang id="mt-jenis" label="Mutasi">
            <select id="mt-jenis" className="input" value={f.jenis} onChange={(e) => setF({ ...f, jenis: e.target.value as 'masuk' | 'keluar' })}><option value="masuk">Masuk</option><option value="keluar">Keluar/terpakai</option></select>
          </Bidang>
          <div className="sm:col-span-2"><Bidang id="mt-nama" label="Material"><input id="mt-nama" className="input" list="mt-daftar" value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} /></Bidang>
            <datalist id="mt-daftar">{saldo.map((s) => <option key={s.nama + s.satuan} value={s.nama} />)}</datalist></div>
          <Bidang id="mt-satuan" label="Satuan"><input id="mt-satuan" className="input" value={f.satuan} onChange={(e) => setF({ ...f, satuan: e.target.value })} /></Bidang>
          <Bidang id="mt-volume" label="Volume"><input id="mt-volume" className="input num" inputMode="decimal" value={f.volume} onChange={(e) => setF({ ...f, volume: e.target.value })} /></Bidang>
          <div className="sm:col-span-6 flex justify-end">
            <button type="button" className="btn" onClick={() => {
              const v = Number(f.volume.replace(',', '.'))
              if (!f.nama.trim() || !f.satuan.trim() || !(v > 0)) return
              void jalankan(() => tambahMaterial({ proyek_id: proyekId, tanggal: f.tanggal, nama: f.nama.trim(), satuan: f.satuan.trim(), jenis: f.jenis, volume: v, keterangan: f.keterangan }))
                .then(() => setF({ ...f, nama: '', volume: '' }))
            }}>Catat mutasi</button>
          </div>
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr style={{ background: 'var(--bg-table-head)' }}><th className="p-2 text-left">Material</th><th className="p-2">Sat</th><th className="p-2 text-right">Masuk</th><th className="p-2 text-right">Keluar</th><th className="p-2 text-right">Saldo</th></tr></thead>
          <tbody>{saldo.map((s) => (
            <tr key={s.nama + s.satuan} style={{ borderTop: '1px solid var(--border-subtle)' }}>
              <td className="p-2">{s.nama}</td><td className="p-2 text-center">{s.satuan}</td>
              <td className="p-2 num">{s.masuk.toLocaleString('id-ID')}</td><td className="p-2 num">{s.keluar.toLocaleString('id-ID')}</td>
              <td className="p-2 num">{s.saldo < 0 ? <span className="badge bad">{s.saldo.toLocaleString('id-ID')}</span> : s.saldo.toLocaleString('id-ID')}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {[...d.material].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 50).map((m) => (
        <div key={m.id} className="list-row flex items-center gap-2 text-sm">
          <span className={`badge ${m.jenis === 'masuk' ? 'ok' : 'warn'}`}>{m.jenis === 'masuk' ? 'Masuk' : 'Keluar'}</span>
          <span className="mr-auto">{formatTanggal(m.tanggal)} · {m.nama}</span><span className="num">{m.volume.toLocaleString('id-ID')} {m.satuan}</span>
          {boleh && <TombolHapus label={`Hapus mutasi ${m.nama}`} onClick={() => void jalankan(() => hapusMaterial(m.id))} />}
        </div>
      ))}
    </div>
  )
}

// ---------- Transport ----------
function TabTransport({ proyekId, d, boleh, jalankan }: { proyekId: string; d: DataKeuangan; boleh: boolean; jalankan: Jalankan }) {
  const [f, setF] = useState({ tanggal: hariIniIso(), kegiatan: '', nominal: '', penerima: '' })
  return (
    <div className="space-y-3">
      {boleh && (
        <div className="card grid gap-3 sm:grid-cols-3 items-end">
          <Bidang id="tp-tanggal" label="Tanggal"><input id="tp-tanggal" type="date" className="input" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></Bidang>
          <Bidang id="tp-kegiatan" label="Kegiatan"><input id="tp-kegiatan" className="input" value={f.kegiatan} onChange={(e) => setF({ ...f, kegiatan: e.target.value })} /></Bidang>
          <Bidang id="tp-nominal" label="Transport per orang (Rp)"><input id="tp-nominal" className="input num" inputMode="numeric" value={f.nominal} onChange={(e) => setF({ ...f, nominal: e.target.value })} /></Bidang>
          <div className="sm:col-span-3">
            <Bidang id="tp-penerima" label="Penerima (satu per baris: Nama - Jabatan)">
              <textarea id="tp-penerima" className="input" rows={4} value={f.penerima} onChange={(e) => setF({ ...f, penerima: e.target.value })} />
            </Bidang>
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <button type="button" className="btn" onClick={() => {
              const n = parseRupiah(f.nominal)
              const penerima = f.penerima.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const [nama, ...j] = x.split(' - '); return { nama: nama.trim(), jabatan: j.join(' - ').trim() } })
              if (!f.kegiatan.trim() || !n || !penerima.length) return
              void jalankan(() => tambahTransport({ proyek_id: proyekId, tanggal: f.tanggal, kegiatan: f.kegiatan.trim(), nominal_per_orang: n }, penerima))
                .then(() => setF({ ...f, kegiatan: '', penerima: '' }))
            }}>Simpan daftar transport</button>
          </div>
        </div>
      )}
      {d.transport.length === 0 && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada daftar transport.</p>}
      {[...d.transport].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).map((t) => {
        const n = d.penerima.filter((p) => p.transport_id === t.id).length
        return (
          <div key={t.id} className="list-row flex flex-wrap items-center gap-2 text-sm">
            <span className="mr-auto">{formatTanggal(t.tanggal)} · {t.kegiatan} · {n} orang</span>
            <span className="num">{rp(n * t.nominal_per_orang)}</span>
            <Link className="btn btn-sm btn-ghost" to={`/proyek/${proyekId}/keuangan/cetak/transport/${t.id}`}>Cetak daftar</Link>
            {boleh && <TombolHapus label={`Hapus transport ${t.kegiatan}`} onClick={() => void jalankan(() => hapusTransport(t.id))} />}
          </div>
        )
      })}
    </div>
  )
}

// ---------- Aktual & plafon (Admin/TL) ----------
function TabAktual({ proyekId, d, jalankan }: { proyekId: string; d: DataKeuangan; jalankan: Jalankan }) {
  const [pl, setPl] = useState({ nama: '', plafon: '' })
  const [f, setF] = useState({ pelaksana_id: '', tanggal: hariIniIso(), uraian: '', kategori: 'bahan', nominal: '' })
  const pilih = f.pelaksana_id || d.pelaksana[0]?.id || ''
  return (
    <div className="space-y-3">
      <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Hanya terlihat oleh Admin dan Team Leader. Tidak masuk buku resmi sekolah.</p>
      <div className="card grid gap-3 sm:grid-cols-3 items-end">
        <Bidang id="pl-nama" label="Nama pelaksana"><input id="pl-nama" className="input" value={pl.nama} onChange={(e) => setPl({ ...pl, nama: e.target.value })} /></Bidang>
        <Bidang id="pl-plafon" label="Plafon (Rp)"><input id="pl-plafon" className="input num" inputMode="numeric" value={pl.plafon} onChange={(e) => setPl({ ...pl, plafon: e.target.value })} /></Bidang>
        <button type="button" className="btn" onClick={() => {
          const n = parseRupiah(pl.plafon)
          if (!pl.nama.trim() || n === null) return
          void jalankan(() => tambahPelaksana({ proyek_id: proyekId, nama: pl.nama.trim(), plafon: n })).then(() => setPl({ nama: '', plafon: '' }))
        }}>Tambah pelaksana</button>
      </div>
      {d.pelaksana.map((p) => {
        const s = sisaPlafon(p, d.aktual)
        return (
          <div key={p.id} className="card space-y-1">
            <div className="flex flex-wrap gap-2"><span className="font-semibold mr-auto">{p.nama}</span><span className="num">{rp(s.terpakai)} dari {rp(p.plafon)}</span></div>
            <div style={{ height: 8, background: 'var(--bg-hover)', borderRadius: 4 }}>
              <div style={{ width: `${Math.min(100, s.persen)}%`, height: 8, borderRadius: 4, background: s.persen > 100 ? 'var(--crit)' : s.persen > 85 ? 'var(--mild)' : 'var(--accent-primary)' }} />
            </div>
            <p className="text-xs num" style={{ color: 'var(--text-secondary)' }}>Sisa {rp(s.sisa)} ({s.persen}%)</p>
          </div>
        )
      })}
      {d.pelaksana.length > 0 && (
        <div className="card grid gap-3 sm:grid-cols-5 items-end">
          <Bidang id="ak-pl" label="Pelaksana">
            <select id="ak-pl" className="input" value={pilih} onChange={(e) => setF({ ...f, pelaksana_id: e.target.value })}>{d.pelaksana.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}</select>
          </Bidang>
          <Bidang id="ak-tanggal" label="Tanggal"><input id="ak-tanggal" type="date" className="input" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></Bidang>
          <Bidang id="ak-uraian" label="Uraian"><input id="ak-uraian" className="input" value={f.uraian} onChange={(e) => setF({ ...f, uraian: e.target.value })} /></Bidang>
          <Bidang id="ak-kategori" label="Kategori">
            <select id="ak-kategori" className="input" value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value })}>
              {(['bahan', 'upah', 'alat', 'transport', 'operasional', 'lainnya'] as KategoriTrx[]).map((k) => <option key={k} value={k}>{LABEL_KATEGORI_TRX[k]}</option>)}
            </select>
          </Bidang>
          <Bidang id="ak-nominal" label="Nominal (Rp)"><input id="ak-nominal" className="input num" inputMode="numeric" value={f.nominal} onChange={(e) => setF({ ...f, nominal: e.target.value })} /></Bidang>
          <div className="sm:col-span-5 flex justify-end">
            <button type="button" className="btn" onClick={() => {
              const n = parseRupiah(f.nominal)
              if (!f.uraian.trim() || !n) return
              void jalankan(() => tambahAktual({ proyek_id: proyekId, pelaksana_id: pilih, tanggal: f.tanggal, uraian: f.uraian.trim(), kategori: f.kategori, nominal: n }))
                .then(() => setF({ ...f, uraian: '', nominal: '' }))
            }}>Catat pengeluaran aktual</button>
          </div>
        </div>
      )}
      {[...d.aktual].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).map((a) => (
        <div key={a.id} className="list-row flex items-center gap-2 text-sm">
          <span className="mr-auto">{formatTanggal(a.tanggal)} · {a.uraian} · {d.pelaksana.find((p) => p.id === a.pelaksana_id)?.nama}</span>
          <span className="num">{rp(a.nominal)}</span>
          <TombolHapus label={`Hapus pengeluaran ${a.uraian}`} onClick={() => void jalankan(() => hapusAktual(a.id))} />
        </div>
      ))}
    </div>
  )
}
