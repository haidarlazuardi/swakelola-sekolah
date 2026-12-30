// Dokumen pengawasan A4: harian, mingguan, bulanan, BA MC 0%, kurva S, Laporan Pendahuluan 0%.
// Semua angka dihitung dari laporan harian + RAB (tidak ada angka yang diketik ulang).
import { useState, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { GalatMuat } from '../../layout/GalatMuat'
import type { PejabatProyek, Proyek } from '../../lib/db-types'
import { angkaRupiah, formatRupiah, formatTanggal } from '../../lib/format'
import { terbilang, terbilangAngka } from '../../lib/terbilang'
import { useRab, type DataRab } from '../ahsp-rab/api-rab'
import { LABEL_KATEGORI } from '../ahsp-rab/rab-tabel-core'
import { LABEL_CUACA, usePengawasan, type DataPengawasan, type LaporanHarian } from '../pengawasan/api-pengawasan'
import { KurvaS } from '../pengawasan/KurvaS'
import { SISI_EKSTERIOR, useFotoEksterior } from '../dokumen-proyek/api-berkas'
import { daftarBangunan } from '../dokumen-proyek/berkas-core'
import { useFoto, useUrlTanda } from '../pengawasan/api-foto'
import { useFotoTanggal } from '../pengawasan/FotoTanggal'
import { tanggalPakai } from '../pengawasan/galeri-grup-core'
import { JENIS_TENAGA, JENIS_TENAGA_HARIAN, LABEL_TENAGA_HARIAN, mingguKe, rekapTenaga, rentangMinggu, type JenisTenaga } from '../pengawasan/progres-core'
import { formatPersen, hariIniIso, itemPelaksanaan, num, rekapPerMenu, ringkasProgres as ringkasDasar, volumeKontrak, type Ringkasan } from '../pengawasan/ringkas'
import { volumePeriode } from '../pengawasan/volume-minggu-core'
import { useCco } from '../cco/api-cco'
import { useProyek } from '../proyek/api'
import { tanggalSelesai } from '../proyek/proyek-core'
import { BlokTandaTangan } from './BlokTandaTangan'
import { HalamanA4 } from './HalamanA4'
import { GridFotoMc } from './GridFotoMc'
import { JadwalKlasik } from '../pengawasan/JadwalKlasik'
import { susunHierarki } from '../ahsp-rab/kelompok-core'
import { KopSekolah } from './KopSekolah'
import { CatatanHarian, JudulDok } from './TeksUbah'
import { namaFileDokumen } from './nama-file'
import { usePetugas } from './usePetugas'
import type { Petugas } from './atur-core'
import { useMaterialMutasi } from '../keuangan/api-keuangan'

interface Data {
  proyek: Proyek
  pejabat: PejabatProyek[]
  rab: DataRab
  pg: DataPengawasan
  pengawas: Petugas
  kontrak: Map<string, number>
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const fmtVol = (v: number) => v.toLocaleString('id-ID', { maximumFractionDigits: 4 })

function useData(): { data: Data | null; muat: boolean } {
  const { id } = useParams()
  const p = useProyek(id)
  const r = useRab(id!)
  const g = usePengawasan(id!)
  const pengawas = usePetugas(id!, 'pengawas')
  const c = useCco(id!)
  const muat = p.isLoading || r.isLoading || g.isLoading || c.isLoading
  if (!p.data || !r.data || !g.data) return { data: null, muat }
  const kontrak = c.data ? volumeKontrak(c.data.cco, c.data.item) : new Map<string, number>()
  return { data: { proyek: p.data.proyek, pejabat: p.data.pejabat, rab: r.data, pg: g.data, pengawas, kontrak }, muat }
}

function Bingkai({ jenis, akhiran, orientasi, children }: { jenis: string; akhiran?: string; orientasi?: 'portrait' | 'landscape'; children: (d: Data) => ReactNode }) {
  const { data, muat } = useData()
  if (muat) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!data) return <GalatMuat teks="Data tidak bisa dimuat." />
  return <HalamanA4 orientasi={orientasi} namaFile={namaFileDokumen(jenis, data.proyek.nama_sekolah, akhiran)}>{children(data)}</HalamanA4>
}

function Identitas({ proyek, baris }: { proyek: Proyek; baris?: [string, ReactNode][] }) {
  const isi: [string, ReactNode][] = [
    // Nama sekolah & NPSN sudah ada di kop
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
    kolom={[{ judul: 'Pelaksana', peran: 'pelaksana' }, { judul: 'Pengawas', ...d.pengawas }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }]} />
)

function laporanDalam(pg: DataPengawasan, dari: string, sampai: string) {
  return pg.harian.filter((h) => h.tanggal >= dari && h.tanggal <= sampai).sort((a, b) => a.tanggal.localeCompare(b.tanggal))
}

/** Cuaca pagi–sore (+ malam bila diisi) satu laporan harian. */
function teksCuaca(h: LaporanHarian, kapital = false): string {
  const l = (c: LaporanHarian['cuaca_pagi'] | undefined) => (c ? LABEL_CUACA[c] : '—')
  const t = `pagi ${l(h.cuaca_pagi)}, siang ${l(h.cuaca_siang)}, sore ${l(h.cuaca_sore)}${h.cuaca_malam ? `, malam ${l(h.cuaca_malam)}` : ''}`
  return kapital ? t[0].toUpperCase() + t.slice(1) : t
}

function TabelTenaga({ pg, laporan }: { pg: DataPengawasan; laporan: { id: string }[] }) {
  const r = rekapTenaga(laporan.map((l) => pg.tenaga.filter((t) => t.laporan_id === l.id)))
  return (
    <table className="dok-tabel">
      <thead><tr><th>Tenaga kerja</th><th>Orang-hari</th></tr></thead>
      <tbody>
        {JENIS_TENAGA_HARIAN.filter((j) => r[j] || JENIS_TENAGA.includes(j as JenisTenaga)).map((j) => <tr key={j}><td>{LABEL_TENAGA_HARIAN[j]}</td><td className="num">{r[j]}</td></tr>)}
        <tr className="dok-total"><td>Jumlah</td><td className="num">{JENIS_TENAGA_HARIAN.reduce((s, j) => s + r[j], 0)}</td></tr>
      </tbody>
    </table>
  )
}

/** Lembar harian memakai angka laporan harian; lembar mingguan dan bulanan memakai volume resmi (total mingguan menang). */
function TabelKegiatan({ d, ring, ...o }: { d: Data; ring: Ringkasan } & ({ laporan: { id: string } } | { dari: string; sampai: string })) {
  const per = 'laporan' in o
    ? new Map(d.pg.kegiatan.filter((k) => k.laporan_id === o.laporan.id).map((k) => [k.rab_item_id, num(k.volume)]))
    : volumePeriode(d.pg, o.dari, o.sampai)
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

function TabelMaterial({ pg, laporan, logistik = [] }: {
  pg: DataPengawasan
  laporan: { id: string; tanggal?: string }[]
  /** Bahan masuk dari Logistik (tanggal laporan); ditambahkan setelah material yang tercatat di laporan. */
  logistik?: { id: string; nama: string; satuan: string; volume: number | string }[]
}) {
  const ids = new Set(laporan.map((l) => l.id))
  const m = [...pg.material.filter((x) => ids.has(x.laporan_id)), ...logistik]
  if (!m.length) return <p>Tidak ada material masuk.</p>
  return (
    <table className="dok-tabel">
      <thead><tr><th>No</th><th>Material</th><th>Sat</th><th>Volume</th></tr></thead>
      <tbody>{m.map((x, n) => <tr key={x.id}><td className="dok-tengah">{n + 1}</td><td>{x.nama}</td><td className="dok-tengah">{x.satuan}</td><td className="num">{fmtVol(num(x.volume))}</td></tr>)}</tbody>
    </table>
  )
}

/** Material laporan harian: material lama di laporan + bahan masuk Logistik pada tanggal itu. */
function MaterialHarian({ proyekId, pg, laporan }: { proyekId: string; pg: DataPengawasan; laporan: { id: string; tanggal: string } }) {
  const logistik = (useMaterialMutasi(proyekId).data ?? []).filter((x) => x.jenis === 'masuk' && x.tanggal === laporan.tanggal)
  return <TabelMaterial pg={pg} laporan={[laporan]} logistik={logistik} />
}

const pct = (n: number) => formatPersen(n)
const GRUP: { kunci: string; label: string; kategori: string[] }[] = [
  { kunci: 'I', label: 'PEKERJAAN FISIK', kategori: ['persiapan', 'bangun_baru', 'rehabilitasi', 'sanitasi'] },
  { kunci: 'II', label: 'PEKERJAAN MEBELER', kategori: ['perabot'] },
  { kunci: 'III', label: 'BIAYA MANAGEMENT', kategori: ['management'] },
]

/** Tabel laporan mingguan format P2SP: per menu RAB, biaya, bobot, progres volume, dan bobot tercapai. */
function TabelProgresMenu({ d, ini, lalu }: { d: Data; ini: Ringkasan; lalu: Ringkasan }) {
  const rekap = rekapPerMenu(d.rab.menu, ini.item, lalu.item)
  const total = rekap.reduce((s, r) => s + r.biaya, 0)
  const jum = (xs: typeof rekap) => ({
    biaya: xs.reduce((s, r) => s + r.biaya, 0), bobot: Math.round(xs.reduce((s, r) => s + r.bobot, 0) * 100) / 100,
    lalu: Math.round(xs.reduce((s, r) => s + r.tercapaiLalu, 0) * 100) / 100, ini: Math.round(xs.reduce((s, r) => s + r.tercapaiIni, 0) * 100) / 100,
  })
  const semua = jum(rekap)
  return (
    <table className="dok-tabel">
      <thead>
        <tr><th rowSpan={2}>No</th><th rowSpan={2}>Uraian</th><th colSpan={2}>Rencana anggaran biaya</th><th colSpan={2}>Progres volume</th><th colSpan={3}>Persentase bobot tercapai</th></tr>
        <tr><th>Jumlah biaya (Rp)</th><th>Bobot</th><th>s.d. minggu lalu</th><th>s.d. minggu ini</th><th>s.d. minggu lalu</th><th>minggu ini</th><th>s.d. minggu ini</th></tr>
      </thead>
      <tbody>
        {GRUP.map((g) => {
          const isi = rekap.filter((r) => g.kategori.includes((r.menu as { kategori: string }).kategori))
          if (!isi.length) return null
          const sub = jum(isi)
          return [
            <tr key={g.kunci} className="dok-grup"><td>{g.kunci}.</td><td colSpan={8}>{g.label}</td></tr>,
            ...isi.map((r, n) => (
              <tr key={r.menu.id}><td className="dok-tengah">{n + 1}</td><td>{LABEL_KATEGORI[(r.menu as { kategori: keyof typeof LABEL_KATEGORI }).kategori]} · {(r.menu as { nama: string }).nama}</td>
                <td className="num">{angkaRupiah(r.biaya)}</td><td className="num">{pct(r.bobot)}</td><td className="num">{pct(r.progresLalu)}</td><td className="num">{pct(r.progresIni)}</td>
                <td className="num">{pct(r.tercapaiLalu)}</td><td className="num">{pct(Math.round((r.tercapaiIni - r.tercapaiLalu) * 100) / 100)}</td><td className="num">{pct(r.tercapaiIni)}</td></tr>
            )),
            <tr key={`${g.kunci}-sub`} className="dok-sub"><td colSpan={2}>Subtotal pekerjaan {g.kunci}</td><td className="num">{angkaRupiah(sub.biaya)}</td><td className="num">{pct(sub.bobot)}</td><td /><td />
              <td className="num">{pct(sub.lalu)}</td><td className="num">{pct(Math.round((sub.ini - sub.lalu) * 100) / 100)}</td><td className="num">{pct(sub.ini)}</td></tr>,
          ]
        })}
        <tr className="dok-total"><td colSpan={2}>TOTAL BIAYA</td><td className="num">{angkaRupiah(total)}</td><td className="num">{pct(semua.bobot)}</td><td colSpan={2}>TOTAL PROGRES</td>
          <td className="num">{pct(semua.lalu)}</td><td className="num">{pct(Math.round((semua.ini - semua.lalu) * 100) / 100)}</td><td className="num">{pct(semua.ini)}</td></tr>
      </tbody>
    </table>
  )
}

// ---------- Mingguan versi fasilitator ----------
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const hariDari = (iso: string) => { const [y, m, dd] = iso.split('-').map(Number); return HARI[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()] }

function FotoMenuMinggu({ d, sampai }: { d: Data; sampai: string }) {
  const f = useFoto(d.proyek.id)
  const pilih = [...d.rab.menu].sort((a, b) => a.urutan - b.urutan).flatMap((m) => {
    const x = (f.data ?? []).filter((y) => y.menu_id === m.id)
      .map((y) => ({ y, tgl: tanggalPakai(y).filter((t) => t <= sampai).sort().pop() ?? '' })).filter(({ tgl }) => tgl)
      .sort((a, b) => b.tgl.localeCompare(a.tgl) || String(b.y.diambil_pada).localeCompare(String(a.y.diambil_pada)))[0]?.y
    return x ? [{ menu: m, foto: x }] : []
  })
  const url = useUrlTanda(pilih.map((p) => p.foto.path_thumb).filter((x): x is string => !!x))
  if (!pilih.length) return <p>Belum ada foto per ruang sampai minggu ini.</p>
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '2mm' }}>
      {pilih.map((p, n) => {
        const src = p.foto.path_thumb ? url.data?.get(p.foto.path_thumb) : undefined
        return (
          <figure key={p.menu.id} style={{ margin: 0, breakInside: 'avoid' }}>
            {src ? <img src={src} alt={`Ruang ${n + 1} · ${p.menu.nama}`} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }} /> : <div style={{ aspectRatio: '4 / 3' }} />}
            <figcaption style={{ fontSize: '8pt', textAlign: 'center' }}>Ruang {n + 1}: {p.menu.nama}</figcaption>
          </figure>
        )
      })}
    </div>
  )
}

