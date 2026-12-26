import { harusMengarahkan } from '../../test-arahan'
import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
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
  ubahSumberDaya: vi.fn(),
  hapusSumberDaya: vi.fn(),
  gabungSumberDaya: vi.fn(),
  simpanHargaDasar: vi.fn(),
  simpanAhsp: vi.fn(),
  imporSumberDaya: vi.fn(),
  imporAhsp: vi.fn(),
  daftarAhsp: vi.fn(),
  daftarSumberDaya: vi.fn(),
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

function tampil(path = '/pustaka/pJabar') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes><Route path="/pustaka" element={<HalamanPustaka />} /><Route path="/pustaka/:pustakaId" element={<HalamanPustaka />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => vi.clearAllMocks())

test('tab AHSP menampilkan harga satuan hasil hitung untuk daerah/tahun terpilih', async () => {
  siapkan()
  tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'Analisa' }))
  const baris = screen.getByRole('row', { name: /A\.1/ })
  expect(within(baris).getByText('125.885,00')).toBeInTheDocument()
})

test('AHSP dengan harga kurang ditandai dan menyebut kodenya', async () => {
  siapkan({ tanpaHarga: 's' })
  tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'Analisa' }))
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
  await userEvent.click(screen.getByRole('tab', { name: 'Analisa' }))
  await userEvent.upload(screen.getByLabelText('Pilih file Excel analisa'), new File(['x'], 'ahsp.xlsx'))
  expect(await screen.findByText('Baris 3: Kode harga dasar X.99 tidak ada di web')).toBeInTheDocument()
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
  await userEvent.click(screen.getByRole('tab', { name: 'Analisa' }))
  await userEvent.upload(screen.getByLabelText('Pilih file Excel analisa'), new File(['x'], 'ahsp.xlsx'))
  expect(await screen.findByText('2 analisa siap diimpor')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Simpan hasil impor' }))
  await waitFor(() => expect(api.imporAhsp).toHaveBeenCalledTimes(1))
  expect((api.imporAhsp as Mock).mock.calls[0][0]).toHaveLength(2)
})

