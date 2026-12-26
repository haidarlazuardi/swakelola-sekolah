// Transport P2SP: daftar penerima sekaligus transaksi buku kasnya.
import { lengkapDulu } from '../../layout/arahkan'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { aksiAda } from '../../layout/MenuAksi'
import { PilihBaris } from '../../layout/PilihBaris'
import { InputRupiah } from '../../layout/InputRupiah'
import { formatTanggal, parseRupiah } from '../../lib/format'
import { hariIniIso } from '../pengawasan/ringkas'
import { catatTransport, hapusTransport, simpanTransport, type DataKeuangan } from './api-keuangan'
import { Bidang, hapusBanyak, hapusSatu, rp, tanyaSaldo, TombolHapus, type Jalankan } from './bagian'
import { FormBayar } from './FormBayar'
import { kekuranganSaldo, type Kas } from './keuangan-core'
import { nomorBukuBaru } from './kuitansi-core'
import { ditutupSampai, terkunci } from './tutup-core'

const uraianTransport = (kegiatan: string) => `Transport P2SP: ${kegiatan}`

export function TabTransport({ proyekId, d, boleh, jalankan }: { proyekId: string; d: DataKeuangan; boleh: boolean; jalankan: Jalankan }) {
  const navigate = useNavigate()
  const urut = [...d.transport].sort((a, b) => b.tanggal.localeCompare(a.tanggal))
  const per = new Map(urut.map((t) => [t.id, t]))
  const trxPer = new Map(d.transaksi.map((t) => [t.id, t]))
  const orang = (id: string) => d.penerima.filter((p) => p.transport_id === id).length
  const kosong = () => ({ id: crypto.randomUUID() as string, idTrx: crypto.randomUUID() as string, tanggal: hariIniIso(), kegiatan: '', nominal: '', penerima: '', catat: true, kas: 'tunai' as Kas })
  const [f, setF] = useState(kosong)
  const [buka, setBuka] = useState<string | null>(null)
  const kunci = ditutupSampai(d.tutup)
  const penerima = f.penerima.split('\n').map((x) => x.trim()).filter(Boolean).map((x) => { const [nama, ...j] = x.split(' - '); return { nama: nama.trim(), jabatan: j.join(' - ').trim() } })
  const total = (parseRupiah(f.nominal) ?? 0) * penerima.length

  async function simpan() {
    const n = parseRupiah(f.nominal)
    if (!lengkapDulu([!f.tanggal, 'Isi tanggalnya dulu', '#tp-tanggal'],
      [f.catat && f.tanggal > hariIniIso(), 'Tanggalnya belum tiba, jadi belum bisa dicatat di buku kas', '#tp-tanggal'],
      [terkunci(f.tanggal, kunci), 'Buku bulan itu sudah ditutup', '#tp-tanggal'],
      [!f.kegiatan.trim(), 'Isi kegiatan dulu', '#tp-kegiatan'], [!n, 'Isi transport per orang dulu', '#tp-nominal'],
      [!penerima.length, 'Isi minimal satu penerima, satu per baris', '#tp-penerima']) || !n) return
    const kurang = f.catat ? kekuranganSaldo(d.transaksi, d.pajak, { id: f.idTrx, tanggal: f.tanggal, jenis: 'keluar', kas: f.kas, ke_kas: null, nominal: total }) : 0
    if (kurang > 0 && !await tanyaSaldo(f.kas, kurang)) return
    const ok = await jalankan(() => simpanTransport({ id: f.id, proyek_id: proyekId, tanggal: f.tanggal, kegiatan: f.kegiatan.trim(), nominal_per_orang: n }, penerima,
      f.catat ? { id: f.idTrx, tanggal: f.tanggal, kas: f.kas, nomor_bukti: nomorBukuBaru(d.transaksi, f.tanggal), uraian: uraianTransport(f.kegiatan.trim()), penerima: `${penerima.length} orang (daftar terlampir)` } : null))
    if (ok) setF({ ...kosong(), tanggal: f.tanggal, nominal: f.nominal, catat: f.catat, kas: f.kas })
  }
  const hapus = (id: string) => jalankan(() => hapusTransport(id))

  return (
    <div className="space-y-3">
      {boleh && (
        <div className="card grid gap-3 sm:grid-cols-3 items-end">
          <Bidang id="tp-tanggal" label="Tanggal"><input id="tp-tanggal" type="date" className="input" value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></Bidang>
          <Bidang id="tp-kegiatan" label="Kegiatan"><input id="tp-kegiatan" className="input" value={f.kegiatan} onChange={(e) => setF({ ...f, kegiatan: e.target.value })} /></Bidang>
          <Bidang id="tp-nominal" label="Transport per orang (Rp)"><InputRupiah id="tp-nominal" value={f.nominal} onChange={(e) => setF({ ...f, nominal: e.target.value })} /></Bidang>
          <div className="sm:col-span-3">
            <Bidang id="tp-penerima" label="Penerima (satu per baris: Nama - Jabatan)">
              <textarea id="tp-penerima" className="input" rows={4} value={f.penerima} onChange={(e) => setF({ ...f, penerima: e.target.value })} />
            </Bidang>
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={f.catat} onChange={(e) => setF({ ...f, catat: e.target.checked })} /> Langsung catat {total > 0 && <span className="num">{rp(total)}</span>} ke buku kas</label>
          {f.catat ? (
            <Bidang id="tp-kas" label="Dibayar dari">
              <select id="tp-kas" className="input" value={f.kas} onChange={(e) => setF({ ...f, kas: e.target.value as Kas })}><option value="tunai">Kas tunai</option><option value="bank">Bank</option></select>
            </Bidang>
          ) : <div />}
          <div className="sm:col-span-3 flex justify-end">
            <button type="button" className="btn" onClick={() => void simpan()}>Simpan daftar transport</button>
          </div>
        </div>
      )}
      {d.transport.length === 0 && <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Belum ada daftar transport.</p>}
      {urut.length > 0 && (
      <PilihBaris urut={urut.map((t) => t.id)} sebutan="daftar transport" label={(id) => `transport ${per.get(id)!.kegiatan}`}
        aksi={(id) => aksiAda({ label: 'Cetak daftar', jalankan: () => navigate(`/proyek/${proyekId}/keuangan/cetak/transport/${id}`) },
          boleh && !per.get(id)!.transaksi_id && hapusSatu(`Hapus transport ${per.get(id)!.kegiatan}`, () => void hapus(id)))}
        aksiBanyak={boleh ? hapusBanyak('daftar transport', hapusTransport, jalankan) : undefined}
        salin={{ kepala: ['Tanggal', 'Kegiatan', 'Penerima (orang)', 'Per orang (Rp)', 'Jumlah (Rp)'], baris: (id) => { const t = per.get(id)!; return [formatTanggal(t.tanggal), t.kegiatan, orang(id), t.nominal_per_orang, orang(id) * t.nominal_per_orang] } }}>
      {(pilihan) => (<>
      <div className="flex justify-end">{pilihan.tombol(true)}</div>
      {urut.map((t) => {
        const n = orang(t.id)
        const trx = t.transaksi_id ? trxPer.get(t.transaksi_id) : undefined
        return (
          <div key={t.id} {...pilihan.baris(t.id, 'list-row space-y-2 text-sm')}>
            <div className="flex flex-wrap items-center gap-2">
              {pilihan.centangan(t.id)}
              <span className="mr-auto">{formatTanggal(t.tanggal)} · {t.kegiatan} · {n} orang</span>
              <span className={`badge ${trx ? 'ok' : 'warn'}`}>{trx ? `Di buku kas · ${trx.nomor_bukti || formatTanggal(trx.tanggal)}` : 'Belum di buku kas'}</span>
              <span className="num">{rp(n * t.nominal_per_orang)}</span>
              {boleh && !trx && n > 0 && <button type="button" className="btn btn-sm btn-ghost" aria-expanded={buka === t.id} onClick={() => setBuka(buka === t.id ? null : t.id)}>Catat ke buku kas</button>}
              <Link className="btn btn-sm btn-ghost" to={`/proyek/${proyekId}/keuangan/cetak/transport/${t.id}`}>Cetak daftar</Link>
              {trx && <Link className="btn btn-sm btn-ghost" to={`/proyek/${proyekId}/keuangan/cetak/kuitansi/${trx.id}`}>Kuitansi</Link>}
              {boleh && !trx && <TombolHapus label={`Hapus transport ${t.kegiatan}`} onClick={() => void hapus(t.id)} />}
            </div>
            {buka === t.id && !trx && (
              <FormBayar id={`tp-${t.id}`} kategori="transport" total={n * t.nominal_per_orang} tanggal={t.tanggal < hariIniIso() ? t.tanggal : hariIniIso()} d={d}
                uraian={uraianTransport(t.kegiatan)} penerima={`${n} orang (daftar terlampir)`} kirim={(b) => jalankan(() => catatTransport(t.id, b))} />
            )}
          </div>
        )
      })}
      </>)}
      </PilihBaris>
      )}
    </div>
  )
}
