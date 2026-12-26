// Simulasi alur perencana dari proyek kosong sampai kurva S terkunci, dengan "server" di memori (sim-server.ts).
import { harusMengarahkan } from '../../src/test-arahan'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { ToastProvider } from '../../src/layout/Toast'
import { HalamanRab } from '../../src/modules/ahsp-rab/HalamanRab'
import { HalamanBackupRencana } from '../../src/modules/cco/HalamanBackupRencana'
import { HalamanJadwal } from '../../src/modules/pengawasan/HalamanJadwal'
import { S, simBaru } from './sim-server'

vi.mock('../../src/modules/ahsp-rab/api-rab', async () => (await import('./sim-server')).apiRab)
vi.mock('../../src/modules/ahsp-rab/api-pustaka', async () => (await import('./sim-server')).apiPustaka)
vi.mock('../../src/modules/pengawasan/api-pengawasan', async (asli) => ({ ...(await asli<object>()), ...(await import('./sim-server')).apiPengawasan }))
vi.mock('../../src/modules/pengawasan/api-jadwal', async () => (await import('./sim-server')).apiJadwal)
vi.mock('../../src/modules/proyek/api', async () => (await import('./sim-server')).apiProyek)
vi.mock('../../src/modules/cco/api-cco', async () => ({ useCco: (await import('./sim-server')).apiLain.useCco }))
vi.mock('../../src/modules/cco/api-backup', async (asli) => ({ ...(await asli<object>()), ...(await import('./sim-server')).apiBackup }))
vi.mock('../../src/modules/tim/useJabatan', async () => ({ useJabatan: (await import('./sim-server')).apiLain.useJabatan }))
vi.mock('../../src/modules/tim/api', async () => ({ useAnggotaKantor: (await import('./sim-server')).apiLain.useAnggotaKantor }))
vi.mock('../../src/auth/useSesi', async () => ({ useSesi: (await import('./sim-server')).apiLain.useSesi }))

const buka = (url: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <Routes>
          <Route path="/proyek/:id/rab" element={<HalamanRab />} />
          <Route path="/proyek/:id/rab/backup" element={<HalamanBackupRencana />} />
          <Route path="/proyek/:id/jadwal" element={<HalamanJadwal />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  </QueryClientProvider>,
)

beforeEach(() => { S.sim = simBaru({ peran: ['perencana'] }); localStorage.clear() })

test('perencana: RAB kosong → tambah bangunan, ketik pekerjaan → analisa resmi dan analisa baru → rekap → minta dicek → pengawas mengunci', async () => {
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
  const tombol = (name: string | RegExp) => screen.getByRole('button', { name })
  const item = (uraian: string) => S.sim.item.find((i) => i.uraian === uraian)
  const barisBaru = () => screen.getByLabelText('Uraian baris baru')
  /** Lewat sel volume di RAB ke backup volume, simpan, lalu kembali ke RAB. */
  const isiVolume = async (nama: string, v: string) => {
    await userEvent.click(screen.getByRole('link', { name: `Volume ${nama} dari backup volume` }))
    const e = await screen.findByLabelText(`Perhitungan ${nama}`)
    expect(e).toHaveFocus()
    await userEvent.type(e, v)
    await userEvent.click(tombol(/Simpan perubahan \(1 item\)/))
    await screen.findByText('1 item tersimpan.')
    await userEvent.click(screen.getByRole('link', { name: 'Ke RAB' }))
    await screen.findByRole('heading', { name: 'Rencana Anggaran Biaya' })
  }
  buka('/proyek/p1/rab')
  // 1. Proyek kosong: tambah bangunan lewat popup, lalu pekerjaan diketik di baris kosongnya
  await userEvent.click(await screen.findByRole('button', { name: 'Tambah bangunan' }))
  const popup = screen.getByRole('dialog', { name: 'Tambah bangunan' })
  await userEvent.type(within(popup).getByRole('textbox'), 'Ruang Kelas 1')
  await userEvent.click(within(popup).getByRole('button', { name: 'Tambah' }))
  await waitFor(() => expect(S.sim.menu[0]).toMatchObject({ nama: 'Ruang Kelas 1' }))
  await userEvent.type(barisBaru(), 'Pasang plafon kelas{Enter}')
  await waitFor(() => expect(item('Pasang plafon kelas')).toBeDefined())
  // 2. Harga satuan hanya dari analisa: pilih analisa resmi
  await userEvent.click(tombol('Harga satuan Pasang plafon kelas'))
  await userEvent.click(tombol(/Analisa resmi/))
  await userEvent.type(within(screen.getByRole('dialog', { name: 'Pilih analisa' })).getByRole('combobox'), 'plafon')
  await userEvent.click(screen.getByRole('option', { name: /Pasang plafon gypsum/ }))
  await isiVolume('Pasang plafon kelas', '5 × 4')
  await waitFor(() => expect(item('Pasang plafon kelas')).toMatchObject({ ahsp_id: 'aPlafon', satuan: 'm2', volume: '20' }))
  // 3. Pekerjaan tanpa analisa di daftar: buat analisa baru dari kosong
  await userEvent.type(barisBaru(), 'Lisplang GRC{Enter}')
  await waitFor(() => expect(item('Lisplang GRC')).toBeDefined())
  await harusMengarahkan(tombol('Minta dicek'), 'Pilih analisa untuk 1 pekerjaan ini dulu.')
  await userEvent.click(tombol('Harga satuan Lisplang GRC'))
  await userEvent.click(tombol(/Analisa custom/))
  await userEvent.click(tombol('Buat analisa baru'))
  const d = screen.getByRole('dialog', { name: 'Analisa baru' })
  await userEvent.selectOptions(within(d).getByLabelText('Satuan analisa'), 'm1')
  await userEvent.type(within(d).getByLabelText('Koefisien Tukang kayu'), '0,2')
  await userEvent.click(within(d).getByRole('button', { name: 'Simpan dan pakai di RAB' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(S.sim.ahsp.find((a) => a.kode === 'ATP-0001')?.pustaka_id).toBe('pCustom')
  // 4. Volume pekerjaan kedua
  await isiVolume('Lisplang GRC', '36')
  await waitFor(() => expect(item('Lisplang GRC')).toMatchObject({ volume: '36', satuan: 'm1' }))
  // 5. Rekap: 20 m2 × 72.250 + 36 m1 × 29.000 = 1.445.000 + 1.044.000
  await userEvent.click(screen.getByRole('tab', { name: /^Rekap/ }))
  const rekap = await screen.findByRole('table', { name: 'Rekapitulasi RAB' })
  expect(within(rekap).getByRole('row', { name: 'Dibulatkan' })).toHaveTextContent('2.489.000,00')
  await userEvent.click(screen.getByRole('tab', { name: /Ruang Kelas 1/ }))
  // 6. Minta dicek → angka tidak bisa diubah; pengawas mengunci
  await waitFor(() => expect(tombol('Minta dicek')).toBeEnabled())
  await userEvent.click(tombol('Minta dicek'))
  expect(await screen.findByText('RAB sedang dicek pengawas')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Volume/ })).toBeNull()
  cleanup()
  S.sim.peran = ['pengawas']
  buka('/proyek/p1/rab')
  await userEvent.click(await screen.findByRole('button', { name: 'Kunci RAB' }))
  expect(await screen.findByText('RAB terkunci')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Volume/ })).toBeNull()
  expect(S.sim.proyek).toMatchObject({ status_rab: 'disahkan', nilai_bantuan: 2_489_000 })
  konfirmasi.mockRestore()
})

