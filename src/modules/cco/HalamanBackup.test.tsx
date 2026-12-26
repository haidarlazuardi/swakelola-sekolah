import { harusMengarahkan } from '../../test-arahan'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { dataRabContoh } from '../ahsp-rab/rab-uji'
import * as api from './api-backup'
import { pakaiItem } from '../pengawasan/api-galeri'
import { useJabatan } from '../tim/useJabatan'
import { ToastProvider } from '../../layout/Toast'
import { HalamanBackup } from './HalamanBackup'

const rab = dataRabContoh({ status: 'disahkan' })
const item = rab.item[0]
const foto = (id: string, rab_item_id: string | null) => ({ id, rab_item_id, menu_id: 'm1', tahap: 'progres', keterangan: `Foto ${id}`, path_thumb: id, diambil_pada: '2026-08-04T02:00:00Z', dibuat_pada: '2026-08-04T02:00:00Z', tanggal_laporan: null })
const segmen = vi.hoisted(() => ({ data: [] as api.SegmenDb[] }))
vi.mock('./api-backup', async (asli) => ({ ...(await asli<typeof api>()), useBackup: () => ({ isLoading: false, data: segmen.data }), simpanBackup: vi.fn() }))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ isLoading: false, data: rab }) }))
vi.mock('./api-cco', () => ({ useCco: () => ({ isLoading: false, data: { cco: [], item: [] } }) }))
vi.mock('../pengawasan/api-foto', () => ({ useUrlTanda: () => ({ data: new Map() }), useFoto: () => ({ data: [foto('f1', item.id), foto('f2', null)] }) }))
vi.mock('../pengawasan/api-galeri', () => ({ pakaiItem: vi.fn() }))
vi.mock('../pengawasan/antrean-foto', () => ({ daftarAntrean: vi.fn(async () => []), EVENT_BERUBAH: 'x' }))
vi.mock('../pengawasan/api-pengawasan', () => ({ usePengawasan: () => ({ data: { harian: [{ tanggal: '2026-08-05' }] } }) }))
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { pejabat: [], proyek: { id: 'p1', nama_sekolah: 'SDN 1' } } }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u', team_leader: false } }) }))

const tampil = (jabatan: string[]) => {
  ;(useJabatan as Mock).mockReturnValue(jabatan)
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/proyek/p1/backup']}><ToastProvider><Routes><Route path="/proyek/:id/backup" element={<HalamanBackup />} /></Routes></ToastProvider></MemoryRouter></QueryClientProvider>)
}
beforeEach(() => { vi.clearAllMocks(); segmen.data = [] })

const P = (n: number) => screen.getByLabelText(`Panjang segmen ${n} ${item.uraian}`)

test('item belum diukur: statusnya Belum dan hasil ukurnya kosong; tombol simpan menunjuk ukuran yang perlu diisi', async () => {
  tampil(['pengawas'])
  const baris = screen.getByRole('button', { name: new RegExp(`^${item.uraian}`) })
  expect(baris).toHaveTextContent('0 dari 12,5')
  expect(baris).toHaveTextContent('Belum')
  expect(screen.getByTestId('vol-kontrak')).toHaveTextContent('12,5')
  expect(screen.getByTestId('vol-realisasi')).toHaveTextContent('Belum diukur')
  await harusMengarahkan(screen.getByRole('button', { name: 'Simpan backup' }), /Isi ukurannya/)
  expect(document.querySelector('.panel-isi [data-perlu]')).not.toBeNull()
})

test('mengetik di baris kosong jadi segmen baru dan muncul baris kosong berikutnya; volume dan deviasi langsung dihitung, lalu disimpan', async () => {
  ;(api.simpanBackup as Mock).mockResolvedValue(undefined)
  tampil(['pengawas'])
  await userEvent.type(P(1), '4')
  await userEvent.type(screen.getByLabelText(`Lebar segmen 1 ${item.uraian}`), '2,5')
  expect(screen.getByLabelText(`Nama segmen 1 ${item.uraian}`)).toHaveValue('Segmen 1')
  expect(P(2)).toHaveValue('')
  expect(screen.getByTestId('vol-realisasi')).toHaveTextContent(/^10 /)
  expect(screen.getByTestId('deviasi')).toHaveTextContent('−2,5')
  expect(screen.getByRole('button', { name: new RegExp(`^${item.uraian}`) })).toHaveTextContent('Beda')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan backup' }))
  expect(api.simpanBackup).toHaveBeenCalledWith('p1', item.id, 'realisasi', [{ label: 'Segmen 1', qty: 1, p: 4, l: 2.5, t: null, koef: null }])
})

