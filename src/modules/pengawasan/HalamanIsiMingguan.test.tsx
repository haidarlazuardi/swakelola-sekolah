import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { ToastProvider } from '../../layout/Toast'
import { HalamanIsiMingguan, IsiBanyakTanggal } from './HalamanIsiMingguan'
import * as pg from './api-pengawasan'
import type { HarianKirim } from './api-pengawasan'

const antrean = vi.hoisted(() => ({ isi: [] as unknown[] }))
const server = vi.hoisted(() => ({ harian: [] as unknown[], kegiatan: [] as unknown[], mingguan: [] as unknown[] }))
const status = vi.hoisted(() => ({ rab: 'disahkan' }))
vi.mock('./api-pengawasan', async (asli) => ({
  ...(await asli<object>()),
  usePengawasan: () => ({ isLoading: false, data: {
    mingguan: server.mingguan,
    harian: [...server.harian, { id: 'h1', proyek_id: 'p1', tanggal: '2026-08-05', cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah', catatan: '', kendala: '', dibuat_oleh: null }],
    tenaga: [{ laporan_id: 'h1', jenis: 'tukang', jumlah: 3 }], alat: [{ id: 'a1', laporan_id: 'h1', nama: 'Molen', jumlah: 1 }], material: [],
    kegiatan: [{ laporan_id: 'h1', rab_item_id: 'i1', volume: 30 }, ...server.kegiatan],
    jadwal: [
      { proyek_id: 'p1', rab_item_id: 'i1', minggu_mulai: 2, minggu_selesai: 3, minggu: [2, 3], porsi: null },
      { proyek_id: 'p1', rab_item_id: 'i2', minggu_mulai: 5, minggu_selesai: 5, minggu: [5], porsi: null },
    ],
    revisi: [], mc0: null, mc0Item: [],
  } }),
  simpanHarian: vi.fn(),
  simpanVolumeMinggu: vi.fn(),
  bacaAntreanHarian: () => antrean.isi,
}))
vi.mock('../proyek/api', () => ({
  useProyek: () => ({ isLoading: false, data: { pejabat: [], proyek: { id: 'p1', nama_sekolah: 'SDN 1', tanggal_mulai: '2026-08-03', durasi_hari: 84, status_rab: status.rab } } }),
}))
const rabTambah = vi.hoisted(() => ({ menu: [] as unknown[], item: [] as unknown[] }))
vi.mock('../ahsp-rab/api-rab', () => ({
  useRab: () => ({ isLoading: false, data: {
    proyek: { id: 'p1', nama_sekolah: 'SDN 1', status_rab: 'disahkan' }, pengaturan: null,
    menu: [{ id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas', jumlah: 1, satuan: 'Ruang' }, ...rabTambah.menu],
    item: [
      { id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: null, uraian: 'Pasang keramik', satuan: 'm2', volume: '56', harga_manual: 100_000, kelompok: '', dibuat_oleh: null },
      { id: 'i2', proyek_id: 'p1', menu_id: 'm1', urutan: 2, ahsp_id: null, uraian: 'Cat dinding', satuan: 'm2', volume: '100', harga_manual: 20_000, kelompok: '', dibuat_oleh: null },
      ...rabTambah.item,
    ],
    komponen: [],
  } }),
}))
vi.mock('../cco/api-cco', () => ({ useCco: () => ({ data: { cco: [], item: [] } }) }))
vi.mock('../keuangan/api-keuangan', () => ({ useMaterialMutasi: () => ({ data: [
  { id: 'mm1', proyek_id: 'p1', tanggal: '2026-08-11', nama: 'Keramik 40x40', satuan: 'dus', jenis: 'masuk', volume: 20, keterangan: '', nomor_bpb: '' },
  { id: 'mm2', proyek_id: 'p1', tanggal: '2026-08-04', nama: 'Semen', satuan: 'zak', jenis: 'masuk', volume: 10, keterangan: '', nomor_bpb: '' },
] }) }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u1', team_leader: false }, status: 'masuk' }) }))
const peran = vi.hoisted(() => ({ jabatan: ['pengawas'] as string[] }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: () => peran.jabatan }))
vi.mock('./FormUnggah', () => ({ FormUnggah: () => <p>Form unggah foto</p> }))

const tampil = (n = 2) => render(
  <QueryClientProvider client={new QueryClient()}>
    <ToastProvider>
      <MemoryRouter initialEntries={[`/proyek/p1/harian/minggu/${n}`]}>
        <Routes>
          <Route path="/proyek/:id/harian/minggu/:n" element={<HalamanIsiMingguan />} />
          <Route path="/proyek/:id/harian" element={<p>Halaman harian</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>
  </QueryClientProvider>,
)
const kirimKe = () => (pg.simpanHarian as Mock).mock.calls.map((c) => c[0] as HarianKirim)

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  antrean.isi = []
  rabTambah.menu = []
  rabTambah.item = []
  Object.assign(server, { harian: [], kegiatan: [], mingguan: [] })
  status.rab = 'disahkan'
  peran.jabatan = ['pengawas']
  ;(pg.simpanHarian as Mock).mockResolvedValue('terkirim')
  ;(pg.simpanVolumeMinggu as Mock).mockResolvedValue('terkirim')
})

test('isi 18 untuk item terjadwal lalu simpan: dibagi ke enam hari kerja, 3 per hari', async () => {
  tampil()
  expect(screen.getByLabelText('Pilih minggu')).toHaveValue('2')
  expect(within(screen.getByRole('table', { name: 'Dijadwalkan, belum diisi' })).getByText('Pasang keramik')).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Total minggu ini Pasang keramik'), '18')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan minggu ke-2' }))
  await waitFor(() => expect(pg.simpanHarian).toHaveBeenCalledTimes(6))
  const k = kirimKe()
  expect(k.map((h) => h.tanggal)).toEqual(['2026-08-10', '2026-08-11', '2026-08-12', '2026-08-13', '2026-08-14', '2026-08-15'])
  for (const h of k) expect(h.kegiatan).toEqual([{ rab_item_id: 'i1', volume: '3' }])
  expect(pg.simpanVolumeMinggu).toHaveBeenCalledWith({ proyek_id: 'p1', mulai: '2026-08-10', isi: [{ rab_item_id: 'i1', tanggal: '2026-08-15', volume: '18', dibagi: true }] })
  expect(k[0].tenaga).toEqual(expect.arrayContaining([{ jenis: 'tukang', jumlah: 3 }]))
  expect(await screen.findByText('Minggu ke-2 tersimpan')).toBeInTheDocument()
})

test('simpan saat tidak ada sinyal: semua hari masuk antrean dan draf dihapus', async () => {
  ;(pg.simpanHarian as Mock).mockResolvedValue('antre')
  tampil()
  await userEvent.type(screen.getByLabelText('Total minggu ini Pasang keramik'), '18')
  expect(localStorage.getItem('rs-draf-mingguan:p1:2')).not.toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Simpan minggu ke-2' }))
  expect(await screen.findByText(/dikirim saat ada sinyal/)).toBeInTheDocument()
  expect(localStorage.getItem('rs-draf-mingguan:p1:2')).toBeNull()
})

test('pindah minggu dengan isian belum disimpan: tiga pilihan; Batal tetap di minggu ini', async () => {
  tampil()
  await userEvent.type(screen.getByLabelText('Total minggu ini Pasang keramik'), '18')
  await userEvent.click(screen.getByRole('button', { name: 'Minggu berikutnya' }))
  const d = screen.getByRole('dialog', { name: 'Pindah minggu' })
  expect(within(d).getByRole('button', { name: 'Simpan & pindah' })).toBeInTheDocument()
  expect(within(d).getByRole('button', { name: 'Pindah tanpa simpan' })).toBeInTheDocument()
  await userEvent.click(within(d).getByRole('button', { name: 'Batal' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByLabelText('Pilih minggu')).toHaveValue('2')
  expect(screen.getByLabelText('Total minggu ini Pasang keramik')).toHaveValue('18')
})

test('draf dipulihkan setelah halaman dimuat ulang', async () => {
  const { unmount } = tampil()
  await userEvent.type(screen.getByLabelText('Total minggu ini Pasang keramik'), '18')
  unmount()
  tampil()
  expect(screen.getByLabelText('Total minggu ini Pasang keramik')).toHaveValue('18')
  expect(screen.getByText('Draf yang belum terkirim dipulihkan.')).toBeInTheDocument()
})

test('kumulatif melebihi kontrak: peringatan tampil, simpan tetap bisa', async () => {
  tampil()
  await userEvent.type(screen.getByLabelText('Total minggu ini Pasang keramik'), '30')
  expect(screen.getByText(/lebih dari volume kontrak 56/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Simpan minggu ke-2' })).toBeEnabled()
})

test('isi dalam persen kontrak: 50% dari 56 = 28', async () => {
  tampil()
  await userEvent.type(screen.getByLabelText('Persen minggu ini Pasang keramik'), '50')
  expect(screen.getByLabelText('Total minggu ini Pasang keramik')).toHaveValue('28')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan minggu ke-2' }))
  await waitFor(() => expect(pg.simpanHarian).toHaveBeenCalledTimes(6))
  expect(kirimKe()[0].kegiatan).toEqual([{ rab_item_id: 'i1', volume: '4.6666' }])
})

test('item lain dibuka lewat tombol; bahan masuk minggu ini dari logistik hanya-baca', async () => {
  tampil()
  expect(screen.queryByLabelText('Total minggu ini Cat dinding')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Item lain (1)' }))
  expect(screen.getByLabelText('Total minggu ini Cat dinding')).toBeInTheDocument()
  // Satu layar: alat dan bahan langsung terlihat di samping tabel
  expect(screen.getByText(/Keramik 40x40/)).toBeInTheDocument()
  expect(screen.queryByText(/Semen/)).toBeNull()
  expect(screen.getByText('Molen')).toBeInTheDocument()
})

test('laporan minggu ini yang masih di antrean HP ikut terisi (tidak tampak kosong)', () => {
  antrean.isi = ['2026-08-10', '2026-08-11'].map((tanggal) => ({
    id: `q-${tanggal}`, proyek_id: 'p1', tanggal, cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah', catatan: '', kendala: '',
    tenaga: [], alat: [], material: [], kegiatan: [{ rab_item_id: 'i1', volume: '4.5' }],
  }))
  tampil()
  expect(screen.getByLabelText('Total minggu ini Pasang keramik')).toHaveValue('9')
})

const duaHari = (volume: string) => ['2026-08-10', '2026-08-11'].map((tanggal) => ({
  id: `q-${tanggal}`, proyek_id: 'p1', tanggal, cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah', catatan: '', kendala: '',
  tenaga: [], alat: [], material: [], kegiatan: [{ rab_item_id: 'i2', volume }],
}))
test('hari kerja diubah: volume harian yang sudah diisi tidak ikut berubah', async () => {
  antrean.isi = duaHari('750')
  tampil()
  expect(screen.getByLabelText('Total minggu ini Cat dinding')).toHaveValue('1500')
  await userEvent.click(within(screen.getByRole('group', { name: 'Hari kerja' })).getByRole('button', { name: /^Rab/ }))
  await userEvent.click(screen.getByRole('button', { name: 'Simpan minggu ke-2' }))
  await waitFor(() => expect(pg.simpanHarian).toHaveBeenCalled())
  expect(kirimKe().map((h) => [h.tanggal, h.kegiatan])).toEqual([['2026-08-12', []]])
  expect(pg.simpanVolumeMinggu).not.toHaveBeenCalled()
})

test('total beda dari harian: ditandai, disimpan terpisah, laporan harian tidak dikirim; bisa disamakan lagi', async () => {
  antrean.isi = duaHari('10')
  tampil()
  const v = screen.getByLabelText('Total minggu ini Cat dinding')
  expect(screen.getByText('Sama dengan harian')).toBeInTheDocument()
  await userEvent.clear(v)
  await userEvent.type(v, '23,5')
  expect(screen.getByText('Harian 20 · beda +3,5')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Samakan dengan harian (1 item)' }))
  expect(v).toHaveValue('20')
  await userEvent.clear(v)
  await userEvent.type(v, '23,5')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan minggu ke-2' }))
  await waitFor(() => expect(pg.simpanVolumeMinggu).toHaveBeenCalledWith({ proyek_id: 'p1', mulai: '2026-08-10', isi: [{ rab_item_id: 'i2', tanggal: '2026-08-11', volume: '23.5', dibagi: false }] }))
  expect(pg.simpanHarian).not.toHaveBeenCalled()
})

test('total mingguan yang tersimpan dipakai lagi, dan minggu berikutnya melanjutkan dari total itu', () => {
  server.mingguan = [{ proyek_id: 'p1', rab_item_id: 'i1', mulai: '2026-08-03', tanggal: '2026-08-08', volume: 40, dibagi: false }]
  const { unmount } = tampil(1)
  expect(screen.getByLabelText('Total minggu ini Pasang keramik')).toHaveValue('40')
  expect(screen.getByText('Harian 30 · beda +10')).toBeInTheDocument()
  unmount()
  tampil(2)
  expect(within(screen.getByRole('row', { name: /Pasang keramik/ })).getByText('sisa 16')).toBeInTheDocument()
})

test('RAB masih draf dan belum ada laporan: diarahkan ke RAB, tidak bisa mengisi dulu lalu ditolak', () => {
  status.rab = 'draf'
  server.harian = []
  const asli = pg.usePengawasan
  vi.spyOn(pg, 'usePengawasan').mockImplementation(((id: string) => { const q = asli(id); return { ...q, data: { ...q.data!, harian: [] } } }) as typeof asli)
  tampil()
  expect(screen.getByText('RAB belum dikunci')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Simpan/ })).toBeNull()
  vi.mocked(pg.usePengawasan).mockRestore()
})

test('tenaga sama tiap hari: sekali isi berlaku untuk semua tanggal kerja', async () => {
  tampil()
  await userEvent.clear(screen.getByLabelText('Tukang'))
  await userEvent.type(screen.getByLabelText('Tukang'), '7')
  await userEvent.click(screen.getByRole('button', { name: 'Per hari' }))
  await userEvent.click(screen.getByRole('button', { name: 'Tenaga 11 Agustus 2026' }))
  await userEvent.clear(screen.getByLabelText('Tukang'))
  await userEvent.type(screen.getByLabelText('Tukang'), '2')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan minggu ke-2' }))
  await waitFor(() => expect(pg.simpanHarian).toHaveBeenCalledTimes(6))
  expect(kirimKe().map((h) => h.tenaga.find((t) => t.jenis === 'tukang')?.jumlah)).toEqual([7, 2, 7, 7, 7, 7])
})

test('perencana/admin hanya melihat isi mingguan: isian nonaktif, tanpa tombol simpan, tanpa draf', async () => {
  peran.jabatan = ['perencana']
  tampil()
  expect(screen.getByText('Isi mingguan diisi Pengawas. Anda melihat saja.')).toBeInTheDocument()
  expect(screen.getByLabelText('Total minggu ini Pasang keramik')).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Simpan minggu ke-2' })).toBeNull()
})

test('pekerjaan yang sama di dua ruang disebut bersama nama ruangnya', () => {
  rabTambah.menu = [{ id: 'm2', proyek_id: 'p1', urutan: 2, kategori: 'rehabilitasi', nama: 'Ruang Guru', jumlah: 1, satuan: 'Ruang' }]
  rabTambah.item = [{ id: 'i3', proyek_id: 'p1', menu_id: 'm2', urutan: 1, ahsp_id: null, uraian: 'Pasang keramik', satuan: 'm2', volume: '10', harga_manual: 100_000, kelompok: '', dibuat_oleh: null }]
  tampil()
  expect(within(screen.getByRole('row', { name: /^A\.\S+ Pasang keramik/ })).getByLabelText('Total minggu ini Pasang keramik, Ruang Kelas')).toBeInTheDocument()
})

test('volume tidak terbaca saat simpan: fokus kembali ke isian yang salah', async () => {
  tampil()
  const v = screen.getByLabelText('Total minggu ini Pasang keramik')
  await userEvent.clear(v)
  await userEvent.type(v, 'abc')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan minggu ke-2' }))
  expect(v).toHaveFocus()
  expect(pg.simpanHarian).not.toHaveBeenCalled()
})

test('item yang sudah berisi ada di kelompok atas dan tidak melompat saat diketik', async () => {
  antrean.isi = [{ id: 'q1', proyek_id: 'p1', tanggal: '2026-08-10', cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah', catatan: '', kendala: '',
    tenaga: [], alat: [], material: [], kegiatan: [{ rab_item_id: 'i2', volume: '5' }] }]
  tampil()
  expect(within(screen.getByRole('table', { name: 'Sudah diisi minggu ini' })).getByText('Cat dinding')).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Total minggu ini Pasang keramik'), '4')
  expect(within(screen.getByRole('table', { name: 'Dijadwalkan, belum diisi' })).getByLabelText('Total minggu ini Pasang keramik')).toHaveFocus()
})

test('HP: isian berupa kartu per item, volume dan persen saling mengisi', async () => {
  const asli = window.matchMedia
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia
  try {
    tampil()
    await userEvent.type(screen.getByLabelText('Persen minggu ini Pasang keramik'), '50')
    expect(screen.getByLabelText('Total minggu ini Pasang keramik')).toHaveValue('28')
    expect(screen.queryByRole('table')).toBeNull()
  } finally { window.matchMedia = asli }
})

test('banyak tanggal: volume dibagi rata ke hari kerja dalam rentang; Minggu tidak ikut', async () => {
  ;(pg.simpanHarian as Mock).mockResolvedValue('terkirim')
  render(<QueryClientProvider client={new QueryClient()}><ToastProvider><MemoryRouter><IsiBanyakTanggal proyekId="p1" sampai="2026-08-12" /></MemoryRouter></ToastProvider></QueryClientProvider>)
  // 6–12 Agustus: tujuh hari dengan satu hari Minggu (9 Agustus)
  await userEvent.type(screen.getByLabelText('Volume rentang ini Pasang keramik'), '12')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan 6 hari' }))
  await waitFor(() => expect(pg.simpanHarian).toHaveBeenCalledTimes(6))
  expect(kirimKe().map((h) => [h.tanggal, h.kegiatan[0].volume])).toEqual(['06', '07', '08', '10', '11', '12'].map((t) => [`2026-08-${t}`, '2']))
  fireEvent.change(screen.getByLabelText('Dari tanggal'), { target: { value: '2026-08-13' } })
  expect(screen.getByRole('alert')).toHaveTextContent('Tanggal akhir harus sesudah tanggal awal')
})
