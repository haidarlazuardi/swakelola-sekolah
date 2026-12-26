// Alur status RAB di halaman RAB: Draf → Menunggu dicek → Terkunci, dan siapa yang boleh apa.
import { harusMengarahkan } from '../../test-arahan'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { S, simBaru, type Sim } from '../../../tests/web/sim-server'
import { ToastProvider } from '../../layout/Toast'
import * as api from './api-rab'
import { HalamanRab } from './HalamanRab'

vi.mock('./api-rab', async () => ({ ...(await import('../../../tests/web/sim-server')).apiRab }))
vi.mock('./api-pustaka', async () => (await import('../../../tests/web/sim-server')).apiPustaka)
vi.mock('../cco/api-backup', async (asli) => ({ ...(await asli<object>()), useBackup: () => ({ data: [] }) }))
vi.mock('../tim/useJabatan', async () => ({ useJabatan: (await import('../../../tests/web/sim-server')).apiLain.useJabatan }))
vi.mock('../../auth/useSesi', async () => ({ useSesi: (await import('../../../tests/web/sim-server')).apiLain.useSesi }))

// 20 m2 × 72.250 = 1.445.000; PPN 11% → 1.603.950, dibulatkan 1.603.000
const NILAI = 1_603_000
const DIKIRIM = { rab_diajukan_pada: '2026-12-23T03:00:00Z', nilai_bantuan: NILAI }
function siapkan(o: Partial<Sim>, proyek: object = {}) {
  S.sim = simBaru({
    menu: [{ id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas 1', jumlah: 1, satuan: 'Ruang' }],
    item: [{ id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: 'aPlafon', uraian: 'Pasang plafon gypsum', satuan: 'm2', volume: '20', harga_manual: null, kelompok: '' }],
    ...o,
  })
  S.sim.pengaturan!.ppn_aktif = true
  Object.assign(S.sim.proyek, proyek)
}
async function tampil() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/proyek/p1/rab']}>
        <ToastProvider><Routes><Route path="/proyek/:id/rab" element={<HalamanRab />} /></Routes></ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { name: 'Rencana Anggaran Biaya' })
}
const log = (fn: string) => S.sim.log.filter((l) => l.fn === fn).map((l) => l.arg)
const tombol = (name: string) => screen.getByRole('button', { name })
const tanpaTombol = (...xs: string[]) => xs.forEach((name) => expect(screen.queryByRole('button', { name })).toBeNull())

beforeEach(() => { localStorage.clear(); vi.spyOn(window, 'confirm').mockReturnValue(true) })
afterEach(() => vi.restoreAllMocks())

test('perencana meminta dicek: konfirmasi menyebut nilai kontrak, lalu RAB hanya-baca dan bisa ditarik', async () => {
  siapkan({ peran: ['perencana'] })
  await tampil()
  expect(screen.getByText('Draf')).toBeInTheDocument()
  await userEvent.click(tombol('Minta dicek'))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Rp 1.603.000,00'))
  expect(await screen.findByText('RAB sedang dicek pengawas')).toBeInTheDocument()
  expect(log('ajukanRab')).toEqual([NILAI])
  expect(screen.getByText('Menunggu dicek')).toBeInTheDocument()
  expect(screen.getByText(/Dikirim 23 Desember 2026/)).toBeInTheDocument()
  tanpaTombol('Volume Pasang plafon gypsum', 'Kembalikan dengan catatan', 'Minta dicek', 'Impor Excel')
  await userEvent.click(tombol('Tarik kembali'))
  expect(await screen.findByRole('button', { name: 'Uraian Pasang plafon gypsum' })).toBeInTheDocument()
})

