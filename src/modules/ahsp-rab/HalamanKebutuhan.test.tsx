import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { HalamanKebutuhan } from './HalamanKebutuhan'
import * as api from './api-rab'
import { dataRabContoh } from './rab-uji'

vi.mock('./api-rab', () => ({ useRab: vi.fn() }))

function tampil(o: Parameters<typeof dataRabContoh>[0] = {}) {
  ;(api.useRab as Mock).mockReturnValue({ data: dataRabContoh(o), isLoading: false })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/proyek/p1/kebutuhan']}>
        <Routes><Route path="/proyek/:id/kebutuhan" element={<HalamanKebutuhan />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('tiga kelompok dengan subtotal biaya', () => {
  tampil()
  expect(screen.getByRole('heading', { name: 'Bahan' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Upah (HOK)' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Alat' })).not.toBeInTheDocument() // tidak ada alat di contoh
  // bahan: bata 875×750=656.250; semen 143,75×1300=186.875; pasir 0,5375×270000=145.125 → 988.250
  expect(screen.getByTestId('subtotal-bahan')).toHaveTextContent('Rp 988.250')
  // upah: 3,75×105000 + 1,25×120000 + 0,125×130000 + 0,1875×135000 = 393.750+150.000+16.250+25.313 = 585.313
  expect(screen.getByTestId('subtotal-upah')).toHaveTextContent('Rp 585.313')
})

test('kuantitas memakai format Indonesia', () => {
  tampil()
  expect(within(screen.getByRole('row', { name: /M\.SEMEN/ })).getByText('143,75')).toBeInTheDocument()
  expect(within(screen.getByRole('row', { name: /L\.PEKERJA/ })).getByText('3,75')).toBeInTheDocument()
})

test('sumber daya tanpa harga tampil kuantitasnya, biaya "—" dan ditandai', () => {
  tampil({ tanpaHarga: 'M.SEMEN' })
  const r = within(screen.getByRole('row', { name: /M\.SEMEN/ }))
  expect(r.getByText('143,75')).toBeInTheDocument()
  expect(r.getAllByText('—').length).toBeGreaterThan(0)
  expect(r.getByText('Harga belum ada')).toBeInTheDocument()
})

test('baris lumpsum tidak muncul di kebutuhan', () => {
  tampil({ lumpsum: true })
  expect(screen.queryByText('Papan informasi')).not.toBeInTheDocument()
})
