// Mencatat satu daftar (upah atau transport) ke buku kas: transaksi baru, atau tautan ke transaksi yang sudah terlanjur dicatat.
import { lengkapDulu } from '../../layout/arahkan'
import { useState } from 'react'
import { formatTanggal } from '../../lib/format'
import { hariIniIso } from '../pengawasan/ringkas'
import type { CaraBayar, DataKeuangan } from './api-keuangan'
import { Bidang, rp, tanyaSaldo } from './bagian'
import { kaitanTransaksi } from './bukti-core'
import { kekuranganSaldo, type Kas } from './keuangan-core'
import { nomorBukuBaru } from './kuitansi-core'
import { ditutupSampai, terkunci } from './tutup-core'

export function FormBayar({ id, kategori, total, tanggal, uraian, penerima, d, kirim }: {
  /** Awalan id isian, supaya beberapa form di satu halaman tidak bertabrakan. */
  id: string
  kategori: 'upah' | 'transport'; total: number; tanggal: string; uraian: string; penerima: string
  d: DataKeuangan; kirim: (b: CaraBayar) => Promise<boolean>
}) {
  const [f, setF] = useState({ tanggal, kas: 'tunai' as Kas, pakai: '' })
  // Id tetap selama form terbuka: kirim ulang setelah galat jaringan tidak menggandakan transaksi
  const [idBaru, setIdBaru] = useState(() => crypto.randomUUID() as string)
  const [proses, setProses] = useState(false)
  const k = kaitanTransaksi(d)
  const ada = d.transaksi.filter((t) => t.jenis === 'keluar' && t.kategori === kategori && t.nominal === total && !k.upah.has(t.id) && !k.transport.has(t.id))
  const pakai = ada.some((t) => t.id === f.pakai) ? f.pakai : ''
  async function simpan() {
    if (!pakai) {
      if (!lengkapDulu([!f.tanggal, 'Isi tanggal bayar dulu', `#${id}-tanggal`], [f.tanggal > hariIniIso(), 'Tanggal bayar belum tiba', `#${id}-tanggal`],
        [terkunci(f.tanggal, ditutupSampai(d.tutup)), 'Buku bulan itu sudah ditutup', `#${id}-tanggal`])) return
      const kurang = kekuranganSaldo(d.transaksi, d.pajak, { id: idBaru, tanggal: f.tanggal, jenis: 'keluar', kas: f.kas, ke_kas: null, nominal: total })
      if (kurang > 0 && !await tanyaSaldo(f.kas, kurang)) return
    }
    setProses(true)
    const ok = await kirim({ uraian, penerima, ...(pakai ? { transaksi_id: pakai } : { id: idBaru, tanggal: f.tanggal, kas: f.kas, nomor_bukti: nomorBukuBaru(d.transaksi, f.tanggal) }) })
    setProses(false)
    if (ok) setIdBaru(crypto.randomUUID())
  }
  return (
    <div className="space-y-2">
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 items-end">
        {ada.length > 0 && (
          <div className="col-span-2 sm:col-span-1">
            <Bidang id={`${id}-pakai`} label="Catat sebagai">
              <select id={`${id}-pakai`} className="input" value={pakai} onChange={(e) => setF({ ...f, pakai: e.target.value })}>
                <option value="">Transaksi baru</option>
                {ada.map((t) => <option key={t.id} value={t.id}>Sudah tercatat: {formatTanggal(t.tanggal)} · {t.uraian}</option>)}
              </select>
            </Bidang>
          </div>
        )}
        {!pakai && <>
          <Bidang id={`${id}-tanggal`} label="Tanggal bayar"><input id={`${id}-tanggal`} type="date" className="input" max={hariIniIso()} value={f.tanggal} onChange={(e) => setF({ ...f, tanggal: e.target.value })} /></Bidang>
          <Bidang id={`${id}-kas`} label="Dibayar dari">
            <select id={`${id}-kas`} className="input" value={f.kas} onChange={(e) => setF({ ...f, kas: e.target.value as Kas })}><option value="tunai">Kas tunai</option><option value="bank">Bank</option></select>
          </Bidang>
        </>}
      </div>
      <button type="button" className="btn btn-sm" disabled={proses} onClick={() => void simpan()}>{proses ? 'Menyimpan…' : pakai ? `Tautkan ${rp(total)}` : `Catat ${rp(total)} ke buku kas`}</button>
    </div>
  )
}
