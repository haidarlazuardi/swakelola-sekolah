// Dokumen tahap akhir: CCO/adendum, laporan kemajuan 50%, laporan akhir 100%.
import { useParams } from 'react-router-dom'
import type { PejabatProyek, Proyek } from '../../lib/db-types'
import { formatRupiah, formatTanggal } from '../../lib/format'
import { terbilang } from '../../lib/terbilang'
import { useRab, type DataRab } from '../ahsp-rab/api-rab'
import { LABEL_KATEGORI } from '../ahsp-rab/HalamanRab'
import { useCco } from '../cco/api-cco'
import { nilaiCco } from '../cco/cco-core'
import { useKeuangan } from '../keuangan/api-keuangan'
import { usePengawasan, type DataPengawasan } from '../pengawasan/api-pengawasan'
import { useFoto, useUrlTanda } from '../pengawasan/api-foto'
import { KurvaS } from '../pengawasan/KurvaS'
import { formatPersen, hariIniIso, ringkasProgres } from '../pengawasan/ringkas'
import { useProyek } from '../proyek/api'
import { useAnggotaKantor, usePenugasan } from '../tim/api'
import { BlokTandaTangan } from './BlokTandaTangan'
import { HalamanA4 } from './HalamanA4'
import { KopSekolah } from './KopSekolah'
import { namaFileDokumen } from './nama-file'

const rp = (n: number) => formatRupiah(n)
const fv = (v: number) => v.toLocaleString('id-ID', { maximumFractionDigits: 4 })

function usePengawas(id: string) {
  const t = usePenugasan(id)
  const a = useAnggotaKantor()
  const pid = (t.data ?? []).find((x) => x.jabatan === 'pengawas')?.pengguna_id
  return (a.data ?? []).find((x) => x.id === pid)?.nama
}

