import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { Dock } from './Dock'
import { useJabatan } from '../modules/tim/useJabatan'

vi.mock('../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u1', team_leader: false } }) }))
vi.mock('../modules/tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('./intip', () => ({ useIntip: () => [false, vi.fn()] }))
vi.mock('../modules/proyek/api', () => ({ useProyek: () => ({ data: { proyek: { id: 'p1', tanggal_mulai: '2026-08-03', durasi_hari: 84 } } }) }))
vi.mock('../modules/pengawasan/ringkas', async (asli) => ({ ...(await asli<object>()), hariIniIso: () => '2026-08-19' }))

const tampil = () => render(<MemoryRouter initialEntries={['/proyek/p1']}><Dock proyekId="p1" /></MemoryRouter>)
beforeEach(() => localStorage.clear())

test('pengawas: tombol + membuka tiga pilihan, minggu berjalan otomatis', async () => {
  ;(useJabatan as Mock).mockReturnValue(['pengawas'])
  tampil()
  const plus = screen.getByRole('button', { name: 'Aksi cepat' })
  expect(plus).toHaveAttribute('aria-expanded', 'false')
  await userEvent.click(plus)
  const panel = screen.getByRole('group', { name: 'Aksi cepat' })
  expect(within(panel).getByLabelText('Ambil foto')).toHaveAttribute('capture', 'environment')
  expect(within(panel).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
    ['Isi harian hari ini', '/proyek/p1/harian?isi=hari-ini'],
    ['Isi minggu ini', '/proyek/p1/harian/minggu/3'],
  ])
})

test('perencana: menu RAB · Analisa · Kurva S tanpa tombol +', () => {
  ;(useJabatan as Mock).mockReturnValue(['perencana'])
  tampil()
  expect(screen.queryByRole('button', { name: 'Aksi cepat' })).toBeNull()
  const nav = screen.getByRole('navigation', { name: 'Menu proyek' })
  expect(within(nav).getByRole('link', { name: 'Analisa' })).toHaveAttribute('href', '/proyek/p1/analisa')
  expect(within(nav).getByRole('link', { name: 'Kurva S' })).toHaveAttribute('href', '/proyek/p1/jadwal')
})

test('pengawas: tombol + berada di tengah, antara Mingguan dan Galeri', () => {
  ;(useJabatan as Mock).mockReturnValue(['pengawas'])
  tampil()
  const nav = screen.getByRole('navigation', { name: 'Menu proyek' })
  const urutan = within(nav).getAllByRole('button').concat(within(nav).getAllByRole('link'))
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    .map((e) => e.getAttribute('aria-label') ?? e.textContent)
  expect(urutan.slice(0, 8)).toEqual(['Dashboard', 'RAB', 'Harian', 'Mingguan', 'Aksi cepat', 'Galeri', 'Kontrak', 'Cetak'])
})

test('titik tiga: urutan menu bisa diatur, tersimpan di perangkat, dan bisa dikembalikan', async () => {
  ;(useJabatan as Mock).mockReturnValue(['perencana'])
  const { unmount } = tampil()
  const urutan = () => within(screen.getByRole('navigation', { name: 'Menu proyek' })).getAllByRole('link').map((a) => a.getAttribute('aria-label'))
  const awal = ['Dashboard', 'RAB', 'Backup volume', 'Analisa', 'Kerusakan', 'Kurva S', 'Cetak']
  expect(urutan()).toEqual(awal)
  await userEvent.click(screen.getByRole('button', { name: 'Atur urutan menu' }))
  expect(screen.getByRole('button', { name: 'Majukan Dashboard' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Majukan Kurva S' }))
  const baru = ['Dashboard', 'RAB', 'Backup volume', 'Analisa', 'Kurva S', 'Kerusakan', 'Cetak']
  expect(urutan()).toEqual(baru)
  unmount()
  tampil()
  expect(urutan()).toEqual(baru)
  await userEvent.click(screen.getByRole('button', { name: 'Atur urutan menu' }))
  await userEvent.click(screen.getByRole('button', { name: 'Kembalikan urutan awal' }))
  expect(urutan()).toEqual(awal)
})

test('pengawas di HP: Cetak ada di menu titik tiga, tab lain tetap di bawah', async () => {
  const asli = window.matchMedia
  window.matchMedia = ((q: string) => ({ matches: q.includes('767'), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia
  try {
    ;(useJabatan as Mock).mockReturnValue(['pengawas'])
    tampil()
    expect(screen.queryByRole('link', { name: 'Cetak' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Menu lainnya' }))
    expect(screen.getByRole('link', { name: 'Cetak' })).toHaveAttribute('href', '/proyek/p1/laporan')
  } finally { window.matchMedia = asli }
})
