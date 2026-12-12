import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi } from 'vitest'
import { AppShell } from './AppShell'

const sesi = vi.hoisted(() => ({ demo: false, muatUlang: vi.fn() }))
vi.mock('../auth/useSesi', () => ({
  useSesi: () => ({ status: 'masuk', pesan: null, keluar: vi.fn(), muatUlang: sesi.muatUlang,
    pengguna: { id: 'u1', kantor_id: 'k', nama: 'Admin Demo', email: 'a@b.c', team_leader: true, aktif: true, demo: sesi.demo, dibuat_pada: '' } }),
}))
const gantiModeDemo = vi.hoisted(() => vi.fn())
vi.mock('../modules/tim/api', () => ({ useJabatanSaya: () => ['perencana'], gantiModeDemo }))
vi.mock('../modules/pengawasan/ChipAntrean', () => ({ ChipAntrean: () => null }))

const tampil = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><AppShell>isi</AppShell></MemoryRouter>
  </QueryClientProvider>,
)

beforeEach(() => { sesi.demo = false; vi.clearAllMocks() })

test('akun biasa tidak melihat pilihan mode demo', () => {
  tampil()
  expect(screen.queryByLabelText('Mode demo')).not.toBeInTheDocument()
})

test('akun demo berganti mode lalu sesi dimuat ulang', async () => {
  sesi.demo = true
  gantiModeDemo.mockResolvedValue(undefined)
  tampil()
  expect(screen.getByLabelText('Mode demo')).toHaveValue('team_leader')
  await userEvent.selectOptions(screen.getByLabelText('Mode demo'), 'pengawas')
  await waitFor(() => expect(gantiModeDemo).toHaveBeenCalledWith('pengawas'))
  await waitFor(() => expect(sesi.muatUlang).toHaveBeenCalled())
})

test('header menampilkan nama dan peran pengguna yang login', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><AppShell>isi</AppShell></MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.getByText('Admin Demo')).toBeInTheDocument()
  expect(screen.getByText('Team Leader · Perencana')).toBeInTheDocument()
})
