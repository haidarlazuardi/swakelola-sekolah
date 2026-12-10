import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { ChipAntrean } from './ChipAntrean'
import { useAntreanFoto } from './useAntreanFoto'

vi.mock('./useAntreanFoto', () => ({ useAntreanFoto: vi.fn() }))

const keadaan = (o: Partial<ReturnType<typeof useAntreanFoto>>) =>
  (useAntreanFoto as Mock).mockReturnValue({ menunggu: 0, gagal: 0, mengirim: false, online: true, proyekGagal: null, kirimSekarang: vi.fn(), ...o })
const tampil = () => render(<MemoryRouter><ChipAntrean /></MemoryRouter>)

test('offline dengan antrean', () => {
  keadaan({ menunggu: 3, online: false })
  tampil()
  expect(screen.getByText('Offline · 3 foto menunggu')).toBeInTheDocument()
})

test('online sedang mengirim', () => {
  keadaan({ menunggu: 2, online: true })
  tampil()
  expect(screen.getByText('Mengirim 2 foto…')).toBeInTheDocument()
})

test('ada yang gagal, tautan ke galeri proyeknya', () => {
  keadaan({ gagal: 1, proyekGagal: 'p9' })
  tampil()
  expect(screen.getByRole('link', { name: '1 foto gagal dikirim' })).toHaveAttribute('href', '/proyek/p9/galeri')
})

test('tidak ada antrean: tidak tampil apa pun', () => {
  keadaan({})
  const { container } = tampil()
  expect(container).toBeEmptyDOMElement()
})
