import { useParams } from 'react-router-dom'
import type { Proyek, RabMenu } from '../../lib/db-types'
import { useRab } from '../ahsp-rab/api-rab'
import { formatRupiah } from '../../lib/format'
import { useProyek } from '../proyek/api'
import { HalamanA4 } from './HalamanA4'
import { namaFileDokumen } from './nama-file'

const DIREKTORAT: Record<Proyek['jenjang'], string[]> = {
  SD: ['DIREKTORAT SEKOLAH DASAR', 'KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH'],
  SLB: [
    'DIREKTORAT PENDIDIKAN KHUSUS DAN PENDIDIKAN LAYANAN KHUSUS',
    'KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH',
  ],
  'TK-PAUD': ['DIREKTORAT PENDIDIKAN ANAK USIA DINI', 'KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH'],
}

const AWALAN: Partial<Record<RabMenu['kategori'], string>> = { rehabilitasi: 'Rehabilitasi', bangun_baru: 'Pembangunan' }

/** Rincian pekerjaan papan nama: menu rehabilitasi & bangun baru (persiapan dan perabot tidak dicantumkan). */
export function rincianPekerjaan(menu: RabMenu[]): string[] {
  return [...menu]
    .sort((a, b) => a.urutan - b.urutan)
    .filter((m) => AWALAN[m.kategori])
    .map((m) => `${AWALAN[m.kategori]} ${m.nama} ${m.jumlah} ${m.satuan}`)
}

export function PapanNamaIsi({ proyek, menu }: { proyek: Proyek; menu?: RabMenu[] }) {
  const rincian = menu ? rincianPekerjaan(menu) : []
  const lokasi = [proyek.alamat, proyek.desa && `Desa ${proyek.desa}`, proyek.kecamatan && `Kec. ${proyek.kecamatan}`, proyek.kabupaten]
    .filter(Boolean)
    .join(', ')
  const baris: [string, string][] = [
    ['Nama Kegiatan', `Bantuan Pemerintah Program Revitalisasi Satuan Pendidikan Tahun ${proyek.tahun_anggaran}`],
    ['Pekerjaan', `Revitalisasi Satuan Pendidikan ${proyek.nama_sekolah}${proyek.kabupaten ? ` ${proyek.kabupaten}` : ''}`],
    ['Jumlah Dana Bantuan', formatRupiah(Number(proyek.nilai_bantuan))],
    ['Sumber Dana', `APBN Tahun Anggaran ${proyek.tahun_anggaran}`],
    ['Pelaksana', 'Panitia Pembangunan Satuan Pendidikan (P2SP)'],
    ['Waktu Pelaksanaan', `${proyek.durasi_hari ?? '……'} HK (Hari Kalender)`],
  ]
  return (
    <div className="papan-nama">
      <div className="papan-kepala">
        <p className="papan-program">PROGRAM REVITALISASI SATUAN PENDIDIKAN</p>
        {DIREKTORAT[proyek.jenjang].map((d) => <p key={d}>{d}</p>)}
      </div>
      <table className="papan-tabel">
        <tbody>
          {baris.map(([k, v]) => (
            <tr key={k}>
              <td className="papan-label">{k}</td>
              <td>:</td>
              <td>
                {v}
                {k === 'Pekerjaan' && rincian.length > 0 && (
                  <ul className="papan-rincian">{rincian.map((r) => <li key={r}>{r}</li>)}</ul>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rincian.length === 0 && <p className="papan-catatan no-print">Rincian pekerjaan (menu rehab/bangun baru) terisi otomatis dari RAB.</p>}
      <div className="papan-kaki">
        <p className="papan-p2sp">PANITIA PEMBANGUNAN SATUAN PENDIDIKAN (P2SP) {proyek.nama_sekolah.toUpperCase()}</p>
        {lokasi && <p>{lokasi}</p>}
      </div>
    </div>
  )
}

export function HalamanPapanNama() {
  const { id } = useParams()
  const q = useProyek(id)
  const rab = useRab(id)
  // Tunggu RAB juga: tanpa itu papan nama bisa tercetak tanpa rincian pekerjaan.
  if (q.isLoading || rab.isLoading) return <div className="card animate-pulse h-40" aria-label="Memuat" />
  if (!q.data) return <p className="list-row text-sm" role="alert">Proyek tidak ditemukan.</p>
  const { proyek } = q.data
  return (
    <HalamanA4 orientasi="landscape" namaFile={namaFileDokumen('Papan Nama Proyek', proyek.nama_sekolah)}>
      <PapanNamaIsi proyek={proyek} menu={rab.data?.menu} />
    </HalamanA4>
  )
}
