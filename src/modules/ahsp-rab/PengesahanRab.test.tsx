import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { HalamanRab } from './HalamanRab'
import * as api from './api-rab'
import { useJabatan } from '../tim/useJabatan'
import { useSesi } from '../../auth/useSesi'
import { dataRabContoh } from './rab-uji'

vi.mock('./api-rab', () => ({
  useRab: vi.fn(), simpanPengaturan: vi.fn(), simpanMenu: vi.fn(), hapusMenu: vi.fn(),
  simpanItem: vi.fn(), hapusItem: vi.fn(), pindahUrutan: vi.fn(), sahkanRab: vi.fn(), bukaKembaliRab: vi.fn(),
}))
vi.mock('./api-pustaka', () => ({ useAhsp: () => ({ data: [] }), useDaerahTahun: () => ({ data: [] }), usePustaka: () => ({ data: [] }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: vi.fn() }))

function siapkan(o: Parameters<typeof dataRabContoh>[0] & { jabatan?: string[]; tl?: boolean; terbaru?: object } = {}) {
  ;(api.useRab as Mock).mockReturnValue({
    data: dataRabContoh(o), isLoading: false,
    refetch: vi.fn().mockResolvedValue({ data: o.terbaru ?? dataRabContoh(o) }),
  })
  ;(useJabatan as Mock).mockReturnValue(o.jabatan ?? ['perencana'])
  ;(useSesi as Mock).mockReturnValue({ pengguna: { id: 'u1', team_leader: o.tl ?? false }, status: 'masuk' })
}
function tampil() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/proyek/p1/rab']}>
        <Routes><Route path="/proyek/:id/rab" element={<HalamanRab />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

test('tombol Sahkan RAB nonaktif bila RAB belum lengkap, dengan alasan tertulis', () => {
  siapkan({ tanpaHarga: 'M.SEMEN' })
  tampil()
  expect(screen.getByRole('button', { name: 'Sahkan RAB' })).toBeDisabled()
  expect(screen.getByText('Belum bisa disahkan: masih ada harga dasar yang belum ada.')).toBeInTheDocument()
})

test('Sahkan RAB meminta konfirmasi yang menyebut total dan penguncian', async () => {
  siapkan()
  ;(api.sahkanRab as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Sahkan RAB' }))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Rp 1.573.563'))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('dikunci'))
  await waitFor(() => expect(api.sahkanRab).toHaveBeenCalledWith('p1'))
})

test('batal konfirmasi tidak mengesahkan', async () => {
  siapkan()
  ;(window.confirm as Mock).mockReturnValue(false)
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Sahkan RAB' }))
  expect(api.sahkanRab).not.toHaveBeenCalled()
})

test('setelah disahkan, editor hanya-baca dan badge Disahkan tampil', () => {
  siapkan({ status: 'disahkan' })
  tampil()
  expect(screen.getByText('Disahkan')).toBeInTheDocument()
  expect(screen.queryByLabelText('Volume Pasangan bata')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Sahkan RAB' })).not.toBeInTheDocument()
})

test('Buka kembali hanya untuk Team Leader dan meminta konfirmasi', async () => {
  siapkan({ status: 'disahkan' })
  tampil()
  expect(screen.queryByRole('button', { name: 'Buka kembali RAB' })).not.toBeInTheDocument()
})

test('Team Leader membuka kembali RAB', async () => {
  siapkan({ status: 'disahkan', tl: true, jabatan: [] })
  ;(api.bukaKembaliRab as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Buka kembali RAB' }))
  expect(window.confirm).toHaveBeenCalled()
  await waitFor(() => expect(api.bukaKembaliRab).toHaveBeenCalledWith('p1'))
})

test('galat dari database ditampilkan', async () => {
  siapkan()
  ;(api.sahkanRab as Mock).mockRejectedValue(new Error('Ada sumber daya tanpa harga dasar: L.01'))
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Sahkan RAB' }))
  expect(await screen.findByText('Ada sumber daya tanpa harga dasar: L.01')).toBeInTheDocument()
})

test('konfirmasi Sahkan memakai total terbaru dari server, bukan cache', async () => {
  siapkan({ terbaru: dataRabContoh({ volume: '10' }) })
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Sahkan RAB' }))
  await waitFor(() => expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Rp 1.258.850')))
})

test('bila RAB terbaru gagal dimuat, tidak mengesahkan dengan angka lama', async () => {
  siapkan()
  ;(api.useRab as Mock).mockReturnValue({
    data: dataRabContoh({}), isLoading: false,
    refetch: vi.fn().mockResolvedValue({ data: undefined, error: new Error('Failed to fetch') }),
  })
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Sahkan RAB' }))
  expect(await screen.findByText('Tidak bisa memuat RAB terbaru. Periksa sinyal lalu coba lagi.')).toBeInTheDocument()
  expect(window.confirm).not.toHaveBeenCalled()
})
