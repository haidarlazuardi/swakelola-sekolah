// Dokumen tahap akhir: CCO/adendum, laporan kemajuan 50%, laporan akhir 100%.
import { useParams } from 'react-router-dom'
import { GalatMuat } from '../../layout/GalatMuat'
import type { PejabatProyek, Proyek } from '../../lib/db-types'
import { angkaRupiah, formatRupiah, formatTanggal } from '../../lib/format'
import { terbilang } from '../../lib/terbilang'
import { useRab, type DataRab } from '../ahsp-rab/api-rab'
import { LABEL_KATEGORI } from '../ahsp-rab/rab-tabel-core'
import { useCco } from '../cco/api-cco'
import { nilaiCco } from '../cco/cco-core'
import { useKeuangan } from '../keuangan/api-keuangan'
import { usePengawasan, type DataPengawasan } from '../pengawasan/api-pengawasan'
import { useFoto, useUrlTanda } from '../pengawasan/api-foto'
import { LABEL_TAHAP } from '../pengawasan/foto-core'
import { tanggalFoto } from '../pengawasan/galeri-grup-core'
import { KurvaS } from '../pengawasan/KurvaS'
import { formatPersen, hariIniIso, ringkasProgres, volumeKontrak } from '../pengawasan/ringkas'
import { useProyek } from '../proyek/api'
import { BlokTandaTangan } from './BlokTandaTangan'
import { HalamanA4 } from './HalamanA4'
import { GridFotoMc } from './GridFotoMc'
import { KopSekolah } from './KopSekolah'
import { JudulDok } from './TeksUbah'
import { namaFileDokumen } from './nama-file'
import { usePetugas } from './usePetugas'
import type { Petugas } from './atur-core'

const rp = (n: number) => formatRupiah(n)
const fv = (v: number) => v.toLocaleString('id-ID', { maximumFractionDigits: 4 })

/** Pengawas untuk tanda tangan: isian Pejabat sekolah, kalau kosong nama akun pengawas yang ditugaskan. */
export const usePengawas = (id: string) => usePetugas(id, 'pengawas')

/** Kertas mendatar: 3 foto × 2 baris. */
const FOTO_CCO_PER_LEMBAR = 6