test('impor sumber daya menyimpan ke daerah dan tahun terpilih', async () => {
  siapkan()
  ;(io.bacaSheet as Mock).mockResolvedValue([['Kode', 'Uraian', 'Jenis', 'Satuan', 'Harga'], ['M.KAYU', 'Kayu', 'bahan', 'm3', '4.500.000']])
  ;(api.imporSumberDaya as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.upload(screen.getByLabelText('Pilih file Excel harga dasar'), new File(['x'], 'sd.xlsx'))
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
  expect(screen.queryByLabelText('Pilih file Excel harga dasar')).not.toBeInTheDocument()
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
  await userEvent.click(screen.getByRole('tab', { name: 'Analisa' }))
  await userEvent.upload(screen.getByLabelText('Pilih file Excel analisa'), new File(['x'], 'a.xlsx'))
  await userEvent.click(await screen.findByRole('button', { name: 'Simpan hasil impor' }))
  await waitFor(() => expect(api.imporAhsp).toHaveBeenCalled())
  expect((api.imporAhsp as Mock).mock.calls[0][1]).toBe('pJabar')
})

test('membuka Pustaka AHSP menampilkan daftar set dulu; isi baru tampil setelah set diklik', async () => {
  siapkan()
  tampil('/pustaka')
  expect(screen.queryByRole('table')).toBeNull()
  const set = screen.getByRole('link', { name: /SE 30\/2025 Jawa Barat/ })
  expect(set).toHaveTextContent('1 analisa')
  expect(set).toHaveTextContent('7 harga dasar')
  expect(screen.getByRole('link', { name: /Custom/ })).toHaveTextContent('0 analisa')
  await userEvent.click(set)
  expect(screen.getByRole('heading', { name: 'SE 30/2025 Jawa Barat' })).toBeInTheDocument()
  expect(screen.getByRole('table')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Semua analisa' }))
  expect(screen.getByRole('link', { name: /Custom/ })).toBeInTheDocument()
})

test('pustaka Custom hanya menampilkan AHSP miliknya', async () => {
  siapkan()
  tampil('/pustaka/pJabar')
  await userEvent.click(screen.getByRole('tab', { name: 'Analisa' }))
  expect(screen.getByRole('row', { name: /A\.1/ })).toBeInTheDocument()
})

test('pustaka Custom tidak menampilkan AHSP acuan', async () => {
  siapkan()
  tampil('/pustaka/pCustom')
  await userEvent.click(screen.getByRole('tab', { name: 'Analisa' }))
  expect(screen.queryByRole('row', { name: /A\.1/ })).not.toBeInTheDocument()
})

test('AHSP baru di pustaka Custom: jendela analisa A–F, sumber daya acuan dirujuk dengan id, O&P maks 10%', async () => {
  siapkan()
  ;(api.simpanAhsp as Mock).mockResolvedValue(undefined)
  ;(api.daftarSumberDaya as Mock).mockResolvedValue(SD)
  ;(api.daftarAhsp as Mock).mockResolvedValueOnce(AHSP).mockResolvedValue([...AHSP, { ...AHSP[0], id: 'a9', pustaka_id: 'pCustom', kode: 'KST-0001', komponen: [] }])
  tampil('/pustaka/pCustom')
  await userEvent.click(screen.getByRole('tab', { name: 'Analisa' }))
  await userEvent.click(screen.getByRole('button', { name: 'Tambah analisa' }))
  const d = screen.getByRole('dialog', { name: 'Analisa baru' })
  expect(within(d).queryByLabelText('Kode')).toBeNull()
  expect(within(d).getByText('KST-0001')).toBeInTheDocument()
  await userEvent.type(within(d).getByLabelText('Uraian analisa'), 'Pekerjaan khusus')
  await userEvent.selectOptions(within(d).getByLabelText('Satuan analisa'), 'ls')
  await userEvent.type(within(d).getByLabelText('Cari material'), 'semen')
  await userEvent.click(within(d).getByRole('button', { name: /^M\.SEMEN M\.SEMEN/ }))
  await userEvent.type(within(d).getByLabelText('Koefisien M.SEMEN'), '2')
  const op = within(d).getByLabelText('Overhead dan keuntungan (%)')
  await userEvent.clear(op)
  await userEvent.type(op, '12')
  expect(within(d).getByText('Isi 0 sampai 10')).toBeInTheDocument()
  await harusMengarahkan(within(d).getByRole('button', { name: 'Simpan analisa' }), 'Overhead dan keuntungan diisi 0 sampai 10', () => op)
  await userEvent.clear(op)
  await userEvent.type(op, '10')
  expect(within(d).getByTestId('analisa-E')).toHaveTextContent('260,00')
  expect(within(d).getByTestId('analisa-F')).toHaveTextContent('2.860,00')
  await userEvent.click(within(d).getByRole('button', { name: 'Simpan analisa' }))
  await waitFor(() => expect(api.simpanAhsp).toHaveBeenCalled())
  const [a, pustaka] = (api.simpanAhsp as Mock).mock.calls[0]
  expect(pustaka).toBe('pCustom')
  expect(a).toMatchObject({ kode: 'KST-0001', uraian: 'Pekerjaan khusus', satuan: 'ls', overhead_persen: 10, komponen: [{ sumber_daya_id: 's', koefisien: '2' }] })
})

test('tab AHSP: kolom O&P dan harga satuan F; rincian A–F saat baris dibuka', async () => {
  siapkan()
  ;(api.useAhsp as Mock).mockReturnValue({ data: [{ ...AHSP[0], overhead_persen: '10.00' }], isLoading: false })
  tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'Analisa' }))
  const baris = screen.getByRole('row', { name: /A\.1/ })
  expect(within(baris).getByText('10%')).toBeInTheDocument()
  expect(within(baris).getByText('138.474,00')).toBeInTheDocument()
  await userEvent.click(baris)
  const t = screen.getByRole('table', { name: 'Analisa A.1' })
  expect(within(t).getByRole('row', { name: /^A Tenaga kerja/ })).toBeInTheDocument()
  expect(within(t).getByRole('row', { name: /^B Material/ })).toBeInTheDocument()
  expect(within(t).getByRole('row', { name: /^D Jumlah/ })).toHaveTextContent('125.885')
  expect(within(t).getByRole('row', { name: /^E Overhead dan keuntungan % 10/ })).toHaveTextContent('12.589,00')
  expect(within(t).getByRole('row', { name: /^F Harga satuan/ })).toHaveTextContent('138.474')
})

