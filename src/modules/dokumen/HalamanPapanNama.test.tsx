import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { HalamanPapanNama } from './PapanNama'

vi.mock('../proyek/api', () => ({
  useProyek: () => ({ isLoading: false, data: { proyek: { id: 'p1', nama_sekolah: 'SDN 1', nilai_bantuan: 300000000, durasi_hari: 120 }, pejabat: [] } }),
}))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ isLoading: true, data: undefined }) }))

test('papan nama menunggu RAB termuat supaya rincian pekerjaan tidak hilang dari cetakan', () => {
  render(
    <MemoryRouter initialEntries={['/proyek/p1/cetak/papan-nama']}>
      <Routes><Route path="/proyek/:id/cetak/papan-nama" element={<HalamanPapanNama />} /></Routes>
    </MemoryRouter>,
  )
  expect(screen.getByLabelText('Memuat')).toBeInTheDocument()
  expect(screen.queryByText('SDN 1')).not.toBeInTheDocument()
})
