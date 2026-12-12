import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, type Mock } from 'vitest'
import { HalamanPustaka } from './HalamanPustaka'
import * as api from './api-pustaka'
import * as io from './excel-io'

vi.mock('./excel-io', () => ({ bacaSheet: vi.fn(), unduhTemplate: vi.fn() }))
vi.mock('./api-pustaka', () => ({
  useSumberDaya: vi.fn(),
  useHargaDasar: vi.fn(),
  useDaerahTahun: vi.fn(),
  useAhsp: vi.fn(),
  useBolehKelolaPustaka: vi.fn(),
  usePustaka: vi.fn(),
  buatPustaka: vi.fn(),
  simpanSumberDaya: vi.fn(),
  simpanHargaDasar: vi.fn(),
  simpanAhsp: vi.fn(),
  imporSumberDaya: vi.fn(),
  imporAhsp: vi.fn(),
}))

const sd = (id: string, kode: string, jenis: 'bahan' | 'upah', satuan: string) => ({
  id, kantor_id: 'k1', pustaka_id: 'pJabar', kode, nama: kode, jenis, satuan, dibuat_oleh: null, dibuat_pada: '',
})
const PUSTAKA = [
  { id: 'pJabar', kantor_id: 'k1', nama: 'SE 30/2025 Jawa Barat', jenis: 'acuan', dibuat_pada: '' },
  { id: 'pCustom', kantor_id: 'k1', nama: 'Custom', jenis: 'custom', dibuat_pada: '' },
]
const SD = [
  sd('b', 'M.BATA', 'bahan', 'bh'), sd('s', 'M.SEMEN', 'bahan', 'kg'), sd('p', 'M.PASIR', 'bahan', 'm3'),
  sd('l1', 'L.PEKERJA', 'upah', 'OH'), sd('l2', 'L.TUKANG', 'upah', 'OH'), sd('l3', 'L.KEPALA', 'upah', 'OH'), sd('l4', 'L.MANDOR', 'upah', 'OH'),
]
const HARGA: Record<string, number> = { b: 750, s: 1300, p: 270000, l1: 105000, l2: 120000, l3: 130000, l4: 135000 }
const KOEF: Record<string, string> = { b: '70', s: '11.5', p: '0.043', l1: '0.3', l2: '0.1', l3: '0.01', l4: '0.015' }
const AHSP = [{
  id: 'a1', kantor_id: 'k1', pustaka_id: 'pJabar', kode: 'A.1', uraian: 'Pasangan bata', satuan: 'm2', dibuat_oleh: null, dibuat_pada: '',
  komponen: Object.keys(KOEF).map((id) => ({ ahsp_id: 'a1', sumber_daya_id: id, koefisien: KOEF[id] })),
}]

function siapkan(o: { boleh?: boolean; tanpaHarga?: string } = {}) {
  ;(api.useSumberDaya as Mock).mockReturnValue({ data: SD, isLoading: false })
  ;(api.useDaerahTahun as Mock).mockReturnValue({ data: [{ daerah: 'Wonogiri', tahun: 2026 }], isLoading: false })
  ;(api.useHargaDasar as Mock).mockReturnValue({
    data: Object.keys(HARGA).filter((id) => id !== o.tanpaHarga).map((id) => ({ sumber_daya_id: id, daerah: 'Wonogiri', tahun: 2026, harga: HARGA[id] })),
    isLoading: false,
  })
  ;(api.useAhsp as Mock).mockReturnValue({ data: AHSP, isLoading: false })
  ;(api.useBolehKelolaPustaka as Mock).mockReturnValue(o.boleh ?? true)
  ;(api.usePustaka as Mock).mockReturnValue({ data: PUSTAKA, isLoading: false })
}

function tampil() {
  render(<QueryClientProvider client={new QueryClient()}><HalamanPustaka /></QueryClientProvider>)
}

beforeEach(() => vi.clearAllMocks())

test('tab AHSP menampilkan harga satuan hasil hitung untuk daerah/tahun terpilih', async () => {
  siapkan()
  tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'AHSP' }))
  const baris = screen.getByRole('row', { name: /A\.1/ })
  expect(within(baris).getByText('Rp 125.885')).toBeInTheDocument()
})

