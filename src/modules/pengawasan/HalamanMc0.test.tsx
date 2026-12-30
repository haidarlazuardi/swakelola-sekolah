import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { dataRabContoh } from '../ahsp-rab/rab-uji'
import * as api from './api-pengawasan'
import { HalamanMc0 } from './HalamanMc0'

vi.mock('./api-pengawasan', async (asli) => ({ ...(await asli<object>()), simpanMc0: vi.fn(),
  usePengawasan: () => ({ isLoading: false, data: { harian: [], tenaga: [], alat: [], material: [], kegiatan: [], jadwal: [], mc0: null, mc0Item: [] } }) }))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ isLoading: false, data: dataRabContoh({ status: 'disahkan', lumpsum: true }) }) }))
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { pejabat: [], proyek: { id: 'p1', nama_sekolah: 'SDN 1' } } }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: () => ['pengawas'] }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u', team_leader: false } }) }))

const tampil = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/proyek/p1/mc0']}><Routes><Route path="/proyek/:id/mc0" element={<HalamanMc0 />} /></Routes></MemoryRouter></QueryClientProvider>)
beforeEach(() => vi.clearAllMocks())

test('tombol simpan MC 0% nonaktif dan bertuliskan Menyimpan… selama proses', async () => {
  let selesai: () => void = () => undefined
  ;(api.simpanMc0 as Mock).mockReturnValue(new Promise<void>((r) => { selesai = r }))
  tampil()
  expect(screen.getByText(/^Digunakan untuk:/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Simpan MC 0%' }))
  expect(screen.getByRole('button', { name: 'Menyimpan…' })).toBeDisabled()
  selesai()
  expect(await screen.findByRole('button', { name: 'Simpan MC 0%' })).toBeEnabled()
})

test('volume awal sama dengan RAB; yang diubah terhitung di ringkasan, tersaring, dan ikut tersimpan', async () => {
  ;(api.simpanMc0 as Mock).mockResolvedValue(undefined)
  tampil()
  const bata = screen.getByLabelText('Volume lapangan Pasangan bata')
  expect(bata).toHaveValue('12,5')
  const ringkas = screen.getByRole('status', { name: 'Ringkasan MC 0%' })
  expect(ringkas).toHaveTextContent('0 bertambah · 0 berkurang · 2 sama')
  await userEvent.clear(bata)
  await userEvent.type(bata, '13,75')
  expect(ringkas).toHaveTextContent('1 bertambah · 0 berkurang · 1 sama')
  await userEvent.click(screen.getByRole('button', { name: 'Yang beda saja' }))
  expect(screen.queryByLabelText('Volume lapangan Papan informasi')).toBeNull()
  expect(within(screen.getByRole('row', { name: /Pasangan bata/ })).getByText('+1,25')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Simpan MC 0%' }))
  expect(api.simpanMc0).toHaveBeenCalledWith(expect.objectContaining({ proyek_id: 'p1' }), [
    { rab_item_id: 'i1', volume: '13.75', keterangan: '' }, { rab_item_id: 'i2', volume: '1', keterangan: '' },
  ])
})

test('mengetik di "Yang beda saja" tidak membuat baris hilang saat angkanya sempat sama; isian salah tidak tersimpan', async () => {
  tampil()
  const papan = screen.getByLabelText('Volume lapangan Papan informasi')
  await userEvent.clear(papan)
  await userEvent.click(screen.getByRole('button', { name: 'Yang beda saja' }))
  await userEvent.type(screen.getByLabelText('Volume lapangan Papan informasi'), '1')
  expect(screen.getByLabelText('Volume lapangan Papan informasi')).toHaveValue('1')
  await userEvent.type(screen.getByLabelText('Volume lapangan Papan informasi'), 'x')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan MC 0%' }))
  expect(api.simpanMc0).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent('Papan informasi')
})

test('nilai hasil ukur ikut berubah, dan Semua bangunan menampilkan seluruh item', async () => {
  tampil()
  const nilai = screen.getByRole('status', { name: 'Nilai MC 0%' })
  expect(nilai).toHaveTextContent('Pekerjaan tambahRp 0')
  const bata = screen.getByLabelText('Volume lapangan Pasangan bata')
  await userEvent.clear(bata)
  await userEvent.type(bata, '20')
  expect(nilai).toHaveTextContent(/Pekerjaan tambah\+ Rp/)
  await userEvent.click(screen.getByRole('tab', { name: 'Semua bangunan' }))
  expect(screen.getAllByRole('textbox', { name: /^Volume lapangan/ })).toHaveLength(2)
})