test('Ubah AHSP membuka jendela analisa berisi komponen lama; kode tetap', async () => {
  siapkan()
  ;(api.simpanAhsp as Mock).mockResolvedValue(undefined)
  ;(api.daftarSumberDaya as Mock).mockResolvedValue(SD)
  ;(api.daftarAhsp as Mock).mockResolvedValue(AHSP)
  tampil()
  await userEvent.click(screen.getByRole('tab', { name: 'Analisa' }))
  await userEvent.click(screen.getByRole('row', { name: /A\.1/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Ubah analisa' }))
  const d = screen.getByRole('dialog', { name: 'Ubah analisa' })
  expect(within(d).getByLabelText('Kode')).toHaveAttribute('readonly')
  expect(within(d).getByLabelText('Koefisien L.PEKERJA')).toHaveValue('0,3')
  await userEvent.click(within(d).getByRole('button', { name: 'Simpan analisa' }))
  await waitFor(() => expect(api.simpanAhsp).toHaveBeenCalled())
  const [a, pustaka] = (api.simpanAhsp as Mock).mock.calls[0]
  expect(pustaka).toBe('pJabar')
  expect(a).toMatchObject({ kode: 'A.1', overhead_persen: 0 })
  expect(a.komponen).toHaveLength(7)
})

test('membuat pustaka acuan baru', async () => {
  siapkan()
  ;(api.buatPustaka as Mock).mockResolvedValue({ ...PUSTAKA[0], id: 'pDki', nama: 'HSPK DKI 2025' })
  tampil('/pustaka')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah kumpulan analisa resmi' }))
  await userEvent.type(screen.getByLabelText('Nama kumpulan analisa resmi'), 'HSPK DKI 2025')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(api.buatPustaka).toHaveBeenCalledWith('k1', 'HSPK DKI 2025'))
})

describe('Material dan Upah (bug report Morte)', () => {
  const SD_KAT = [
    { ...sd('l1', 'L.01', 'upah', 'OH'), nama: 'Pekerja' },
    { ...sd('b', 'M.01', 'bahan', 'bh'), nama: 'Bata merah', kategori: 'Pasangan & perekat' },
    { ...sd('s', 'M.02', 'bahan', 'kg'), nama: 'Semen PC', kategori: 'Pasangan & perekat' },
    { ...sd('k', 'M.03', 'bahan', 'm2'), nama: 'Keramik 30x30', kategori: 'Penutup lantai' },
  ]
  const siapkanKat = () => { siapkan(); (api.useSumberDaya as Mock).mockReturnValue({ data: SD_KAT, isLoading: false }) }

  test('tab bernama Harga dasar; daftar dikelompokkan per kategori dengan jumlah item', () => {
    siapkanKat()
    tampil()
    expect(screen.getByRole('tab', { name: 'Harga dasar' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('row', { name: /^Upah tenaga kerja · 1 item/ })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /^Pasangan & perekat · 2 item/ })).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /^Penutup lantai · 1 item/ })).toBeInTheDocument()
  })

  test('saring jenis dan kategori', async () => {
    siapkanKat()
    tampil()
    await userEvent.click(screen.getByRole('radio', { name: 'Upah' }))
    expect(screen.getByRole('row', { name: /Pekerja/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /Bata merah/ })).toBeNull()
    await userEvent.click(screen.getByRole('radio', { name: 'Semua' }))
    await userEvent.selectOptions(screen.getByLabelText('Kategori'), 'Penutup lantai')
    expect(screen.getByRole('row', { name: /Keramik 30x30/ })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: /Semen PC/ })).toBeNull()
  })

  test('tambah item di kategori: jenis, kategori, dan kode berikutnya terisi; tersimpan dengan kategori', async () => {
    siapkanKat()
    ;(api.imporSumberDaya as Mock).mockResolvedValue(undefined)
    tampil()
    await userEvent.click(screen.getByRole('button', { name: 'Tambah di Pasangan & perekat' }))
    expect(screen.getByLabelText('Jenis')).toHaveValue('bahan')
    expect(screen.getByLabelText('Kategori item')).toHaveValue('Pasangan & perekat')
    expect(screen.getByLabelText('Kode')).toHaveValue('M.04')
    await userEvent.type(screen.getByLabelText('Uraian'), 'Pasir pasang')
    await userEvent.selectOptions(screen.getByLabelText('Satuan'), 'm3')
    await userEvent.type(screen.getByLabelText('Harga dasar', { selector: 'input' }), '270.000')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan item' }))
    await waitFor(() => expect(api.imporSumberDaya).toHaveBeenCalledWith(
      [{ kode: 'M.04', nama: 'Pasir pasang', jenis: 'bahan', satuan: 'm3', harga: 270000n, kategori: 'Pasangan & perekat' }], 'Wonogiri', 2026, 'pJabar'))
  })
})