test('pekerjaan bervolume 0 disebut di kaki tabel dan sebelum RAB dikirim, tapi tidak menahan', async () => {
  siapkan({ peran: ['perencana'], item: [
    { id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: 'aPlafon', uraian: 'Pasang plafon gypsum', satuan: 'm2', volume: '20', harga_manual: null, kelompok: '' },
    { id: 'i2', proyek_id: 'p1', menu_id: 'm1', urutan: 2, ahsp_id: 'aPlafon', uraian: 'Plafon teras', satuan: 'm2', volume: '0', harga_manual: null, kelompok: '' },
  ] as Sim['item'] })
  await tampil()
  expect(screen.getByText(/1 item volumenya masih 0/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Isi volume' })).toHaveAttribute('href', '/proyek/p1/rab/backup?tab=m1')
  await userEvent.click(tombol('Minta dicek'))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('1 pekerjaan volumenya masih 0'))
  await waitFor(() => expect(log('ajukanRab')).toEqual([NILAI]))
})

test('batal konfirmasi tidak mengirim', async () => {
  siapkan({})
  ;(window.confirm as Mock).mockReturnValue(false)
  await tampil()
  await userEvent.click(tombol('Minta dicek'))
  await waitFor(() => expect(window.confirm).toHaveBeenCalled())
  expect(log('ajukanRab')).toEqual([])
  expect(screen.queryByText('RAB dikirim untuk dicek')).toBeNull()
})

test('Minta dicek menunjuk pekerjaan yang harga dasarnya kosong, lengkap dengan jalan mengisinya', async () => {
  siapkan({ harga: [] })
  await tampil()
  await harusMengarahkan(tombol('Minta dicek'), /Harga dasar .* belum diisi/, () => document.querySelector('[data-harga]'))
  expect(tombol('Isi harga dasar')).toBeInTheDocument()
  expect(log('ajukanRab')).toEqual([])
})

test('perencana boleh mengecek dan mengunci sendiri; nilai kontrak ikut, lalu diarahkan ke kurva S', async () => {
  siapkan({ peran: ['perencana'] }, DIKIRIM)
  await tampil()
  await userEvent.click(tombol('Kunci sendiri'))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Rp 1.603.000,00'))
  expect(await screen.findByText('RAB terkunci')).toBeInTheDocument()
  expect(log('sahkanRab')).toEqual([NILAI])
  expect(screen.getByRole('link', { name: 'Buka kurva S' })).toHaveAttribute('href', '/proyek/p1/jadwal')
})

test('pengawas: melihat nilai kontrak, mengembalikan dengan catatan wajib; perencana melihat catatannya', async () => {
  siapkan({ peran: ['pengawas'] }, DIKIRIM)
  await tampil()
  expect(screen.getByText('RAB menunggu dicek')).toBeInTheDocument()
  expect(screen.getByText('Setelah dikunci, nilai kontrak menjadi Rp 1.603.000,00.')).toBeInTheDocument()
  tanpaTombol('Tarik kembali', 'Kunci sendiri', 'Volume Pasang plafon gypsum')
  await userEvent.click(tombol('Kembalikan dengan catatan'))
  const d = screen.getByRole('dialog', { name: 'Kembalikan RAB' })
  await harusMengarahkan(within(d).getByRole('button', { name: 'Kembalikan' }), 'Tulis dulu apa yang perlu diperbaiki perencana', () => within(d).getByLabelText('Catatan untuk perencana'))
  expect(log('kembalikanRab')).toEqual([])
  await userEvent.type(within(d).getByLabelText('Catatan untuk perencana'), 'Volume plafon cek lagi')
  await userEvent.click(within(d).getByRole('button', { name: 'Kembalikan' }))
  expect(await screen.findByText('RAB dikembalikan pengawas')).toBeInTheDocument()
  expect(screen.getByText('Volume plafon cek lagi')).toBeInTheDocument()
  expect(log('kembalikanRab')).toEqual(['Volume plafon cek lagi'])
})

test('pengawas mengunci; Team Leader juga bisa', async () => {
  siapkan({ peran: ['pengawas'] }, DIKIRIM)
  await tampil()
  await userEvent.click(tombol('Kunci RAB'))
  await waitFor(() => expect(log('sahkanRab')).toEqual([NILAI]))
})

test('pengawas tidak bisa mengunci selama perencana belum meminta dicek', async () => {
  siapkan({ peran: ['pengawas'] })
  await tampil()
  tanpaTombol('Kunci RAB', 'Kembalikan dengan catatan', 'Minta dicek')
})

test('harga dasar berubah sejak dikirim: pengawas diperingatkan dan yang dikunci nilai terbaru', async () => {
  siapkan({ peran: [], tl: true }, DIKIRIM)
  S.sim.harga[2].harga = 100_000
  await tampil()
  // 20 × 74.000 = 1.480.000 + 11% = 1.642.800 → 1.642.000
  expect(screen.getByText(/Harga dasar berubah sejak RAB dikirim.*Rp 1\.603\.000,00.*Rp 1\.642\.000,00/)).toBeInTheDocument()
  await userEvent.click(tombol('Kunci RAB'))
  await waitFor(() => expect(log('sahkanRab')).toEqual([1_642_000]))
})

test('konfirmasi kunci memakai isi terbaru dari server, bukan yang tampil', async () => {
  siapkan({ peran: ['pengawas'] }, DIKIRIM)
  await tampil()
  S.sim.item[0].volume = '10'
  await userEvent.click(tombol('Kunci RAB'))
  // 722.500 + 11% = 801.975 → 801.000
  await waitFor(() => expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Rp 801.000,00')))
})

test('galat server saat mengunci ditampilkan', async () => {
  siapkan({ peran: ['pengawas'] }, DIKIRIM)
  vi.spyOn(api, 'sahkanRab').mockRejectedValue(new Error('Ada sumber daya tanpa harga dasar: L.01'))
  await tampil()
  await userEvent.click(tombol('Kunci RAB'))
  expect(await screen.findByText('Ada sumber daya tanpa harga dasar: L.01')).toBeInTheDocument()
})

test('terkunci sebelum pekerjaan lapangan: perencana bisa membuka, pengawas tidak', async () => {
  siapkan({ peran: ['perencana'] }, { status_rab: 'disahkan', status_jadwal: 'disahkan', nilai_bantuan: 7_000_000 })
  await tampil()
  expect(screen.getByText('Terkunci')).toBeInTheDocument()
  expect(screen.getByTestId('nilai-kontrak')).toHaveTextContent('Rp 7.000.000,00')
  await userEvent.click(await screen.findByRole('button', { name: 'Buka kunci' }))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Kurva S ikut terbuka'))
  await waitFor(() => expect(S.sim.proyek.status_rab).toBe('draf'))
})

test('pengawas tidak bisa membuka kunci', async () => {
  siapkan({ peran: ['pengawas'] }, { status_rab: 'disahkan' })
  await tampil()
  expect(await screen.findByText(/Belum ada laporan lapangan/)).toBeInTheDocument()
  tanpaTombol('Buka kunci')
})

test('setelah pekerjaan lapangan mulai: hanya Team Leader yang bisa membuka, perubahan lewat CCO', async () => {
  siapkan({ peran: ['perencana'], harian: [{ id: 'h1' }] }, { status_rab: 'disahkan' })
  await tampil()
  expect(screen.getByRole('link', { name: 'Lihat CCO' })).toHaveAttribute('href', '/proyek/p1/cco')
  tanpaTombol('Buka kunci')
  siapkan({ peran: [], tl: true, harian: [{ id: 'h1' }] }, { status_rab: 'disahkan' })
  await tampil()
  expect(await screen.findByRole('button', { name: 'Buka kunci' })).toBeInTheDocument()
})
