// Kelengkapan buku per bulan lalu tutup buku: setelah ditutup, isi bulan itu tidak berubah lagi dan cetakannya selalu sama.
import { lengkapDulu } from '../../layout/arahkan'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { tanya } from '../../layout/Tanya'
import { formatTanggal } from '../../lib/format'
import { hariIniIso } from '../pengawasan/ringkas'
import { aturNomorBukti, bukaBuku, tutupBuku, type DataKeuangan } from './api-keuangan'
import { Bidang, type Jalankan } from './bagian'
import { urutkanNomor } from './kuitansi-core'
import { akhirBulan, ditutupSampai, periksaBulan, type Cek } from './tutup-core'

export const namaBulan = (b: string) => formatTanggal(`${b.slice(0, 7)}-01`).replace(/^\S+ /, '')

export function TabTutup({ proyekId, d, boleh, tl, jalankan, lihat }: {
  proyekId: string; d: DataKeuangan; boleh: boolean; tl: boolean; jalankan: Jalankan
  /** Buka tab Transaksi dan tampilkan hanya transaksi ini. */
  lihat: (c: Cek) => void
}) {
  const [proses, setProses] = useState(false)
  const kunci = ditutupSampai(d.tutup)
  const bulanAda = [...new Set([...d.transaksi.map((t) => t.tanggal), ...d.hariKerja.map((h) => h.tanggal), ...d.transport.map((t) => t.tanggal)].map((t) => t.slice(0, 7)))].sort()
  const ditutup = d.tutup.map((t) => t.bulan.slice(0, 7)).sort()
  const [pilih, setPilih] = useState('')
  const bulan = pilih || (bulanAda.find((b) => !ditutup.includes(b)) ?? bulanAda[bulanAda.length - 1] ?? '')
  if (!bulan) return <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada transaksi yang bisa ditutup.</p>
  const cek = periksaBulan(d, bulan)
  const kurang = cek.filter((c) => !c.beres).length
  const sudah = !!kunci && akhirBulan(bulan) <= kunci
  const selesai = akhirBulan(bulan) <= hariIniIso()
  const nomor = urutkanNomor(d.transaksi, kunci)
  const dasar = `/proyek/${proyekId}/keuangan/cetak`
  const kerjakan = async (f: () => Promise<unknown>) => { setProses(true); await jalankan(f); setProses(false) }

  async function rapikanNomor() {
    if (await tanya(`Urutkan ${nomor.length} nomor bukti menurut tanggal? Kuitansi yang sudah dicetak dengan nomor lama perlu dicetak ulang.`, { ya: 'Urutkan' })) await kerjakan(() => aturNomorBukti(proyekId, nomor))
  }
  async function tutup() {
    const awal = kurang ? `Masih ada ${kurang} hal yang belum lengkap di ${namaBulan(bulan)}. Tetap tutup buku?` : `Tutup buku ${namaBulan(bulan)}?`
    if (await tanya(`${awal} Transaksi sampai ${formatTanggal(akhirBulan(bulan))} tidak bisa diubah lagi, kecuali dibuka oleh Team Leader.`, { ya: 'Tutup buku' })) await kerjakan(() => tutupBuku(proyekId, bulan))
  }
  async function buka(b: string) {
    if (await tanya(`Buka lagi buku ${namaBulan(b)}? Cetakan yang sudah ditandatangani bisa jadi berbeda setelah ada perubahan.`, { ya: 'Buka lagi', bahaya: true })) await kerjakan(() => bukaBuku(proyekId, b))
  }

  return (
    <div className="space-y-3">
      <div className="card space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <Bidang id="tb-bulan" label="Bulan buku">
            <select id="tb-bulan" className="input" value={bulan} onChange={(e) => setPilih(e.target.value)}>
              {bulanAda.map((b) => <option key={b} value={b}>{namaBulan(b)}{ditutup.includes(b) ? ' (ditutup)' : ''}</option>)}
            </select>
          </Bidang>
          <span className={`badge ${sudah ? 'ok' : kurang ? 'warn' : 'info'}`}>{sudah ? 'Sudah ditutup' : kurang ? `${kurang} hal belum lengkap` : 'Lengkap, siap ditutup'}</span>
        </div>
        <ul className="space-y-1" aria-label={`Kelengkapan ${namaBulan(bulan)}`}>
          {cek.map((c) => (
            <li key={c.kunci} className="flex items-center gap-2 text-sm">
              <span className={`badge shrink-0 ${c.beres ? 'ok' : 'warn'}`}>{c.beres ? 'Beres' : `${c.jumlah} belum`}</span>
              <span className="mr-auto min-w-0">{c.label}</span>
              {c.transaksi.length > 0 && <button type="button" className="btn btn-sm btn-ghost shrink-0" onClick={() => lihat(c)}>Lihat transaksinya</button>}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2 justify-end">
          <Link className="btn btn-ghost" to={`${dasar}/buku/bku/${bulan}`}>Cetak BKU</Link>
          {boleh && nomor.length > 0 && <button type="button" className="btn" disabled={proses} onClick={() => void rapikanNomor()}>Urutkan nomor bukti</button>}
          {boleh && !sudah && <button type="button" className="btn btn-primary" disabled={proses} onClick={() => lengkapDulu([!selesai, `Buku ${namaBulan(bulan)} baru bisa ditutup mulai ${formatTanggal(akhirBulan(bulan))}. Pilih bulan lain kalau perlu.`, '#tb-bulan']) && void tutup()}>{proses ? 'Menyimpan…' : `Tutup buku ${namaBulan(bulan)}`}</button>}
        </div>
        {boleh && !sudah && !selesai && <p className="form-ket">Buku {namaBulan(bulan)} bisa ditutup mulai {formatTanggal(akhirBulan(bulan))}.</p>}
      </div>
      {ditutup.length > 0 && (
        <div className="card space-y-2">
          <h2 className="font-semibold">Bulan yang sudah ditutup</h2>
          <ul className="space-y-1">
            {[...d.tutup].sort((a, b) => b.bulan.localeCompare(a.bulan)).map((t, i) => (
              <li key={t.bulan} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="mr-auto">{namaBulan(t.bulan)} <span style={{ color: 'var(--text-secondary)' }}>· ditutup {formatTanggal(t.ditutup_pada.slice(0, 10))}</span></span>
                {tl && i === 0 && <button type="button" className="btn btn-sm btn-ghost btn-danger" disabled={proses} onClick={() => void buka(t.bulan.slice(0, 7))}>Buka lagi</button>}
              </li>
            ))}
          </ul>
          {!tl && <p className="form-ket">Perlu membetulkan bulan yang sudah ditutup? Minta Team Leader membukanya lagi.</p>}
        </div>
      )}
    </div>
  )
}
