// Lembar pelengkap bundel ala RumpakaSupervisor: sampul, surat pengantar, lembar pengesahan, daftar isi, rekap bahan & alat, dokumentasi foto.
import type { ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { GalatMuat } from '../../layout/GalatMuat'
import type { PejabatProyek, Proyek } from '../../lib/db-types'
import { formatTanggal } from '../../lib/format'
import { useMaterialMutasi } from '../keuangan/api-keuangan'
import { useFoto, useUrlTanda } from '../pengawasan/api-foto'
import { usePengawasan } from '../pengawasan/api-pengawasan'
import { LABEL_TAHAP } from '../pengawasan/foto-core'
import { tanggalDalam, tanggalFoto } from '../pengawasan/galeri-grup-core'
import { rentangMinggu } from '../pengawasan/progres-core'
import { useProyek } from '../proyek/api'
import { tanggalSelesai } from '../proyek/proyek-core'
import { useAtur } from './AturDokumen'
import { BlokTandaTangan } from './BlokTandaTangan'
import { akhirBulan } from './cetak-core'
import { usePengawas } from './CetakLanjutan'
import type { Petugas } from './atur-core'
import { GambarBerkas } from './GambarBerkas'
import { HalamanA4 } from './HalamanA4'
import { judulProgram, KopSekolah, KopSurat } from './KopSekolah'
import { JudulDok, TeksData, TeksUbah } from './TeksUbah'
import { namaFileDokumen } from './nama-file'
import { rekapAlat, rekapBahan } from './rekap-bahan-core'

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const FOTO_PER_LEMBAR = 6

interface DataDasar { proyek: Proyek; pejabat: PejabatProyek[]; pengawas: Petugas }

interface PeriodeDokumen {
  /** Judul laporan, mis. "Laporan mingguan ke-3". */
  nama: string
  /** Baris periode; kosong bila tanggalnya belum diketahui. */
  rentang: string
  dari: string
  sampai: string
}

/** Periode dari rute; null bila minggu/bulan/tanggalnya tidak bisa dihitung. */
function bacaPeriode(jenis: string, periode: string, p: Proyek): PeriodeDokumen | null {
  const tulis = (nama: string, dari: string, sampai: string): PeriodeDokumen => ({ nama, dari, sampai, rentang: `${formatTanggal(dari)} s.d. ${formatTanggal(sampai)}` })
  if (jenis === 'mingguan') {
    const m = Number(periode)
    if (!p.tanggal_mulai || !Number.isInteger(m) || m < 1) return null
    const r = rentangMinggu(p.tanggal_mulai, m)
    return tulis(`Laporan mingguan ke-${m}`, r.mulai, r.selesai)
  }
  if (jenis === 'bulanan') {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periode)) return null
    const [y, b] = periode.split('-').map(Number)
    return tulis(`Laporan bulanan ${BULAN[b - 1]} ${y}`, `${periode}-01`, akhirBulan(periode))
  }
  if (jenis === 'harian') return { nama: 'Laporan harian', dari: periode, sampai: periode, rentang: formatTanggal(periode) }
  const nama = jenis === 'perencanaan' ? 'Dokumen perencanaan' : 'Laporan akhir'
  if (jenis === 'akhir' && p.tanggal_mulai && p.durasi_hari) return tulis(nama, p.tanggal_mulai, tanggalSelesai(p.tanggal_mulai, p.durasi_hari))
  return { nama, dari: '', sampai: '', rentang: '' }
}

function Bingkai({ jenis, polos, children }: { jenis: string; polos?: boolean; children: (d: DataDasar, periode: PeriodeDokumen) => ReactNode }) {
  const { id, jenis: j = 'akhir', periode = 'semua' } = useParams()
  const q = useProyek(id)
  const pengawas = usePengawas(id!)
  if (q.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!q.data) return <GalatMuat teks="Data tidak bisa dimuat." />
  const r = bacaPeriode(j, periode, q.data.proyek)
  return (
    <HalamanA4 polos={polos} namaFile={namaFileDokumen(jenis, q.data.proyek.nama_sekolah, periode === 'semua' ? undefined : periode)}>
      {r ? children({ ...q.data, pengawas }, r) : <p>Tanggal mulai proyek belum diisi atau periodenya tidak dikenal.</p>}
    </HalamanA4>
  )
}