export function HalamanCetakMingguanFasilitator() {
  const { minggu } = useParams()
  const [q] = useSearchParams()
  const m = Number(minggu)
  // Halaman Cetak memecahnya jadi lembar sendiri: ringkasan minggu, lalu satu lembar per laporan harian. Tanpa pilihan = lengkap.
  const hanyaTanggal = q.get('harian')
  const ringkasan = !hanyaTanggal
  const denganHarian = q.get('bagian') !== 'ringkasan'
  return (
    <Bingkai jenis="Laporan Mingguan Fasilitator" akhiran={`Minggu ${m}`}>
      {(d) => {
        if (!d.proyek.tanggal_mulai) return <p>Tanggal mulai proyek belum diisi.</p>
        const rg = rentangMinggu(d.proyek.tanggal_mulai, m)
        const lap = laporanDalam(d.pg, rg.mulai, rg.selesai)
        const ini = ringkasDasar(d.rab, d.pg, d.proyek, rg.selesai, d.kontrak)
        const lalu = ringkasDasar(d.rab, d.pg, d.proyek, m > 1 ? rentangMinggu(d.proyek.tanggal_mulai, m - 1).selesai : '1900-01-01', d.kontrak)
        const rekap = rekapPerMenu(d.rab.menu, ini.item, lalu.item)
        const urutKat = ['persiapan', 'bangun_baru', 'rehabilitasi', 'sanitasi', 'perabot', 'management'] as const
        return (
          <div>
            {ringkasan && <>
            <JudulDok teks={`PROGRAM REVITALISASI SATUAN PENDIDIKAN ${d.proyek.jenjang === 'SD' ? 'SEKOLAH DASAR ' : ''}TAHUN ${d.proyek.tahun_anggaran}\nLAPORAN MINGGUAN FASILITATOR`} />
            <table className="dok-identitas"><tbody>
              <tr><td>Nama Sekolah</td><td>:</td><td>{d.proyek.nama_sekolah}</td><td>Fasilitator</td><td>:</td><td>{d.pengawas.nama ?? '……………………'}</td></tr>
              <tr><td>NPSN</td><td>:</td><td>{d.proyek.npsn}</td><td>Minggu ke</td><td>:</td><td>{m} ({terbilangAngka(m)})</td></tr>
              <tr><td>Kab/Kota</td><td>:</td><td>{d.proyek.kabupaten ?? '—'}</td><td>Tanggal</td><td>:</td><td>{formatTanggal(rg.mulai)} s.d. {formatTanggal(rg.selesai)}</td></tr>
              <tr><td>Provinsi</td><td>:</td><td>{d.proyek.provinsi ?? '—'}</td><td /><td /><td /></tr>
            </tbody></table>
            <table className="dok-tabel">
              <thead><tr><th>No</th><th>Uraian Pekerjaan</th><th>Bobot (%)</th><th>Progress lalu (N-1)</th><th>Progress minggu ke-{m}</th></tr></thead>
              <tbody>
                {urutKat.map((k) => {
                  const isi = rekap.filter((r) => (r.menu as { kategori: string }).kategori === k)
                  if (!isi.length) return null
                  return [
                    <tr key={k} className="dok-grup"><td /><td colSpan={4}>{LABEL_KATEGORI[k]}</td></tr>,
                    ...isi.map((r, n) => <tr key={r.menu.id}><td className="dok-tengah">{n + 1}</td><td>{(r.menu as { nama: string }).nama}</td>
                      <td className="num">{pct(r.bobot)}</td><td className="num">{pct(r.tercapaiLalu)}</td><td className="num">{pct(r.tercapaiIni)}</td></tr>),
                  ]
                })}
                <tr className="dok-total"><td colSpan={2}>Jumlah</td><td className="num">{pct(Math.round(rekap.reduce((s, r) => s + r.bobot, 0) * 100) / 100)}</td>
                  <td className="num">{pct(Math.round(rekap.reduce((s, r) => s + r.tercapaiLalu, 0) * 100) / 100)}</td><td className="num">{pct(Math.round(rekap.reduce((s, r) => s + r.tercapaiIni, 0) * 100) / 100)}</td></tr>
              </tbody>
            </table>
            <p className="dok-subjudul">Dokumentasi per ruang</p>
            <FotoMenuMinggu d={d} sampai={rg.selesai} />
            <div className="dok-penutup">
              <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={rg.selesai}
                kolom={[{ judul: 'Mengetahui, Kepala Sekolah', peran: 'kepala_sekolah' }, { judul: 'Fasilitator', ...d.pengawas }]} />
            </div>
            </>}
            {denganHarian && lap.filter((h) => !hanyaTanggal || h.tanggal === hanyaTanggal).map((h) => {
              const t = rekapTenaga([d.pg.tenaga.filter((x) => x.laporan_id === h.id)])
              const alat = d.pg.alat.filter((a) => a.laporan_id === h.id)
              const mat = d.pg.material.filter((x) => x.laporan_id === h.id)
              const keg = d.pg.kegiatan.filter((k) => k.laporan_id === h.id)
              return (
                <div key={h.id} className={ringkasan ? 'dok-halaman-baru' : undefined}>
                  <JudulDok lembar={`harian-fasilitator/${h.tanggal}`} teks={`LAPORAN HARIAN\nPROGRAM REVITALISASI SATUAN PENDIDIKAN TAHUN ${d.proyek.tahun_anggaran}`} />
                  <table className="dok-identitas"><tbody>
                    <tr><td>Nama Sekolah</td><td>:</td><td>{d.proyek.nama_sekolah}</td><td>Hari</td><td>:</td><td>{hariDari(h.tanggal)}</td></tr>
                    <tr><td>NPSN</td><td>:</td><td>{d.proyek.npsn}</td><td>Tanggal</td><td>:</td><td>{formatTanggal(h.tanggal)}</td></tr>
                    <tr><td>Kabupaten/Kota</td><td>:</td><td>{d.proyek.kabupaten ?? '—'}</td><td>Minggu ke</td><td>:</td><td>{m} ({terbilangAngka(m)})</td></tr>
                    <tr><td>Provinsi</td><td>:</td><td>{d.proyek.provinsi ?? '—'}</td><td>Bulan ke</td><td>:</td><td>{Math.floor((m - 1) / 4) + 1}</td></tr>
                  </tbody></table>
                  <table className="dok-tabel">
                    <thead><tr><th>Tenaga kerja</th><th>Jumlah</th><th>Alat digunakan</th><th>Material onsite</th></tr></thead>
                    <tbody><tr>
                      <td>{JENIS_TENAGA_HARIAN.filter((j) => t[j]).map((j) => <div key={j}>{LABEL_TENAGA_HARIAN[j]}</div>)}</td>
                      <td className="num">{JENIS_TENAGA_HARIAN.filter((j) => t[j]).map((j) => <div key={j}>{t[j]}</div>)}</td>
                      <td>{alat.map((a) => <div key={a.id}>{a.nama} ({a.jumlah})</div>)}</td>
                      <td>{mat.map((x) => <div key={x.id}>{x.nama} {fmtVol(num(x.volume))} {x.satuan}</div>)}</td>
                    </tr></tbody>
                  </table>
                  <p>Cuaca: {teksCuaca(h)}{h.jam_kerja_siang ? ` · Jam kerja ${h.jam_kerja_siang}` : ''}</p>
                  <p className="dok-subjudul">Kegiatan</p>
                  {keg.length ? <ul>{keg.map((k) => { const i = ini.item.find((x) => x.id === k.rab_item_id); return <li key={k.rab_item_id}>{i?.uraian ?? 'Item'}: {fmtVol(num(k.volume))} {i?.satuan}</li> })}</ul> : <p>—</p>}
                  {h.catatan && <p>Instruksi pengawas: <CatatanHarian laporan={h} kolom="catatan" label="Instruksi pengawas" /></p>}
                  {h.kendala && <p>Kendala: <CatatanHarian laporan={h} kolom="kendala" label="Kendala" /></p>}
                  {h.rencana_besok && <p>Rencana kerja besok: <CatatanHarian laporan={h} kolom="rencana_besok" label="Rencana kerja besok" /></p>}
                </div>
              )
            })}
          </div>
        )
      }}
    </Bingkai>
  )
}

