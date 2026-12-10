import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi } from 'vitest'
import App from './App'

vi.mock('./auth/useSesi', () => ({
  useSesi: () => ({ status: 'keluar', pengguna: null, pesan: null, keluar: vi.fn() }),
}))

test('aplikasi tampil dengan judul', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.getByText('Revitalisasi Sekolah')).toBeInTheDocument()
})
