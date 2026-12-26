import { render, screen } from '@testing-library/react'
import { PapanNamaIsi } from './PapanNama'
import type { Proyek } from '../../lib/db-types'

const proyek: Proyek = {
  id: 'p1', kantor_id: 'k1', nama_sekolah: 'SD Negeri 1 Merdeka', npsn: '20311677', jenjang: 'SD',
  alamat: 'Jl. Poncol RT 1/6', desa: 'Tempursari', kecamatan: 'Sidoharjo', kabupaten: 'Wonogiri', provinsi: 'Jawa Tengah',
  tahun_anggaran: 2026, nilai_bantuan: 392426700, nomor_sk: null, nomor_pks: null, tanggal_pks: null,
  tanggal_mulai: '2026-08-03', durasi_hari: 120, status_rab: 'draf', dibuat_oleh: null, dibuat_pada: '', diubah_pada: '',
}

test('papan nama memuat jumlah dana, sumber dana APBN, pelaksana P2SP, dan waktu 120 HK', () => {
  render(<PapanNamaIsi proyek={proyek} />)
  expect(screen.getByText('Bantuan Pemerintah Program Revitalisasi Satuan Pendidikan Tahun 2026')).toBeInTheDocument()
  expect(screen.getByText('Rp 392.426.700,00')).toBeInTheDocument()
  expect(screen.getByText('APBN Tahun Anggaran 2026')).toBeInTheDocument()
  expect(screen.getByText('Panitia Pembangunan Satuan Pendidikan (P2SP)')).toBeInTheDocument()
  expect(screen.getByText('120 HK (Hari Kalender)')).toBeInTheDocument()
  expect(screen.getByText('PANITIA PEMBANGUNAN SATUAN PENDIDIKAN (P2SP) SD NEGERI 1 MERDEKA')).toBeInTheDocument()
})

test('durasi kosong ditulis titik-titik, bukan angka karangan', () => {
  render(<PapanNamaIsi proyek={{ ...proyek, durasi_hari: null }} />)
  expect(screen.getByText('…… HK (Hari Kalender)')).toBeInTheDocument()
})

test('papan nama dengan menu RAB menulis rincian pekerjaan per menu', () => {
  render(
    <PapanNamaIsi proyek={proyek} menu={[
      { id: 'm1', proyek_id: 'p1', urutan: 2, kategori: 'rehabilitasi', nama: 'Ruang Kelas', jumlah: 2, satuan: 'Ruang', dibuat_oleh: null },
      { id: 'm0', proyek_id: 'p1', urutan: 1, kategori: 'persiapan', nama: 'Pekerjaan persiapan', jumlah: 1, satuan: 'LS', dibuat_oleh: null },
      { id: 'm2', proyek_id: 'p1', urutan: 3, kategori: 'bangun_baru', nama: 'Toilet', jumlah: 1, satuan: 'Unit', dibuat_oleh: null },
    ]} />,
  )
  expect(screen.getByText(/• Rehabilitasi Ruang Kelas 2 Ruang/)).toBeInTheDocument()
  expect(screen.getByText(/• Pembangunan Toilet 1 Unit/)).toBeInTheDocument()
  expect(screen.queryByText(/Pekerjaan persiapan/)).not.toBeInTheDocument()
})