function DokumentasiHarian({ proyekId, tanggal }: { proyekId: string; tanggal: string }) {
  const { foto, url } = useFotoTanggal(proyekId, tanggal, 6)
  if (!foto.length) return null
  return (
    <>
      <p className="dok-subjudul">F. Dokumentasi</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '2mm' }}>
        {foto.map((x) => { const src = url?.get(x.path_thumb); return src ? <img key={x.id} src={src} alt={x.keterangan || 'Foto lapangan'} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }} /> : <div key={x.id} style={{ aspectRatio: '4 / 3' }} /> })}
      </div>
    </>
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
        const ring = ringkasDasar(d.rab, d.pg, d.proyek, tanggal!, d.kontrak)
        const alat = d.pg.alat.filter((a) => a.laporan_id === h.id)
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks="LAPORAN HARIAN" />
            <Identitas proyek={d.proyek} baris={[
              ['Hari/tanggal', formatTanggal(h.tanggal)],
              ['Minggu ke', d.proyek.tanggal_mulai ? mingguKe(d.proyek.tanggal_mulai, h.tanggal) : '—'],
              ['Cuaca', teksCuaca(h, true)],
              ['Jam kerja', [h.jam_kerja_siang, h.jam_kerja_malam && `malam ${h.jam_kerja_malam}`].filter(Boolean).join(', ') || '—'],
            ]} />
            <p className="dok-subjudul">A. Tenaga kerja</p>
            <TabelTenaga pg={d.pg} laporan={[h]} />
            <p className="dok-subjudul">B. Kegiatan pekerjaan</p>
            <TabelKegiatan d={d} laporan={h} ring={ring} />
            <p className="dok-subjudul">C. Material masuk</p>
            <MaterialHarian proyekId={d.proyek.id} pg={d.pg} laporan={h} />
            <p className="dok-subjudul">D. Peralatan</p>
            {alat.length ? <p>{alat.map((a) => `${a.nama} (${a.jumlah})`).join(', ')}</p> : <p>—</p>}
            <p className="dok-subjudul">E. Instruksi pengawas dan catatan lapangan</p>
            <p>Instruksi pengawas: <CatatanHarian laporan={h} kolom="catatan" label="Instruksi pengawas" /></p>
            <p>{h.kendala ? <>Hari sebagian tidak dapat dipergunakan untuk bekerja: <CatatanHarian laporan={h} kolom="kendala" label="Kendala" /></> : 'Hari sepenuhnya dapat dipergunakan untuk bekerja.'}</p>
            {h.rencana_besok && <p>Rencana kerja besok: <CatatanHarian laporan={h} kolom="rencana_besok" label="Rencana kerja besok" /></p>}
            <DokumentasiHarian proyekId={d.proyek.id} tanggal={h.tanggal} />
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
        const ring = ringkasDasar(d.rab, d.pg, d.proyek, rg.selesai, d.kontrak)
        const rencana = ring.rencana[m - 1] ?? 0
        const real = ring.realisasi[m - 1] ?? 0
        const ringLalu = ringkasDasar(d.rab, d.pg, d.proyek, m > 1 ? rentangMinggu(d.proyek.tanggal_mulai, m - 1).selesai : '1900-01-01', d.kontrak)
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks={`LAPORAN MINGGUAN KE-${m}`} />
            <Identitas proyek={d.proyek} baris={[['Periode', `${formatTanggal(rg.mulai)} s.d. ${formatTanggal(rg.selesai)}`], ['Jumlah laporan harian', lap.length]]} />
            <p className="dok-subjudul">A. Progres per ruang</p>
            <TabelProgresMenu d={d} ini={ring} lalu={ringLalu} />
            <p>Rencana kumulatif {formatPersen(rencana)}, realisasi kumulatif {formatPersen(real)}, deviasi {formatPersen(Math.round((real - rencana) * 100) / 100)}.</p>
            <p className="dok-subjudul">B. Kegiatan minggu ini</p>
            <TabelKegiatan d={d} dari={rg.mulai} sampai={rg.selesai} ring={ring} />
            <p className="dok-subjudul">C. Tenaga kerja</p>
            <TabelTenaga pg={d.pg} laporan={lap} />
            <p className="dok-subjudul">D. Material masuk</p>
            <TabelMaterial pg={d.pg} laporan={lap} />
            <p className="dok-subjudul">E. Kendala</p>
            {lap.filter((l) => l.kendala).length ? <ul>{lap.filter((l) => l.kendala).map((l) => <li key={l.id}>{formatTanggal(l.tanggal)}: <CatatanHarian laporan={l} kolom="kendala" label="Kendala" /></li>)}</ul> : <p>Tidak ada.</p>}
            <div className="dok-penutup">
              <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={rg.selesai}
                kolom={[{ judul: 'Mengetahui, Kepala Sekolah', peran: 'kepala_sekolah' }, { judul: 'Diperiksa, Tim Teknis (Pengawas)', ...d.pengawas }, { judul: 'Dibuat oleh, Kepala Pelaksana', peran: 'pelaksana' }]} />
            </div>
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
        const ring = ringkasDasar(d.rab, d.pg, d.proyek, sampai, d.kontrak)
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks={`LAPORAN BULANAN ${BULAN[mo - 1]?.toUpperCase()} ${y}`} />
            <Identitas proyek={d.proyek} baris={[['Periode', `${formatTanggal(dari)} s.d. ${formatTanggal(sampai)}`], ['Progres fisik akhir bulan', formatPersen(ring.progresFisik)]]} />
            <p className="dok-subjudul">A. Kurva S</p>
            <KurvaS rencana={ring.rencana} realisasi={ring.realisasi} mingguSekarang={ring.mingguSekarang} cetak />
            <p className="dok-subjudul">B. Kegiatan bulan ini</p>
            <TabelKegiatan d={d} dari={dari} sampai={sampai} ring={ring} />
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
  const [q] = useSearchParams()
  // Ganti templat hanya mengganti lembar ini, bukan alamatnya: di halaman Cetak alamat milik seluruh halaman
  const [klasik, setKlasik] = useState(q.get('templat') === 'klasik')
  // Laporan minggu/bulan lama: realisasi berhenti di akhir periodenya, bukan di minggu berjalan.
  const sampai = q.get('sampai')
  const batas = sampai && sampai < hariIniIso() ? sampai : hariIniIso()
  return (
    <Bingkai jenis={klasik ? 'Jadwal Pelaksanaan' : 'Kurva S'} orientasi="landscape">
      {(d) => {
        const ring = ringkasDasar(d.rab, d.pg, d.proyek, batas, d.kontrak)
        const pilih = (
          <div className="no-print flex gap-2 mb-2">
            <button type="button" className={`seg-btn${klasik ? '' : ' is-active'}`} aria-pressed={!klasik} onClick={() => setKlasik(false)}>Templat standar</button>
            <button type="button" className={`seg-btn${klasik ? ' is-active' : ''}`} aria-pressed={klasik} onClick={() => setKlasik(true)}>Templat klasik</button>
          </div>
        )
        if (klasik) {
          const perId = new Map(ring.item.map((i) => [i.id, i]))
          const baris = susunHierarki(d.rab.menu, itemPelaksanaan(d.rab, d.kontrak)).flatMap((h) => h.kelompok.flatMap((k) => k.baris.map((it) => {
            const r = perId.get(it.id)
            return { id: it.id, uraian: it.uraian, jumlah: Number(r?.jumlah ?? 0n), bobot: r?.bobot ?? 0, kelompok: `${h.menu.nama} · ${k.nama}` }
          })))
          return (
            <div>
              {pilih}
              <KopSekolah proyek={d.proyek} />
              <JudulDok kunci="judul-klasik" teks="JADWAL PELAKSANAAN PEKERJAAN (KURVA S)" />
              {!d.pg.jadwal.length && <p>Isi jadwal pekerjaan per item dulu (halaman Kurva S) supaya batang & kurva rencana terbentuk.</p>}
              <JadwalKlasik baris={baris} jadwal={d.pg.jadwal} nMinggu={ring.rencana.length} tanggalMulai={d.proyek.tanggal_mulai}
                realisasi={ring.mingguSekarang > 0 ? ring.realisasi.slice(0, ring.mingguSekarang) : undefined} />
              <div className="dok-penutup">
                <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined}
                  kolom={[{ judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
              </div>
            </div>
          )
        }
        return (
          <div>
            {pilih}
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks="KURVA S RENCANA DAN REALISASI" />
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
            <JudulDok teks="BERITA ACARA MUTUAL CHECK 0% (MC-0)" />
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
            <p className="dok-subjudul">Dokumentasi kondisi awal (0%)</p>
            <GridFotoMc proyekId={d.proyek.id} rab={d.rab} tahap={['nol']} />
            <p>Demikian berita acara ini dibuat untuk dipergunakan sebagaimana mestinya.</p>
            <div className="dok-penutup">
              <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={mc.tanggal}
                kolom={[{ judul: 'Pengawas', ...d.pengawas }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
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
        const ring = ringkasDasar(d.rab, d.pg, d.proyek, hariIniIso(), d.kontrak)
        const menu = [...d.rab.menu].sort((a, b) => a.urutan - b.urutan)
        const perMenu = new Map<string, bigint>()
        for (const i of ring.item) perMenu.set(i.menu_id, (perMenu.get(i.menu_id) ?? 0n) + (i.jumlah ?? 0n))
        const selesai = d.proyek.tanggal_mulai && d.proyek.durasi_hari ? tanggalSelesai(d.proyek.tanggal_mulai, d.proyek.durasi_hari) : null
        return (
          <div>
            <KopSekolah proyek={d.proyek} />
            <JudulDok teks="LAPORAN PENDAHULUAN (0%)" />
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
                {menu.map((m, n) => <tr key={m.id}><td className="dok-tengah">{n + 1}</td><td>{LABEL_KATEGORI[m.kategori]} · {m.nama} ({m.jumlah} {m.satuan})</td><td className="num">{angkaRupiah(Number(perMenu.get(m.id) ?? 0n))}</td></tr>)}
                <tr className="dok-total"><td colSpan={2}>TOTAL</td><td className="num">{angkaRupiah(Number(ring.total))}</td></tr>
              </tbody>
            </table>
            <p className="dok-terbilang">Terbilang: <em>{terbilang(Number(ring.total))}</em></p>
            <p className="dok-subjudul">3. Rencana jadwal (kurva S)</p>
            <KurvaS rencana={ring.rencana} realisasi={[]} mingguSekarang={0} cetak />
            <p className="dok-subjudul">4. Hasil MC 0%</p>
            <p>{d.pg.mc0 ? `Mutual check dilaksanakan ${formatTanggal(d.pg.mc0.tanggal)}${d.pg.mc0.nomor ? ` (BA nomor ${d.pg.mc0.nomor})` : ''}.` : 'MC 0% belum dilaksanakan.'}</p>
            <p className="dok-subjudul">5. Dokumentasi kondisi eksisting (0%)</p>
            <FotoEksteriorCetak proyekId={d.proyek.id} />
            <LampiranFoto0 proyekId={d.proyek.id} rab={d.rab} />
            <div className="dok-penutup">
              <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined}
                kolom={[{ judul: 'Pengawas', ...d.pengawas }, { judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
            </div>
          </div>
        )
      }}
    </Bingkai>
  )
}

/** Foto eksterior per bangunan (tampak depan, belakang, kanan, kiri) yang dipilih di Dokumen proyek; foto ukuran penuh
 * supaya tajam dicetak. Satu bangunan dicetak tanpa judul; beberapa bangunan diberi judul namanya. */
function FotoEksteriorCetak({ proyekId }: { proyekId: string }) {
  const f = useFoto(proyekId).data ?? []
  const pasang = useFotoEksterior(proyekId).data ?? []
  const bangunan = daftarBangunan(pasang)
  const banyak = bangunan.length > 1
  const per = bangunan.map((b) => ({
    b, sisi: SISI_EKSTERIOR.map(([sisi, label]) => ({ label, foto: f.find((x) => x.id === pasang.find((p) => p.bangunan === b && p.sisi === sisi)?.foto_id) })),
  }))
  const url = useUrlTanda(per.flatMap((g) => g.sisi.flatMap((x) => (x.foto ? [x.foto.path] : []))))
  return (
    <section aria-label="Foto eksterior bangunan" style={{ marginBottom: '3mm' }}>
      <p><strong>Foto eksterior bangunan</strong></p>
      {per.map((g) => (
        <div key={g.b} style={{ breakInside: 'avoid', marginBottom: '2mm' }}>
          {banyak && <p style={{ fontWeight: 600, margin: '1mm 0' }}>{g.b}</p>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '2mm' }}>
            {g.sisi.map((x) => {
              const src = x.foto ? url.data?.get(x.foto.path) : undefined
              const alt = banyak ? `${g.b} · ${x.label}` : x.label
              return (
                <figure key={x.label} style={{ margin: 0 }}>
                  {src ? <img src={src} alt={alt} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }} />
                    : <div style={{ aspectRatio: '4 / 3', border: '1px dashed var(--ink-line)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '8pt' }}>{x.foto ? '' : 'Foto belum dipilih'}</div>}
                  <figcaption style={{ fontSize: '8.5pt', textAlign: 'center' }}>{x.label}</figcaption>
                </figure>
              )
            })}
          </div>
        </div>
      ))}
    </section>
  )
}

/** Lampiran foto kondisi 0%: sampai 6 foto per ruang (arah 1–6), diambil dari galeri bertanda tahap 0%. */
function LampiranFoto0({ proyekId, rab }: { proyekId: string; rab: DataRab }) {
  const f = useFoto(proyekId)
  const per = rab.menu.map((m) => ({
    menu: m,
    foto: (f.data ?? []).filter((x) => x.menu_id === m.id && x.tahap === 'nol')
      .sort((a, b) => (a.arah ?? 9) - (b.arah ?? 9) || String(a.diambil_pada).localeCompare(String(b.diambil_pada))).slice(0, 6),
  })).filter((x) => x.foto.length)
  const url = useUrlTanda(per.flatMap((x) => x.foto.map((y) => y.path_thumb)).filter((x): x is string => !!x))
  if (!per.length) return <p>Belum ada foto bertanda 0% per ruang di galeri proyek.</p>
  return (
    <>
      {per.map((x) => (
        <div key={x.menu.id} style={{ breakInside: 'avoid' }}>
          <p><strong>{x.menu.nama}</strong></p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '2mm', marginBottom: '3mm' }}>
            {x.foto.map((y) => {
              const src = y.path_thumb ? url.data?.get(y.path_thumb) : undefined
              const alt = `${x.menu.nama} · 0% · arah ${y.arah ?? '-'}`
              return (
                <figure key={y.id} style={{ margin: 0 }}>
                  {src ? <img src={src} alt={alt} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }} /> : <div style={{ aspectRatio: '4 / 3' }} />}
                  <figcaption style={{ fontSize: '8pt', textAlign: 'center' }}>Arah {y.arah ?? '-'}</figcaption>
                </figure>
              )
            })}
          </div>
        </div>
      ))}
    </>
  )
}
