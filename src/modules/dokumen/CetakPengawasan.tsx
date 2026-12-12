// Dokumen pengawasan A4: harian, mingguan, bulanan, BA MC 0%, kurva S, Laporan Pendahuluan 0%.
// Semua angka dihitung dari laporan harian + RAB (tidak ada angka yang diketik ulang).
import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import type { PejabatProyek, Proyek } from '../../lib/db-types'
import { formatRupiah, formatTanggal } from '../../lib/format'
import { terbilang } from '../../lib/terbilang'
import { useRab, type DataRab } from '../ahsp-rab/api-rab'
import { LABEL_KATEGORI } from '../ahsp-rab/HalamanRab'
import { LABEL_CUACA, usePengawasan, type DataPengawasan } from '../pengawasan/api-pengawasan'
import { KurvaS } from '../pengawasan/KurvaS'
import { JENIS_TENAGA, LABEL_TENAGA, mingguKe, rekapTenaga, rentangMinggu } from '../pengawasan/progres-core'
import { formatPersen, hariIniIso, num, ringkasProgres, type Ringkasan } from '../pengawasan/ringkas'
import { useProyek } from '../proyek/api'
import { tanggalSelesai } from '../proyek/proyek-core'
import { useAnggotaKantor, usePenugasan } from '../tim/api'
import { BlokTandaTangan } from './BlokTandaTangan'
import { HalamanA4 } from './HalamanA4'
import { KopSekolah } from './KopSekolah'
import { namaFileDokumen } from './nama-file'

interface Data {
  proyek: Proyek
  pejabat: PejabatProyek[]
  rab: DataRab
  pg: DataPengawasan
  pengawas: string | undefined
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const fmtVol = (v: number) => v.toLocaleString('id-ID', { maximumFractionDigits: 4 })

function useData(): { data: Data | null; muat: boolean } {
  const { id } = useParams()
  const p = useProyek(id)
  const r = useRab(id!)
  const g = usePengawasan(id!)
  const t = usePenugasan(id!)
  const a = useAnggotaKantor()
  const muat = p.isLoading || r.isLoading || g.isLoading
  if (!p.data || !r.data || !g.data) return { data: null, muat }
  const idPengawas = (t.data ?? []).find((x) => x.jabatan === 'pengawas')?.pengguna_id
  const pengawas = (a.data ?? []).find((x) => x.id === idPengawas)?.nama
  return { data: { proyek: p.data.proyek, pejabat: p.data.pejabat, rab: r.data, pg: g.data, pengawas }, muat }
}

function Bingkai({ jenis, akhiran, orientasi, children }: { jenis: string; akhiran?: string; orientasi?: 'portrait' | 'landscape'; children: (d: Data) => ReactNode }) {
  const { data, muat } = useData()
  if (muat) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!data) return <p className="list-row text-sm" role="alert">Data tidak bisa dimuat.</p>
  return <HalamanA4 orientasi={orientasi} namaFile={namaFileDokumen(jenis, data.proyek.nama_sekolah, akhiran)}>{children(data)}</HalamanA4>
}

function Identitas({ proyek, baris }: { proyek: Proyek; baris?: [string, ReactNode][] }) {
  const isi: [string, ReactNode][] = [
    ['Nama sekolah', proyek.nama_sekolah],
    ['NPSN', proyek.npsn],
    ['Lokasi', [proyek.desa, proyek.kecamatan, proyek.kabupaten, proyek.provinsi].filter(Boolean).join(', ') || '—'],
    ['Nilai bantuan', formatRupiah(proyek.nilai_bantuan)],
    ...(baris ?? []),
  ]
  return (
    <table className="dok-identitas">
      <tbody>{isi.map(([k, v]) => <tr key={k}><td>{k}</td><td>:</td><td>{v}</td></tr>)}</tbody>
    </table>
  )
}

const ttdLapangan = (d: Data, tanggal?: string) => (
  <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={tanggal}
    kolom={[{ judul: 'Pelaksana', peran: 'pelaksana' }, { judul: 'Pengawas', nama: d.pengawas }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }]} />
)

