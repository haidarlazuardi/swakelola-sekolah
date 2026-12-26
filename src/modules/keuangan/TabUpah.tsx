// Upah harian: hari kerja diisi sekali, lalu dibayar per periode. Nominal transaksinya dihitung database dari daftar ini.
import { lengkapDulu } from '../../layout/arahkan'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { aksiAda } from '../../layout/MenuAksi'
import { PilihBaris } from '../../layout/PilihBaris'
import { InputRupiah } from '../../layout/InputRupiah'
import { formatTanggal, parseRupiah } from '../../lib/format'
import { JENIS_TENAGA, LABEL_TENAGA, type JenisTenaga } from '../pengawasan/progres-core'
import { hariIniIso } from '../pengawasan/ringkas'
import { catatUpah, hapusPekerja, setHariKerja, tambahPekerja, type DataKeuangan } from './api-keuangan'
import { Bidang, hapusBanyak, hapusSatu, rp, TombolHapus, type Jalankan } from './bagian'
import { FormBayar } from './FormBayar'
import { rekapUpah } from './keuangan-core'
import { ditutupSampai, terkunci } from './tutup-core'

const tambahHari = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export function TabUpah({ proyekId, d, boleh, jalankan }: { proyekId: string; d: DataKeuangan; boleh: boolean; jalankan: Jalankan }) {
  const [baru, setBaru] = useState({ nama: '', jenis: 'pekerja' as JenisTenaga, upah: '' })
  const [awal, setAwal] = useState(tambahHari(hariIniIso(), -6))
  const [sampaiPilih, setSampai] = useState('')
  const tanggal = Array.from({ length: 7 }, (_, i) => tambahHari(awal, i))
  const sampai = sampaiPilih >= awal ? sampaiPilih : tanggal[6]
  const kunci = ditutupSampai(d.tutup)
  const dibayar = (t: string) => d.bayarUpah.some((b) => t >= b.dari && t <= b.sampai)
  const pekerjaPer = new Map(d.pekerja.map((p) => [p.id, p]))
  const trxPer = new Map(d.transaksi.map((t) => [t.id, t]))
  const hari = new Map(d.hariKerja.map((h) => [`${h.pekerja_id}|${h.tanggal}`, h.hari]))
  const rekap = rekapUpah(d.pekerja, d.hariKerja, awal, sampai)
  const bentrok = d.bayarUpah.find((b) => b.dari <= sampai && b.sampai >= awal)
  const belumDibayar = [...new Set(d.hariKerja.map((h) => h.tanggal).filter((t) => !dibayar(t)))].sort()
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
          <Bidang id="pk-upah" label="Upah harian (Rp)"><InputRupiah id="pk-upah" value={baru.upah} onChange={(e) => setBaru({ ...baru, upah: e.target.value })} /></Bidang>
          <button type="button" className="btn" onClick={() => {
            const u = parseRupiah(baru.upah)
            if (!lengkapDulu([!baru.nama.trim(), 'Isi nama pekerja dulu', '#pk-nama'], [u === null, 'Isi upah hariannya dulu', '#pk-upah']) || u === null) return
            void jalankan(() => tambahPekerja({ proyek_id: proyekId, nama: baru.nama.trim(), jenis: baru.jenis, upah_harian: u })).then((ok) => { if (ok) setBaru({ nama: '', jenis: baru.jenis, upah: baru.upah }) })
          }}>Tambah pekerja</button>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <Bidang id="pk-awal" label="Minggu mulai tanggal"><input id="pk-awal" type="date" className="input" value={awal} onChange={(e) => { if (e.target.value) { setAwal(e.target.value); setSampai('') } }} /></Bidang>
        {belumDibayar.length > 0 && belumDibayar[0] < awal && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setAwal(belumDibayar[0]); setSampai('') }}>Upah belum dibayar sejak {formatTanggal(belumDibayar[0])}</button>
        )}
      </div>
      <PilihBaris urut={d.pekerja.map((p) => p.id)} sebutan="pekerja" label={(id) => pekerjaPer.get(id)!.nama}
        aksi={(id) => aksiAda(boleh && hapusSatu(`Hapus pekerja ${pekerjaPer.get(id)!.nama}`, () => void jalankan(() => hapusPekerja(id))))}
        aksiBanyak={boleh ? hapusBanyak('pekerja', hapusPekerja, jalankan) : undefined}
        salin={{ kepala: ['Pekerja', 'Jenis', 'Upah harian (Rp)', ...tanggal.map(formatTanggal)], baris: (id) => { const p = pekerjaPer.get(id)!; return [p.nama, LABEL_TENAGA[p.jenis], p.upah_harian, ...tanggal.map((t) => hari.get(`${id}|${t}`))] } }}>
      {(pilihan) => (<>
      {d.pekerja.length > 0 && <div className="flex justify-end">{pilihan.tombol()}</div>}
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: 'var(--bg-table-head)' }}>
              {pilihan.kepala}
              <th className="p-2 text-left">Pekerja</th>
              {tanggal.map((t) => <th key={t} className="p-2 num">{t.slice(8)}/{t.slice(5, 7)}{dibayar(t) && <span className="block text-xs font-normal">dibayar</span>}</th>)}
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {d.pekerja.map((p) => (
              <tr key={p.id} {...pilihan.baris(p.id)} style={{ borderTop: '1px solid var(--border-subtle)' }}>
                {pilihan.kotak(p.id)}
                <td className="p-2">{p.nama}<br /><span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{LABEL_TENAGA[p.jenis]} · {rp(p.upah_harian)}</span></td>
                {tanggal.map((t) => {
                  const v = hari.get(`${p.id}|${t}`)
                  return (
                    <td key={t} className="p-1">
                      <select aria-label={`Hari kerja ${p.nama} ${t}`} className="input" style={{ minWidth: '4.2rem' }} disabled={!boleh || dibayar(t) || terkunci(t, kunci)} value={v === undefined ? '' : String(v)}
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
      </>)}
      </PilihBaris>

      {boleh && d.pekerja.length > 0 && (
        <div className="card space-y-3">
          <h2 className="font-semibold">Bayar upah</h2>
          <div className="flex flex-wrap items-end gap-3">
            <Bidang id="by-dari" label="Hari kerja dari"><input id="by-dari" type="date" className="input" value={awal} onChange={(e) => { if (e.target.value) setAwal(e.target.value) }} /></Bidang>
            <Bidang id="by-sampai" label="Sampai"><input id="by-sampai" type="date" className="input" min={awal} value={sampai} onChange={(e) => setSampai(e.target.value)} /></Bidang>
            <p className="text-sm" role="status"><span className="num">{rekap.baris.length}</span> pekerja · <span className="num">{rekap.baris.reduce((s, b) => s + b.hari, 0).toLocaleString('id-ID')}</span> hari kerja · <strong className="num">{rp(rekap.total)}</strong></p>
          </div>
          {bentrok ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Upah {formatTanggal(bentrok.dari)} s.d. {formatTanggal(bentrok.sampai)} sudah dibayar. Pilih periode sesudahnya.</p>
            : rekap.total === 0 ? <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Isi hari kerja periode ini dulu.</p>
            : <FormBayar key={`${awal}|${sampai}`} id="upah" kategori="upah" total={rekap.total} tanggal={sampai < hariIniIso() ? sampai : hariIniIso()} d={d}
                uraian={`Upah tenaga kerja harian ${formatTanggal(awal)} s.d. ${formatTanggal(sampai)}`} penerima={`${rekap.baris.length} pekerja harian`}
                kirim={(b) => jalankan(() => catatUpah({ proyek_id: proyekId, dari: awal, sampai }, b))} />}
        </div>
      )}

      {d.bayarUpah.length > 0 && (
        <div className="space-y-2">
          <h2 className="font-semibold">Upah yang sudah dibayar</h2>
          <ul className="space-y-2">
            {[...d.bayarUpah].sort((a, b) => b.dari.localeCompare(a.dari)).map((b) => {
              const t = trxPer.get(b.transaksi_id)
              return (
                <li key={b.id} className="list-row flex flex-wrap items-center gap-2 text-sm">
                  <span className="mr-auto">{formatTanggal(b.dari)} s.d. {formatTanggal(b.sampai)}{t && <span style={{ color: 'var(--text-secondary)' }}> · dibayar {formatTanggal(t.tanggal)} · {t.nomor_bukti}</span>}</span>
                  <span className="num">{rp(t?.nominal ?? 0)}</span>
                  <Link className="btn btn-sm btn-ghost" to={`/proyek/${proyekId}/keuangan/cetak/daftar-upah/${b.transaksi_id}`}>Daftar upah</Link>
                  <Link className="btn btn-sm btn-ghost" to={`/proyek/${proyekId}/keuangan/cetak/kuitansi/${b.transaksi_id}`}>Kuitansi</Link>
                </li>
              )
            })}
          </ul>
          <p className="form-ket">Ada hari kerja yang salah? Hapus transaksinya di tab Transaksi, betulkan harinya, lalu bayar ulang.</p>
        </div>
      )}
    </div>
  )
}
