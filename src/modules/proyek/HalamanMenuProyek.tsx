// Halaman pertama saat proyek dibuka: "Dashboard & Kurva-S" ala RumpakaSupervisor.
// Navigasi ke modul lain lewat dock bawah dan sidebar.
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Activity, CalendarClock, TrendingUp, Users, type LucideIcon } from 'lucide-react'
import { useSesi } from '../../auth/useSesi'
import type { Proyek } from '../../lib/db-types'
import { formatRupiah, formatTanggal, formatTanggalPendek } from '../../lib/format'
import { useRingkasanProyek } from '../dashboard/RingkasanProyek'
import { LABEL_CUACA, usePengawasan } from '../pengawasan/api-pengawasan'
import { ItemTertinggal } from '../pengawasan/ItemTertinggal'
import { PengingatSore } from '../pengawasan/PengingatSore'
import { KurvaS } from '../pengawasan/KurvaS'
import { GrafikBatang } from '../../lib/GrafikBatang'
import { tahapRab } from '../ahsp-rab/status-rab-core'
import { DashboardAdmin } from '../dashboard/DashboardAdmin'
import { useIntip } from '../../layout/intip'
import { formatPersen } from '../pengawasan/ringkas'
import { bisa } from '../tim/akses-core'
import { useJabatan } from '../tim/useJabatan'
import { KendaliProyek } from '../kendali/KendaliProyek'
import { GalatMuat } from '../../layout/GalatMuat'
import { useProyek } from './api'
import { langkahMulai } from './langkah-core'
import { LangkahMulai } from './LangkahMulai'

const Kerangka = () => <div className="animate-pulse h-8 rounded-lg" style={{ background: 'var(--bg-hover)' }} aria-label="Memuat ringkasan" />
const tanda = (n: number) => `${n > 0 ? '+' : ''}${formatPersen(n)}`

function KartuAngka({ judul, Ikon, children }: { judul: string; Ikon: LucideIcon; children: ReactNode }) {
  return (
    <div className="card space-y-2">
      <div className="flex items-start gap-2">
        <h2 className="text-xs font-medium mr-auto" style={{ color: 'var(--text-secondary)' }}>{judul}</h2>
        <Ikon size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />
      </div>
      {children}
    </div>
  )
}
const Besar = ({ children, warna }: { children: ReactNode; warna?: string }) => (
  <span className="num font-semibold angka-besar" style={{ color: warna }}>{children}</span>
)
const Ket = ({ children }: { children: ReactNode }) => <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>{children}</p>