test('AHSP dengan harga kurang ditandai dan menyebut kodenya', async () => {
  siapkan({ tanpaHarga: 's' })
  tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'AHSP' }))
  expect(screen.getByText('Harga belum lengkap: M.SEMEN')).toBeInTheDocument()
})

test('impor Excel dengan galat menampilkan galat per baris dan tidak menyimpan', async () => {
  siapkan()
  ;(io.bacaSheet as Mock).mockResolvedValue([
    ['Kode AHSP', 'Uraian', 'Satuan', 'Kode Sumber Daya', 'Koefisien'],
    ['A.2', 'Plester', 'm2', 'M.SEMEN', '0,25'],
    ['A.2', '', '', 'X.99', '1'],
  ])
  tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'AHSP' }))
  await userEvent.upload(screen.getByLabelText('Pilih file Excel AHSP'), new File(['x'], 'ahsp.xlsx'))
  expect(await screen.findByText('Baris 3: Kode sumber daya X.99 tidak ada di pustaka')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Simpan hasil impor' })).not.toBeInTheDocument()
  expect(api.imporAhsp).not.toHaveBeenCalled()
})

test('impor Excel tanpa galat menampilkan pratinjau lalu menyimpan setelah konfirmasi', async () => {
  siapkan()
  ;(io.bacaSheet as Mock).mockResolvedValue([
    ['Kode AHSP', 'Uraian', 'Satuan', 'Kode Sumber Daya', 'Koefisien'],
    ['A.2', 'Plester', 'm2', 'M.SEMEN', '0,25'],
    ['A.3', 'Acian', 'm2', 'M.SEMEN', '0,1'],
  ])
  ;(api.imporAhsp as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'AHSP' }))
  await userEvent.upload(screen.getByLabelText('Pilih file Excel AHSP'), new File(['x'], 'ahsp.xlsx'))
  expect(await screen.findByText('2 AHSP siap diimpor')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Simpan hasil impor' }))
  await waitFor(() => expect(api.imporAhsp).toHaveBeenCalledTimes(1))
  expect((api.imporAhsp as Mock).mock.calls[0][0]).toHaveLength(2)
})

test('impor sumber daya menyimpan ke daerah dan tahun terpilih', async () => {
  siapkan()
  ;(io.bacaSheet as Mock).mockResolvedValue([['Kode', 'Uraian', 'Jenis', 'Satuan', 'Harga'], ['M.KAYU', 'Kayu', 'bahan', 'm3', '4.500.000']])
  ;(api.imporSumberDaya as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.upload(screen.getByLabelText('Pilih file Excel sumber daya'), new File(['x'], 'sd.xlsx'))
  await userEvent.click(await screen.findByRole('button', { name: 'Simpan hasil impor' }))
  await waitFor(() => expect(api.imporSumberDaya).toHaveBeenCalled())
  const [data, daerah, tahun, pustaka] = (api.imporSumberDaya as Mock).mock.calls[0]
  expect(pustaka).toBe('pJabar')
  expect(data[0]).toMatchObject({ kode: 'M.KAYU', harga: 4500000n })
  expect([daerah, tahun]).toEqual(['Wonogiri', 2026])
})

test('tanpa hak kelola, tombol tambah dan impor tidak tampil', () => {
  siapkan({ boleh: false })
  tampil()
  expect(screen.queryByLabelText('Pilih file Excel sumber daya')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Tambah/ })).not.toBeInTheDocument()
})

test('ganti daerah: kolom harga ikut daerah baru dan harga lama tidak tersimpan ke daerah baru', async () => {
  siapkan()
  ;(api.useHargaDasar as Mock).mockImplementation((daerah: string) => ({
    data: daerah === 'Wonogiri' ? [{ sumber_daya_id: 'b', daerah, tahun: 2026, harga: 750 }] : [],
    isLoading: false,
  }))
  ;(api.simpanHargaDasar as Mock).mockResolvedValue(undefined)
  tampil()
  const harga = screen.getByLabelText('Harga M.BATA')
  await userEvent.clear(harga)
  await userEvent.type(harga, '800')
  const daerah = screen.getByLabelText('Daerah harga')
  await userEvent.clear(daerah)
  await userEvent.type(daerah, 'Jakarta')
  expect(api.simpanHargaDasar).toHaveBeenCalledWith('b', 'Wonogiri', 2026, 800n)
  expect(screen.getByLabelText('Harga M.BATA')).toHaveValue('')
  await userEvent.click(screen.getByLabelText('Harga M.BATA'))
  await userEvent.tab()
  expect(api.simpanHargaDasar).not.toHaveBeenCalledWith('b', 'Jakarta', expect.anything(), expect.anything())
})