test('Enter pindah ke baris bawah; baris yang hanya bernama tidak ikut disimpan', async () => {
  ;(api.simpanBackup as Mock).mockResolvedValue(undefined)
  tampil(['pengawas'])
  await userEvent.type(P(1), '4{Enter}')
  expect(P(2)).toHaveFocus()
  await userEvent.type(screen.getByLabelText(`Nama segmen 2 ${item.uraian}`), 'As 2')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan backup' }))
  expect((api.simpanBackup as Mock).mock.calls[0][3]).toHaveLength(1)
})

test('Salin ukuran dari RAB mengisi segmen dari backup volume RAB', async () => {
  segmen.data = [{ id: 'r1', rab_item_id: item.id, jenis: 'rencana', urutan: 1, label: 'B1', qty: 12.5, p: null, l: null, t: null, koef: null, rumus: '5 × 2,5' }]
  tampil(['pengawas'])
  await userEvent.click(screen.getByRole('button', { name: 'Salin ukuran dari RAB' }))
  expect(screen.getByLabelText(`Nama segmen 1 ${item.uraian}`)).toHaveValue('B1')
  expect(screen.getByLabelText(`Jumlah segmen 1 ${item.uraian}`)).toHaveValue('12,5')
  expect(screen.getByRole('button', { name: new RegExp(`^${item.uraian}`) })).toHaveTextContent('Sesuai')
})

test('foto bukti item: jumlahnya tampil dan bisa ditambah dari galeri', async () => {
  tampil(['pengawas'])
  const bukti = screen.getByRole('region', { name: 'Foto bukti item ini' })
  expect(bukti).toHaveTextContent('1 foto')
  await userEvent.click(within(bukti).getByRole('button', { name: 'Dari galeri' }))
  const d = screen.getByRole('dialog', { name: `Foto bukti ${item.uraian}` })
  await userEvent.click(within(d).getByRole('button', { name: /Foto f2, belum dipakai/ }))
  await userEvent.click(within(d).getByRole('button', { name: 'Pakai 1 foto' }))
  expect(pakaiItem).toHaveBeenCalledWith('p1', ['f2'], item.id, item.menu_id)
})

test('selain pengawas/TL hanya melihat', () => {
  segmen.data = [{ id: 's1', rab_item_id: item.id, jenis: 'realisasi', urutan: 1, label: 'A1', qty: 1, p: 3, l: 2, t: null, koef: null }]
  tampil(['admin'])
  expect(screen.queryByLabelText(/^Panjang segmen/)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Simpan backup' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Dari galeri' })).toBeNull()
  expect(screen.getByText('A1')).toBeInTheDocument()
  expect(screen.getByTestId('vol-realisasi')).toHaveTextContent(/^6 /)
})

test('ukuran "1.234,5" dibaca 1234,5; isian tak terbaca ditandai dan tidak bisa disimpan', async () => {
  tampil(['pengawas'])
  await userEvent.type(P(1), '1.234,5')
  expect(screen.getByTestId('vol-realisasi')).toHaveTextContent('1.234,5')
  const l = screen.getByLabelText(`Lebar segmen 1 ${item.uraian}`)
  await userEvent.type(l, '2x')
  expect(l).toHaveAttribute('aria-invalid', 'true')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan backup' }))
  expect(api.simpanBackup).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent(/belum benar/)
})

test('isian dikunci saat menyimpan, lalu muncul tautan ke CCO', async () => {
  let selesai!: () => void
  ;(api.simpanBackup as Mock).mockImplementation(() => new Promise<void>((r) => { selesai = r }))
  tampil(['pengawas'])
  await userEvent.type(P(1), '4')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan backup' }))
  expect(P(1)).toBeDisabled()
  selesai()
  expect(await screen.findByText('1 item tersimpan.')).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: 'Buka CCO' })).toHaveAttribute('href', '/proyek/p1/cco')
})
