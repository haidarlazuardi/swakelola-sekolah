// Simulasi alur pengawas: Belum dilaporkan minggu ini → isi mingguan → realisasi naik → revisi jadwal → disetujui Team Leader.
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { ToastProvider } from '../../src/layout/Toast'
import type { Proyek } from '../../src/lib/db-types'
import { HalamanIsiMingguan } from '../../src/modules/pengawasan/HalamanIsiMingguan'
import { HalamanJadwal } from '../../src/modules/pengawasan/HalamanJadwal'
import { SekolahSaya } from '../../src/modules/proyek/SekolahSaya'
import { S, simBaru } from './sim-server'

vi.mock('../../src/modules/ahsp-rab/api-rab', async () => (await import('./sim-server')).apiRab)
vi.mock('../../src/modules/ahsp-rab/api-pustaka', async () => (await import('./sim-server')).apiPustaka)
vi.mock('../../src/modules/pengawasan/api-pengawasan', async (asli) => ({ ...(await asli<object>()), ...(await import('./sim-server')).apiPengawasan }))
vi.mock('../../src/modules/pengawasan/api-jadwal', async () => (await import('./sim-server')).apiJadwal)
vi.mock('../../src/modules/proyek/api', async () => (await import('./sim-server')).apiProyek)
vi.mock('../../src/modules/cco/api-cco', async () => ({ useCco: (await import('./sim-server')).apiLain.useCco }))
vi.mock('../../src/modules/keuangan/api-keuangan', async () => ({ useMaterialMutasi: (await import('./sim-server')).apiLain.useMaterialMutasi }))
vi.mock('../../src/modules/tim/useJabatan', async () => ({ useJabatan: (await import('./sim-server')).apiLain.useJabatan }))
vi.mock('../../src/modules/tim/api', async () => ({ useAnggotaKantor: (await import('./sim-server')).apiLain.useAnggotaKantor }))
vi.mock('../../src/auth/useSesi', async () => ({ useSesi: (await import('./sim-server')).apiLain.useSesi }))

