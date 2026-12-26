// Dokumen keuangan A4. Semua buku dihitung dari transaksi tercatat (anti-tujuan spec: buku tidak dirancang dari RAB).
import { lengkapDulu } from '../../layout/arahkan'
import { useState, type ReactNode } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { GalatMuat } from '../../layout/GalatMuat'
import type { PejabatProyek, Proyek } from '../../lib/db-types'
import { angkaRupiah, formatRupiah, formatTanggal } from '../../lib/format'
import { terbilang } from '../../lib/terbilang'
import { useRab } from '../ahsp-rab/api-rab'
import { useCco } from '../cco/api-cco'
import { anggaranPerKomponen } from '../keuangan/anggaran-core'
import { butuhSpk } from '../keuangan/bukti-core'
import { denganNomor } from '../keuangan/kuitansi-core'
import { akhirBulan, ditutupSampai, periksaBulan } from '../keuangan/tutup-core'
import { hariIniIso } from '../pengawasan/ringkas'
import { useKeuangan, type DataKeuangan } from '../keuangan/api-keuangan'
import { bukuBank, bukuKas, bukuPajak, LABEL_KATEGORI_TRX, rekapLpj, rekapUpah, sisaPlafon, type Buku, type KategoriTrx } from '../keuangan/keuangan-core'
import { daftarBulan } from '../pengawasan/progres-core'
import { JENIS_TENAGA, LABEL_TENAGA } from '../pengawasan/progres-core'
import { useProyek } from '../proyek/api'
import { tanggalSelesai } from '../proyek/proyek-core'
import { BlokTandaTangan } from './BlokTandaTangan'
import { HalamanA4 } from './HalamanA4'
import { KopSekolah, KopSurat } from './KopSekolah'
import { JudulDok } from './TeksUbah'
import { namaFileDokumen } from './nama-file'
import { bukuBankKeExcel, bukuKeExcel } from '../keuangan/excel-buku'
import { unduhBuffer } from '../ahsp-rab/excel-io'
import { semuaKuitansiKeExcel } from '../dokumen-sekolah/kuitansi-semua'
import { bukuMaterialKeExcel } from '../logistik/excel-logistik'
import { bukuMaterial } from '../logistik/logistik-core'

