import type React from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import {
  HalamanCetakBulanan, HalamanCetakHarian, HalamanCetakKurvaS, HalamanCetakMc0, HalamanCetakMingguan, HalamanCetakPendahuluan,
} from './CetakPengawasan'
import { daftarBulan } from '../pengawasan/HalamanLaporan'

const proyek = {
  id: 'p1', kantor_id: 'k', nama_sekolah: 'SDN 1 Merdeka', npsn: '20311677', jenjang: 'SD', alamat: null, desa: 'Cibuluh', kecamatan: 'Bogor Utara',
  kabupaten: 'Kota Bogor', provinsi: 'Jawa Barat', tahun_anggaran: 2026, nilai_bantuan: 300000000, nomor_sk: 'SK/1', nomor_pks: 'PKS/1',
  tanggal_pks: null, tanggal_mulai: '2026-08-03', durasi_hari: 120, status_rab: 'disahkan', diubah_pada: '',
}
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { proyek, pejabat: [{ proyek_id: 'p1', peran: 'kepala_sekolah', nama: 'Wawan', nip: null }] } }) }))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ isLoading: false, data: {
  proyek: { id: 'p1', nama_sekolah: 'SDN 1 Merdeka', status_rab: 'disahkan' }, pengaturan: null,
  menu: [{ id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas 1', jumlah: 1, satuan: 'Ruang', dibuat_oleh: null }],
  item: [{ id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: null, uraian: 'Pasangan bata', satuan: 'm2', volume: '100', harga_manual: 150000, dibuat_oleh: null }],
  komponen: [],
} }) }))
vi.mock('../pengawasan/api-pengawasan', async (asli) => ({ ...(await asli<object>()), usePengawasan: () => ({ isLoading: false, data: {
  harian: [{ id: 'h1', proyek_id: 'p1', tanggal: '2026-08-05', cuaca_pagi: 'cerah', cuaca_siang: 'hujan', cuaca_sore: null, catatan: 'Pasang bata', kendala: 'Hujan siang', dibuat_oleh: null }],
  tenaga: [{ laporan_id: 'h1', jenis: 'pekerja', jumlah: 6 }], alat: [{ id: 'a1', laporan_id: 'h1', nama: 'Molen', jumlah: 1 }],
  material: [{ id: 'x1', laporan_id: 'h1', nama: 'Semen', satuan: 'zak', volume: '40', keterangan: '' }],
  kegiatan: [{ laporan_id: 'h1', rab_item_id: 'i1', volume: '25' }],
  jadwal: [{ proyek_id: 'p1', rab_item_id: 'i1', minggu_mulai: 1, minggu_selesai: 2 }],
  mc0: { proyek_id: 'p1', tanggal: '2026-08-03', nomor: 'BA/MC0/01', notulen: 'Rapat MC' }, mc0Item: [{ proyek_id: 'p1', rab_item_id: 'i1', volume: '104', keterangan: '' }],
} }) }))
vi.mock('../tim/api', () => ({
  usePenugasan: () => ({ data: [{ proyek_id: 'p1', pengguna_id: 'u2', jabatan: 'pengawas' }] }),
  useAnggotaKantor: () => ({ data: [{ id: 'u2', nama: 'Budi Pengawas' }] }),
}))

const tampil = (path: string, pola: string, el: React.ReactElement) => render(
  <MemoryRouter initialEntries={[path]}><Routes><Route path={pola} element={el} /></Routes></MemoryRouter>,
)

test('laporan harian memuat tenaga, kegiatan dengan progres, dan nama pengawas', () => {
  tampil('/proyek/p1/cetak/harian/2026-08-05', '/proyek/:id/cetak/harian/:tanggal', <HalamanCetakHarian />)
  expect(screen.getByText('LAPORAN HARIAN')).toBeInTheDocument()
  expect(screen.getByText('25%')).toBeInTheDocument()
  expect(screen.getByText('Budi Pengawas')).toBeInTheDocument()
})

test('laporan mingguan menghitung rencana dan realisasi minggu itu', () => {
  tampil('/proyek/p1/cetak/mingguan/1', '/proyek/:id/cetak/mingguan/:minggu', <HalamanCetakMingguan />)
  expect(screen.getByText('LAPORAN MINGGUAN KE-1')).toBeInTheDocument()
  expect(screen.getAllByText('50%').length).toBeGreaterThan(0)
  expect(screen.getByText(/Hujan siang/)).toBeInTheDocument()
})

test('BA MC 0% menampilkan selisih volume', () => {
  tampil('/proyek/p1/cetak/mc0', '/proyek/:id/cetak/mc0', <HalamanCetakMc0 />)
  expect(screen.getByText('Nomor: BA/MC0/01')).toBeInTheDocument()
  expect(screen.getByText('4')).toBeInTheDocument()
})

test('bulanan, kurva S, dan pendahuluan tampil tanpa galat', () => {
  tampil('/proyek/p1/cetak/bulanan/2026-08', '/proyek/:id/cetak/bulanan/:bulan', <HalamanCetakBulanan />)
  expect(screen.getByText('LAPORAN BULANAN AGUSTUS 2026')).toBeInTheDocument()
  tampil('/proyek/p1/cetak/kurva-s', '/proyek/:id/cetak/kurva-s', <HalamanCetakKurvaS />)
  expect(screen.getByText('KURVA S RENCANA DAN REALISASI')).toBeInTheDocument()
  tampil('/proyek/p1/cetak/pendahuluan', '/proyek/:id/cetak/pendahuluan', <HalamanCetakPendahuluan />)
  expect(screen.getByText(/selesai 30 November 2026/)).toBeInTheDocument()
})

test('daftar bulan dari mulai sampai selesai, lintas tahun', () => {
  expect(daftarBulan('2026-11-15', '2027-02-10')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
})