function Riwayat({ proyekId, boleh }: { proyekId: string; boleh: boolean }) {
  const q = usePengawasan(proyekId)
  const urut = [...(q.data?.harian ?? [])].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 5)
  const tenaga = (id: string) => (q.data?.tenaga ?? []).filter((t) => t.laporan_id === id).reduce((s, t) => s + t.jumlah, 0)
  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="mr-auto">
          <h2 className="font-semibold">Riwayat laporan harian</h2>
          <Ket>Lima laporan terakhir; buka Harian di menu bawah untuk semua laporan</Ket>
        </div>
        {boleh && <Link to={`/proyek/${proyekId}/harian?isi=hari-ini`} className="btn btn-primary">Laporan baru</Link>}
      </div>
      {q.isError && !q.data ? <GalatMuat teks="Laporan harian tidak bisa dimuat." /> : !q.data ? <Kerangka /> : urut.length === 0 ? <Ket>Belum ada laporan harian.</Ket> : (
        <div className="overflow-x-auto">
          <table className="tabel w-full text-sm">
            <thead><tr><th>Tanggal</th><th>Tenaga</th><th className="hidden sm:table-cell">Cuaca pagi</th><th>Catatan</th></tr></thead>
            <tbody>{urut.map((h) => (
              <tr key={h.id}>
                {/* HP: tanggal singkat dan kolom cuaca disembunyikan supaya catatan tidak terhimpit jadi satu kata per baris */}
                <td className="whitespace-nowrap"><Link to={`/proyek/${proyekId}/harian?tanggal=${h.tanggal}`} className="font-medium" aria-label={formatTanggal(h.tanggal)}>
                  <span className="sm:hidden" aria-hidden="true">{formatTanggalPendek(h.tanggal)}</span><span className="hidden sm:inline">{formatTanggal(h.tanggal)}</span></Link></td>
                <td className="num whitespace-nowrap">{tenaga(h.id)} orang</td>
                <td className="hidden sm:table-cell">{h.cuaca_pagi ? LABEL_CUACA[h.cuaca_pagi] : '-'}</td>
                <td style={{ overflowWrap: 'anywhere' }}>{h.catatan || '-'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Dashboard({ proyek }: { proyek: Proyek }) {
  const q = useRingkasanProyek(proyek)
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyek.id)
  const pg = usePengawasan(proyek.id)
  const boleh = bisa({ teamLeader: !!pengguna?.team_leader, jabatan }, 'isi_harian') || !!pengguna?.team_leader
  const bolehCekRab = !!pengguna?.team_leader || jabatan.includes('pengawas')
  const r = q.data?.ring
  const harian = pg.data?.harian ?? []
  const terakhir = harian.map((h) => h.tanggal).sort().pop()
  const telat = !!r && r.deviasi < 0
  const gagal = q.isError && !q.data
  const rab = q.data?.rab
  // Tanpa pekerjaan di RAB semua angka dan grafiknya nol: yang ditampilkan urutan kerjanya, bukan deretan nol
  const belumAda = rab?.jumlahItem === 0 && pg.data?.harian.length === 0
  const penyusun = !!pengguna?.team_leader || jabatan.includes('perencana')
  const langkah = penyusun && rab ? langkahMulai(proyek.id, { ...rab, adaTanggal: !!proyek.tanggal_mulai && !!proyek.durasi_hari, tahap: tahapRab(proyek), jadwalTerkunci: proyek.status_jadwal === 'disahkan' }) : []

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-xl font-semibold">Dashboard &amp; Kurva-S</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>
            {proyek.nama_sekolah} · NPSN {proyek.npsn} · {proyek.jenjang}{proyek.kabupaten ? ` · ${proyek.kabupaten}` : ''}
          </p>
        </div>
        <Link to={`/proyek/${proyek.id}/info`} className="btn btn-ghost">Data sekolah</Link>
      </div>

      {tahapRab(proyek) === 'dicek' && !pengguna?.team_leader && (
        <div className="list-row flex flex-wrap items-center gap-2" role="status">
          <span className="badge warn">Menunggu dicek</span>
          <p className="text-sm mr-auto">{bolehCekRab ? 'Perencana sudah menyerahkan RAB. Cek lalu kunci, atau kembalikan dengan catatan.' : 'RAB sudah diserahkan dan menunggu dicek.'}</p>
          <Link to={`/proyek/${proyek.id}/rab`} className="btn btn-sm">{bolehCekRab ? 'Cek RAB' : 'Buka RAB'}</Link>
        </div>
      )}

      {jabatan.includes('pengawas') && q.data && pg.data && <PengingatSore proyek={proyek} belumDikunci={q.data.belumDikunci} progres={q.data.ring.progresFisik} tanggalLaporan={harian.map((h) => h.tanggal)} />}

      {pengguna?.team_leader && <KendaliProyek proyek={proyek} />}

      <LangkahMulai langkah={langkah} />

      {gagal ? <GalatMuat teks="Ringkasan proyek tidak bisa dimuat." /> : belumAda ? (!penyusun &&
        <p className="list-row text-sm" role="status">RAB belum disusun. Progres dan kurva S tampil setelah perencana mengisi RAB.</p>
      ) : <>
      {q.data?.target && <ItemTertinggal proyekId={proyek.id} target={q.data.target} tanggal={q.data.hariIni} menu={q.data.menu} />}
      <div className="grid gap-3 sm:gap-4 grid-cols-2 xl:grid-cols-4">
        <KartuAngka judul="Progres rencana" Ikon={CalendarClock}>
          {!r ? <Kerangka /> : <>
            <div className="flex flex-wrap items-center gap-2"><Besar>{formatPersen(r.rencanaSekarang)}</Besar>
              {r.mingguSekarang > 0 && <span className="badge info">Minggu ke-{r.mingguSekarang}</span>}</div>
            <Ket>Target kumulatif s/d minggu aktif</Ket>
          </>}
        </KartuAngka>
        <KartuAngka judul="Realisasi fisik" Ikon={TrendingUp}>
          {!r ? <Kerangka /> : <>
            <Besar>{formatPersen(r.progresFisik)}</Besar>
            <div style={{ height: 6, background: 'var(--bg-hover)', borderRadius: 3 }} aria-hidden="true">
              <div style={{ width: `${Math.max(0, Math.min(100, r.progresFisik))}%`, height: 6, borderRadius: 3, background: 'var(--accent-primary)' }} />
            </div>
          </>}
        </KartuAngka>
        <KartuAngka judul="Deviasi progres" Ikon={Activity}>
          {!r ? <Kerangka /> : <>
            {r.mingguSekarang === 0 ? <><Besar>–</Besar><span className="badge">{proyek.tanggal_mulai ? 'Belum mulai' : 'Tanggal mulai belum diisi'}</span></> : <>
            <Besar warna={telat ? 'var(--danger)' : 'var(--success)'}>{tanda(r.deviasi)}</Besar>
            <span className={`badge ${r.deviasi < -5 ? 'bad' : telat ? 'warn' : 'ok'}`}>{telat ? 'Terlambat dari jadwal' : 'Sesuai / lebih cepat dari jadwal'}</span></>}
          </>}
        </KartuAngka>
        <KartuAngka judul="Log pengawasan" Ikon={Users}>
          {!pg.data ? <Kerangka /> : <>
            <div className="flex items-baseline gap-2"><Besar>{harian.length}</Besar><span className="text-sm" style={{ color: 'var(--text-secondary)' }}>Laporan harian</span></div>
            <Ket>{terakhir ? `Terakhir ${formatTanggal(terakhir)}` : 'Belum ada laporan'}</Ket>
          </>}
        </KartuAngka>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card space-y-2 lg:col-span-2">
          <div className="flex flex-wrap items-start gap-2">
            <div className="mr-auto">
              <h2 className="font-semibold text-lg">Grafik Kurva-S (Rencana vs Realisasi)</h2>
              <Ket>Akumulasi bobot pekerjaan (%) per minggu pelaksanaan proyek</Ket>
            </div>
            <Link to={`/proyek/${proyek.id}/jadwal`} className="btn btn-sm">Buka kurva S</Link>
          </div>
          {!r ? <Kerangka /> : r.rencana.length === 0 ? <Ket>Jadwal rencana belum diisi.</Ket>
            : <KurvaS rencana={r.rencana} realisasi={r.realisasi} mingguSekarang={r.mingguSekarang} />}
        </div>
        <div className="card space-y-3">
          <h2 className="font-semibold text-lg">Keuangan proyek</h2>
          {!q.data ? <Kerangka /> : <>
            <dl className="space-y-1.5 text-sm">
              {([['Nilai kontrak', Number(proyek.nilai_bantuan)], ['Dana masuk', q.data.kas.masuk], ['Dana keluar', q.data.kas.keluar]] as const).map(([l, v]) => (
                <div key={l} className="flex gap-2"><dt className="whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>{l}</dt><dd className="ml-auto num whitespace-nowrap">{formatRupiah(v)}</dd></div>
              ))}
              <div className="flex gap-2 pt-1.5" style={{ borderTop: '1px solid var(--border-subtle)' }}><dt className="font-medium">Saldo</dt><dd className="ml-auto num font-semibold whitespace-nowrap">{formatRupiah(q.data.kas.saldo)}</dd></div>
            </dl>
            <div className="space-y-1">
              <div className="flex text-xs"><span style={{ color: 'var(--text-secondary)' }}>Kelengkapan dokumen</span><span className="ml-auto num">{q.data.dok.persen}%</span></div>
              <div style={{ height: 6, background: 'var(--bg-hover)', borderRadius: 3 }} aria-hidden="true">
                <div style={{ width: `${q.data.dok.persen}%`, height: 6, borderRadius: 3, background: 'var(--accent-line)' }} />
              </div>
            </div>
            {q.data.peringatan.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>Perlu perhatian</p>
                <ul className="flex flex-wrap gap-1">{q.data.peringatan.map((x) => <li key={x}><span className="badge warn">{x}</span></li>)}</ul>
              </div>
            )}
          </>}
        </div>
      </div>

      {(q.data?.perMenu?.length ?? 0) > 1 && (
        <div className="card space-y-2">
          <h2 className="font-semibold text-lg">Progres per bangunan</h2>
          <GrafikBatang judul="Progres per bangunan" maks={100} kategori={q.data!.perMenu.map((m) => m.nama)} format={formatPersen}
            seri={[{ nama: 'Realisasi', nilai: q.data!.perMenu.map((m) => m.progres), warna: 'banding' }]} />
        </div>
      )}
      </>}

      {!belumAda &&       <Riwayat proyekId={proyek.id} boleh={boleh} />}
    </section>
  )
}

/** Admin murni (bukan TL/pengawas/perencana) mendapat dashboard admin; dengan Intip bisa beralih ke ringkasan proyek. */
function PilihDashboard({ proyek }: { proyek: Proyek }) {
  const { pengguna } = useSesi()
  const jabatan = useJabatan(proyek.id)
  const [intip] = useIntip()
  const [tampil, setTampil] = useState<'admin' | 'proyek'>('admin')
  const adminSaja = !pengguna?.team_leader && jabatan.includes('admin') && !jabatan.includes('pengawas') && !jabatan.includes('perencana')
  if (!adminSaja) return <Dashboard proyek={proyek} />
  const tampilan = intip ? tampil : 'admin'
  return (
    <div className="space-y-4">
      {intip && (
        <div className="flex gap-2" role="group" aria-label="Pilih tampilan dashboard">
          <button type="button" className={`btn btn-sm ${tampilan === 'admin' ? '' : 'btn-ghost'}`} aria-pressed={tampilan === 'admin'} onClick={() => setTampil('admin')}>Ringkasan admin</button>
          <button type="button" className={`btn btn-sm ${tampilan === 'proyek' ? '' : 'btn-ghost'}`} aria-pressed={tampilan === 'proyek'} onClick={() => setTampil('proyek')}>Ringkasan proyek</button>
          {tampilan === 'proyek' && <span className="badge info self-center">lihat saja</span>}
        </div>
      )}
      {tampilan === 'admin' ? <DashboardAdmin proyek={proyek} /> : <Dashboard proyek={proyek} />}
    </div>
  )
}

export function HalamanMenuProyek() {
  const { id } = useParams()
  const q = useProyek(id)
  if (q.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat proyek" />
  if (q.isError && !q.data) return <GalatMuat teks="Proyek tidak bisa dimuat." />
  if (!q.data) return <p className="list-row text-sm" role="alert">Proyek tidak ditemukan.</p>
  return <PilihDashboard proyek={q.data.proyek} />
}
