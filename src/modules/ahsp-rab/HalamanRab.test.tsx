import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { HalamanRab } from './HalamanRab'
import * as api from './api-rab'
import { useJabatan } from '../tim/useJabatan'
import { useSesi } from '../../auth/useSesi'

vi.mock('./api-rab', () => ({
  useRab: vi.fn(), simpanPengaturan: vi.fn(), simpanMenu: vi.fn(), hapusMenu: vi.fn(),
  simpanItem: vi.fn(), hapusItem: vi.fn(), pindahUrutan: vi.fn(), sahkanRab: vi.fn(), bukaKembaliRab: vi.fn(),
}))
const AHSP_UJI = [
  { id: 'a1', kantor_id: 'k1', pustaka_id: 'pJabar', kode: 'A.1', uraian: 'Pasangan bata', satuan: 'm2', komponen: [] },
  { id: 'a2', kantor_id: 'k1', pustaka_id: 'pDki', kode: 'A.2', uraian: 'Pasangan bata DKI', satuan: 'm2', komponen: [] },
  { id: 'a3', kantor_id: 'k1', pustaka_id: 'pCustom', kode: 'C.1', uraian: 'Pasangan bata ekspos', satuan: 'm2', komponen: [] },
]
const pustakaAhsp = vi.hoisted(() => ({ q: { data: null, isLoading: false } as { data: unknown; isLoading: boolean } }))
const pustakaDt = vi.hoisted(() => ({ q: { data: [{ daerah: 'Wonogiri', tahun: 2026 }] } as { data: unknown } }))
vi.mock('./api-pustaka', () => ({
  useAhsp: () => pustakaAhsp.q,
  useDaerahTahun: () => pustakaDt.q,
  usePustaka: () => ({ data: [
    { id: 'pDki', kantor_id: 'k1', nama: 'HSPK DKI', jenis: 'acuan', dibuat_pada: '' },
    { id: 'pJabar', kantor_id: 'k1', nama: 'SE Jawa Barat', jenis: 'acuan', dibuat_pada: '' },
    { id: 'pCustom', kantor_id: 'k1', nama: 'Custom', jenis: 'custom', dibuat_pada: '' },
  ] }),
}))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: vi.fn() }))

const BATA: [string, string, string, number | null][] = [
  ['M.BATA', 'bahan', '70', 750], ['M.SEMEN', 'bahan', '11.5', 1300], ['M.PASIR', 'bahan', '0.043', 270000],
  ['L.PEKERJA', 'upah', '0.3', 105000], ['L.TUKANG', 'upah', '0.1', 120000],
  ['L.KEPALA', 'upah', '0.01', 130000], ['L.MANDOR', 'upah', '0.015', 135000],
]

function dataRab(o: { volume?: string; tanpaHarga?: string; pengaturan?: boolean; status?: 'draf' | 'disahkan' } = {}) {
  return {
    proyek: { id: 'p1', nama_sekolah: 'SDN 1 Merdeka', status_rab: o.status ?? 'draf' },
    pengaturan: o.pengaturan === false ? null : { proyek_id: 'p1', daerah: 'Wonogiri', tahun: 2026, pustaka_id: 'pJabar' },
    menu: [{ id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas', jumlah: 2, satuan: 'Ruang', dibuat_oleh: null }],
    item: [{ id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: 'a1', uraian: 'Pasangan bata', satuan: 'm2', volume: o.volume ?? '12.5', harga_manual: null, dibuat_oleh: null }],
    komponen: BATA.map(([kode, jenis, koef, harga]) => ({
      proyek_id: 'p1', rab_item_id: 'i1', sumber_daya_id: kode, kode, nama: kode, jenis, satuan: 'u', koefisien: koef,
      harga: kode === o.tanpaHarga ? null : harga, sumber: 'pustaka',
    })),
  }
}

function siapkan(o: Parameters<typeof dataRab>[0] & { jabatan?: string[]; tl?: boolean } = {}) {
  ;(api.useRab as Mock).mockReturnValue({ data: dataRab(o), isLoading: false, refetch: vi.fn() })
  ;(useJabatan as Mock).mockReturnValue(o.jabatan ?? ['perencana'])
  ;(useSesi as Mock).mockReturnValue({ pengguna: { id: 'u1', team_leader: o.tl ?? false }, status: 'masuk' })
  ;(api.simpanItem as Mock).mockResolvedValue(undefined)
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
  pustakaDt.q = { data: [{ daerah: 'Wonogiri', tahun: 2026 }] }
  pustakaAhsp.q = { data: AHSP_UJI, isLoading: false }
})

test('menampilkan menu, baris, harga satuan, jumlah, subtotal menu, dan total', () => {
  siapkan()
  tampil()
  expect(screen.getByText('Rehabilitasi · Ruang Kelas (2 Ruang)')).toBeInTheDocument()
  const baris = screen.getByRole('row', { name: /Pasangan bata/ })
  expect(within(baris).getByText('Rp 125.885')).toBeInTheDocument()
  expect(within(baris).getByText('Rp 1.573.563')).toBeInTheDocument()
  expect(screen.getByTestId('subtotal-m1')).toHaveTextContent('Rp 1.573.563')
  expect(screen.getByTestId('total-rab')).toHaveTextContent('Rp 1.573.563')
})

test('mengubah volume menjadi "12,5" mengirim "12.5" dan memperbarui jumlah', async () => {
  siapkan({ volume: '10' })
  tampil()
  const vol = screen.getByLabelText('Volume Pasangan bata')
  await userEvent.clear(vol)
  await userEvent.type(vol, '12,5')
  await userEvent.tab()
  await waitFor(() => expect(api.simpanItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'i1', volume: '12.5' })))
  expect(screen.getByTestId('total-rab')).toHaveTextContent('Rp 1.573.563')
})

