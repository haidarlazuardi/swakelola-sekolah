import { useParams } from 'react-router-dom'
import type { PejabatProyek, Proyek } from '../../lib/db-types'
import { formatRupiah } from '../../lib/format'
import { terbilang } from '../../lib/terbilang'
import { hitungRab, kebutuhanSumberDaya } from '../ahsp-rab/ahsp-core'
import type { DataRab } from '../ahsp-rab/api-rab'
import { useRab } from '../ahsp-rab/api-rab'
import { formatDes } from '../ahsp-rab/desimal'
import { JUDUL_JENIS, kelompokKebutuhan } from '../ahsp-rab/HalamanKebutuhan'
import { LABEL_KATEGORI } from '../ahsp-rab/HalamanRab'
import { keBarisRab } from '../ahsp-rab/rab-data'
import { useProyek } from '../proyek/api'
import { BlokTandaTangan } from './BlokTandaTangan'
import { HalamanA4 } from './HalamanA4'
import { KopSekolah } from './KopSekolah'
import { namaFileDokumen } from './nama-file'

const rp = (n: bigint | null) => (n === null ? '—' : formatRupiah(Number(n)))
const TTD = [
  { judul: 'Ketua P2SP', peran: 'ketua_p2sp' as const },
  { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' as const },
]

function Kepala({ proyek, judul }: { proyek: Proyek; judul: string }) {
  return (
    <>
      <KopSekolah proyek={proyek} />
      <p className="dok-judul">{judul}</p>
      {proyek.status_rab === 'draf' && <p className="dok-draf">DRAF</p>}
    </>
  )
}

export function CetakRabIsi({ proyek, pejabat, data }: { proyek: Proyek; pejabat: PejabatProyek[]; data: DataRab }) {
  const baris = keBarisRab(data.item, data.komponen)
  const hasil = hitungRab(baris)
  const hasilPer = new Map(hasil.baris.map((h) => [h.id, h]))
  return (
    <div>
      <Kepala proyek={proyek} judul="RENCANA ANGGARAN BIAYA" />
      <table className="dok-tabel">
        <thead>
          <tr><th>No</th><th>Uraian Pekerjaan</th><th>Volume</th><th>Sat</th><th>Harga Satuan (Rp)</th><th>Jumlah (Rp)</th></tr>
        </thead>
        <tbody>
          {[...data.menu].sort((a, b) => a.urutan - b.urutan).map((m) => [
            <tr key={m.id} className="dok-grup"><td colSpan={6}>{LABEL_KATEGORI[m.kategori]} · {m.nama} ({m.jumlah} {m.satuan})</td></tr>,
            ...baris.filter((b) => b.menu_id === m.id).map((b, n) => {
              const h = hasilPer.get(b.id)!
              return (
                <tr key={b.id}>
                  <td className="dok-tengah">{n + 1}</td><td>{b.uraian}</td><td className="num">{formatDes(b.volume)}</td>
                  <td className="dok-tengah">{b.satuan}</td><td className="num">{rp(h.hargaSatuan)}</td><td className="num">{rp(h.jumlah)}</td>
                </tr>
              )
            }),
            <tr key={`${m.id}-sub`} className="dok-sub"><td colSpan={5}>Subtotal {m.nama}</td><td className="num">{rp(hasil.perMenu[m.id] ?? 0n)}</td></tr>,
          ])}
          <tr className="dok-total"><td colSpan={5}>TOTAL</td><td className="num" data-testid="cetak-total">{rp(hasil.total)}</td></tr>
        </tbody>
      </table>
      <div className="dok-penutup">
        <p className="dok-terbilang">Terbilang: <em>{terbilang(Number(hasil.total))}</em></p>
        {!hasil.lengkap && <p className="dok-terbilang">Catatan: sebagian harga dasar belum ada, total belum lengkap.</p>}
        <BlokTandaTangan kolom={TTD} pejabat={pejabat} lokasi={proyek.kabupaten ?? undefined} />
      </div>
    </div>
  )
}

export function CetakKebutuhanIsi({ proyek, pejabat, data }: { proyek: Proyek; pejabat: PejabatProyek[]; data: DataRab }) {
  const kebutuhan = kebutuhanSumberDaya(keBarisRab(data.item, data.komponen))
  const grup = kelompokKebutuhan(kebutuhan)
  const lengkap = kebutuhan.every((x) => x.harga !== null)
  return (
    <div>
      <Kepala proyek={proyek} judul="KEBUTUHAN MATERIAL DAN TENAGA KERJA" />
      <table className="dok-tabel">
        <thead>
          <tr><th>Kode</th><th>Uraian</th><th>Sat</th><th>Kuantitas</th><th>Harga (Rp)</th><th>Biaya (Rp)</th></tr>
        </thead>
        <tbody>
          {grup.map((g) => [
            <tr key={g.jenis} className="dok-grup"><td colSpan={6}>{JUDUL_JENIS[g.jenis]}</td></tr>,
            ...g.isi.map((x) => (
              <tr key={x.sumber_daya_id}>
                <td>{x.kode}</td><td>{x.nama}</td><td className="dok-tengah">{x.satuan}</td>
                <td className="num">{formatDes(x.kuantitas)}</td><td className="num">{rp(x.harga)}</td><td className="num">{rp(x.biaya)}</td>
              </tr>
            )),
            <tr key={`${g.jenis}-sub`} className="dok-sub"><td colSpan={5}>Subtotal {JUDUL_JENIS[g.jenis].toLowerCase()}</td><td className="num">{rp(g.subtotal)}</td></tr>,
          ])}
        </tbody>
      </table>
      <div className="dok-penutup">
        {!lengkap && <p className="dok-terbilang">Catatan: sebagian harga dasar belum ada, biaya belum lengkap.</p>}
        <BlokTandaTangan kolom={TTD} pejabat={pejabat} lokasi={proyek.kabupaten ?? undefined} />
      </div>
    </div>
  )
}

function useDataCetak() {
  const { id } = useParams()
  const p = useProyek(id)
  const r = useRab(id)
  return { p, r }
}

export function HalamanCetakRab() {
  const { p, r } = useDataCetak()
  if (p.isLoading || r.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!p.data || !r.data) return <p className="list-row text-sm" role="alert">Data tidak bisa dimuat.</p>
  return (
    <HalamanA4 namaFile={namaFileDokumen('RAB', p.data.proyek.nama_sekolah)}>
      <CetakRabIsi proyek={p.data.proyek} pejabat={p.data.pejabat} data={r.data} />
    </HalamanA4>
  )
}

export function HalamanCetakKebutuhan() {
  const { p, r } = useDataCetak()
  if (p.isLoading || r.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!p.data || !r.data) return <p className="list-row text-sm" role="alert">Data tidak bisa dimuat.</p>
  return (
    <HalamanA4 namaFile={namaFileDokumen('Kebutuhan Material', p.data.proyek.nama_sekolah)}>
      <CetakKebutuhanIsi proyek={p.data.proyek} pejabat={p.data.pejabat} data={r.data} />
    </HalamanA4>
  )
}
