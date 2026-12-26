// Dashboard khusus Admin: keuangan, dokumen administrasi, dan hal administrasi yang perlu dibereskan.
// Progres fisik & Kurva S (pekerjaan pengawas/perencana) tidak ditampilkan di sini.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Proyek } from '../../lib/db-types'
import { angkaRupiah, formatRupiah, formatTanggal } from '../../lib/format'
import { GrafikBatang } from '../../lib/GrafikBatang'
import { GalatMuat } from '../../layout/GalatMuat'
import { useLayarHp } from '../../layout/useLayarHp'
import { useDokumenSekolah, type JenisDokSekolah } from '../dokumen-sekolah/api-dokumen-sekolah'
import { useKeuangan } from '../keuangan/api-keuangan'
import { namaBulan } from '../keuangan/TabTutup'
import { akhirBulan, ditutupSampai, periksaBulan } from '../keuangan/tutup-core'
import { hariIniIso } from '../pengawasan/ringkas'
import { LABEL_KATEGORI_TRX, type KategoriTrx } from '../keuangan/keuangan-core'
import { arusKas, arusKasBulanan, pengeluaranPerKategori, perhatianAdmin } from './dashboard-core'

const JENIS_DOK: JenisDokSekolah[] = ['pendahuluan', 'kemajuan', 'bast_p2sp', 'bast_dinas']
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const JENIS_TRX = { masuk: 'Masuk', keluar: 'Keluar', pindah: 'Pindah buku' } as const
const labelBulan = (b: string) => `${BULAN[Number(b.slice(5, 7)) - 1]} ${b.slice(0, 4)}`
const Kerangka = () => <div className="animate-pulse h-8 rounded-lg" style={{ background: 'var(--bg-hover)' }} aria-label="Memuat" />

function Kartu({ judul, children }: { judul: string; children: ReactNode }) {
  return (
    <div className="card space-y-1.5">
      <h2 className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>{judul}</h2>
      {children}
    </div>
  )
}