test('baris dengan harga kurang ditandai dan total diberi peringatan', () => {
  siapkan({ tanpaHarga: 'M.SEMEN' })
  tampil()
  expect(screen.getByText('Harga belum ada: M.SEMEN')).toBeInTheDocument()
  expect(screen.getByText('Belum lengkap')).toBeInTheDocument()
})

test('memilih AHSP mengisi uraian dan satuan dari AHSP', async () => {
  siapkan()
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Tambah baris AHSP di Ruang Kelas' }))
  await userEvent.type(screen.getByLabelText('Cari AHSP'), 'bata')
  await userEvent.click(screen.getByRole('button', { name: /A\.1 Pasangan bata/ }))
  await waitFor(() =>
    expect(api.simpanItem).toHaveBeenCalledWith(expect.objectContaining({ ahsp_id: 'a1', uraian: 'Pasangan bata', satuan: 'm2', menu_id: 'm1', harga_manual: null })),
  )
})

test('tanpa pengaturan daerah/tahun, editor meminta memilihnya dulu', () => {
  siapkan({ pengaturan: false })
  tampil()
  expect(screen.getByText('Pilih daerah dan tahun harga untuk RAB ini.')).toBeInTheDocument()
  expect(screen.queryByTestId('total-rab')).not.toBeInTheDocument()
})

test('sebelum daerah dipilih, dijelaskan bahwa impor Excel tersedia sesudahnya', () => {
  siapkan({ pengaturan: false })
  tampil()
  expect(screen.getByText(/bisa diisi manual atau diimpor dari Excel/)).toBeInTheDocument()
})

test('daerah harga terisi otomatis begitu daftar daerah selesai dimuat', () => {
  siapkan({ pengaturan: false })
  pustakaDt.q = { data: undefined }
  const { rerender } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/proyek/p1/rab']}>
        <Routes><Route path="/proyek/:id/rab" element={<HalamanRab />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.getByLabelText('Daerah harga')).toHaveValue('')
  pustakaDt.q = { data: [{ daerah: 'Wonogiri', tahun: 2025 }] }
  rerender(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/proyek/p1/rab']}>
        <Routes><Route path="/proyek/:id/rab" element={<HalamanRab />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  expect(screen.getByLabelText('Daerah harga')).toHaveValue('Wonogiri')
  expect(screen.getByLabelText('Tahun')).toHaveValue('2025')
})

test('pustaka tanpa harga dasar: arahkan ke Pustaka AHSP untuk impor sumber daya', () => {
  siapkan({ pengaturan: false })
  pustakaDt.q = { data: [] }
  tampil()
  expect(screen.getByRole('link', { name: 'Pustaka AHSP' })).toHaveAttribute('href', '/pustaka')
})

test('tanpa hak kelola_rab, editor hanya-baca', () => {
  siapkan({ jabatan: ['pengawas'] })
  tampil()
  expect(screen.queryByLabelText('Volume Pasangan bata')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Tambah/ })).not.toBeInTheDocument()
  expect(screen.getByTestId('total-rab')).toHaveTextContent('Rp 1.573.563')
})

