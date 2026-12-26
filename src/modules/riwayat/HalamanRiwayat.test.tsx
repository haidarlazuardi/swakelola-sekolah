import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { ToastProvider } from '../../layout/Toast'
import { HalamanRiwayat } from './HalamanRiwayat'
import * as api from './api-riwayat'

vi.mock('./api-riwayat', () => ({ useRiwayat: vi.fn(), urungkanRiwayat: vi.fn(), useNamaBaris: () => ({ data: new Map([['foto:f1', 'Pondasi sisi kiri']]) }) }))
vi.mock('../proyek/api', () => ({ useProyek: () => ({ data: { proyek: { id: 'p1', nama_sekolah: 'SDN 1 Merdeka' }, pejabat: [] } }) }))
vi.mock('../tim/api', () => ({ useAnggotaKantor: () => ({ data: [{ id: 'u1', nama: 'Budi' }] }) }))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ data: { menu: [{ id: 'm1', nama: 'Ruang Kelas' }], item: [{ id: 'i1', uraian: 'Pasangan bata' }] } }) }))

const ENTRI = [
  { id: 3, proyek_id: 'p1', tabel: 'rab_item', baris_id: 'i1', aksi: 'ubah', oleh: 'u1', jabatan_saat_input: ['perencana'], data_lama: { volume: 10 }, data_baru: { volume: 12.5 }, pada: '2026-12-17T03:15:00Z' },
  { id: 2, proyek_id: 'p1', tabel: 'foto', baris_id: 'f1', aksi: 'tambah', oleh: 'u1', jabatan_saat_input: ['pengawas'], data_lama: null, data_baru: null, pada: '2026-12-16T02:00:00Z' },
]
const muatLagi = vi.fn()
function tampil(o: { lagi?: boolean } = {}) {
  ;(api.useRiwayat as Mock).mockReturnValue({ isLoading: false, data: { pages: [ENTRI] }, hasNextPage: !!o.lagi, fetchNextPage: muatLagi, isFetchingNextPage: false })
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/proyek/p1/riwayat']}><ToastProvider><Routes><Route path="/proyek/:id/riwayat" element={<HalamanRiwayat />} /></Routes></ToastProvider></MemoryRouter></QueryClientProvider>)
}
beforeEach(() => vi.clearAllMocks())

test('daftar perubahan per hari: siapa, jabatan, modul & nama baris, nilai lama → baru', () => {
  tampil()
  const daftar = screen.getByRole('list', { name: 'Riwayat perubahan' })
  const ubah = within(daftar).getAllByRole('listitem')[0]
  expect(ubah).toHaveTextContent('Budi')
  expect(ubah).toHaveTextContent('Perencana')
  expect(ubah).toHaveTextContent('Ubah')
  expect(ubah).toHaveTextContent('Item RAB · Pasangan bata')
  expect(ubah).toHaveTextContent('Volume: 10 → 12,5')
  expect(daftar).toHaveTextContent('Foto · Pondasi sisi kiri')
  expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toHaveLength(2)
})

test('Urungkan hanya untuk perubahan yang bisa dibalik; berhasil → toast, gagal → pesan', async () => {
  ;(api.urungkanRiwayat as Mock).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('Data ini sudah diubah lagi setelah perubahan tersebut.'))
  tampil()
  expect(screen.getAllByRole('button', { name: /^Urungkan/ })).toHaveLength(1)
  await userEvent.click(screen.getByRole('button', { name: 'Urungkan perubahan Item RAB · Pasangan bata' }))
  await waitFor(() => expect(api.urungkanRiwayat).toHaveBeenCalledWith(ENTRI[0]))
  expect(await screen.findByText('Perubahan diurungkan')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Urungkan perubahan Item RAB · Pasangan bata' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('sudah diubah lagi')
})

test('saring per modul dan muat lebih banyak', async () => {
  tampil({ lagi: true })
  await userEvent.selectOptions(screen.getByLabelText('Modul'), 'keuangan')
  expect(api.useRiwayat).toHaveBeenLastCalledWith('p1', 'keuangan')
  await userEvent.click(screen.getByRole('button', { name: 'Muat lebih banyak' }))
  expect(muatLagi).toHaveBeenCalled()
})
