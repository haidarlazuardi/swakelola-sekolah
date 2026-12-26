import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { HalamanMasuk } from './HalamanMasuk'

const masuk = vi.hoisted(() => vi.fn())
vi.mock('../lib/supabase', () => ({ supabase: { auth: { signInWithPassword: masuk } } }))
vi.mock('./useSesi', () => ({ useSesi: () => ({ status: 'keluar', pesan: null }) }))

test.each([
  ['kata sandi salah', { name: 'AuthApiError', status: 400 }, 'Username atau kata sandi salah.'],
  ['koneksi putus', { name: 'AuthRetryableFetchError', status: 0 }, 'Server tidak terjangkau. Periksa internet, lalu coba lagi.'],
  ['server bermasalah', { name: 'AuthApiError', status: 503 }, 'Server tidak terjangkau. Periksa internet, lalu coba lagi.'],
  ['terlalu banyak percobaan', { name: 'AuthApiError', status: 429 }, 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.'],
])('gagal masuk karena %s: pesannya sesuai penyebab', async (_, error, pesan) => {
  masuk.mockResolvedValue({ error })
  render(<MemoryRouter><HalamanMasuk /></MemoryRouter>)
  await userEvent.type(screen.getByLabelText('Username'), 'budi')
  await userEvent.type(screen.getByLabelText('Kata sandi'), 'x')
  await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
  expect(await screen.findByText(pesan)).toBeInTheDocument()
})

test.each([['Budi ', 'budi@swakelola-sekolah.pages.dev'], ['tl@kantor.id', 'tl@kantor.id']])('masuk dengan %s', async (isian, email) => {
  masuk.mockResolvedValue({ error: null })
  render(<MemoryRouter><HalamanMasuk /></MemoryRouter>)
  await userEvent.type(screen.getByLabelText('Username'), isian)
  await userEvent.type(screen.getByLabelText('Kata sandi'), 'x')
  await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
  expect(masuk).toHaveBeenLastCalledWith({ email, password: 'x' })
})