test('volume tak terbaca ditolak dengan pesan di bawah field', async () => {
  siapkan()
  tampil()
  const vol = screen.getByLabelText('Volume Pasangan bata')
  await userEvent.clear(vol)
  await userEvent.type(vol, '12,5,1')
  await userEvent.tab()
  expect(screen.getByText('Volume tidak terbaca')).toBeInTheDocument()
  expect(api.simpanItem).not.toHaveBeenCalled()
})

test('volume ketikan "2.125" (keypad HP bertitik) dibaca 2,125 bukan 2125', async () => {
  siapkan({ volume: '10' })
  tampil()
  const vol = screen.getByLabelText('Volume Pasangan bata')
  await userEvent.clear(vol)
  await userEvent.type(vol, '2.125')
  await userEvent.tab()
  await waitFor(() => expect(api.simpanItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'i1', volume: '2.125' })))
})

test('daerah/tahun harga bisa diubah selama draf (mis. membetulkan salah ketik)', async () => {
  siapkan()
  ;(api.simpanPengaturan as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Ubah daerah harga' }))
  const daerah = screen.getByLabelText('Daerah harga')
  expect(daerah).toHaveValue('Wonogiri')
  await userEvent.clear(daerah)
  await userEvent.type(daerah, 'Kab. Wonogiri')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(api.simpanPengaturan).toHaveBeenCalledWith('p1', 'Kab. Wonogiri', 2026, 'pJabar'))
  expect(screen.getByText('Pasangan bata')).toBeInTheDocument()
})

test('daerah harga tidak bisa diubah setelah RAB disahkan', () => {
  siapkan({ status: 'disahkan' })
  tampil()
  expect(screen.queryByRole('button', { name: 'Ubah daerah harga' })).not.toBeInTheDocument()
})

test('volume lebih dari 4 desimal dibulatkan sebelum dikirim', async () => {
  siapkan({ volume: '10' })
  tampil()
  const vol = screen.getByLabelText('Volume Pasangan bata')
  await userEvent.clear(vol)
  await userEvent.type(vol, '0,12345')
  await userEvent.tab()
  await waitFor(() => expect(api.simpanItem).toHaveBeenCalledWith(expect.objectContaining({ volume: '0.1235' })))
})

test('impor RAB menunggu pustaka AHSP termuat supaya kode tidak dianggap tak dikenal', () => {
  siapkan()
  const d = { ...(api.useRab as Mock)().data, menu: [], item: [], komponen: [] }
  ;(api.useRab as Mock).mockReturnValue({ data: d, isLoading: false, refetch: vi.fn() })
  pustakaAhsp.q = { data: undefined, isLoading: true }
  tampil()
  expect(screen.getByText('Memuat pustaka AHSP…')).toBeInTheDocument()
  expect(screen.queryByLabelText('Pilih file Excel RAB')).not.toBeInTheDocument()
  pustakaAhsp.q = { data: AHSP_UJI, isLoading: false }
})

test('pencarian AHSP hanya dari pustaka acuan proyek dan pustaka Custom', async () => {
  siapkan()
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Tambah baris AHSP di Ruang Kelas' }))
  await userEvent.type(screen.getByLabelText('Cari AHSP'), 'bata')
  expect(screen.getByRole('button', { name: /A\.1 Pasangan bata/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /C\.1 Pasangan bata ekspos/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /A\.2/ })).not.toBeInTheDocument()
})

test('pengaturan RAB baru memilih pustaka acuan', async () => {
  siapkan({ pengaturan: false })
  ;(api.simpanPengaturan as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.selectOptions(screen.getByLabelText('Pustaka acuan'), 'pDki')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(api.simpanPengaturan).toHaveBeenCalledWith('p1', 'Wonogiri', 2026, 'pDki'))
})

test('nama pustaka acuan tampil di kepala RAB', () => {
  siapkan()
  tampil()
  expect(screen.getByText(/Pustaka SE Jawa Barat/)).toBeInTheDocument()
})