const rp = (n: number) => formatRupiah(n)
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const namaBulan = (b: string) => { const [y, m] = b.split('-').map(Number); return `${BULAN[m - 1]} ${y}` }
const TTD_KEU = [{ judul: 'Bendahara', peran: 'bendahara' as const }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' as const }]

interface Data { proyek: Proyek; pejabat: PejabatProyek[]; k: DataKeuangan }

function Bingkai({ jenis, akhiran, orientasi, children }: { jenis: string; akhiran?: string; orientasi?: 'portrait' | 'landscape'; children: (d: Data) => ReactNode }) {
  const { id } = useParams()
  const p = useProyek(id)
  const k = useKeuangan(id!)
  if (p.isLoading || k.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!p.data || !k.data) return <GalatMuat teks="Data tidak bisa dimuat." />
  const d = { proyek: p.data.proyek, pejabat: p.data.pejabat, k: { ...k.data, transaksi: denganNomor(k.data.transaksi) } }
  return <HalamanA4 orientasi={orientasi} namaFile={namaFileDokumen(jenis, d.proyek.nama_sekolah, akhiran)}>{children(d)}</HalamanA4>
}

function TabelBuku({ buku, judulSaldo = 'Saldo' }: { buku: Buku; judulSaldo?: string }) {
  return (
    <table className="dok-tabel">
      <thead><tr><th>Tanggal</th><th>No. bukti</th><th>Uraian</th><th>Debet (Rp)</th><th>Kredit (Rp)</th><th>{judulSaldo} (Rp)</th></tr></thead>
      <tbody>
        <tr><td /><td /><td>Saldo awal</td><td /><td /><td className="num">{angkaRupiah(buku.saldoAwal)}</td></tr>
        {buku.baris.map((b) => (
          <tr key={b.id}><td className="dok-tengah">{formatTanggal(b.tanggal)}</td><td>{b.nomor_bukti}</td><td>{b.uraian}</td>
            <td className="num">{b.debet ? angkaRupiah(b.debet) : ''}</td><td className="num">{b.kredit ? angkaRupiah(b.kredit) : ''}</td><td className="num">{angkaRupiah(b.saldo)}</td></tr>
        ))}
        <tr className="dok-total"><td colSpan={3}>Jumlah</td><td className="num">{angkaRupiah(buku.totalDebet)}</td><td className="num">{angkaRupiah(buku.totalKredit)}</td><td className="num">{angkaRupiah(buku.saldoAkhir)}</td></tr>
      </tbody>
    </table>
  )
}

/** Buku bank format klien (BUKU BANK.xlsx): kolom bernomor 1-7, baris pertama saldo awal di kolom debet. */
function TabelBukuBank({ buku }: { buku: Buku }) {
  return (
    <table className="dok-tabel">
      <thead>
        <tr><th>No</th><th>Tanggal</th><th>Uraian</th><th>No. Bukti</th><th>Debet/ Penerimaan (Rp)</th><th>Kredit/ Pengeluaran (Rp)</th><th>Saldo (Rp)</th></tr>
        <tr>{[1, 2, 3, 4, 5, 6, 7].map((n) => <th key={n} className="dok-tengah">{n}</th>)}</tr>
      </thead>
      <tbody>
        <tr><td className="dok-tengah">1</td><td /><td>Saldo awal</td><td /><td className="num">{angkaRupiah(buku.saldoAwal)}</td><td /><td className="num">{angkaRupiah(buku.saldoAwal)}</td></tr>
        {buku.baris.map((b, i) => (
          <tr key={b.id}><td className="dok-tengah">{i + 2}</td><td className="dok-tengah">{formatTanggal(b.tanggal)}</td><td>{b.uraian}</td><td>{b.nomor_bukti}</td>
            <td className="num">{b.debet ? angkaRupiah(b.debet) : ''}</td><td className="num">{b.kredit ? angkaRupiah(b.kredit) : ''}</td><td className="num">{angkaRupiah(b.saldo)}</td></tr>
        ))}
        <tr className="dok-total"><td colSpan={4}>Jumlah</td><td className="num">{angkaRupiah(buku.saldoAwal + buku.totalDebet)}</td><td className="num">{angkaRupiah(buku.totalKredit)}</td><td className="num">{angkaRupiah(buku.saldoAkhir)}</td></tr>
      </tbody>
    </table>
  )
}

const ttdBank = (sekolah: string) => [
  { judul: `Kepala ${sekolah}`, peran: 'kepala_sekolah' as const, pengantar: 'Mengetahui,' },
  { judul: 'Ketua P2SP', peran: 'ketua_p2sp' as const },
  { judul: 'Bendahara P2SP', peran: 'bendahara' as const },
]

/** Nama & NIP pejabat untuk lembar Excel buku bank. */
export function pejabatBank(pejabat: PejabatProyek[]) {
  const cari = (p: string) => pejabat.find((x) => x.peran === p)
  return {
    kepala_sekolah: cari('kepala_sekolah')?.nama, ketua_p2sp: cari('ketua_p2sp')?.nama, bendahara: cari('bendahara')?.nama,
    nip_kepala: cari('kepala_sekolah')?.nip, nip_bendahara: cari('bendahara')?.nip,
  }
}

/** Tanda tangan lembar Excel buku: sama dengan TTD_KEU di cetakan. */
const ttdExcel = (pejabat: PejabatProyek[], kabupaten: string | null, tanggal: string) => ({
  tempatTanggal: [kabupaten, formatTanggal(tanggal)].filter(Boolean).join(', '),
  kolom: TTD_KEU.map((x) => { const o = pejabat.find((y) => y.peran === x.peran); return { judul: x.judul, nama: o?.nama ?? '', nip: o?.nip ?? '' } }),
})

const JUDUL_BUKU: Record<string, string> = { bku: 'BUKU KAS UMUM', tunai: 'BUKU PEMBANTU KAS TUNAI', bank: 'BUKU BANK', pajak: 'BUKU PEMBANTU PAJAK' }

export function HalamanCetakBuku() {
  const { jenis, bulan } = useParams()
  const dari = `${bulan}-01`
  const sampai = akhirBulan(bulan!)
  return (
    <Bingkai jenis={JUDUL_BUKU[jenis!] ?? 'Buku'} akhiran={bulan} orientasi="landscape">
      {(d) => {
        if (jenis === 'bank') {
          const buku = bukuBank(d.k.transaksi, dari, sampai)
          return (
            <div>
              <div className="no-print flex justify-end mb-2">
                <button type="button" className="btn btn-sm" onClick={async () => {
                  const buf = await bukuBankKeExcel({ bulan: [{ bulan: bulan!, buku }], pejabat: pejabatBank(d.pejabat), jabatanKepala: `Kepala ${d.proyek.nama_sekolah}` })
                  unduhBuffer(buf, namaFileDokumen('Buku Bank', d.proyek.nama_sekolah, bulan).replace(/\.pdf$/, '.xlsx'))
                }}>Unduh Excel</button>
              </div>
              <KopSekolah proyek={d.proyek} />
              <JudulDok teks="BUKU BANK" />
              <p className="dok-tengah">Bulan {namaBulan(bulan!)}</p>
              <TabelBukuBank buku={buku} />
              <div className="dok-penutup"><BlokTandaTangan kolom={ttdBank(d.proyek.nama_sekolah)} pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={sampai} /></div>
            </div>
          )
        }
        const buku = jenis === 'pajak' ? bukuPajak(d.k.transaksi, d.k.pajak, dari, sampai)
          : bukuKas(d.k.transaksi, jenis === 'bku' ? 'semua' : (jenis as 'tunai'), dari, sampai, d.k.pajak)
        return (
          <div>
            <div className="no-print flex justify-end mb-2">
              <button type="button" className="btn btn-sm" onClick={async () => {
                const buf = await bukuKeExcel({ judul: JUDUL_BUKU[jenis!], periode: namaBulan(bulan!), sekolah: d.proyek.nama_sekolah, npsn: d.proyek.npsn, buku, ttd: ttdExcel(d.pejabat, d.proyek.kabupaten, sampai) })
                unduhBuffer(buf, namaFileDokumen(JUDUL_BUKU[jenis!], d.proyek.nama_sekolah, bulan).replace(/\.pdf$/, '.xlsx'))
              }}>Unduh Excel</button>
            </div>
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks={`${JUDUL_BUKU[jenis!]}\nBULAN ${namaBulan(bulan!).toUpperCase()}`} />
            <TabelBuku buku={buku} />
            <p className="dok-terbilang">Pada hari ini {formatTanggal(sampai)} buku ini ditutup dengan saldo {rp(buku.saldoAkhir)} (<em>{terbilang(buku.saldoAkhir)}</em>).</p>
            {jenis === 'bku' && (
              <table className="dok-identitas"><tbody>
                <tr><td>Terdiri dari: 1. Saldo bank</td><td>:</td><td className="num">{rp(bukuKas(d.k.transaksi, 'bank', dari, sampai, d.k.pajak).saldoAkhir)}</td></tr>
                <tr><td>2. Saldo kas tunai</td><td>:</td><td className="num">{rp(bukuKas(d.k.transaksi, 'tunai', dari, sampai, d.k.pajak).saldoAkhir)}</td></tr>
              </tbody></table>
            )}
            <div className="dok-penutup"><BlokTandaTangan kolom={TTD_KEU} pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={sampai} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}

/** Surat perjanjian untuk pengeluaran di atas Rp50 juta. Bukti bayarnya tetap kuitansi, jadi alamat lama untuk nilai lebih kecil diarahkan ke sana. */
export function HalamanCetakBukti() {
  const { id, trxId } = useParams()
  return (
    <Bingkai jenis="Surat Perintah Kerja" akhiran={trxId?.slice(0, 8)}>
      {(d) => {
        const t = d.k.transaksi.find((x) => x.id === trxId)
        if (!t) return <p>Transaksi tidak ditemukan.</p>
        if (!butuhSpk(t.nominal)) return <Navigate to={`/proyek/${id}/keuangan/cetak/kuitansi/${t.id}`} replace />
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks="SURAT PERINTAH KERJA (SPK)" />
            {t.nomor_bukti && <p className="dok-tengah">Nomor kuitansi: {t.nomor_bukti}</p>}
            <table className="dok-identitas"><tbody>
              <tr><td>Pemberi kerja</td><td>:</td><td>P2SP {d.proyek.nama_sekolah}</td></tr>
              <tr><td>Penyedia</td><td>:</td><td>{t.penerima || '……………………'}</td></tr>
              <tr><td>Nilai pekerjaan</td><td>:</td><td><strong>{rp(t.nominal)}</strong></td></tr>
              <tr><td>Terbilang</td><td>:</td><td><em>{terbilang(t.nominal)}</em></td></tr>
              <tr><td>Pekerjaan</td><td>:</td><td>{t.uraian}</td></tr>
            </tbody></table>
            <p>Penyedia wajib menyelesaikan pekerjaan/pengadaan di atas sesuai spesifikasi dan jadwal yang disepakati, serta menyerahkan hasilnya dengan berita acara serah terima.</p>
            <div className="dok-penutup">
              <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={t.tanggal}
                kolom={[{ judul: 'Bendahara', peran: 'bendahara' }, { judul: 'Penyedia', nama: t.penerima || undefined }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }]} />
            </div>
          </div>
        )
      }}
    </Bingkai>
  )
}

/** Lampiran kuitansi upah: siapa dibayar berapa untuk periode itu, dengan kolom tanda terima. */
export function HalamanCetakDaftarUpah() {
  const { trxId } = useParams()
  return (
    <Bingkai jenis="Daftar Pembayaran Upah" akhiran={trxId?.slice(0, 8)}>
      {(d) => {
        const b = d.k.bayarUpah.find((x) => x.transaksi_id === trxId)
        const t = d.k.transaksi.find((x) => x.id === trxId)
        if (!b || !t) return <p>Pembayaran upah tidak ditemukan.</p>
        const r = rekapUpah(d.k.pekerja, d.k.hariKerja, b.dari, b.sampai)
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks="DAFTAR PEMBAYARAN UPAH TENAGA KERJA HARIAN" />
            <table className="dok-identitas"><tbody>
              <tr><td>Hari kerja</td><td>:</td><td>{formatTanggal(b.dari)} s.d. {formatTanggal(b.sampai)}</td></tr>
              <tr><td>Dibayar</td><td>:</td><td>{formatTanggal(t.tanggal)}</td></tr>
              <tr><td>Nomor bukti</td><td>:</td><td>{t.nomor_bukti}</td></tr>
            </tbody></table>
            <table className="dok-tabel">
              <thead><tr><th>No</th><th>Nama</th><th>Jenis</th><th>Hari kerja</th><th>Upah/hari (Rp)</th><th>Jumlah (Rp)</th><th>Tanda tangan</th></tr></thead>
              <tbody>
                {r.baris.map((x, n) => <tr key={x.id}><td className="dok-tengah">{n + 1}</td><td>{x.nama}</td><td>{LABEL_TENAGA[x.jenis]}</td><td className="num">{x.hari.toLocaleString('id-ID')}</td><td className="num">{angkaRupiah(x.upah_harian)}</td><td className="num">{angkaRupiah(x.upah)}</td><td style={{ height: '9mm' }}>{n + 1}.</td></tr>)}
                <tr className="dok-total"><td colSpan={5}>Jumlah</td><td className="num">{angkaRupiah(r.total)}</td><td /></tr>
              </tbody>
            </table>
            <p className="dok-terbilang">Terbilang: <em>{terbilang(r.total)}</em></p>
            <div className="dok-penutup"><BlokTandaTangan kolom={TTD_KEU} pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={t.tanggal} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}

export function HalamanCetakDanaMasuk() {
  const { trxId } = useParams()
  return (
    <Bingkai jenis="Surat Dana Masuk" akhiran={trxId?.slice(0, 8)}>
      {(d) => {
        const t = d.k.transaksi.find((x) => x.id === trxId)
        if (!t) return <p>Transaksi tidak ditemukan.</p>
        return (
          <div>
            <KopSurat proyek={d.proyek} />
            <JudulDok teks="SURAT PERNYATAAN DANA MASUK REKENING" />
            <p>Yang bertanda tangan di bawah ini, Kepala Sekolah dan Bendahara {d.proyek.nama_sekolah}, menyatakan bahwa dana Program Revitalisasi Satuan Pendidikan telah masuk ke rekening sekolah dengan rincian:</p>
            <table className="dok-identitas"><tbody>
              <tr><td>Tanggal masuk</td><td>:</td><td>{formatTanggal(t.tanggal)}</td></tr>
              <tr><td>Uraian</td><td>:</td><td>{t.uraian}</td></tr>
              <tr><td>Jumlah</td><td>:</td><td><strong>{rp(t.nominal)}</strong> (<em>{terbilang(t.nominal)}</em>)</td></tr>
              <tr><td>Nilai bantuan</td><td>:</td><td>{rp(d.proyek.nilai_bantuan)}</td></tr>
            </tbody></table>
            <p>Demikian surat pernyataan ini dibuat dengan sebenarnya.</p>
            <div className="dok-penutup"><BlokTandaTangan kolom={TTD_KEU} pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={t.tanggal} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}

export function HalamanCetakTransport() {
  const { transportId } = useParams()
  return (
    <Bingkai jenis="Daftar Transport" akhiran={transportId?.slice(0, 8)}>
      {(d) => {
        const t = d.k.transport.find((x) => x.id === transportId)
        if (!t) return <p>Data transport tidak ditemukan.</p>
        const org = d.k.penerima.filter((p) => p.transport_id === t.id)
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks="DAFTAR PENERIMA UANG TRANSPORT" />
            <table className="dok-identitas"><tbody>
              <tr><td>Kegiatan</td><td>:</td><td>{t.kegiatan}</td></tr><tr><td>Tanggal</td><td>:</td><td>{formatTanggal(t.tanggal)}</td></tr>
            </tbody></table>
            <table className="dok-tabel">
              <thead><tr><th>No</th><th>Nama</th><th>Jabatan</th><th>Jumlah (Rp)</th><th>Tanda tangan</th></tr></thead>
              <tbody>
                {org.map((o, n) => <tr key={o.id}><td className="dok-tengah">{n + 1}</td><td>{o.nama}</td><td>{o.jabatan}</td><td className="num">{angkaRupiah(t.nominal_per_orang)}</td><td style={{ height: '9mm' }}>{n + 1}.</td></tr>)}
                <tr className="dok-total"><td colSpan={3}>Jumlah</td><td className="num">{angkaRupiah(org.length * t.nominal_per_orang)}</td><td /></tr>
              </tbody>
            </table>
            <div className="dok-penutup"><BlokTandaTangan kolom={TTD_KEU} pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={t.tanggal} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}

export function HalamanCetakUpah() {
  const { bulan } = useParams()
  const dari = `${bulan}-01`
  const sampai = akhirBulan(bulan!)
  return (
    <Bingkai jenis="Laporan Upah" akhiran={bulan}>
      {(d) => {
        const r = rekapUpah(d.k.pekerja, d.k.hariKerja, dari, sampai)
        const bayar = d.k.bayarUpah.filter((b) => b.dari <= sampai && b.sampai >= dari)
          .flatMap((b) => { const t = d.k.transaksi.find((x) => x.id === b.transaksi_id); return t ? [{ b, t }] : [] }).sort((x, y) => x.b.dari.localeCompare(y.b.dari))
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks={`LAPORAN UPAH TENAGA KERJA HARIAN\nBULAN ${namaBulan(bulan!).toUpperCase()}`} />
            <table className="dok-tabel">
              <thead><tr><th>No</th><th>Nama</th><th>Jenis</th><th>Hari kerja</th><th>Upah/hari (Rp)</th><th>Jumlah (Rp)</th></tr></thead>
              <tbody>
                {r.baris.map((b, n) => <tr key={b.id}><td className="dok-tengah">{n + 1}</td><td>{b.nama}</td><td>{LABEL_TENAGA[b.jenis]}</td><td className="num">{b.hari.toLocaleString('id-ID')}</td><td className="num">{angkaRupiah(b.upah_harian)}</td><td className="num">{angkaRupiah(b.upah)}</td></tr>)}
                <tr className="dok-total"><td colSpan={5}>Jumlah</td><td className="num">{angkaRupiah(r.total)}</td></tr>
              </tbody>
            </table>
            <p className="dok-subjudul">Rekap HOK (orang-hari)</p>
            <table className="dok-tabel">
              <thead><tr>{JENIS_TENAGA.map((j) => <th key={j}>{LABEL_TENAGA[j]}</th>)}</tr></thead>
              <tbody><tr>{JENIS_TENAGA.map((j) => <td key={j} className="num">{r.hok[j].toLocaleString('id-ID')}</td>)}</tr></tbody>
            </table>
            {bayar.length > 0 && <>
              <p className="dok-subjudul">Pembayaran di buku kas</p>
              <table className="dok-tabel">
                <thead><tr><th>No. bukti</th><th>Hari kerja</th><th>Tanggal bayar</th><th>Jumlah (Rp)</th></tr></thead>
                <tbody>{bayar.map(({ b, t }) => <tr key={b.id}><td>{t.nomor_bukti}</td><td className="dok-tengah">{formatTanggal(b.dari)} s.d. {formatTanggal(b.sampai)}</td><td className="dok-tengah">{formatTanggal(t.tanggal)}</td><td className="num">{angkaRupiah(t.nominal)}</td></tr>)}</tbody>
              </table>
            </>}
            <div className="dok-penutup"><BlokTandaTangan kolom={TTD_KEU} pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={sampai} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}

/** Buku material format klien (BUKU MATERIAL.xlsx): satu halaman per jenis material, TTD KS / Pelaksana / Sekretaris-Logistik. */
export function HalamanCetakMaterial() {
  return (
    <Bingkai jenis="Buku Material">
      {(d) => {
        const buku = bukuMaterial(d.k.material)
        const cari = (p: string) => d.pejabat.find((x) => x.peran === p)
        const angka = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4 })
        return (
          <div>
            <div className="no-print flex justify-end mb-2">
              <button type="button" className="btn btn-sm" onClick={async () => {
                if (!lengkapDulu([!buku.length, 'Belum ada mutasi material. Catat dulu di Logistik.', '#material-kosong'])) return
                const buf = await bukuMaterialKeExcel({ buku, lokasi: d.proyek.kabupaten ?? '', jabatanKepala: `Kepala ${d.proyek.nama_sekolah}`,
                  pejabat: { kepala_sekolah: cari('kepala_sekolah')?.nama, nip_kepala: cari('kepala_sekolah')?.nip, pelaksana: cari('pelaksana')?.nama, sekretaris: cari('sekretaris')?.nama } })
                unduhBuffer(buf, namaFileDokumen('Buku Material', d.proyek.nama_sekolah).replace(/\.pdf$/, '.xlsx'))
              }}>Unduh Excel</button>
            </div>
            {!buku.length && <p id="material-kosong">Belum ada mutasi material. <Link className="no-print underline" to={`/proyek/${d.proyek.id}/logistik`}>Catat di Logistik</Link></p>}
            {buku.map((b, i) => (
              <div key={b.kunci} style={i ? { breakBefore: 'page' } : undefined}>
                <KopSekolah proyek={d.proyek} />
                <JudulDok teks="BUKU MATERIAL" />
                <p>Jenis Material: <strong>{b.nama}</strong></p>
                <table className="dok-tabel">
                  <thead>
                    <tr><th rowSpan={2}>NO</th><th rowSpan={2}>TANGGAL</th><th rowSpan={2}>NOMOR URUT BPB*)</th><th colSpan={4}>MATERIAL</th><th rowSpan={2}>KETERANGAN</th></tr>
                    <tr><th>MASUK</th><th>Sat</th><th>KELUAR</th><th>Sat</th></tr>
                  </thead>
                  <tbody>
                    {b.baris.map((r) => (
                      <tr key={r.id}><td className="dok-tengah">{r.no}</td><td className="dok-tengah">{formatTanggal(r.tanggal)}</td><td className="dok-tengah">{r.nomor_bpb}</td>
                        <td className="num">{r.masuk == null ? '' : angka(r.masuk)}</td><td className="dok-tengah">{r.masuk == null ? '' : b.satuan}</td>
                        <td className="num">{r.keluar == null ? '' : angka(r.keluar)}</td><td className="dok-tengah">{r.keluar == null ? '' : b.satuan}</td><td>{r.keterangan}</td></tr>
                    ))}
                    <tr className="dok-total"><td colSpan={3}>Jumlah</td><td className="num">{angka(b.masuk)}</td><td className="dok-tengah">{b.satuan}</td><td className="num">{angka(b.keluar)}</td><td className="dok-tengah">{b.satuan}</td><td /></tr>
                    <tr className="dok-total"><td colSpan={3}>Sisa</td><td className="num">{angka(b.sisa)}</td><td className="dok-tengah">{b.satuan}</td><td colSpan={3} /></tr>
                  </tbody>
                </table>
                <p style={{ fontSize: '9pt' }}>*) BPB : Buku Penerimaan Barang</p>
                <div className="dok-penutup">
                  <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={b.baris[b.baris.length - 1]?.tanggal} kolom={[
                    { judul: `Kepala ${d.proyek.nama_sekolah}`, peran: 'kepala_sekolah', pengantar: 'Mengetahui,' },
                    { judul: 'Pelaksana', peran: 'pelaksana' },
                    { judul: 'Sekretaris/Logistik', peran: 'sekretaris' },
                  ]} />
                </div>
              </div>
            ))}
          </div>
        )
      }}
    </Bingkai>
  )
}

const persen = (a: number, b: number) => (b > 0 ? `${(Math.round((a / b) * 1000) / 10).toLocaleString('id-ID')}%` : '—')

/** Laporan pengeluaran sesuai anggaran: nilai kontrak akhir (RAB + CCO disetujui + PPN) per komponen vs realisasi buku kas. */
export function HalamanCetakAnggaran() {
  const { id } = useParams()
  const r = useRab(id!)
  const c = useCco(id!)
  return (
    <Bingkai jenis="Laporan Pengeluaran Sesuai Anggaran">
      {(d) => {
        if (!r.data || !c.data) return <p>RAB belum termuat.</p>
        const baris = anggaranPerKomponen(r.data, c.data, d.k.transaksi)
        const tA = baris.reduce((s, b) => s + b.anggaran, 0)
        const tR = baris.reduce((s, b) => s + b.realisasi, 0)
        const kas = rekapLpj(d.k.transaksi, d.k.pajak, hariIniIso())
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks="LAPORAN PENGELUARAN SESUAI ANGGARAN" />
            <table className="dok-tabel">
              <thead><tr><th>No</th><th>Komponen</th><th>Anggaran RAB (Rp)</th><th>Realisasi (Rp)</th><th>Sisa (Rp)</th><th>%</th></tr></thead>
              <tbody>
                {baris.map((b, i) => <tr key={b.kunci}><td className="dok-tengah">{i + 1}</td><td>{b.label}</td><td className="num">{angkaRupiah(b.anggaran)}</td><td className="num">{angkaRupiah(b.realisasi)}</td><td className="num">{angkaRupiah(b.anggaran - b.realisasi)}</td><td className="num">{persen(b.realisasi, b.anggaran)}</td></tr>)}
                <tr className="dok-total"><td colSpan={2}>Jumlah</td><td className="num">{angkaRupiah(tA)}</td><td className="num">{angkaRupiah(tR)}</td><td className="num">{angkaRupiah(tA - tR)}</td><td className="num">{persen(tR, tA)}</td></tr>
              </tbody>
            </table>
            <p>Anggaran adalah nilai RAB termasuk perubahan pekerjaan (CCO) yang disetujui{baris.some((b) => b.kunci === 'ppn') && ' dan PPN; PPN sudah termasuk di dalam nominal belanja sehingga realisasinya tidak ditulis terpisah'}.</p>
            <p>Dana diterima {rp(kas.masuk)} dari nilai bantuan {rp(d.proyek.nilai_bantuan)}. Sisa dana bantuan: {rp(kas.sisaDana)}.{kas.pajak.belum > 0 && ` Saldo Buku Kas Umum ${rp(kas.saldoBku)}, termasuk pajak yang belum disetor ${rp(kas.pajak.belum)}.`}</p>
            <div className="dok-penutup"><BlokTandaTangan kolom={TTD_KEU} pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={hariIniIso()} /></div>
          </div>
        )
      }}
    </Bingkai>
  )
}

export function HalamanCetakAktual() {
  return (
    <Bingkai jenis="Laporan Pengeluaran Aktual">
      {(d) => (
        <div>
          <KopSekolah proyek={d.proyek} />
          <JudulDok teks="LAPORAN PENGELUARAN AKTUAL PELAKSANA" />
          {d.k.pelaksana.length === 0 && <p>Tidak ada data (hanya untuk Admin dan Team Leader).</p>}
          {d.k.pelaksana.map((p) => {
            const s = sisaPlafon(p, d.k.aktual)
            const isi = d.k.aktual.filter((a) => a.pelaksana_id === p.id).sort((a, b) => a.tanggal.localeCompare(b.tanggal))
            return (
              <div key={p.id}>
                <p className="dok-subjudul">{p.nama} · plafon {rp(p.plafon)} · terpakai {rp(s.terpakai)} ({s.persen}%) · sisa {rp(s.sisa)}</p>
                <table className="dok-tabel">
                  <thead><tr><th>Tanggal</th><th>Uraian</th><th>Kategori</th><th>Nominal (Rp)</th></tr></thead>
                  <tbody>{isi.map((a) => <tr key={a.id}><td className="dok-tengah">{formatTanggal(a.tanggal)}</td><td>{a.uraian}</td><td>{LABEL_KATEGORI_TRX[a.kategori as KategoriTrx] ?? a.kategori}</td><td className="num">{angkaRupiah(a.nominal)}</td></tr>)}</tbody>
                </table>
              </div>
            )
          })}
        </div>
      )}
    </Bingkai>
  )
}

/** Pusat cetak keuangan: pilih bulan lalu buku/laporan. */
export function HalamanCetakKeuanganHub() {
  const { id } = useParams()
  const p = useProyek(id)
  const k = useKeuangan(id!)
  const [bulan, setBulan] = useState('')
  const [prosesKw, setProsesKw] = useState(false)
  const [galatKw, setGalatKw] = useState<string | null>(null)
  if (!p.data || !k.data) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  const pr = p.data.proyek
  const tgl = k.data.transaksi.map((t) => t.tanggal).sort()
  const mulai = pr.tanggal_mulai ?? tgl[0]
  const selesai = pr.tanggal_mulai && pr.durasi_hari ? tanggalSelesai(pr.tanggal_mulai, pr.durasi_hari) : tgl[tgl.length - 1]
  const daftar = mulai && selesai ? daftarBulan(mulai.slice(0, 7) + '-01', [selesai, tgl[tgl.length - 1] ?? selesai].sort()[1]) : []
  const b = bulan || daftar[0] || ''
  const transaksi = denganNomor(k.data.transaksi)
  const tutup = ditutupSampai(k.data.tutup)
  const kurang = b ? periksaBulan(k.data, b).filter((c) => !c.beres).length : 0
  const dasar = `/proyek/${id}/keuangan/cetak`
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold mr-auto">Cetak keuangan</h1>
        <Link to={`/proyek/${id}/keuangan`} className="btn btn-sm">Kembali ke keuangan</Link>
      </div>
      <div className="card space-y-3">
        <div className="max-w-xs">
          <label className="label" htmlFor="ck-bulan">Bulan</label>
          <select id="ck-bulan" className="input" value={b} onChange={(e) => setBulan(e.target.value)}>
            {daftar.map((x) => <option key={x} value={x}>{namaBulan(x)}</option>)}
          </select>
        </div>
        {b && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className={`badge ${kurang ? 'warn' : 'ok'}`}>{kurang ? `${kurang} hal belum lengkap` : 'Lengkap'}</span>
            <span className={`badge ${tutup && akhirBulan(b) <= tutup ? 'ok' : 'info'}`}>{tutup && akhirBulan(b) <= tutup ? 'Buku ditutup' : 'Buku belum ditutup'}</span>
            <Link className="btn btn-sm btn-ghost" to={`/proyek/${id}/keuangan?tab=tutup`}>Lihat kelengkapan</Link>
          </p>
        )}
        {b && (
          <div className="flex flex-wrap gap-2">
            <Link className="btn btn-sm" to={`${dasar}/buku/bku/${b}`}>BKU</Link>
            <Link className="btn btn-sm" to={`${dasar}/buku/tunai/${b}`}>Buku kas tunai</Link>
            <Link className="btn btn-sm" to={`${dasar}/buku/bank/${b}`}>Buku bank</Link>
            <Link className="btn btn-sm" to={`${dasar}/buku/pajak/${b}`}>Buku pajak</Link>
            <button type="button" className="btn btn-sm" onClick={async () => {
              const buf = await bukuBankKeExcel({
                bulan: daftar.map((x) => ({ bulan: x, buku: bukuBank(transaksi, `${x}-01`, akhirBulan(x)) })),
                pejabat: pejabatBank(p.data!.pejabat), jabatanKepala: `Kepala ${pr.nama_sekolah}`,
              })
              unduhBuffer(buf, namaFileDokumen('Buku Bank', pr.nama_sekolah).replace(/\.pdf$/, '.xlsx'))
            }}>Buku bank semua bulan (Excel)</button>
            <Link className="btn btn-sm" to={`${dasar}/upah/${b}`}>Upah &amp; HOK</Link>
            <Link className="btn btn-sm" to={`${dasar}/semua-kuitansi/${b}`}>Semua kuitansi bulan ini</Link>
          </div>
        )}
      </div>
      <div className="card flex flex-wrap gap-2">
        <Link className="btn btn-sm" to={`${dasar}/material`}>Buku material</Link>
        <Link className="btn btn-sm" to={`${dasar}/anggaran`}>Laporan sesuai anggaran</Link>
        <Link className="btn btn-sm" to={`${dasar}/lpj`}>LPJ keuangan final</Link>
        <Link className="btn btn-sm" to={`/proyek/${id}/pbj`}>Dokumen PBJ</Link>
        {k.data.pelaksana.length > 0 && <Link className="btn btn-sm" to={`${dasar}/aktual`}>Laporan pengeluaran aktual</Link>}
        {k.data.transaksi.some((t) => t.jenis === 'keluar') && (
          <button type="button" className="btn btn-sm" disabled={prosesKw} onClick={async () => {
            setProsesKw(true); setGalatKw(null)
            try {
              const buf = await semuaKuitansiKeExcel(pr, p.data!.pejabat, k.data!.transaksi)
              unduhBuffer(buf, namaFileDokumen('Kuitansi BOSP', pr.nama_sekolah).replace(/\.pdf$/, '.xlsx'))
            } catch (e) { setGalatKw(e instanceof Error ? e.message : 'Gagal membuat Excel') } finally { setProsesKw(false) }
          }}>{prosesKw ? 'Menyiapkan…' : 'Semua kuitansi (Excel)'}</button>
        )}
        {galatKw && <p className="field-error w-full" role="alert">{galatKw}</p>}
      </div>
    </section>
  )
}