// ---------- Sampul ----------
export function HalamanCetakSampul() {
  return (
    <Bingkai jenis="Sampul" polos>
      {({ proyek: p }, r) => (
        <div className="sampul">
          <div>
            <JudulDok kunci="program" className="kop-judul" teks={judulProgram(p).join('\n')} />
            {p.logo_path && <GambarBerkas path={p.logo_path} alt={`Logo ${p.nama_sekolah}`} className="sampul-logo" />}
          </div>
          <div>
            <JudulDok className="sampul-judul" teks={r.nama.toUpperCase()} />
            {r.rentang && <p className="sampul-sub"><TeksUbah kunci="periode" awal={r.rentang} label="Periode" /></p>}
          </div>
          <div>
            <p className="sampul-sub">{p.nama_sekolah.toUpperCase()}</p>
            <p>NPSN {p.npsn}</p>
            <p>{[p.alamat, p.desa, p.kecamatan, p.kabupaten, p.provinsi].filter(Boolean).join(', ')}</p>
          </div>
        </div>
      )}
    </Bingkai>
  )
}

// ---------- Surat pengantar ----------
export function HalamanCetakPengantar() {
  return (
    <Bingkai jenis="Surat Pengantar">
      {({ proyek: p, pejabat }, r) => {
        const nama = r.nama.charAt(0).toLowerCase() + r.nama.slice(1)
        return (
          <div className="surat-isi">
            <KopSurat proyek={p} />
            <table className="dok-identitas"><tbody>
              <tr><td>Nomor</td><td>:</td><td><TeksUbah kunci="nomor" awal="……………………………………" label="Nomor surat" /></td></tr>
              <tr><td>Lampiran</td><td>:</td><td><TeksUbah kunci="lampiran" awal="1 (satu) berkas" label="Lampiran" /></td></tr>
              <tr><td>Perihal</td><td>:</td><td><TeksUbah kunci="perihal" awal={`Penyampaian ${nama}`} label="Perihal" baris /></td></tr>
            </tbody></table>
            <p style={{ whiteSpace: 'pre-line' }}><TeksUbah kunci="tujuan" label="Tujuan surat" baris awal={`Yth. Pejabat Pembuat Komitmen (PPK)\nProgram Revitalisasi Satuan Pendidikan Tahun ${p.tahun_anggaran}\ndi tempat`} /></p>
            <p><TeksUbah kunci="salam" awal="Dengan hormat," label="Salam pembuka" /></p>
            <p><TeksUbah kunci="isi" label="Isi surat" baris awal={`Sehubungan dengan pelaksanaan Program Revitalisasi Satuan Pendidikan Tahun ${p.tahun_anggaran} di ${p.nama_sekolah} (NPSN ${p.npsn})${p.nomor_pks ? ` berdasarkan Perjanjian Kerja Sama Nomor ${p.nomor_pks}` : ''}, bersama ini kami sampaikan ${nama}${r.rentang ? ` untuk periode ${r.rentang}` : ''} beserta lampirannya.`} /></p>
            <p><TeksUbah kunci="penutup" label="Penutup surat" baris awal="Demikian surat pengantar ini kami sampaikan. Atas perhatian Bapak/Ibu, kami ucapkan terima kasih." /></p>
            <div className="dok-penutup">
              <BlokTandaTangan pejabat={pejabat} lokasi={p.kabupaten ?? undefined} tanggal={r.sampai || undefined}
                kolom={[{ judul: 'Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Kepala Sekolah', peran: 'kepala_sekolah' }]} />
            </div>
          </div>
        )
      }}
    </Bingkai>
  )
}