export function HalamanCetakCco() {
  const { id, ccoId } = useParams()
  const p = useProyek(id)
  const c = useCco(id!)
  const f = useFoto(id!)
  const lampiran = (f.data ?? []).filter((x) => x.pakai?.some((k) => k.cco_id === ccoId)).sort((a, b) => tanggalFoto(a).localeCompare(tanggalFoto(b)))
  const url = useUrlTanda(lampiran.map((x) => x.path_thumb))
  const pengawas = usePengawas(id!)
  if (p.isLoading || c.isLoading || f.isLoading || url.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  const cco = c.data?.cco.find((x) => x.id === ccoId)
  if (!p.data || !cco) return <p className="list-row text-sm" role="alert">CCO tidak ditemukan.</p>
  const item = c.data!.item.filter((x) => x.cco_id === cco.id)
  const n = nilaiCco(item)
  return (
    <HalamanA4 orientasi="landscape" namaFile={namaFileDokumen('CCO', p.data.proyek.nama_sekolah, cco.nomor || cco.tanggal)}>
      <KopSekolah proyek={p.data.proyek} />
      <JudulDok teks="BERITA ACARA PERUBAHAN PEKERJAAN (CONTRACT CHANGE ORDER)" />
      {cco.status !== 'disetujui' && <p className="dok-draf">{cco.status === 'draf' ? 'DRAF' : 'USULAN'}</p>}
      {cco.nomor && <p className="dok-tengah">Nomor: {cco.nomor}</p>}
      <p>Pada tanggal {formatTanggal(cco.tanggal)} disepakati perubahan volume pekerjaan dengan alasan: {cco.alasan}.</p>
      <table className="dok-tabel">
        <thead>
          <tr><th rowSpan={2}>No</th><th rowSpan={2}>Uraian</th><th rowSpan={2}>Sat</th><th rowSpan={2}>Harga satuan (Rp)</th><th colSpan={2}>Semula</th><th colSpan={2}>Menjadi</th><th colSpan={2}>Perubahan</th></tr>
          <tr><th>Vol</th><th>Jumlah (Rp)</th><th>Vol</th><th>Jumlah (Rp)</th><th>Tambah (Rp)</th><th>Kurang (Rp)</th></tr>
        </thead>
        <tbody>
          {item.map((b, i) => {
            const s = Math.round(b.volume_semula * b.harga_satuan)
            const m = Math.round(b.volume_menjadi * b.harga_satuan)
            return (
              <tr key={b.id}><td className="dok-tengah">{i + 1}</td><td>{b.uraian}{!b.rab_item_id && ' (pekerjaan baru)'}</td><td className="dok-tengah">{b.satuan}</td>
                <td className="num">{angkaRupiah(b.harga_satuan)}</td><td className="num">{fv(b.volume_semula)}</td><td className="num">{angkaRupiah(s)}</td>
                <td className="num">{fv(b.volume_menjadi)}</td><td className="num">{angkaRupiah(m)}</td><td className="num">{m > s ? angkaRupiah(m - s) : ''}</td><td className="num">{s > m ? angkaRupiah(s - m) : ''}</td></tr>
            )
          })}
          <tr className="dok-total"><td colSpan={8}>Jumlah</td><td className="num">{angkaRupiah(n.tambah)}</td><td className="num">{angkaRupiah(n.kurang)}</td></tr>
        </tbody>
      </table>
      <p className="dok-terbilang">Selisih bersih: {rp(n.bersih)} (<em>{terbilang(Math.abs(n.bersih))}</em>{n.bersih < 0 ? ', berkurang' : ''}).</p>
      <div className="dok-penutup">
        <BlokTandaTangan pejabat={p.data.pejabat} lokasi={p.data.proyek.kabupaten ?? undefined} tanggal={cco.tanggal}
          kolom={[{ judul: 'Pengawas', ...pengawas }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
      </div>
      {f.isError && <p role="alert">Foto lampiran tidak bisa dimuat.</p>}
      {Array.from({ length: Math.ceil(lampiran.length / FOTO_CCO_PER_LEMBAR) }, (_, n) => (
        <div key={n} className="dok-halaman-baru">
          <JudulDok teks={`LAMPIRAN FOTO PERUBAHAN PEKERJAAN\n${p.data!.proyek.nama_sekolah.toUpperCase()}`} />
          {cco.nomor && <p className="dok-tengah">Nomor CCO: {cco.nomor}</p>}
          <ul className="grid-foto-lembar" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }} aria-label={`Lampiran foto lembar ${n + 1}`}>
            {lampiran.slice(n * FOTO_CCO_PER_LEMBAR, (n + 1) * FOTO_CCO_PER_LEMBAR).map((x) => {
              const teks = `${formatTanggal(tanggalFoto(x))} · ${x.keterangan || LABEL_TAHAP[x.tahap]}`
              const src = url.data?.get(x.path_thumb)
              return (
                <li key={x.id}><figure>
                  {src ? <img src={src} alt={teks} /> : <div className="grid-foto-kosong" aria-hidden="true" />}
                  <figcaption>{teks}</figcaption>
                </figure></li>
              )
            })}
          </ul>
        </div>
      ))}
    </HalamanA4>
  )
}

function LaporanKemajuan({ tahap }: { tahap: 50 | 100 }) {
  const { id } = useParams()
  const p = useProyek(id)
  const r = useRab(id!)
  const g = usePengawasan(id!)
  const k = useKeuangan(id!)
  const c = useCco(id!)
  const pengawas = usePengawas(id!)
  if (p.isLoading || r.isLoading || g.isLoading || k.isLoading || c.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!p.data || !r.data || !g.data || !k.data) return <GalatMuat teks="Data tidak bisa dimuat." />
  return <IsiKemajuan tahap={tahap} proyek={p.data.proyek} pejabat={p.data.pejabat} rab={r.data} pg={g.data}
    masuk={k.data.transaksi.filter((t) => t.jenis === 'masuk').reduce((s, t) => s + t.nominal, 0)}
    keluar={k.data.transaksi.filter((t) => t.jenis === 'keluar').reduce((s, t) => s + t.nominal, 0)}
    ccoDisetujui={(c.data?.cco ?? []).filter((x) => x.status === 'disetujui').length} pengawas={pengawas}
    kontrak={c.data ? volumeKontrak(c.data.cco, c.data.item) : new Map()} />
}

function IsiKemajuan({ tahap, proyek, pejabat, rab, pg, masuk, keluar, ccoDisetujui, pengawas, kontrak }: {
  tahap: 50 | 100; proyek: Proyek; pejabat: PejabatProyek[]; rab: DataRab; pg: DataPengawasan
  masuk: number; keluar: number; ccoDisetujui: number; pengawas: Petugas; kontrak: Map<string, number>
}) {
  const ring = ringkasProgres(rab, pg, proyek, hariIniIso(), kontrak)
  const menu = [...rab.menu].sort((a, b) => a.urutan - b.urutan)
  return (
    <HalamanA4 namaFile={namaFileDokumen(tahap === 50 ? 'Laporan Kemajuan 50' : 'Laporan Akhir 100', proyek.nama_sekolah)}>
      <KopSekolah proyek={proyek} />
      <JudulDok teks={tahap === 50 ? 'LAPORAN KEMAJUAN PEKERJAAN 50%' : 'LAPORAN AKHIR PEKERJAAN 100%'} />
      {ring.progresFisik < tahap && <p className="dok-draf">BELUM {tahap}%</p>}
      <table className="dok-identitas"><tbody>
        <tr><td>Progres fisik</td><td>:</td><td>{formatPersen(ring.progresFisik)} (rencana {formatPersen(ring.rencanaSekarang)}, deviasi {formatPersen(ring.deviasi)})</td></tr>
        <tr><td>Dana diterima</td><td>:</td><td>{rp(masuk)} dari {rp(proyek.nilai_bantuan)}</td></tr>
        <tr><td>Dana terpakai</td><td>:</td><td>{rp(keluar)} ({masuk ? Math.round((keluar / masuk) * 1000) / 10 : 0}% dari dana diterima)</td></tr>
        <tr><td>CCO disetujui</td><td>:</td><td>{ccoDisetujui}</td></tr>
        <tr><td>Laporan harian</td><td>:</td><td>{pg.harian.length} hari tercatat</td></tr>
      </tbody></table>
      <p className="dok-subjudul">1. Progres per ruang</p>
      <table className="dok-tabel">
        <thead><tr><th>No</th><th>Ruang/lingkup</th><th>Bobot</th><th>Progres</th></tr></thead>
        <tbody>{menu.map((m, i) => {
          const it = ring.item.filter((x) => x.menu_id === m.id)
          const bobot = it.reduce((s, x) => s + x.bobot, 0)
          const prog = bobot > 0 ? it.reduce((s, x) => s + x.bobot * x.progres, 0) / bobot : 0
          return <tr key={m.id}><td className="dok-tengah">{i + 1}</td><td>{LABEL_KATEGORI[m.kategori]} · {m.nama}</td><td className="num">{formatPersen(Math.round(bobot * 100) / 100)}</td><td className="num">{formatPersen(Math.round(prog * 100) / 100)}</td></tr>
        })}</tbody>
      </table>
      <p className="dok-subjudul">2. Kurva S</p>
      <KurvaS rencana={ring.rencana} realisasi={ring.realisasi} mingguSekarang={ring.mingguSekarang} cetak />
      <p className="dok-subjudul">3. Dokumentasi</p>
      <GridFotoMc proyekId={proyek.id} rab={rab} tahap={tahap === 50 ? ['nol', 'dua_lima', 'lima_puluh'] : ['nol', 'dua_lima', 'lima_puluh', 'seratus']} />
      {tahap === 100 && <p>Dengan selesainya pekerjaan, seluruh bangunan siap diserahterimakan kepada sekolah.</p>}
      <div className="dok-penutup">
        <BlokTandaTangan pejabat={pejabat} lokasi={proyek.kabupaten ?? undefined}
          kolom={[{ judul: 'Pengawas', ...pengawas }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
      </div>
    </HalamanA4>
  )
}

export const HalamanCetakKemajuan50 = () => <LaporanKemajuan tahap={50} />
export const HalamanCetakAkhir100 = () => <LaporanKemajuan tahap={100} />
