import { harusMengarahkan } from '../../test-arahan'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { S, simBaru, type Sim } from '../../../tests/web/sim-server'
import { HalamanPustaka } from './HalamanPustaka'

vi.mock('./api-rab', async () => ({ ...(await import('../../../tests/web/sim-server')).apiRab }))
vi.mock('../tim/useJabatan', async () => ({ useJabatan: (await import('../../../tests/web/sim-server')).apiLain.useJabatan }))
vi.mock('../../auth/useSesi', async () => ({ useSesi: (await import('../../../tests/web/sim-server')).apiLain.useSesi }))
vi.mock('./api-pustaka', async () => ({ ...(await import('../../../tests/web/sim-server')).apiPustaka, useBolehKelolaPustaka: () => false }))

const ruang = (id: string, urutan: number, nama: string) => ({ id, proyek_id: 'p1', urutan, kategori: 'rehabilitasi', nama, jumlah: 1, satuan: 'Ruang', judul_draf: [] })
const item = (id: string, menu_id: string, uraian: string, ahsp_id: string | null) =>
  ({ id, proyek_id: 'p1', menu_id, urutan: 1, ahsp_id, uraian, satuan: 'm2', volume: '20', harga_manual: ahsp_id ? null : 0, kelompok: 'Pekerjaan plafon' })