export function HalamanCetakCco() {
  const { id, ccoId } = useParams()
  const p = useProyek(id)
  const c = useCco(id!)
  const pengawas = usePengawas(id!)
  if (p.isLoading || c.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  const cco = c.data?.cco.find((x) => x.id === ccoId)
  if (!p.data || !cco) return <p className="list-row text-sm" role="alert">CCO tidak ditemukan.</p>
  const item = c.data!.item.filter((x) => x.cco_id === cco.id)
  const n = nilaiCco(item)
  return (
    <HalamanA4 orientasi="landscape" namaFile={namaFileDokumen('CCO', p.data.proyek.nama_sekolah, cco.nomor || cco.tanggal)}>
      <KopSekolah proyek={p.data.proyek} />
      <p className="dok-judul">BERITA ACARA PERUBAHAN PEKERJAAN (CONTRACT CHANGE ORDER)</p>
      {cco.status !== 'disetujui' && <p className="dok-draf">USULAN</p>}
      {cco.nomor && <p className="dok-tengah">Nomor: {cco.nomor}</p>}
      <p>Pada tanggal {formatTanggal(cco.tanggal)} disepakati perubahan volume pekerjaan dengan alasan: {cco.alasan}.</p>
      <table className="dok-tabel">
        <thead>
          <tr><th rowSpan={2}>No</th><th rowSpan={2}>Uraian</th><th rowSpan={2}>Sat</th><th rowSpan={2}>Harga satuan</th><th colSpan={2}>Semula</th><th colSpan={2}>Menjadi</th><th colSpan={2}>Perubahan</th></tr>
          <tr><th>Vol</th><th>Jumlah</th><th>Vol</th><th>Jumlah</th><th>Tambah</th><th>Kurang</th></tr>
        </thead>
        <tbody>
          {item.map((b, i) => {
            const s = Math.round(b.volume_semula * b.harga_satuan)
            const m = Math.round(b.volume_menjadi * b.harga_satuan)
            return (
              <tr key={b.id}><td className="dok-tengah">{i + 1}</td><td>{b.uraian}{!b.rab_item_id && ' (pekerjaan baru)'}</td><td className="dok-tengah">{b.satuan}</td>
                <td className="num">{rp(b.harga_satuan)}</td><td className="num">{fv(b.volume_semula)}</td><td className="num">{rp(s)}</td>
                <td className="num">{fv(b.volume_menjadi)}</td><td className="num">{rp(m)}</td><td className="num">{m > s ? rp(m - s) : ''}</td><td className="num">{s > m ? rp(s - m) : ''}</td></tr>
            )
          })}
          <tr className="dok-total"><td colSpan={8}>Jumlah</td><td className="num">{rp(n.tambah)}</td><td className="num">{rp(n.kurang)}</td></tr>
        </tbody>
      </table>
      <p className="dok-terbilang">Selisih bersih: {rp(n.bersih)} (<em>{terbilang(Math.abs(n.bersih))}</em>{n.bersih < 0 ? ', berkurang' : ''}).</p>
      <div className="dok-penutup">
        <BlokTandaTangan pejabat={p.data.pejabat} lokasi={p.data.proyek.kabupaten ?? undefined} tanggal={cco.tanggal}
          kolom={[{ judul: 'Pengawas', nama: pengawas }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
      </div>
    </HalamanA4>
  )
}

function FotoBerpasangan({ proyekId, rab, tahapAkhir }: { proyekId: string; rab: DataRab; tahapAkhir: 'lima_puluh' | 'seratus' }) {
  const f = useFoto(proyekId)
  const foto = f.data ?? []
  const pilih = rab.menu.flatMap((m) => {
    const nol = foto.find((x) => x.menu_id === m.id && x.tahap === 'nol')
    const akhir = foto.find((x) => x.menu_id === m.id && x.tahap === tahapAkhir)
    return nol || akhir ? [{ menu: m, nol, akhir }] : []
  })
  const url = useUrlTanda(pilih.flatMap((p) => [p.nol?.path_thumb, p.akhir?.path_thumb].filter((x): x is string => !!x)))
  if (!pilih.length) return <p>Belum ada foto bertanda 0% dan {tahapAkhir === 'lima_puluh' ? '50%' : '100%'} per ruang di galeri.</p>
  return (
    <table className="dok-tabel">
      <thead><tr><th>Ruang</th><th>Kondisi 0%</th><th>Kondisi {tahapAkhir === 'lima_puluh' ? '50%' : '100%'}</th></tr></thead>
      <tbody>{pilih.map((p) => (
        <tr key={p.menu.id}><td>{p.menu.nama}</td>
          {[p.nol, p.akhir].map((x, i) => <td key={i} style={{ width: '40%' }}>{x && url.data?.get(x.path_thumb) ? <img src={url.data.get(x.path_thumb)} alt={`${p.menu.nama} ${i ? 'akhir' : '0%'}`} style={{ width: '100%' }} /> : '—'}</td>)}
        </tr>
      ))}</tbody>
    </table>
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
  if (p.isLoading || r.isLoading || g.isLoading || k.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!p.data || !r.data || !g.data || !k.data) return <p className="list-row text-sm" role="alert">Data tidak bisa dimuat.</p>
  return <IsiKemajuan tahap={tahap} proyek={p.data.proyek} pejabat={p.data.pejabat} rab={r.data} pg={g.data}
    masuk={k.data.transaksi.filter((t) => t.jenis === 'masuk').reduce((s, t) => s + t.nominal, 0)}
    keluar={k.data.transaksi.filter((t) => t.jenis === 'keluar').reduce((s, t) => s + t.nominal, 0)}
    ccoDisetujui={(c.data?.cco ?? []).filter((x) => x.status === 'disetujui').length} pengawas={pengawas} />
}

function IsiKemajuan({ tahap, proyek, pejabat, rab, pg, masuk, keluar, ccoDisetujui, pengawas }: {
  tahap: 50 | 100; proyek: Proyek; pejabat: PejabatProyek[]; rab: DataRab; pg: DataPengawasan
  masuk: number; keluar: number; ccoDisetujui: number; pengawas: string | undefined
}) {
  const ring = ringkasProgres(rab, pg, proyek, hariIniIso())
  const menu = [...rab.menu].sort((a, b) => a.urutan - b.urutan)
  return (
    <HalamanA4 namaFile={namaFileDokumen(tahap === 50 ? 'Laporan Kemajuan 50' : 'Laporan Akhir 100', proyek.nama_sekolah)}>
      <KopSekolah proyek={proyek} />
      <p className="dok-judul">{tahap === 50 ? 'LAPORAN KEMAJUAN PEKERJAAN 50%' : 'LAPORAN AKHIR PEKERJAAN 100%'}</p>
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
      <FotoBerpasangan proyekId={proyek.id} rab={rab} tahapAkhir={tahap === 50 ? 'lima_puluh' : 'seratus'} />
      {tahap === 100 && <p>Dengan selesainya pekerjaan, seluruh bangunan siap diserahterimakan kepada sekolah.</p>}
      <div className="dok-penutup">
        <BlokTandaTangan pejabat={pejabat} lokasi={proyek.kabupaten ?? undefined}
          kolom={[{ judul: 'Pengawas', nama: pengawas }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
      </div>
    </HalamanA4>
  )
}

export const HalamanCetakKemajuan50 = () => <LaporanKemajuan tahap={50} />
export const HalamanCetakAkhir100 = () => <LaporanKemajuan tahap={100} />
