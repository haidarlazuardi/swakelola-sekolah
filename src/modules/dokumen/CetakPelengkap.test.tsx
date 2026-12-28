import type React from 'react'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { HalamanCetakDaftarIsi, HalamanCetakFoto, HalamanCetakPengantar, HalamanCetakPengesahan, HalamanCetakRekapBahan, HalamanCetakSampul } from './CetakPelengkap'

const proyek = { id: 'p1', nama_sekolah: 'SDN 1 Merdeka', npsn: '20311677', jenjang: 'SD', kabupaten: 'Kota Bogor', tahun_anggaran: 2026, nomor_pks: 'PKS/1', tanggal_mulai: '2026-08-03', durasi_hari: 120 }
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { proyek, pejabat: [{ proyek_id: 'p1', peran: 'kepala_sekolah', nama: 'Nama Kepala', nip: null }] } }) }))
vi.mock('./CetakLanjutan', () => ({ usePengawas: () => ({ nama: 'Nama Pengawas', nip: '198501012010011001' }) }))
vi.mock('../pengawasan/api-pengawasan', () => ({ usePengawasan: () => ({ isLoading: false, data: {
  harian: [{ id: 'h1', tanggal: '2026-08-05' }, { id: 'h2', tanggal: '2026-08-12' }],
  material: [{ id: 'x1', laporan_id: 'h1', nama: 'Semen', satuan: 'zak', volume: '40' }, { id: 'x2', laporan_id: 'h2', nama: 'Pasir', satuan: 'm3', volume: '4' }],
  alat: [{ id: 'a1', laporan_id: 'h1', nama: 'Molen', jumlah: 2 }],
} }) }))
vi.mock('../keuangan/api-keuangan', () => ({ useMaterialMutasi: () => ({ isLoading: false, data: [
  { id: 'm1', tanggal: '2026-08-06', nama: 'semen', satuan: 'zak', jenis: 'masuk', volume: 10 },
  { id: 'm2', tanggal: '2026-08-06', nama: 'Sisa kayu', satuan: 'btg', jenis: 'keluar', volume: 3 },
] }) }))
const FOTO = Array.from({ length: 7 }, (_, i) => ({ id: `f${i}`, tahap: 'proses', keterangan: `Foto ${i}`, diambil_pada: '2026-08-04T09:00:00Z', dibuat_pada: '2026-08-04T09:00:00Z', path: `f${i}`, path_thumb: `t${i}` }))
  .concat([{ id: 'lain', tahap: 'proses', keterangan: 'Minggu lain', diambil_pada: '2026-08-12T09:00:00Z', dibuat_pada: '2026-08-12T09:00:00Z', path: 'l', path_thumb: 'l' }])
vi.mock('../pengawasan/api-foto', () => ({ useFoto: () => ({ data: FOTO }), useUrlTanda: (ps: string[]) => ({ data: new Map(ps.map((x) => [x, `https://foto.test/${x}`])) }) }))

const tampil = (path: string, pola: string, el: React.ReactElement) => render(
  <MemoryRouter initialEntries={[`/proyek/p1/cetak/${path}`]}><Routes><Route path={`/proyek/:id/cetak/${pola}`} element={el} /></Routes></MemoryRouter>,
)

test('sampul: judul periode, nama sekolah, tanpa kaki halaman', () => {
  tampil('sampul/mingguan/2', 'sampul/:jenis/:periode', <HalamanCetakSampul />)
  expect(screen.getByText(/LAPORAN MINGGUAN KE-2/)).toBeInTheDocument()
  expect(screen.getByText('10 Agustus 2026 s.d. 16 Agustus 2026')).toBeInTheDocument()
  expect(document.querySelector('.halaman-a4')).toHaveAttribute('data-polos')
})

test('surat pengantar bulanan memuat periode dan penanda tangan dari pejabat proyek', () => {
  tampil('pengantar/bulanan/2026-08', 'pengantar/:jenis/:periode', <HalamanCetakPengantar />)
  expect(screen.getByText('Penyampaian laporan bulanan Agustus 2026')).toBeInTheDocument()
  expect(screen.getByText(/1 Agustus 2026 s\.d\. 31 Agustus 2026/)).toBeInTheDocument()
  expect(screen.getByText('Nama Kepala')).toBeInTheDocument()
})

test('periode tidak dikenal tidak membuat halaman galat', () => {
  tampil('sampul/bulanan/2026-13', 'sampul/:jenis/:periode', <HalamanCetakSampul />)
  expect(screen.getByText(/periodenya tidak dikenal/)).toBeInTheDocument()
})

test('pengesahan (nama & NIP pengawas dari Pejabat sekolah) dan daftar isi', () => {
  tampil('pengesahan', 'pengesahan', <HalamanCetakPengesahan />)
  expect(screen.getByText('Nama Pengawas')).toBeInTheDocument()
  expect(screen.getByText('NIP. 198501012010011001')).toBeInTheDocument()
  tampil('daftar-isi?isi=Kurva+S&isi=Laporan+akhir', 'daftar-isi', <HalamanCetakDaftarIsi />)
  expect(screen.getByRole('row', { name: '2 Laporan akhir' })).toBeInTheDocument()
})

test('rekap bahan: laporan harian + Logistik masuk minggu itu saja', () => {
  tampil('rekap-bahan/mingguan/1', 'rekap-bahan/:jenis/:periode', <HalamanCetakRekapBahan />)
  expect(screen.getByRole('row', { name: '1 Semen zak 50 2' })).toBeInTheDocument()
  expect(screen.getByRole('row', { name: '1 Molen 2 1' })).toBeInTheDocument()
  expect(screen.queryByText('Pasir')).toBeNull()
  expect(screen.queryByText('Sisa kayu')).toBeNull()
})

test('dokumentasi foto: 6 foto per lembar, hanya foto minggu itu', () => {
  tampil('foto/mingguan/1', 'foto/:jenis/:periode', <HalamanCetakFoto />)
  const lembar = screen.getAllByRole('list', { name: /Dokumentasi foto lembar/ })
  expect(lembar.map((l) => within(l).getAllByRole('img').length)).toEqual([6, 1])
  expect(screen.queryByRole('img', { name: /Minggu lain/ })).toBeNull()
})