function tampil(o: Partial<Sim>, url = '/proyek/p1/analisa') {
  S.sim = simBaru(o)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[url]}>
        <Routes><Route path="/proyek/:id/analisa" element={<HalamanPustaka />} /><Route path="/pustaka" element={<HalamanPustaka />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('tab analisa proyek langsung menampilkan analisa terpakai dengan harga RAB; rinciannya dibuka di baris', async () => {
  tampil({ menu: [ruang('m1', 1, 'Kelas 1'), ruang('m2', 2, 'Kelas 2')], item: [item('i1', 'm1', 'Plafon kelas', 'aPlafon'), item('i2', 'm2', 'Plafon selasar', 'aPlafon'), item('i3', 'm2', 'Papan nama', null)] })
  const t = await screen.findByRole('table', { name: 'Analisa yang dipakai di RAB' })
  const baris = within(t).getByRole('row', { name: 'Pasang plafon gypsum' })
  expect(baris).toHaveTextContent('A.4.4')
  expect(baris).toHaveTextContent('Resmi')
  expect(baris).toHaveTextContent('2 pekerjaan')
  expect(baris).toHaveTextContent('72.250,00')
  expect(screen.getByText('1 pekerjaan belum ada analisa')).toBeInTheDocument()
  await userEvent.click(within(baris).getByRole('button', { name: 'Pasang plafon gypsum' }))
  expect(screen.getByText('Plafon selasar')).toHaveTextContent('Plafon selasar (Kelas 2)')
  expect(screen.getByRole('table', { name: 'Analisa Pasang plafon gypsum' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Semua kumpulan analisa' })).toBeInTheDocument()
})

test('RAB tanpa analisa: diberi tahu cara memilihnya', async () => {
  tampil({ menu: [], item: [] })
  expect(await screen.findByText(/Belum ada analisa yang dipakai/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Buka RAB' })).toHaveAttribute('href', '/proyek/p1/rab')
})

test('master analisa di menu utama tidak menampilkan daftar terpakai', async () => {
  tampil({}, '/pustaka')
  expect(await screen.findByRole('heading', { name: 'Master Analisa & Harga Satuan' })).toBeInTheDocument()
  expect(screen.queryByText('Dipakai di RAB')).toBeNull()
})

const duaPekerjaan = () => ({ menu: [ruang('m1', 1, 'Kelas 1')], item: [item('i1', 'm1', 'Plafon kelas', 'aPlafon'), item('i2', 'm1', 'Plafon selasar', 'aPlafon'), item('i3', 'm1', 'Papan nama', null)] })
const bukaUbah = async (nama: string) => {
  await userEvent.click(await screen.findByRole('button', { name: nama }))
  await userEvent.click(screen.getByRole('button', { name: 'Ubah analisa' }))
  return within(await screen.findByRole('dialog', { name: 'Ubah analisa' }))
}
const pakai = () => S.sim.item.map((i) => i.ahsp_id)

test('ubah analisa resmi dikonfirmasi dulu; batal tidak membuka jendelanya', async () => {
  const tanya = vi.spyOn(window, 'confirm').mockReturnValue(false)
  tampil(duaPekerjaan())
  await userEvent.click(await screen.findByRole('button', { name: 'Pasang plafon gypsum' }))
  await userEvent.click(screen.getByRole('button', { name: 'Ubah analisa' }))
  expect(tanya).toHaveBeenCalledWith(expect.stringMatching(/^Jadikan A\.4\.4 analisa custom\?/))
  expect(screen.queryByRole('dialog')).toBeNull()
  tanya.mockRestore()
})

test('ubah analisa resmi: yang resmi tetap, salinan customnya menggantikan di semua pekerjaan RAB ini', async () => {
  const tanya = vi.spyOn(window, 'confirm').mockReturnValue(true)
  tampil(duaPekerjaan())
  const d = await bukaUbah('Pasang plafon gypsum')
  const koef = await d.findByLabelText('Koefisien Papan gypsum')
  expect(koef).toHaveValue('0,35')
  // Belum ada yang diubah: tidak membuat salinan yang sama persis
  await harusMengarahkan(d.getByRole('button', { name: 'Simpan dan pakai di RAB' }), /Belum ada yang diubah/)
  expect(S.sim.ahsp.some((a) => a.pustaka_id === 'pCustom')).toBe(false)
  await userEvent.clear(koef)
  await userEvent.type(koef, '0,4')
  await userEvent.click(d.getByRole('button', { name: 'Simpan dan pakai di RAB' }))
  await waitFor(() => expect(pakai()[0]).not.toBe('aPlafon'))
  const baru = S.sim.ahsp.find((a) => a.pustaka_id === 'pCustom')!
  expect(pakai()).toEqual([baru.id, baru.id, null])
  expect(S.sim.ahsp.find((a) => a.id === 'aPlafon')!.komponen[2].koefisien).toBe('0.35')
  expect(await screen.findByText(baru.kode)).toBeInTheDocument()
  // 10.000 + 29.000 + 0,4 x 95.000
  expect(within(screen.getByRole('table', { name: 'Analisa yang dipakai di RAB' })).getByRole('row', { name: 'Pasang plafon gypsum' })).toHaveTextContent('77.000,00')
  tanya.mockRestore()
})

test('ubah analisa custom: berubah di tempat, satuan pekerjaannya ikut', async () => {
  const ahsp = simBaru().ahsp.map((a) => ({ ...a, pustaka_id: 'pCustom', kode: 'PLF-0001' }))
  const tanya = vi.spyOn(window, 'confirm')
  tampil({ ...duaPekerjaan(), ahsp })
  const d = await bukaUbah('Pasang plafon gypsum')
  expect(tanya).not.toHaveBeenCalled()
  expect(d.getByText(/ikut ke RAB proyek lain/)).toBeInTheDocument()
  await d.findByLabelText('Koefisien Pekerja')
  await userEvent.selectOptions(d.getByLabelText('Satuan analisa'), 'm1')
  await userEvent.click(d.getByRole('button', { name: 'Simpan analisa' }))
  await waitFor(() => expect(S.sim.item.map((i) => i.satuan)).toEqual(['m1', 'm1', 'm2']))
  expect(S.sim.ahsp).toHaveLength(1)
  expect(pakai()).toEqual(['aPlafon', 'aPlafon', null])
})

test('tambah analisa: langsung dipakai di pekerjaan yang dipilih', async () => {
  tampil(duaPekerjaan())
  await userEvent.click(await screen.findByRole('button', { name: 'Tambah analisa' }))
  const d = within(await screen.findByRole('dialog', { name: 'Analisa baru' }))
  expect(d.getByRole('button', { name: 'Simpan analisa' })).toBeInTheDocument()
  await userEvent.selectOptions(d.getByLabelText(/Dipakai untuk pekerjaan/), 'i3')
  expect(d.getByLabelText('Uraian analisa')).toHaveValue('Papan nama')
  await userEvent.selectOptions(d.getByLabelText('Satuan analisa'), 'm1')
  await userEvent.type(await d.findByLabelText('Koefisien Pekerja'), '1')
  await userEvent.click(d.getByRole('button', { name: 'Simpan dan pakai di RAB' }))
  await waitFor(() => expect(pakai()[2]).not.toBeNull())
  expect(S.sim.item[2]).toMatchObject({ satuan: 'm1', harga_manual: null, volume: '20' })
  await waitFor(() => expect(screen.queryByText(/belum ada analisa$/)).toBeNull())
})

test('tambah analisa tanpa memilih pekerjaan: tersimpan di custom, RAB tidak berubah', async () => {
  tampil(duaPekerjaan())
  await userEvent.click(await screen.findByRole('button', { name: 'Tambah analisa' }))
  const d = within(await screen.findByRole('dialog', { name: 'Analisa baru' }))
  await userEvent.type(d.getByLabelText('Uraian analisa'), 'Lisplang')
  await userEvent.selectOptions(d.getByLabelText('Satuan analisa'), 'm1')
  await userEvent.type(await d.findByLabelText('Koefisien Pekerja'), '1')
  await userEvent.click(d.getByRole('button', { name: 'Simpan analisa' }))
  await waitFor(() => expect(S.sim.ahsp).toHaveLength(2))
  expect(pakai()).toEqual(['aPlafon', 'aPlafon', null])
})

test.each([
  ['menunggu dicek', { rab_diajukan_pada: '2026-12-23T03:00:00Z' }, ['perencana'] as const, /menunggu dicek/],
  ['terkunci', { status_rab: 'disahkan' as const }, ['perencana'] as const, /RAB terkunci/],
  ['bukan perencana', {}, ['pengawas'] as const, null],
])('%s: tidak ada tombol tambah atau ubah', async (_n, proyek, peran, teks) => {
  tampil({ ...duaPekerjaan(), proyek: { ...simBaru().proyek, ...proyek }, peran: [...peran] })
  await userEvent.click(await screen.findByRole('button', { name: 'Pasang plafon gypsum' }))
  expect(screen.queryByRole('button', { name: 'Tambah analisa' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Ubah analisa' })).toBeNull()
  if (teks) expect(screen.getByText(teks)).toBeInTheDocument()
})
