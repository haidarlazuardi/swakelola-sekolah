import { useParams } from 'react-router-dom'
import type { Proyek, RabMenu } from '../../lib/db-types'
import { useRab } from '../ahsp-rab/api-rab'
import { formatRupiah } from '../../lib/format'
import { useProyek } from '../proyek/api'
import { beriPoin } from './atur-core'
import { HalamanA4 } from './HalamanA4'
import { namaFileDokumen } from './nama-file'
import { JudulDok, TeksUbah } from './TeksUbah'

const DIREKTORAT: Record<Proyek['jenjang'], string[]> = {
  SD: ['DIREKTORAT SEKOLAH DASAR', 'KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH'],
  SMP: ['DIREKTORAT SEKOLAH MENENGAH PERTAMA', 'KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH'],
  SMA: ['DIREKTORAT SEKOLAH MENENGAH ATAS', 'KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH'],
  SLB: [
    'DIREKTORAT PENDIDIKAN KHUSUS DAN PENDIDIKAN LAYANAN KHUSUS',
    'KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH',
  ],
  'TK-PAUD': ['DIREKTORAT PENDIDIKAN ANAK USIA DINI', 'KEMENTERIAN PENDIDIKAN DASAR DAN MENENGAH'],
}

const AWALAN: Partial<Record<RabMenu['kategori'], string>> = { rehabilitasi: 'Rehabilitasi', bangun_baru: 'Pembangunan', sanitasi: 'Sanitasi' }

/** Rincian pekerjaan papan nama: rehabilitasi, bangunan baru, dan sanitasi (Management dan Mebeler tidak dicantumkan). */
export function rincianPekerjaan(menu: RabMenu[]): string[] {
  return [...menu]
    .sort((a, b) => a.urutan - b.urutan)
    .filter((m) => AWALAN[m.kategori])
    .map((m) => `${m.nama.toLowerCase().startsWith(AWALAN[m.kategori]!.toLowerCase()) ? '' : `${AWALAN[m.kategori]} `}${m.nama} ${m.jumlah} ${m.satuan}`)
}

/** Teksnya bisa diketik di kertas; jumlah dana terkunci karena mengikuti Data sekolah dan RAB. */
export function PapanNamaIsi({ proyek, menu }: { proyek: Proyek; menu?: RabMenu[] }) {
  const rincian = menu ? rincianPekerjaan(menu) : []
  const lokasi = [proyek.alamat, proyek.desa && `Desa ${proyek.desa}`, proyek.kecamatan && `Kec. ${proyek.kecamatan}`, proyek.kabupaten]
    .filter(Boolean)
    .join(', ')
  const baris: [kunci: string, label: string, isi: string][] = [
    ['kegiatan', 'Nama Kegiatan', `Bantuan Pemerintah Program Revitalisasi Satuan Pendidikan Tahun ${proyek.tahun_anggaran}`],
    ['pekerjaan', 'Pekerjaan', `Revitalisasi Satuan Pendidikan ${proyek.nama_sekolah}${proyek.kabupaten ? ` ${proyek.kabupaten}` : ''}`],
    ['dana', 'Jumlah Dana Bantuan', formatRupiah(Number(proyek.nilai_bantuan))],
    ['sumber', 'Sumber Dana', `APBN Tahun Anggaran ${proyek.tahun_anggaran}`],
    ['pelaksana', 'Pelaksana', 'Panitia Pembangunan Satuan Pendidikan (P2SP)'],
    ['waktu', 'Waktu Pelaksanaan', `${proyek.durasi_hari ?? '……'} HK (Hari Kalender)`],
  ]
  return (
    <div className="papan-nama">
      <div className="papan-kepala">
        <JudulDok className="papan-program" teks="PROGRAM REVITALISASI SATUAN PENDIDIKAN" />
        <p style={{ whiteSpace: 'pre-line' }}><TeksUbah kunci="instansi" label="Instansi" baris awal={DIREKTORAT[proyek.jenjang].join('\n')} /></p>
      </div>
      <table className="papan-tabel">
        <tbody>
          {baris.map(([k, label, isi]) => (
            <tr key={k}>
              <td className="papan-label"><TeksUbah kunci={`label-${k}`} awal={label} label={`Nama baris ${label}`} /></td>
              <td>:</td>
              <td>
                {k === 'dana' ? isi : <TeksUbah kunci={`isi-${k}`} awal={isi} label={label} baris />}
                {k === 'pekerjaan' && rincian.length > 0 && (
                  <p className="papan-rincian"><TeksUbah kunci="rincian" awal={beriPoin(rincian.join('\n'))} label="Rincian pekerjaan" baris poin /></p>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rincian.length === 0 && <p className="papan-catatan no-print">Rincian pekerjaan (ruang yang direhab atau dibangun) terisi otomatis dari RAB.</p>}
      <div className="papan-kaki">
        <p className="papan-p2sp"><TeksUbah kunci="panitia" label="Nama panitia" baris awal={`PANITIA PEMBANGUNAN SATUAN PENDIDIKAN (P2SP) ${proyek.nama_sekolah.toUpperCase()}`} /></p>
        {lokasi && <p><TeksUbah kunci="lokasi" awal={lokasi} label="Alamat" baris /></p>}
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
    <HalamanA4 polos orientasi="landscape" namaFile={namaFileDokumen('Papan Nama Proyek', proyek.nama_sekolah)}>
      <PapanNamaIsi proyek={proyek} menu={rab.data?.menu} />
    </HalamanA4>
  )
}