// ---------- Lembar pengesahan ----------
export function HalamanCetakPengesahan() {
  return (
    <Bingkai jenis="Lembar Pengesahan">
      {({ proyek: p, pejabat, pengawas }, r) => (
        <div className="surat-isi">
          <KopSekolah proyek={p} />
          <JudulDok teks={`LEMBAR PENGESAHAN\nLAPORAN AKHIR`} />
          <p><TeksUbah kunci="isi" label="Isi pengesahan" baris awal={`Laporan akhir pelaksanaan Program Revitalisasi Satuan Pendidikan Tahun ${p.tahun_anggaran} di ${p.nama_sekolah}${r.rentang ? ` untuk masa pelaksanaan ${r.rentang}` : ''} telah disusun oleh pelaksana, diperiksa oleh pengawas, dan disetujui oleh Panitia Pembangunan Satuan Pendidikan (P2SP) serta Kepala Sekolah.`} /></p>
          <div className="dok-penutup">
            <BlokTandaTangan pejabat={pejabat} lokasi={p.kabupaten ?? undefined}
              kolom={[{ judul: 'Disusun oleh, Pelaksana', peran: 'pelaksana' }, { judul: 'Diperiksa oleh, Pengawas', ...pengawas }]} />
            <BlokTandaTangan pejabat={pejabat} bagian="2"
              kolom={[{ judul: 'Disetujui oleh, Ketua P2SP', peran: 'ketua_p2sp' }, { judul: 'Mengetahui, Kepala Sekolah', peran: 'kepala_sekolah' }]} />
          </div>
        </div>
      )}
    </Bingkai>
  )
}

// ---------- Daftar isi ----------
/** Isinya dikirim halaman Cetak lewat ?isi=…, mengikuti dokumen yang dicentang. */
export function HalamanCetakDaftarIsi() {
  const [q] = useSearchParams()
  const isi = q.getAll('isi')
  return (
    <Bingkai jenis="Daftar Isi">
      {({ proyek }) => (
        <div>
          <KopSekolah proyek={proyek} />
          <JudulDok teks="DAFTAR ISI" />
          {isi.length ? (
            <table className="dok-tabel">
              <thead><tr><th>No</th><th>Dokumen</th></tr></thead>
              <tbody>{isi.map((x, i) => <tr key={x}><td className="dok-tengah">{i + 1}</td><td>{x}</td></tr>)}</tbody>
            </table>
          ) : <p>Daftar isi disusun dari dokumen yang dicentang di halaman Cetak.</p>}
        </div>
      )}
    </Bingkai>
  )
}

// ---------- Rekap bahan & alat ----------
const vol = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 4 })

function IsiRekapBahan({ d, r }: { d: DataDasar; r: PeriodeDokumen }) {
  const g = usePengawasan(d.proyek.id)
  const m = useMaterialMutasi(d.proyek.id)
  if (g.isLoading || m.isLoading) return <div className="animate-pulse h-40" aria-label="Memuat" />
  if (!g.data || !m.data) return <GalatMuat teks="Data tidak bisa dimuat." />
  const dalam = (t: string) => t >= r.dari && t <= r.sampai
  const tgl = new Map(g.data.harian.filter((h) => dalam(h.tanggal)).map((h) => [h.id, h.tanggal]))
  // Bahan masuk = yang tercatat di laporan harian + mutasi masuk di Logistik, sama seperti laporan harian
  const bahan = rekapBahan([
    ...g.data.material.flatMap((x) => (tgl.has(x.laporan_id) ? [{ nama: x.nama, satuan: x.satuan, volume: Number(x.volume), tanggal: tgl.get(x.laporan_id)! }] : [])),
    ...m.data.filter((x) => x.jenis === 'masuk' && dalam(x.tanggal)).map((x) => ({ nama: x.nama, satuan: x.satuan, volume: Number(x.volume), tanggal: x.tanggal })),
  ])
  const alat = rekapAlat(g.data.alat.flatMap((x) => (tgl.has(x.laporan_id) ? [{ nama: x.nama, jumlah: Number(x.jumlah), tanggal: tgl.get(x.laporan_id)! }] : [])))
  return (
    <div>
      <KopSekolah proyek={d.proyek} />
      <JudulDok teks={`REKAPITULASI BAHAN DAN ALAT\n${r.nama.replace(/^Laporan /, '').toUpperCase()}`} />
      <p className="dok-tengah">Periode {r.rentang}</p>
      <p className="dok-subjudul">A. Bahan masuk</p>
      {bahan.length ? (
        <table className="dok-tabel">
          <thead><tr><th>No</th><th>Bahan</th><th>Satuan</th><th>Volume</th><th>Hari masuk</th></tr></thead>
          <tbody>{bahan.map((x, i) => <tr key={`${x.nama}|${x.satuan}`}><td className="dok-tengah">{i + 1}</td><td>{x.nama}</td><td className="dok-tengah">{x.satuan}</td><td className="num">{vol(x.volume)}</td><td className="dok-tengah">{x.hari}</td></tr>)}</tbody>
        </table>
      ) : <p>Tidak ada bahan masuk pada periode ini.</p>}
      <p className="dok-subjudul">B. Alat yang digunakan</p>
      {alat.length ? (
        <table className="dok-tabel">
          <thead><tr><th>No</th><th>Alat</th><th>Jumlah terbanyak per hari</th><th>Hari pemakaian</th></tr></thead>
          <tbody>{alat.map((x, i) => <tr key={x.nama}><td className="dok-tengah">{i + 1}</td><td>{x.nama}</td><td className="dok-tengah">{vol(x.terbanyak)}</td><td className="dok-tengah">{x.hari}</td></tr>)}</tbody>
        </table>
      ) : <p>Tidak ada alat tercatat pada periode ini.</p>}
      <div className="dok-penutup">
        <BlokTandaTangan pejabat={d.pejabat} lokasi={d.proyek.kabupaten ?? undefined} tanggal={r.sampai}
          kolom={[{ judul: 'Pelaksana', peran: 'pelaksana' }, { judul: 'Pengawas', ...d.pengawas }]} />
      </div>
    </div>
  )
}

