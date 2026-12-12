import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi } from 'vitest'
import { AppShell } from './AppShell'

vi.mock('../auth/useSesi', () => ({
  useSesi: () => ({ status: 'masuk', pesan: null, keluar: vi.fn(),
    pengguna: { id: 'u1', kantor_id: 'k', nama: 'Admin Demo', email: 'a@b.c', team_leader: true, aktif: true, dibuat_pada: '' } }),
}))
vi.mock('../modules/tim/api', () => ({ useJabatanSaya: () => ['perencana'] }))
vi.mock('../modules/pengawasan/ChipAntrean', () => ({ ChipAntrean: () => null }))

test('header menampilkan nama dan peran pengguna yang login', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><AppShell>isi</AppShell></MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.getByText('Admin Demo')).toBeInTheDocument()
  expect(screen.getByText('Team Leader · Perencana')).toBeInTheDocument()
})
