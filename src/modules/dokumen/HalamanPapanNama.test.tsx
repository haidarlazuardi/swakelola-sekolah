import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { useRab } from '../ahsp-rab/api-rab'
import { RuteDokumen } from './AturDokumen'
import * as apiTtd from './api-ttd'
import { HalamanPapanNama } from './PapanNama'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../proyek/api', () => ({
  useProyek: () => ({ isLoading: false, data: { proyek: { id: 'p1', nama_sekolah: 'SDN 1', jenjang: 'SD', tahun_anggaran: 2026, nilai_bantuan: 300000000, durasi_hari: 120 }, pejabat: [] } }),
}))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: vi.fn(() => ({ isLoading: true, data: undefined })) }))
vi.mock('../tim/api', () => ({ usePenugasan: () => ({ data: [] }), useAnggotaKantor: () => ({ data: [] }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: () => ['perencana'] }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u1', team_leader: false } }) }))
vi.mock('./api-ttd', async (asli) => ({ ...(await asli<object>()), usePenandaTangan: () => ({ data: [] }), simpanTeksDokumen: vi.fn(),
  useAturanDokumen: () => ({ isLoading: false, data: { ttd: {}, teks: {} } }) }))

test('papan nama menunggu RAB termuat supaya rincian pekerjaan tidak hilang dari cetakan', () => {
  render(
    <MemoryRouter initialEntries={['/proyek/p1/cetak/papan-nama']}>
      <Routes><Route path="/proyek/:id/cetak/papan-nama" element={<HalamanPapanNama />} /></Routes>
    </MemoryRouter>,
  )
  expect(screen.getByLabelText('Memuat')).toBeInTheDocument()
  expect(screen.queryByText('SDN 1')).not.toBeInTheDocument()
})

test('isi papan nama diketik di kertas; rincian baru otomatis berpoin; jumlah dana terkunci', async () => {
  ;(useRab as Mock).mockReturnValue({ isLoading: false, data: { menu: [{ id: 'm1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas', jumlah: 1, satuan: 'Ruang' }] } })
  render(
    <QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/proyek/p1/cetak/papan-nama']}>
      <Routes><Route element={<RuteDokumen />}><Route path="/proyek/:id/cetak/papan-nama" element={<HalamanPapanNama />} /></Route></Routes>
    </MemoryRouter></QueryClientProvider>,
  )
  const ketik = (nama: string, teks: string) => { const el = screen.getByRole('textbox', { name: nama }); el.focus(); el.textContent = teks; fireEvent.blur(el) }
  const di = (kunci: string) => ({ dokumen: 'rencana-papan-nama', lembar: 'papan-nama', kunci })
  ketik('Waktu Pelaksanaan', '1 Januari s.d. 30 April 2027')
  expect(apiTtd.simpanTeksDokumen).toHaveBeenLastCalledWith('p1', di('isi-waktu'), '1 Januari s.d. 30 April 2027')
  ketik('Nama baris Pelaksana', 'Pelaksana Kegiatan')
  expect(apiTtd.simpanTeksDokumen).toHaveBeenLastCalledWith('p1', di('label-pelaksana'), 'Pelaksana Kegiatan')
  ketik('Rincian pekerjaan', '• Rehabilitasi Ruang Kelas 1 Ruang\nPembangunan Toilet')
  expect(apiTtd.simpanTeksDokumen).toHaveBeenLastCalledWith('p1', di('rincian'), '• Rehabilitasi Ruang Kelas 1 Ruang\n• Pembangunan Toilet')
  expect(screen.getByText('Rp 300.000.000,00')).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: 'Jumlah Dana Bantuan' })).toBeNull()
})
