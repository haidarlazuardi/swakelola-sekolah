import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, type Mock } from 'vitest'
import { HalamanAnggota } from './HalamanAnggota'
import * as api from './api'

vi.mock('./api', () => ({
  daftarAnggotaKantor: vi.fn().mockResolvedValue([]),
  useAnggotaKantor: vi.fn(() => ({ data: [], isLoading: false, isError: false })),
  tambahAnggota: vi.fn(),
  setAktif: vi.fn(),
}))
vi.mock('../../auth/useSesi', () => ({
  useSesi: () => ({ status: 'masuk', pengguna: { id: 'tl', team_leader: true, nama: 'TL' }, pesan: null, keluar: vi.fn() }),
}))

function tampil() {
  render(<QueryClientProvider client={new QueryClient()}><HalamanAnggota /></QueryClientProvider>)
}

test('menambah anggota memanggil tambahAnggota dengan isian form', async () => {
  const u = userEvent.setup()
  ;(api.tambahAnggota as Mock).mockResolvedValue(undefined)
  tampil()
  await u.type(screen.getByLabelText(/Nama/), 'Rina')
  await u.type(screen.getByLabelText(/Email/), 'rina@contoh.id')
  await u.type(screen.getByLabelText(/Password sementara/), 'rahasia123')
  await u.click(screen.getByRole('button', { name: 'Tambah anggota' }))
  await waitFor(() =>
    expect(api.tambahAnggota).toHaveBeenCalledWith({ nama: 'Rina', email: 'rina@contoh.id', passwordSementara: 'rahasia123' }),
  )
  expect(await screen.findByText('Rina ditambahkan. Berikan password sementara kepadanya.')).toBeInTheDocument()
})

test('pesan galat dari server ditampilkan', async () => {
  const u = userEvent.setup()
  ;(api.tambahAnggota as Mock).mockRejectedValue(new Error('Email sudah terdaftar'))
  tampil()
  await u.type(screen.getByLabelText(/Nama/), 'Rina')
  await u.type(screen.getByLabelText(/Email/), 'rina@contoh.id')
  await u.type(screen.getByLabelText(/Password sementara/), 'rahasia123')
  await u.click(screen.getByRole('button', { name: 'Tambah anggota' }))
  expect(await screen.findByText('Email sudah terdaftar')).toBeInTheDocument()
})
