import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import type { Proyek } from '../../lib/db-types'
import { KartuRingkasanProyek } from './RingkasanProyek'

const proyek = { id: 'a', nama_sekolah: 'SDN Satu', npsn: '20219105', jenjang: 'SD', kabupaten: 'Kota Bogor', nilai_bantuan: 300_000_000 } as unknown as Proyek
const tampil = (ringkas: boolean) => {
  const qc = new QueryClient()
  qc.setQueryData(['ringkasan', 'a'], { ring: { progresFisik: 44.76, deviasi: -14.78, mingguSekarang: 3 }, dok: { persen: 56 }, kas: { masuk: 1, keluar: 0, saldo: 1 }, peringatan: ['Terlambat 14,78% dari rencana'] })
  render(<QueryClientProvider client={qc}><MemoryRouter><KartuRingkasanProyek proyek={proyek} tanda={['Belum ada pengawas']} ringkas={ringkas} /></MemoryRouter></QueryClientProvider>)
}

test('kartu ringkas: nama, realisasi, dan jumlah catatan saja; tetap membuka proyeknya', () => {
  tampil(true)
  expect(screen.getByRole('link')).toHaveAttribute('href', '/proyek/a')
  expect(screen.getByText('44,76%')).toBeInTheDocument()
  expect(screen.getByText('-14,78%')).toBeInTheDocument()
  expect(screen.getByText('2 catatan')).toHaveAttribute('title', 'Belum ada pengawas, Terlambat 14,78% dari rencana')
  expect(screen.queryByText(/NPSN/)).toBeNull()
  expect(screen.queryByText('Realisasi dokumen')).toBeNull()
})

test('kartu lengkap tetap menampilkan semuanya', () => {
  tampil(false)
  expect(screen.getByText('Belum ada pengawas')).toBeInTheDocument()
  expect(screen.getByText('Realisasi dokumen')).toBeInTheDocument()
  expect(screen.queryByText('2 catatan')).toBeNull()
})