export function DashboardAdmin({ proyek }: { proyek: Proyek }) {
  const hp = useLayarHp()
  const qK = useKeuangan(proyek.id)
  const qD = useDokumenSekolah(proyek.id)
  const d = qK.data
  const kas = d ? arusKas(d.transaksi, d.pajak) : null
  const bulanan = d ? arusKasBulanan(d.transaksi) : []
  const kategori = d ? pengeluaranPerKategori(d.transaksi) : []
  // Bulan selesai paling awal yang bukunya belum ditutup
  const kunci = d ? ditutupSampai(d.tutup) : null
  const bulanTutup = bulanan.map((b) => b.bulan).find((b) => akhirBulan(b) <= hariIniIso() && (!kunci || akhirBulan(b) > kunci))
  const kurang = d && bulanTutup ? periksaBulan(d, bulanTutup).filter((c) => !c.beres).length : 0
  const perhatian = d ? perhatianAdmin({ transaksi: d.transaksi, pajak: d.pajak, belumLengkap: bulanTutup && kurang ? { bulan: namaBulan(bulanTutup), jumlah: kurang } : null }) : []
  const terakhir = d ? [...d.transaksi].sort((a, b) => b.tanggal.localeCompare(a.tanggal)).slice(0, 5) : []
  const dokTerisi = JENIS_DOK.filter((j) => { const x = qD.data?.get(j); return x?.nomor?.trim() && x.tanggal }).length
  const Besar = ({ children }: { children: ReactNode }) => <p className="num text-left font-semibold angka-sedang">{children}</p>

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-xl font-semibold">Dashboard admin</h1>
          <p className="text-sm" style={{ color: 'var(--text-secondary)', overflowWrap: 'anywhere' }}>{proyek.nama_sekolah} · NPSN {proyek.npsn} · nilai kontrak <span className="num">{formatRupiah(Number(proyek.nilai_bantuan))}</span></p>
        </div>
        <Link to={`/proyek/${proyek.id}/keuangan`} className="btn btn-primary">Catat transaksi</Link>
        <Link to={`/proyek/${proyek.id}/keuangan/cetak`} className="btn btn-ghost">Cetak buku &amp; kuitansi</Link>
      </div>

      {qK.isError && !d ? <GalatMuat teks="Data keuangan tidak bisa dimuat." /> : <>
      <div className="kisi-uang">
        <Kartu judul="Dana masuk">{kas ? <Besar>{formatRupiah(kas.masuk)}</Besar> : <Kerangka />}</Kartu>
        <Kartu judul="Dana keluar">{kas ? <Besar>{formatRupiah(kas.keluar)}</Besar> : <Kerangka />}</Kartu>
        <Kartu judul="Saldo buku kas">{kas ? <><Besar>{formatRupiah(kas.saldo)}</Besar>{kas.titipanPajak > 0 && <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Termasuk pajak belum disetor {formatRupiah(kas.titipanPajak)}</p>}</> : <Kerangka />}</Kartu>
        <Kartu judul="Dokumen administrasi">
          {qD.data ? <><Besar>{dokTerisi} dari {JENIS_DOK.length}</Besar><p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Nomor dan tanggalnya sudah diisi</p></> : qD.isError ? <p className="text-sm">Tidak bisa dimuat</p> : <Kerangka />}
        </Kartu>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card min-w-0 space-y-2 lg:col-span-2">
          <h2 className="font-semibold text-lg">Arus kas per bulan</h2>
          {!d ? <Kerangka /> : bulanan.length === 0 ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada transaksi.</p> : (
            <GrafikBatang judul="Arus kas per bulan" kategori={bulanan.map((b) => labelBulan(b.bulan))} format={formatRupiah}
              seri={[{ nama: 'Masuk', nilai: bulanan.map((b) => b.masuk), warna: 'utama' }, { nama: 'Keluar', nilai: bulanan.map((b) => b.keluar), warna: 'banding', garis: true }]} />
          )}
        </div>
        <div className="card min-w-0 space-y-2">
          <h2 className="font-semibold text-lg">Perlu perhatian</h2>
          {!d ? <Kerangka /> : perhatian.length === 0 ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Administrasi keuangan rapi.</p> : (
            <ul className="space-y-1" aria-label="Perlu perhatian admin">{perhatian.map((x) => <li key={x}><span className="badge warn">{x}</span></li>)}</ul>
          )}
          {bulanTutup && <Link to={`/proyek/${proyek.id}/keuangan?tab=tutup`} className="btn btn-sm">Tutup buku {namaBulan(bulanTutup)}</Link>}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card min-w-0 space-y-2">
          <h2 className="font-semibold text-lg">Pengeluaran per kategori</h2>
          {!d ? <Kerangka /> : kategori.length === 0 ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada pengeluaran.</p> : (
            <GrafikBatang judul="Pengeluaran per kategori" kategori={kategori.map((k) => LABEL_KATEGORI_TRX[k.kategori as KategoriTrx] ?? k.kategori)} format={formatRupiah}
              seri={[{ nama: 'Pengeluaran', nilai: kategori.map((k) => k.nominal), warna: 'kedua' }]} />
          )}
        </div>
        <div className="card min-w-0 space-y-2 lg:col-span-2">
          <div className="flex items-center gap-2"><h2 className="font-semibold text-lg mr-auto">Transaksi terakhir</h2>
            <Link to={`/proyek/${proyek.id}/keuangan`} className="btn btn-sm btn-ghost">Semua transaksi</Link></div>
          {!d ? <Kerangka /> : terakhir.length === 0 ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada transaksi.</p> : hp ? (
            <ul className="space-y-2" aria-label="Transaksi terakhir">{terakhir.map((t) => (
              <li key={t.id} className="list-row text-sm">
                <p style={{ overflowWrap: 'anywhere' }}>{t.uraian}</p>
                <p className="flex flex-wrap gap-x-2"><span className="mr-auto" style={{ color: 'var(--text-secondary)' }}>{formatTanggal(t.tanggal)} · {JENIS_TRX[t.jenis]}</span>
                  <strong className="num whitespace-nowrap">{formatRupiah(t.nominal)}</strong></p>
              </li>
            ))}</ul>
          ) : (
            <div className="overflow-x-auto">
              <table className="tabel tabel-rupiah w-full text-sm" aria-label="Transaksi terakhir">
                <thead><tr><th>Tanggal</th><th className="kiri">Uraian</th><th>Jenis</th><th className="kanan">Nominal (Rp)</th></tr></thead>
                <tbody>{terakhir.map((t) => (
                  <tr key={t.id}><td>{formatTanggal(t.tanggal)}</td><td className="kiri" style={{ overflowWrap: 'anywhere' }}>{t.uraian}</td>
                    <td>{JENIS_TRX[t.jenis]}</td><td className="kanan">{angkaRupiah(t.nominal)}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      </>}
    </section>
  )
}