test('mengubah pustaka menyegarkan RAB yang sedang dibuka (supaya total konfirmasi tidak basi)', async () => {
  siapkan()
  ;(api.simpanHargaDasar as Mock).mockResolvedValue(undefined)
  const spy = vi.spyOn(QueryClient.prototype, 'invalidateQueries')
  tampil()
  const harga = screen.getByLabelText('Harga M.BATA')
  await userEvent.clear(harga)
  await userEvent.type(harga, '800')
  await userEvent.tab()
  await waitFor(() => expect(spy).toHaveBeenCalled())
  const pred = (spy.mock.calls.at(-1)![0] as unknown as { predicate: (q: { queryKey: unknown[] }) => boolean }).predicate
  expect(pred({ queryKey: ['rab', 'p1'] })).toBe(true)
  spy.mockRestore()
})

test('impor AHSP menyimpan ke pustaka yang sedang dipilih', async () => {
  siapkan()
  ;(io.bacaSheet as Mock).mockResolvedValue([
    ['Kode AHSP', 'Uraian', 'Satuan', 'Kode Sumber Daya', 'Koefisien'], ['B.1', 'Plester', 'm2', 'M.SEMEN', 5],
  ])
  ;(api.imporAhsp as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'AHSP' }))
  await userEvent.upload(screen.getByLabelText('Pilih file Excel AHSP'), new File(['x'], 'a.xlsx'))
  await userEvent.click(await screen.findByRole('button', { name: 'Simpan hasil impor' }))
  await waitFor(() => expect(api.imporAhsp).toHaveBeenCalled())
  expect((api.imporAhsp as Mock).mock.calls[0][1]).toBe('pJabar')
})

test('pustaka Custom hanya menampilkan AHSP miliknya', async () => {
  siapkan()
  tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'AHSP' }))
  expect(screen.getByRole('row', { name: /A\.1/ })).toBeInTheDocument()
  await userEvent.selectOptions(screen.getByLabelText('Pustaka'), 'pCustom')
  expect(screen.queryByRole('row', { name: /A\.1/ })).not.toBeInTheDocument()
})

test('AHSP baru di pustaka Custom memakai sumber daya pustaka acuan (dirujuk dengan id)', async () => {
  siapkan()
  ;(api.simpanAhsp as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.selectOptions(screen.getByLabelText('Pustaka'), 'pCustom')
  await userEvent.click(screen.getByRole('tab', { name: 'AHSP' }))
  await userEvent.click(screen.getByRole('button', { name: 'Tambah AHSP' }))
  await userEvent.type(screen.getByLabelText('Kode'), 'C.01')
  await userEvent.type(screen.getByLabelText('Uraian'), 'Pekerjaan khusus')
  await userEvent.type(screen.getByLabelText('Satuan'), 'ls')
  await userEvent.selectOptions(screen.getByLabelText('Sumber daya'), 's')
  await userEvent.type(screen.getByLabelText('Koefisien'), '2')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan AHSP' }))
  await waitFor(() => expect(api.simpanAhsp).toHaveBeenCalled())
  const [a, pustaka] = (api.simpanAhsp as Mock).mock.calls[0]
  expect(pustaka).toBe('pCustom')
  expect(a.komponen).toEqual([{ sumber_daya_id: 's', koefisien: '2' }])
})

test('membuat pustaka acuan baru', async () => {
  siapkan()
  ;(api.buatPustaka as Mock).mockResolvedValue({ ...PUSTAKA[0], id: 'pDki', nama: 'HSPK DKI 2025' })
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Pustaka acuan baru' }))
  await userEvent.type(screen.getByLabelText('Nama pustaka acuan'), 'HSPK DKI 2025')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan pustaka' }))
  await waitFor(() => expect(api.buatPustaka).toHaveBeenCalledWith('k1', 'HSPK DKI 2025'))
})