describe('Merapikan harga dasar', () => {
  const custom = (id: string, kode: string, nama: string, u: object = {}) => ({ ...sd(id, kode, 'bahan', 'kg'), pustaka_id: 'pCustom', nama, kategori: null, ...u })
  const ISI = [custom('c1', 'M.01', 'Semen'), custom('c2', 'SDK-0001', 'Macan'), custom('c3', 'M.02', 'Cat tembok'), { ...sd('r1', 'M.0100', 'bahan', 'kg'), nama: 'Semen', kategori: null }]
  const siapkanIsi = () => {
    siapkan()
    ;(api.useSumberDaya as Mock).mockReturnValue({ data: ISI, isLoading: false })
    ;(api.useHargaDasar as Mock).mockReturnValue({ data: ISI.map((x) => ({ sumber_daya_id: x.id, daerah: 'Wonogiri', tahun: 2026, harga: x.id === 'r1' ? 1300 : 1000 })), isLoading: false })
    ;(api.useAhsp as Mock).mockReturnValue({ data: [{ ...AHSP[0], pustaka_id: 'pCustom', komponen: [{ ahsp_id: 'a1', sumber_daya_id: 'c1', koefisien: '2' }] }], isLoading: false })
    ;(api.ubahSumberDaya as Mock).mockResolvedValue(undefined)
  }
  const seret = async (baris: HTMLElement) => {
    const e = createEvent.dragStart(baris)
    Object.defineProperty(e, 'dataTransfer', { value: { setData: vi.fn(), effectAllowed: '' } })
    fireEvent(baris, e)
    return screen.findByRole('group', { name: 'Pindahkan ke kategori' })
  }

  test('baris digeser ke kategori yang tampil maupun yang belum punya isi', async () => {
    siapkanIsi()
    tampil('/pustaka/pCustom')
    await seret(screen.getByRole('row', { name: 'SDK-0001 Macan' }))
    fireEvent.drop(screen.getByRole('row', { name: /^Cat dan pelapis ·/ }))
    await waitFor(() => expect(api.ubahSumberDaya).toHaveBeenCalledWith('c2', { kategori: 'Cat dan pelapis' }))
    const papan = await seret(screen.getByRole('row', { name: 'M.01 Semen' }))
    fireEvent.drop(within(papan).getByText('Besi dan baja'))
    await waitFor(() => expect(api.ubahSumberDaya).toHaveBeenCalledWith('c1', { kategori: 'Besi dan baja' }))
    expect(screen.queryByRole('group', { name: 'Pindahkan ke kategori' })).toBeNull()
  })

  test('klik kanan: pindah kategori, dan hapus terkunci untuk yang masih dipakai analisa', async () => {
    siapkanIsi()
    tampil('/pustaka/pCustom')
    fireEvent.contextMenu(screen.getByRole('row', { name: 'SDK-0001 Macan' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Pindah kategori' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Besi dan baja' }))
    await waitFor(() => expect(api.ubahSumberDaya).toHaveBeenCalledWith('c2', { kategori: 'Besi dan baja' }))
    fireEvent.contextMenu(screen.getByRole('row', { name: /^Cat dan pelapis ·/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Tambah item di Cat dan pelapis' }))
    expect(screen.getByLabelText('Kategori item')).toHaveValue('Cat dan pelapis')
  })

  test('hapus banyak melewati yang masih dipakai analisa', async () => {
    siapkanIsi()
    const semua = (api.useAhsp as Mock)().data
    ;(api.useAhsp as Mock).mockReturnValue({ data: [...semua, { id: 'ax', kantor_id: 'k1', pustaka_id: 'pCustom', kode: 'X', uraian: 'Pakai semen', satuan: 'm2', komponen: [{ ahsp_id: 'ax', sumber_daya_id: 'c1', koefisien: '1' }] }], isLoading: false })
    const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
    ;(api.hapusSumberDaya as Mock).mockResolvedValue(undefined)
    tampil('/pustaka/pCustom')
    for (const n of ['M.01 Semen', 'SDK-0001 Macan']) fireEvent.click(within(screen.getByRole('row', { name: n })).getByText(n.split(' ')[1]), { ctrlKey: true })
    await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Hapus' }))
    expect(konfirmasi.mock.calls[0][0]).toContain('Hapus 1 item')
    expect(konfirmasi.mock.calls[0][0]).toContain('1 item lain dilewati')
    await waitFor(() => expect(api.hapusSumberDaya).toHaveBeenCalledTimes(1))
    expect(api.hapusSumberDaya).toHaveBeenCalledWith('c2')
    konfirmasi.mockRestore()
  })

  test('gagal menggeser: pesan tampil dan baris kembali ke kategori semula', async () => {
    siapkanIsi()
    ;(api.ubahSumberDaya as Mock).mockRejectedValue(new Error('Tidak tersimpan'))
    tampil('/pustaka/pCustom')
    await seret(screen.getByRole('row', { name: 'SDK-0001 Macan' }))
    fireEvent.drop(screen.getByRole('row', { name: /^Cat dan pelapis ·/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Tidak tersimpan')
    expect(screen.getByRole('row', { name: /^Material lain-lain · 1 item/ })).toBeInTheDocument()
  })

  test('tanpa hak kelola: baris tidak bisa digeser atau diubah', () => {
    siapkanIsi()
    ;(api.useBolehKelolaPustaka as Mock).mockReturnValue(false)
    tampil('/pustaka/pCustom')
    expect(screen.getByRole('row', { name: 'M.01 Semen' })).not.toHaveAttribute('draggable')
    expect(screen.queryByRole('button', { name: /^Ubah/ })).toBeNull()
  })

  test('yang perlu dirapikan ditandai dan bisa disaring', async () => {
    siapkanIsi()
    tampil('/pustaka/pCustom')
    expect(within(screen.getByRole('row', { name: 'M.01 Semen' })).getByText('Mirip M.0100')).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: 'SDK-0001 Macan' })).getByText('Belum ada kategori')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Lihat yang perlu dirapikan' }))
    expect(screen.queryByRole('row', { name: 'M.02 Cat tembok' })).toBeNull()
  })

  test('gabung: jelas analisa dan harga yang berubah; yang dipakai tidak bisa dihapus', async () => {
    siapkanIsi()
    ;(api.gabungSumberDaya as Mock).mockResolvedValue(undefined)
    tampil('/pustaka/pCustom')
    await userEvent.click(screen.getByRole('button', { name: 'Ubah M.01 Semen' }))
    const d = screen.getByRole('dialog', { name: 'Ubah M.01' })
    await harusMengarahkan(within(d).getByRole('button', { name: 'Hapus' }), /dipakai/i)
    expect(api.hapusSumberDaya).not.toHaveBeenCalled()
    await userEvent.click(within(d).getByRole('button', { name: 'Gabungkan dengan yang lain' }))
    await userEvent.click(within(d).getByRole('button', { name: /^Semen M\.0100/ }))
    expect(d).toHaveTextContent('1 analisa yang memakai Semen beralih ke M.0100 Semen')
    expect(d).toHaveTextContent('Rp 1.000,00 menjadi Rp 1.300,00')
    await userEvent.click(within(d).getByRole('button', { name: 'Gabungkan' }))
    await waitFor(() => expect(api.gabungSumberDaya).toHaveBeenCalledWith('c1', 'r1'))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  test('ubah nama dan kategori; hapus yang tidak dipakai setelah konfirmasi', async () => {
    siapkanIsi()
    tampil('/pustaka/pCustom')
    await userEvent.click(screen.getByRole('button', { name: 'Ubah SDK-0001 Macan' }))
    const nama = screen.getByLabelText('Uraian')
    await userEvent.clear(nama)
    await userEvent.type(nama, 'kayu  kamper')
    await userEvent.selectOptions(within(screen.getByRole('dialog')).getByLabelText('Kategori'), 'Kayu dan bekisting')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(api.ubahSumberDaya).toHaveBeenCalledWith('c2', { nama: 'Kayu kamper', satuan: 'kg', kategori: 'Kayu dan bekisting' }))
    const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: 'Ubah SDK-0001 Macan' }))
    await userEvent.click(screen.getByRole('button', { name: 'Hapus' }))
    await waitFor(() => expect(api.hapusSumberDaya).toHaveBeenCalledWith('c2'))
    konfirmasi.mockRestore()
  })

  test('kumpulan resmi: hanya kategori yang bisa diubah', async () => {
    siapkanIsi()
    tampil('/pustaka/pJabar')
    await userEvent.click(screen.getByRole('button', { name: 'Ubah M.0100 Semen' }))
    expect(screen.getByLabelText('Uraian')).toHaveAttribute('readonly')
    expect(screen.queryByRole('button', { name: 'Hapus' })).toBeNull()
    await userEvent.selectOptions(within(screen.getByRole('dialog')).getByLabelText('Kategori'), 'Plafon')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(api.ubahSumberDaya).toHaveBeenCalledWith('r1', { kategori: 'Plafon' }))
  })

  test('tambah item: kategori ditebak dari nama; nama mirip harus dipastikan dulu', async () => {
    siapkanIsi()
    ;(api.imporSumberDaya as Mock).mockResolvedValue(undefined)
    tampil('/pustaka/pCustom')
    await userEvent.click(screen.getByRole('button', { name: 'Tambah item' }))
    await userEvent.type(screen.getByLabelText('Uraian'), 'semen putih')
    expect(screen.getByLabelText('Kategori item')).toHaveValue('Semen dan agregat')
    await userEvent.selectOptions(screen.getByLabelText('Satuan'), 'kg')
    await userEvent.type(screen.getByLabelText('Harga dasar', { selector: 'input' }), '3000')
    await harusMengarahkan(screen.getByRole('button', { name: 'Simpan item' }), /mirip/)
    expect(api.imporSumberDaya).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Tetap buat baru' }))
    await userEvent.click(screen.getByRole('button', { name: 'Simpan item' }))
    await waitFor(() => expect((api.imporSumberDaya as Mock).mock.calls[0][0]).toEqual([{ kode: 'M.03', nama: 'Semen putih', jenis: 'bahan', satuan: 'kg', harga: 3000n, kategori: 'Semen dan agregat' }]))
  })
})
