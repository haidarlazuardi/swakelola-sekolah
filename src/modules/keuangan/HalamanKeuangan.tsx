// Halaman Keuangan: ringkasan saldo dan tab Transaksi, Upah, Transport, Aktual, Tutup buku.
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { GalatMuat } from '../../layout/GalatMuat'
import { tanya } from '../../layout/Tanya'
import { pindahMenghilangkanIsian } from '../../lib/penjaga-keluar'
import { useSesi } from '../../auth/useSesi'
import { useProyek } from '../proyek/api'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { hariIniIso } from '../pengawasan/ringkas'
import { useKeuangan } from './api-keuangan'
import { rp } from './bagian'
import { bukuKas, bukuPajak } from './keuangan-core'
import { TabAktual } from './TabAktual'
import { TabTransaksi, type Fokus } from './TabTransaksi'
import { TabTransport } from './TabTransport'
import { TabTutup, namaBulan } from './TabTutup'
import { TabUpah } from './TabUpah'
import { ditutupSampai } from './tutup-core'

type Tab = 'transaksi' | 'upah' | 'transport' | 'aktual' | 'tutup'

export function HalamanKeuangan() {
  const { id } = useParams()
  const proyekId = id!
  const qc = useQueryClient()
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyekId)
  const qP = useProyek(proyekId)
  const qK = useKeuangan(proyekId)
  const [cari] = useSearchParams()
  const [tab, setTab] = useState<Tab>(cari.get('tab') === 'tutup' ? 'tutup' : 'transaksi')
  const [fokus, setFokus] = useState<Fokus | null>(null)
  const [galat, setGalat] = useState<string | null>(null)
  const tl = !!pengguna?.team_leader
  const boleh = bisa({ teamLeader: tl, jabatan }, 'kelola_keuangan') || tl

  if (qP.isLoading || qK.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat keuangan" />
  if (!qP.data || !qK.data) return <GalatMuat teks="Keuangan tidak bisa dimuat." />
  const proyek = qP.data.proyek
  const d = qK.data
  const hariIni = hariIniIso()
  const bank = bukuKas(d.transaksi, 'bank', '2000-01-01', hariIni, d.pajak).saldoAkhir
  const tunai = bukuKas(d.transaksi, 'tunai', '2000-01-01', hariIni, d.pajak).saldoAkhir
  const pajak = bukuPajak(d.transaksi, d.pajak, '2000-01-01', '2100-12-31').belumDisetor
  const kunci = ditutupSampai(d.tutup)
  const masuk = d.transaksi.filter((t) => t.jenis === 'masuk').reduce((s, t) => s + t.nominal, 0)
  const segarkan = () => Promise.all([qc.invalidateQueries({ queryKey: ['keuangan', proyekId] }), qc.invalidateQueries({ queryKey: ['berkas-proyek', proyekId] })])
  /** true bila berhasil; form hanya dikosongkan saat berhasil supaya isian tidak hilang. */
  const jalankan = async (f: () => Promise<unknown>) => {
    setGalat(null)
    try {
      await f()
      await segarkan()
      return true
    } catch (e) {
      setGalat(e instanceof Error ? e.message : 'Gagal menyimpan')
      return false
    }
  }
  const pilihTab = async (k: Tab) => {
    if (k !== tab && (!pindahMenghilangkanIsian() || await tanya('Pindah tab? Isian yang belum disimpan akan hilang.', { ya: 'Pindah', bahaya: true }))) setTab(k)
  }
  const tabs: [Tab, string][] = [['transaksi', 'Transaksi'], ['upah', 'Upah & HOK'], ['transport', 'Transport'], ['tutup', 'Tutup buku'],
    ...(boleh ? [['aktual', 'Aktual & plafon'] as [Tab, string]] : [])]

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Keuangan</h1>
        <Link to={`/proyek/${proyekId}/logistik`} className="btn btn-sm btn-ghost">Logistik (material)</Link>
        <Link to={`/proyek/${proyekId}/keuangan/cetak`} className="btn btn-sm btn-ghost">Cetak buku &amp; laporan</Link>
      </div>
      <div className="kisi-uang">
        <Kartu label="Dana diterima" nilai={rp(masuk)} catatan={`dari ${rp(proyek.nilai_bantuan)}`} />
        <Kartu label="Saldo bank" nilai={rp(bank)} />
        <Kartu label="Saldo kas tunai" nilai={rp(tunai)} />
        <Kartu label="Pajak belum disetor" nilai={rp(pajak)} />
      </div>
      <div role="tablist" className="flex flex-wrap gap-2">
        {tabs.map(([k, l]) => <button key={k} role="tab" type="button" aria-selected={tab === k} className={`seg-btn${tab === k ? ' is-active' : ''}`} onClick={() => void pilihTab(k)}>{l}</button>)}
      </div>
      {kunci && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Buku sudah ditutup sampai {namaBulan(kunci)}.</p>}
      {galat && <p className="field-error" role="alert">{galat}</p>}
      {tab === 'transaksi' && <TabTransaksi proyekId={proyekId} d={d} boleh={boleh} jalankan={jalankan} segarkan={segarkan} fokus={fokus} lepasFokus={() => setFokus(null)} keTab={pilihTab} />}
      {tab === 'upah' && <TabUpah proyekId={proyekId} d={d} boleh={boleh} jalankan={jalankan} />}
      {tab === 'transport' && <TabTransport proyekId={proyekId} d={d} boleh={boleh} jalankan={jalankan} />}
      {tab === 'tutup' && <TabTutup proyekId={proyekId} d={d} boleh={boleh} tl={tl} jalankan={jalankan} lihat={(c) => { setFokus({ label: `${c.label}: ${c.jumlah} transaksi belum`, ids: c.transaksi }); setTab('transaksi') }} />}
      {tab === 'aktual' && boleh && <TabAktual proyekId={proyekId} d={d} jalankan={jalankan} />}
    </section>
  )
}

function Kartu({ label, nilai, catatan }: { label: string; nilai: string; catatan?: string }) {
  return (
    <div className="card space-y-1">
      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{label}</p>
      {/* Nominal tidak dipatahkan (Rp di satu baris, angka di baris lain); ukurannya menyesuaikan lebar kartu */}
      <p className="font-semibold num text-left whitespace-nowrap" style={{ fontSize: 'clamp(13px, 3.6vw, 16px)' }}>{nilai}</p>
      {catatan && <p className="text-xs num text-left" style={{ color: 'var(--text-secondary)' }}>{catatan}</p>}
    </div>
  )
}
