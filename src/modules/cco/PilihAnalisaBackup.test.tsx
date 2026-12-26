import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { S, simBaru } from '../../../tests/web/sim-server'
import { PenjagaPindah } from '../../layout/PenjagaPindah'
import { ToastProvider } from '../../layout/Toast'
import * as api from './api-backup'
import { HalamanBackupRencana } from './HalamanBackupRencana'

vi.mock('../ahsp-rab/api-rab', async () => (await import('../../../tests/web/sim-server')).apiRab)
vi.mock('../ahsp-rab/api-pustaka', async () => (await import('../../../tests/web/sim-server')).apiPustaka)
vi.mock('./api-backup', async (asli) => ({ ...(await asli<typeof api>()), useBackup: () => ({ isLoading: false, data: [] }), simpanBackup: vi.fn(), simpanKeteranganVolume: vi.fn() }))
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { pejabat: [], proyek: { id: 'p1' } } }) }))
vi.mock('../tim/useJabatan', async () => ({ useJabatan: (await import('../../../tests/web/sim-server')).apiLain.useJabatan }))
vi.mock('../../auth/useSesi', async () => ({ useSesi: (await import('../../../tests/web/sim-server')).apiLain.useSesi }))

const ruang = (n: number) => ({ id: `m${n}`, proyek_id: 'p1', urutan: n, kategori: 'rehabilitasi', nama: `Ruang ${n}`, jumlah: 1, satuan: 'Ruang', judul_draf: [] })
const kerja = (id: string, menu_id: string, uraian: string) => ({ id, proyek_id: 'p1', menu_id, urutan: 1, ahsp_id: null, uraian, satuan: '', volume: '0', harga_manual: 0, tkdn_persen: null, kelompok: 'Pekerjaan lantai' })

async function tampil() {
  const r = createMemoryRouter([
    { path: '/proyek/:id/rab/backup', element: <ToastProvider><PenjagaPindah /><Link to="/lain">Ke lain</Link><HalamanBackupRencana /></ToastProvider> },
    { path: '/lain', element: <p>Halaman lain</p> },
  ], { initialEntries: ['/proyek/p1/rab/backup'] })
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RouterProvider router={r} /></QueryClientProvider>)
  await screen.findByRole('heading', { name: 'Backup volume RAB' })
}
const isi = (id: string) => S.sim.item.find((i) => i.id === id)
const hitungan = (uraian: string) => screen.getByLabelText(`Perhitungan ${uraian}`)

beforeEach(() => {
  vi.clearAllMocks()
  ;(api.simpanBackup as Mock).mockResolvedValue(undefined)
  S.sim = simBaru({ menu: [ruang(1), ruang(2)], item: [kerja('i1', 'm1', 'Pasang plafon'), kerja('i2', 'm2', 'Papan nama')] })
})

test('klik Pilih analisa: analisa tersimpan ke RAB, satuan terisi, ketikan yang belum disimpan tetap, dan bisa diurungkan', async () => {
  await tampil()
  await userEvent.type(hitungan('Pasang plafon'), '2x1')
  await userEvent.click(screen.getByRole('button', { name: 'Pilih analisa Pasang plafon' }))
  await userEvent.click(await screen.findByRole('button', { name: /Analisa resmi/ }))
  await userEvent.click(screen.getByRole('option', { name: /Pasang plafon gypsum/ }))
  const baris = screen.getByRole('row', { name: 'Pasang plafon' })
  expect(await within(baris).findByText('m²')).toBeInTheDocument()
  expect(isi('i1')).toMatchObject({ ahsp_id: 'aPlafon', satuan: 'm2', harga_manual: null, volume: '0' })
  expect(hitungan('Pasang plafon')).toHaveValue('2x1')
  await waitFor(() => expect(hitungan('Pasang plafon')).toHaveFocus())
  await userEvent.click(screen.getByRole('button', { name: 'Urungkan' }))
  expect(await screen.findByRole('button', { name: 'Pilih analisa Pasang plafon' })).toBeInTheDocument()
  expect(isi('i1')).toMatchObject({ ahsp_id: null, satuan: '' })
})

test('harga lumpsum mengisi volume 1 hanya bila belum ada hitungan', async () => {
  await tampil()
  const pakaiLs = async () => {
    await userEvent.click(screen.getByRole('button', { name: 'Pilih analisa Pasang plafon' }))
    await userEvent.click(await screen.findByRole('button', { name: /Harga lumpsum/ }))
    await userEvent.type(screen.getByLabelText('Harga untuk 1 Ls'), '450000')
    await userEvent.click(screen.getByRole('button', { name: 'Pakai harga ini' }))
    await waitFor(() => expect(isi('i1')).toMatchObject({ satuan: 'Ls', harga_manual: 450_000 }))
  }
  await pakaiLs()
  expect(isi('i1')!.volume).toBe('1')
  await userEvent.click(await screen.findByRole('button', { name: 'Urungkan' }))
  await screen.findByRole('button', { name: 'Pilih analisa Pasang plafon' })
  expect(isi('i1')!.volume).toBe('0')
  await userEvent.type(hitungan('Pasang plafon'), '3')
  await pakaiLs()
  expect(isi('i1')!.volume).toBe('0')
})

test('yang tidak bisa mengubah RAB hanya melihat tulisannya', async () => {
  S.sim.peran = ['pengawas']
  await tampil()
  expect(screen.getByText('Pilih analisa')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Pilih analisa/ })).toBeNull()
})

test('pindah halaman lalu Simpan: hitungan tersimpan dan lanjut ke tujuan', async () => {
  await tampil()
  await userEvent.type(hitungan('Pasang plafon'), '2x1')
  await userEvent.click(screen.getByRole('link', { name: 'Ke lain' }))
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByText('Halaman lain')).toBeInTheDocument()
  expect(api.simpanBackup).toHaveBeenCalledOnce()
})

test('Simpan dengan rumus salah di tab lain: tidak pindah, tab yang salah dibuka, dan bisa dicoba lagi', async () => {
  await tampil()
  await userEvent.type(hitungan('Pasang plafon'), '2xabc')
  await userEvent.click(screen.getByRole('tab', { name: /Ruang 2/ }))
  await userEvent.click(screen.getByRole('link', { name: 'Ke lain' }))
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(api.simpanBackup).not.toHaveBeenCalled()
  const r = await screen.findByLabelText('Perhitungan Pasang plafon')
  expect(screen.getByText(/Belum tersimpan/)).toBeInTheDocument()
  await userEvent.clear(r)
  await userEvent.type(r, '4')
  await userEvent.click(screen.getByRole('link', { name: 'Ke lain' }))
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Simpan' }))
  expect(await screen.findByText('Halaman lain')).toBeInTheDocument()
})

test('biaya persen volumenya selalu 1 dan tidak bisa dihitung di sini', async () => {
  S.sim = simBaru({ menu: [{ ...ruang(1), kategori: 'management' }], item: [{ ...kerja('i1', 'm1', 'Perencanaan'), satuan: 'Ls', volume: '1', persen_fisik: '2.07' }] })
  await tampil()
  expect(screen.getByRole('row', { name: 'Perencanaan' })).toHaveTextContent('1')
  expect(screen.queryByLabelText('Perhitungan Perencanaan')).toBeNull()
})