test('perencana: kurva S usulan otomatis → klik minggu → kunci; setelah terkunci hanya baca', async () => {
  S.sim = simBaru({
    peran: ['perencana'],
    menu: [{ id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas 1', jumlah: 1, satuan: 'Ruang' }],
    item: [
      { id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: null, uraian: 'Bongkar plafon', satuan: 'm2', volume: '20', harga_manual: 25_000, kelompok: '' },
      { id: 'i2', proyek_id: 'p1', menu_id: 'm1', urutan: 2, ahsp_id: 'aPlafon', uraian: 'Pasang plafon gypsum', satuan: 'm2', volume: '20', harga_manual: null, kelompok: '' },
    ],
  })
  S.sim.proyek.status_rab = 'disahkan'
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
  buka('/proyek/p1/jadwal')
  expect(await screen.findByText(/Usulan otomatis/)).toBeInTheDocument()
  await waitFor(() => expect(S.sim.jadwal).toHaveLength(2), { timeout: 3000 })
  const bongkar = S.sim.jadwal.find((j) => j.rab_item_id === 'i1')!
  const pasang = S.sim.jadwal.find((j) => j.rab_item_id === 'i2')!
  expect(Math.min(...bongkar.minggu!)).toBeLessThanOrEqual(Math.min(...pasang.minggu!))
  await userEvent.click(screen.getByRole('radio', { name: 'Klik minggu' }))
  await userEvent.click(screen.getByRole('button', { name: 'Pasang plafon gypsum minggu 12' }))
  await waitFor(() => expect(S.sim.jadwal.find((j) => j.rab_item_id === 'i2')!.minggu).toContain(12), { timeout: 3000 })
  await userEvent.click(screen.getByRole('button', { name: 'Kunci kurva S' }))
  expect(await screen.findByText('Kurva S terkunci')).toBeInTheDocument()
  expect(S.sim.proyek.status_jadwal).toBe('disahkan')
  expect(screen.queryByRole('button', { name: /minggu \d+$/ })).toBeNull()
  konfirmasi.mockRestore()
})