function laporanDalam(pg: DataPengawasan, dari: string, sampai: string) {
  return pg.harian.filter((h) => h.tanggal >= dari && h.tanggal <= sampai).sort((a, b) => a.tanggal.localeCompare(b.tanggal))
}

function TabelTenaga({ pg, laporan }: { pg: DataPengawasan; laporan: { id: string }[] }) {
  const r = rekapTenaga(laporan.map((l) => pg.tenaga.filter((t) => t.laporan_id === l.id)))
  return (
    <table className="dok-tabel">
      <thead><tr><th>Tenaga kerja</th><th>Orang-hari</th></tr></thead>
      <tbody>
        {JENIS_TENAGA.map((j) => <tr key={j}><td>{LABEL_TENAGA[j]}</td><td className="num">{r[j]}</td></tr>)}
        <tr className="dok-total"><td>Jumlah</td><td className="num">{JENIS_TENAGA.reduce((s, j) => s + r[j], 0)}</td></tr>
      </tbody>
    </table>
  )
}

function TabelKegiatan({ d, laporan, ring }: { d: Data; laporan: { id: string }[]; ring: Ringkasan }) {
  const ids = new Set(laporan.map((l) => l.id))
  const per = new Map<string, number>()
  for (const k of d.pg.kegiatan) if (ids.has(k.laporan_id)) per.set(k.rab_item_id, (per.get(k.rab_item_id) ?? 0) + num(k.volume))
  const baris = ring.item.filter((i) => per.has(i.id))
  if (!baris.length) return <p>Tidak ada kegiatan tercatat pada periode ini.</p>
  return (
    <table className="dok-tabel">
      <thead><tr><th>No</th><th>Item pekerjaan</th><th>Sat</th><th>Volume periode ini</th><th>Volume kumulatif</th><th>Progres item</th></tr></thead>
      <tbody>
        {baris.map((i, n) => (
          <tr key={i.id}>
            <td className="dok-tengah">{n + 1}</td><td>{i.uraian}</td><td className="dok-tengah">{i.satuan}</td>
            <td className="num">{fmtVol(per.get(i.id)!)}</td><td className="num">{fmtVol(i.realisasi)}</td><td className="num">{formatPersen(Math.round(i.progres * 100) / 100)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function TabelMaterial({ pg, laporan }: { pg: DataPengawasan; laporan: { id: string; tanggal?: string }[] }) {
  const ids = new Set(laporan.map((l) => l.id))
  const m = pg.material.filter((x) => ids.has(x.laporan_id))
  if (!m.length) return <p>Tidak ada material masuk.</p>
  return (
    <table className="dok-tabel">
      <thead><tr><th>No</th><th>Material</th><th>Sat</th><th>Volume</th></tr></thead>
      <tbody>{m.map((x, n) => <tr key={x.id}><td className="dok-tengah">{n + 1}</td><td>{x.nama}</td><td className="dok-tengah">{x.satuan}</td><td className="num">{fmtVol(num(x.volume))}</td></tr>)}</tbody>
    </table>
  )
}

// ---------- Harian ----------
export function HalamanCetakHarian() {
  const { tanggal } = useParams()
  return (
    <Bingkai jenis="Laporan Harian" akhiran={tanggal}>
      {(d) => {
        const h = d.pg.harian.find((x) => x.tanggal === tanggal)
        if (!h) return <p>Laporan tanggal ini belum ada.</p>
        const ring = ringkasProgres(d.rab, d.pg, d.proyek, tanggal!)
        const alat = d.pg.alat.filter((a) => a.laporan_id === h.id)
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <p className="dok-judul">LAPORAN HARIAN</p>
            <Identitas proyek={d.proyek} baris={[
              ['Hari/tanggal', formatTanggal(h.tanggal)],
              ['Minggu ke', d.proyek.tanggal_mulai ? mingguKe(d.proyek.tanggal_mulai, h.tanggal) : '—'],
              ['Cuaca', `Pagi ${h.cuaca_pagi ? LABEL_CUACA[h.cuaca_pagi] : '—'}, siang ${h.cuaca_siang ? LABEL_CUACA[h.cuaca_siang] : '—'}, sore ${h.cuaca_sore ? LABEL_CUACA[h.cuaca_sore] : '—'}`],
            ]} />
            <p className="dok-subjudul">A. Tenaga kerja</p>
            <TabelTenaga pg={d.pg} laporan={[h]} />
            <p className="dok-subjudul">B. Kegiatan pekerjaan</p>
            <TabelKegiatan d={d} laporan={[h]} ring={ring} />
            <p className="dok-subjudul">C. Material masuk</p>
            <TabelMaterial pg={d.pg} laporan={[h]} />
            <p className="dok-subjudul">D. Peralatan</p>
            {alat.length ? <p>{alat.map((a) => `${a.nama} (${a.jumlah})`).join(', ')}</p> : <p>—</p>}
            <p className="dok-subjudul">E. Catatan dan kendala</p>
            <p>{h.catatan || '—'}</p>
            {h.kendala && <p>Kendala: {h.kendala}</p>}
            <div className="dok-penutup">{ttdLapangan(d, h.tanggal)}</div>
          </div>
        )
      }}
    </Bingkai>
  )
}

// ---------- Mingguan ----------
export function HalamanCetakMingguan() {
  const { minggu } = useParams()
  const m = Number(minggu)
  return (
    <Bingkai jenis="Laporan Mingguan" akhiran={`Minggu ${m}`}>
      {(d) => {
        if (!d.proyek.tanggal_mulai) return <p>Tanggal mulai proyek belum diisi.</p>
        const rg = rentangMinggu(d.proyek.tanggal_mulai, m)
        const lap = laporanDalam(d.pg, rg.mulai, rg.selesai)
        const ring = ringkasProgres(d.rab, d.pg, d.proyek, rg.selesai)
        const rencana = ring.rencana[m - 1] ?? 0
        const real = ring.realisasi[m - 1] ?? 0
        const lalu = m > 1 ? ring.realisasi[m - 2] ?? 0 : 0
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <p className="dok-judul">LAPORAN MINGGUAN KE-{m}</p>
            <Identitas proyek={d.proyek} baris={[['Periode', `${formatTanggal(rg.mulai)} s.d. ${formatTanggal(rg.selesai)}`], ['Jumlah laporan harian', lap.length]]} />
            <p className="dok-subjudul">A. Progres pekerjaan</p>
            <table className="dok-tabel">
              <thead><tr><th>Uraian</th><th>Rencana kumulatif</th><th>Realisasi s.d. minggu lalu</th><th>Realisasi minggu ini</th><th>Realisasi kumulatif</th><th>Deviasi</th></tr></thead>
              <tbody><tr>
                <td>Bobot pekerjaan</td><td className="num">{formatPersen(rencana)}</td><td className="num">{formatPersen(lalu)}</td>
                <td className="num">{formatPersen(Math.round((real - lalu) * 100) / 100)}</td><td className="num">{formatPersen(real)}</td>
                <td className="num">{formatPersen(Math.round((real - rencana) * 100) / 100)}</td>
              </tr></tbody>
            </table>
            <p className="dok-subjudul">B. Kegiatan minggu ini</p>
            <TabelKegiatan d={d} laporan={lap} ring={ring} />
            <p className="dok-subjudul">C. Tenaga kerja</p>
            <TabelTenaga pg={d.pg} laporan={lap} />
            <p className="dok-subjudul">D. Material masuk</p>
            <TabelMaterial pg={d.pg} laporan={lap} />
            <p className="dok-subjudul">E. Kendala</p>
            {lap.filter((l) => l.kendala).length ? <ul>{lap.filter((l) => l.kendala).map((l) => <li key={l.id}>{formatTanggal(l.tanggal)}: {l.kendala}</li>)}</ul> : <p>Tidak ada.</p>}
            <div className="dok-penutup">{ttdLapangan(d, rg.selesai)}</div>
          </div>
        )
      }}
    </Bingkai>
  )
}

// ---------- Bulanan ----------
export function HalamanCetakBulanan() {
  const { bulan } = useParams()
  const [y, mo] = (bulan ?? '').split('-').map(Number)
  const dari = `${bulan}-01`
  const sampai = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10)
  return (
    <Bingkai jenis="Laporan Bulanan" akhiran={bulan}>
      {(d) => {
        const lap = laporanDalam(d.pg, dari, sampai)
        const ring = ringkasProgres(d.rab, d.pg, d.proyek, sampai)
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <p className="dok-judul">LAPORAN BULANAN {BULAN[mo - 1]?.toUpperCase()} {y}</p>
            <Identitas proyek={d.proyek} baris={[['Periode', `${formatTanggal(dari)} s.d. ${formatTanggal(sampai)}`], ['Progres fisik akhir bulan', formatPersen(ring.progresFisik)]]} />
            <p className="dok-subjudul">A. Kurva S</p>
            <KurvaS rencana={ring.rencana} realisasi={ring.realisasi} mingguSekarang={ring.mingguSekarang} cetak />
            <p className="dok-subjudul">B. Kegiatan bulan ini</p>
            <TabelKegiatan d={d} laporan={lap} ring={ring} />
            <p className="dok-subjudul">C. Tenaga kerja</p>
            <TabelTenaga pg={d.pg} laporan={lap} />
            <p className="dok-subjudul">D. Material masuk</p>
            <TabelMaterial pg={d.pg} laporan={lap} />
            <div className="dok-penutup">{ttdLapangan(d, sampai)}</div>
          </div>
        )
      }}
    </Bingkai>
  )
}

// ---------- Kurva S ----------
export function HalamanCetakKurvaS() {
  return (
    <Bingkai jenis="Kurva S" orientasi="landscape">
      {(d) => {
        const ring = ringkasProgres(d.rab, d.pg, d.proyek, hariIniIso())
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <p className="dok-judul">KURVA S RENCANA DAN REALISASI</p>
            <KurvaS rencana={ring.rencana} realisasi={ring.realisasi} mingguSekarang={ring.mingguSekarang} cetak />
            <table className="dok-tabel">
              <thead><tr><th>Minggu</th>{ring.rencana.map((_, i) => <th key={i}>{i + 1}</th>)}</tr></thead>
              <tbody>
                <tr><td>Rencana (%)</td>{ring.rencana.map((v, i) => <td key={i} className="num">{v.toLocaleString('id-ID', { maximumFractionDigits: 1 })}</td>)}</tr>
                <tr><td>Realisasi (%)</td>{ring.realisasi.map((v, i) => <td key={i} className="num">{i < ring.mingguSekarang ? v.toLocaleString('id-ID', { maximumFractionDigits: 1 }) : ''}</td>)}</tr>
              </tbody>
            </table>
            <div className="dok-penutup">
              <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined}
                kolom={[{ judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
            </div>
          </div>
        )
      }}
    </Bingkai>
  )
}

// ---------- BA MC 0% ----------
export function HalamanCetakMc0() {
  return (
    <Bingkai jenis="BA MC 0" orientasi="landscape">
      {(d) => {
        const mc = d.pg.mc0
        if (!mc) return <p>MC 0% belum diisi.</p>
        const volMc = new Map(d.pg.mc0Item.map((i) => [i.rab_item_id, num(i.volume)]))
        const menu = [...d.rab.menu].sort((a, b) => a.urutan - b.urutan)
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <p className="dok-judul">BERITA ACARA MUTUAL CHECK 0% (MC-0)</p>
            {mc.nomor && <p className="dok-tengah">Nomor: {mc.nomor}</p>}
            <p>Pada hari ini, {formatTanggal(mc.tanggal)}, telah dilaksanakan pemeriksaan bersama (mutual check) kondisi awal lokasi pekerjaan Program Revitalisasi Satuan Pendidikan di {d.proyek.nama_sekolah} dengan hasil sebagai berikut:</p>
            <table className="dok-tabel">
              <thead><tr><th>No</th><th>Uraian pekerjaan</th><th>Sat</th><th>Volume RAB</th><th>Volume MC-0</th><th>Selisih</th></tr></thead>
              <tbody>
                {menu.map((m) => [
                  <tr key={m.id} className="dok-grup"><td colSpan={6}>{LABEL_KATEGORI[m.kategori]} · {m.nama}</td></tr>,
                  ...d.rab.item.filter((i) => i.menu_id === m.id).sort((a, b) => a.urutan - b.urutan).map((i, n) => {
                    const v = volMc.get(i.id) ?? num(i.volume)
                    return (
                      <tr key={i.id}>
                        <td className="dok-tengah">{n + 1}</td><td>{i.uraian}</td><td className="dok-tengah">{i.satuan}</td>
                        <td className="num">{fmtVol(num(i.volume))}</td><td className="num">{fmtVol(v)}</td><td className="num">{fmtVol(v - num(i.volume))}</td>
                      </tr>
                    )
                  }),
                ])}
              </tbody>
            </table>
            {mc.notulen && <><p className="dok-subjudul">Notulen</p><p style={{ whiteSpace: 'pre-wrap' }}>{mc.notulen}</p></>}
            <p>Demikian berita acara ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
            <div className="dok-penutup">
              <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={mc.tanggal}
                kolom={[{ judul: 'Pengawas', nama: d.pengawas }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
            </div>
          </div>
        )
      }}
    </Bingkai>
  )
}

// ---------- Laporan Pendahuluan 0% ----------
export function HalamanCetakPendahuluan() {
  return (
    <Bingkai jenis="Laporan Pendahuluan">
      {(d) => {
        const ring = ringkasProgres(d.rab, d.pg, d.proyek, hariIniIso())
        const menu = [...d.rab.menu].sort((a, b) => a.urutan - b.urutan)
        const perMenu = new Map<string, bigint>()
        for (const i of ring.item) perMenu.set(i.menu_id, (perMenu.get(i.menu_id) ?? 0n) + (i.jumlah ?? 0n))
        const selesai = d.proyek.tanggal_mulai && d.proyek.durasi_hari ? tanggalSelesai(d.proyek.tanggal_mulai, d.proyek.durasi_hari) : null
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <p className="dok-judul">LAPORAN PENDAHULUAN (0%)</p>
            <p className="dok-subjudul">1. Data proyek</p>
            <Identitas proyek={d.proyek} baris={[
              ['Nomor SK', d.proyek.nomor_sk || '—'], ['Nomor PKS', d.proyek.nomor_pks || '—'],
              ['Tanggal mulai', d.proyek.tanggal_mulai ? formatTanggal(d.proyek.tanggal_mulai) : '—'],
              ['Durasi', d.proyek.durasi_hari ? `${d.proyek.durasi_hari} hari kalender${selesai ? ` (selesai ${formatTanggal(selesai)})` : ''}` : '—'],
            ]} />
            <p className="dok-subjudul">2. Ruang lingkup dan anggaran</p>
            <table className="dok-tabel">
              <thead><tr><th>No</th><th>Lingkup pekerjaan</th><th>Jumlah (Rp)</th></tr></thead>
              <tbody>
                {menu.map((m, n) => <tr key={m.id}><td className="dok-tengah">{n + 1}</td><td>{LABEL_KATEGORI[m.kategori]} · {m.nama} ({m.jumlah} {m.satuan})</td><td className="num">{formatRupiah(Number(perMenu.get(m.id) ?? 0n))}</td></tr>)}
                <tr className="dok-total"><td colSpan={2}>TOTAL</td><td className="num">{formatRupiah(Number(ring.total))}</td></tr>
              </tbody>
            </table>
            <p className="dok-terbilang">Terbilang: <em>{terbilang(Number(ring.total))}</em></p>
            <p className="dok-subjudul">3. Rencana jadwal (kurva S)</p>
            <KurvaS rencana={ring.rencana} realisasi={[]} mingguSekarang={0} cetak />
            <p className="dok-subjudul">4. Hasil MC 0%</p>
            <p>{d.pg.mc0 ? `Mutual check dilaksanakan ${formatTanggal(d.pg.mc0.tanggal)}${d.pg.mc0.nomor ? ` (BA nomor ${d.pg.mc0.nomor})` : ''}.` : 'MC 0% belum dilaksanakan.'}</p>
            <p className="dok-subjudul">5. Dokumentasi 0%</p>
            <p>Foto kondisi 0% per ruang terlampir dari galeri proyek (tahap 0%).</p>
            <div className="dok-penutup">
              <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined}
                kolom={[{ judul: 'Pengawas', nama: d.pengawas }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
            </div>
          </div>
        )
      }}
    </Bingkai>
  )
}
