import { render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, type Mock } from 'vitest'
import { KartuStorage } from './KartuStorage'
import { berkasYatim, hapusBerkas, pemakaianStorage } from './api-foto'
import { useSesi } from '../../auth/useSesi'

vi.mock('./api-foto', () => ({ pemakaianStorage: vi.fn(), berkasYatim: vi.fn(), hapusBerkas: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: vi.fn() }))

const tampil = () => render(<QueryClientProvider client={new QueryClient()}><KartuStorage /></QueryClientProvider>)
const sebagai = (tl: boolean) => (useSesi as Mock).mockReturnValue({ pengguna: { id: 'u1', team_leader: tl }, status: 'masuk' })

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  ;(berkasYatim as Mock).mockResolvedValue([])
  ;(hapusBerkas as Mock).mockResolvedValue(undefined)
})

test('TL melihat pemakaian 70% dengan tanda hampir penuh', async () => {
  sebagai(true)
  ;(pemakaianStorage as Mock).mockResolvedValue(751619277)
  tampil()
  expect(await screen.findByText('717 MB dari 1.024 MB')).toBeInTheDocument()
  expect(screen.getByText('Hampir penuh')).toBeInTheDocument()
  expect(screen.getByRole('progressbar', { name: 'Penyimpanan foto' })).toHaveAttribute('aria-valuenow', '70')
})

test('TL di atas 90% melihat tanda bahaya', async () => {
  sebagai(true)
  ;(pemakaianStorage as Mock).mockResolvedValue(966367642)
  tampil()
  expect(await screen.findByText('Segera naik ke Pro atau kosongkan')).toBeInTheDocument()
})

test('bukan TL: kartu tidak tampil dan server tidak ditanya', () => {
  sebagai(false)
  const { container } = tampil()
  expect(container).toBeEmptyDOMElement()
  expect(pemakaianStorage).not.toHaveBeenCalled()
  expect(berkasYatim).not.toHaveBeenCalled()
})

test('TL membersihkan berkas yatim paling banyak sekali sehari per HP', async () => {
  sebagai(true)
  ;(pemakaianStorage as Mock).mockResolvedValue(1000)
  ;(berkasYatim as Mock).mockResolvedValue(['p1/a.webp', 'p1/a-t.webp'])
  const { unmount } = tampil()
  await waitFor(() => expect(hapusBerkas).toHaveBeenCalledWith(['p1/a.webp', 'p1/a-t.webp']))
  unmount()
  tampil()
  await screen.findByText(/MB dari/)
  expect(berkasYatim).toHaveBeenCalledTimes(1)
})
