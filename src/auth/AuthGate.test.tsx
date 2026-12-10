import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, type Mock } from 'vitest'
import App from '../App'
import { useSesi } from './useSesi'
import type { Pengguna } from '../lib/db-types'

vi.mock('./useSesi', () => ({ useSesi: vi.fn() }))
const mockSesi = useSesi as unknown as Mock

const pengguna = (o: Partial<Pengguna> = {}): Pengguna => ({
  id: 'u1', kantor_id: 'k1', nama: 'Haidar Lazuardi', email: 'h@contoh.id',
  team_leader: false, aktif: true, dibuat_pada: '2026-12-10', ...o,
})

function tampil(rute = '/') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[rute]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('tanpa sesi diarahkan ke halaman masuk', () => {
  mockSesi.mockReturnValue({ status: 'keluar', pengguna: null, pesan: null, keluar: vi.fn() })
  tampil('/')
  expect(screen.getByRole('button', { name: 'Masuk' })).toBeInTheDocument()
})

test('sesi ada tapi baris pengguna nonaktif menampilkan pesan', () => {
  mockSesi.mockReturnValue({
    status: 'keluar', pengguna: null, pesan: 'Akun belum aktif. Hubungi Team Leader.', keluar: vi.fn(),
  })
  tampil('/')
  expect(screen.getByText('Akun belum aktif. Hubungi Team Leader.')).toBeInTheDocument()
})

test('sesi masuk menampilkan nama pengguna di header', () => {
  mockSesi.mockReturnValue({ status: 'masuk', pengguna: pengguna(), pesan: null, keluar: vi.fn() })
  tampil('/anggota-tidak-ada')
  expect(screen.getByText('Haidar Lazuardi')).toBeInTheDocument()
})

test('menu Anggota hanya untuk Team Leader', () => {
  mockSesi.mockReturnValue({ status: 'masuk', pengguna: pengguna(), pesan: null, keluar: vi.fn() })
  const { unmount } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/x']}><App /></MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.queryByRole('link', { name: 'Anggota' })).not.toBeInTheDocument()
  unmount()
  mockSesi.mockReturnValue({ status: 'masuk', pengguna: pengguna({ team_leader: true }), pesan: null, keluar: vi.fn() })
  tampil('/x')
  expect(screen.getByRole('link', { name: 'Anggota' })).toBeInTheDocument()
})