function simPengawas() {
  const s = simBaru({
    peran: ['pengawas'],
    menu: [{ id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas 1', jumlah: 1, satuan: 'Ruang' }],
    item: [
      { id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: null, uraian: 'Bongkar plafon', satuan: 'm2', volume: '20', harga_manual: 25_000, kelompok: '' },
      { id: 'i2', proyek_id: 'p1', menu_id: 'm1', urutan: 2, ahsp_id: null, uraian: 'Pasang plafon', satuan: 'm2', volume: '20', harga_manual: 150_000, kelompok: '' },
    ],
    jadwal: [
      { proyek_id: 'p1', rab_item_id: 'i1', minggu_mulai: 2, minggu_selesai: 2, minggu: [2], porsi: null },
      { proyek_id: 'p1', rab_item_id: 'i2', minggu_mulai: 3, minggu_selesai: 4, minggu: [3, 4], porsi: null },
    ],
  })
  s.proyek.status_rab = 'disahkan'
  s.proyek.status_jadwal = 'disahkan'
  return s
}
const buka = (url: string, hariIni = '2026-08-19') => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <Routes>
          <Route path="/" element={<SekolahSaya hariIni={hariIni} proyek={[S.sim.proyek as unknown as Proyek]}
            ringkas={new Map([['p1', { ring: { progresFisik: 0, deviasi: 0, rencanaSekarang: 10 }, tanggalHarian: S.sim.harian.map((h) => h.tanggal as string) }]])} />} />
          <Route path="/proyek/:id/harian/minggu/:n" element={<HalamanIsiMingguan />} />
          <Route path="/proyek/:id/jadwal" element={<HalamanJadwal />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  </QueryClientProvider>,
)
const kirimHarian = () => S.sim.log.filter((l) => l.fn === 'simpanHarian').map((l) => l.arg as { tanggal: string })

beforeEach(() => { S.sim = simPengawas(); localStorage.clear() })

test('pengawas: belum dilaporkan minggu ini → isi minggu ke-3 (volume, cuaca, tenaga, alat) → simpan sekali per tanggal → realisasi naik', async () => {
  buka('/')
  expect(screen.getByRole('heading', { name: 'Belum dilaporkan minggu ini' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: /^Isi minggu ke-3/ }))
  expect(await screen.findByRole('heading', { name: /Minggu ke-3/ })).toBeInTheDocument()
  // Progres
  await userEvent.type(screen.getByLabelText('Volume minggu ini Pasang plafon'), '10')
  // Tenaga & cuaca: Senin hujan, 4 pekerja
  await userEvent.click(screen.getByRole('tab', { name: 'Tenaga & cuaca' }))
  const senin = screen.getByRole('region', { name: /^Sen/ })
  await userEvent.click(within(senin).getByRole('radio', { name: 'Hujan' }))
  await userEvent.clear(within(senin).getByLabelText('Pekerja'))
  await userEvent.type(within(senin).getByLabelText('Pekerja'), '4')
  // Alat & bahan, foto
  await userEvent.click(screen.getByRole('tab', { name: 'Alat & bahan' }))
  await userEvent.type(screen.getByLabelText('Tambah alat'), 'Scaffolding')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah' }))
  await userEvent.click(screen.getByRole('tab', { name: 'Foto' }))
  expect(screen.getByText('Ambil foto')).toBeInTheDocument()
  // Klik ganda simpan: tiap tanggal kerja hanya terkirim sekali
  await userEvent.dblClick(screen.getByRole('button', { name: 'Simpan minggu ke-3' }))
  await waitFor(() => expect(kirimHarian()).toHaveLength(5))
  await new Promise((r) => setTimeout(r, 300))
  expect(new Set(kirimHarian().map((k) => k.tanggal)).size).toBe(5)
  expect(kirimHarian()).toHaveLength(5)
  expect(S.sim.kegiatan.reduce((s, k) => s + Number(k.volume), 0)).toBe(10)
  expect(S.sim.harian.find((h) => h.tanggal === '2026-08-17')).toMatchObject({ cuaca_siang: 'hujan' })
  expect(S.sim.alat.some((a) => a.nama === 'Scaffolding')).toBe(true)
  expect(await screen.findByText('Minggu ke-3 tersimpan')).toBeInTheDocument()
  // Minggu berikutnya: s/d lalu sudah 10 (realisasi naik); tanpa draf tidak ada dialog
  await userEvent.click(screen.getByRole('tab', { name: 'Progres' }))
  await userEvent.click(screen.getByRole('button', { name: 'Minggu berikutnya' }))
  const kartu = await screen.findByRole('row', { name: /^Pasang plafon/ })
  expect(within(kartu).getAllByRole('cell')[2]).toHaveTextContent(/^10$/) // kolom Sebelumnya
  // Salah langkah: angka berlebih → peringatan; pindah minggu dengan draf → dialog, Batal tetap
  await userEvent.type(within(kartu).getByLabelText('Volume minggu ini Pasang plafon'), '15')
  expect(within(kartu).getByText(/Kumulatif jadi 25, lebih dari volume kontrak 20/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Minggu sebelumnya' }))
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Pindah minggu' })).getByRole('button', { name: 'Batal' }))
  expect(screen.getByRole('heading', { name: /Minggu ke-4/ })).toBeInTheDocument()
})

test('pengawas mengajukan revisi jadwal; Team Leader menyetujui dan jadwal berganti', async () => {
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
  const r = buka('/proyek/p1/jadwal')
  await userEvent.click(await screen.findByRole('button', { name: 'Ajukan revisi jadwal' }))
  await userEvent.click(screen.getByRole('radio', { name: 'Klik minggu' }))
  await userEvent.click(screen.getByRole('button', { name: 'Pasang plafon minggu 6' }))
  await userEvent.type(screen.getByLabelText('Alasan revisi'), 'Gypsum terlambat datang')
  await userEvent.click(screen.getByRole('button', { name: 'Kirim ke Team Leader' }))
  await waitFor(() => expect(S.sim.revisi).toHaveLength(1))
  expect(S.sim.jadwal.find((j) => j.rab_item_id === 'i2')!.minggu).toEqual([3, 4])
  r.unmount()
  S.sim.tl = true
  S.sim.peran = []
  buka('/proyek/p1/jadwal')
  const kartu = await screen.findByRole('region', { name: 'Revisi jadwal #1' })
  expect(within(kartu).getByText(/Gypsum terlambat datang/)).toBeInTheDocument()
  await userEvent.click(within(kartu).getByRole('button', { name: 'Setujui' }))
  await waitFor(() => expect(S.sim.revisi[0].status).toBe('disetujui'))
  expect(S.sim.jadwal.find((j) => j.rab_item_id === 'i2')!.minggu).toEqual([3, 4, 6])
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Revisi jadwal #1' })).toBeNull())
  konfirmasi.mockRestore()
})