export function HalamanCetakRekapBahan() {
  return <Bingkai jenis="Rekap Bahan dan Alat">{(d, r) => <IsiRekapBahan d={d} r={r} />}</Bingkai>
}

// ---------- Dokumentasi foto ----------
function IsiFoto({ d, r }: { d: DataDasar; r: PeriodeDokumen }) {
  const atur = useAtur()
  const f = useFoto(d.proyek.id)
  const foto = (f.data ?? []).flatMap((x) => { const tgl = r.dari ? tanggalDalam(x, r.dari, r.sampai) : tanggalFoto(x); return tgl ? [{ x, tgl }] : [] })
    .sort((a, b) => a.tgl.localeCompare(b.tgl) || String(a.x.diambil_pada ?? a.x.dibuat_pada).localeCompare(String(b.x.diambil_pada ?? b.x.dibuat_pada)))
  const url = useUrlTanda(foto.map(({ x }) => x.path_thumb))
  if (f.isLoading || url.isLoading) return <div className="animate-pulse h-40" aria-label="Memuat" />
  if (!f.data) return <GalatMuat teks="Data tidak bisa dimuat." />
  const lembar = Array.from({ length: Math.max(1, Math.ceil(foto.length / FOTO_PER_LEMBAR)) }, (_, i) => foto.slice(i * FOTO_PER_LEMBAR, (i + 1) * FOTO_PER_LEMBAR))
  return (
    <>
      {lembar.map((isi, i) => (
        <div key={i} className={i ? 'dok-halaman-baru' : undefined}>
          <JudulDok teks={`DOKUMENTASI FOTO\n${d.proyek.nama_sekolah.toUpperCase()}`} />
          <p className="dok-tengah">{r.nama}{r.rentang ? `, ${r.rentang}` : ''}</p>
          {isi.length === 0 && <p className="dok-tengah">Belum ada foto pada periode ini.</p>}
          <ul className="grid-foto-lembar" aria-label={`Dokumentasi foto lembar ${i + 1}`}>
            {isi.map(({ x, tgl }) => {
              const teks = [formatTanggal(tgl), x.keterangan || LABEL_TAHAP[x.tahap]].filter(Boolean).join(' · ')
              const src = url.data?.get(x.path_thumb)
              return (
                <li key={x.id}><figure>
                  {src ? <img src={src} alt={teks} /> : <div className="grid-foto-kosong" aria-hidden="true" />}
                  <figcaption>{formatTanggal(tgl)} · <TeksData nilai={x.keterangan ?? ''} kosong={LABEL_TAHAP[x.tahap]} label={`Keterangan foto ${formatTanggal(tgl)}`} onSimpan={atur ? (t) => atur.simpanFoto(x.id, t) : undefined} /></figcaption>
                </figure></li>
              )
            })}
          </ul>
        </div>
      ))}
    </>
  )
}

export function HalamanCetakFoto() {
  return <Bingkai jenis="Dokumentasi Foto">{(d, r) => <IsiFoto d={d} r={r} />}</Bingkai>
}
