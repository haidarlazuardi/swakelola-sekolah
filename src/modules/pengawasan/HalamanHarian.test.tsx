import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { HalamanHarian } from './HalamanHarian'
import { ToastProvider } from '../../layout/Toast'

vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u1', team_leader: false } }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: () => ['pengawas'] }))
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { proyek: { id: 'p1', nama_sekolah: 'SDN 1', tanggal_mulai: '2026-08-03' }, pejabat: [] } }) }))
const rabUji = vi.hoisted(() => ({ data: { item: [] } as unknown }))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ data: rabUji.data }) }))
const ccoUji = vi.hoisted(() => ({ data: { cco: [] as unknown[], item: [] as unknown[] } }))
vi.mock('../cco/api-cco', () => ({ useCco: () => ({ data: ccoUji.data }) }))
const pg = vi.hoisted(() => ({ data: { harian: [] as unknown[], tenaga: [] as unknown[], alat: [] as unknown[], material: [], kegiatan: [] as unknown[], jadwal: [], mc0: null, mc0Item: [] } }))
vi.mock('./api-pengawasan', async (asli) => ({ ...(await asli<object>()),
  usePengawasan: () => ({ isLoading: false, data: pg.data }), simpanHarian: vi.fn().mockResolvedValue('terkirim') }))
vi.mock('./ringkas', async (asli) => ({ ...(await asli<object>()), hariIniIso: () => '2026-08-12' }))
vi.mock('./api-foto', () => ({ useFoto: () => ({ data: [] }), useUrlTanda: () => ({ data: new Map() }) }))
vi.mock('../keuangan/api-keuangan', () => ({ useMaterialMutasi: () => ({ data: [
  { id: 'mm1', proyek_id: 'p1', tanggal: '2026-08-12', nama: 'Pasir', satuan: 'm3', jenis: 'masuk', volume: 2, keterangan: '', nomor_bpb: '' },
] }) }))

const tampil = (url: string) => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[url]}><ToastProvider><Routes><Route path="/proyek/:id/harian" element={<HalamanHarian />} /></Routes></ToastProvider></MemoryRouter>
  </QueryClientProvider>,
)

beforeEach(() => { localStorage.clear(); rabUji.data = { item: [] }; ccoUji.data = { cco: [], item: [] }; pg.data = { ...pg.data, harian: [], tenaga: [], alat: [], kegiatan: [] } })

test('dibuka dari tombol + di dock (?isi=hari-ini): form laporan hari ini langsung terbuka', () => {
  tampil('/proyek/p1/harian?isi=hari-ini')
  expect(screen.queryByRole('button', { name: 'Isi laporan hari ini' })).toBeNull()
  expect(screen.getByRole('button', { name: 'Simpan laporan' })).toBeInTheDocument()
})

test('dibuka biasa ala Rumpaka: formulir hari ini langsung tampil di kiri, riwayat di kanan', () => {
  tampil('/proyek/p1/harian')
  expect(screen.getByLabelText('Tanggal laporan')).toHaveValue('2026-08-12')
  expect(screen.getByRole('heading', { name: 'Riwayat' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Isi laporan hari ini' })).toBeNull()
})

test('Ubah di riwayat memuat laporan tanggal itu ke formulir; salin dari hari lain mengisi tanggal yang sedang dibuka', async () => {
  pg.data = { ...pg.data,
    harian: [{ id: 'h1', proyek_id: 'p1', tanggal: '2026-08-10', cuaca_pagi: 'hujan', cuaca_siang: 'cerah', cuaca_sore: 'cerah', catatan: 'Cor sloof', kendala: '', dibuat_oleh: null }],
    tenaga: [{ laporan_id: 'h1', jenis: 'mandor', jumlah: 2 }], alat: [], kegiatan: [] }
  tampil('/proyek/p1/harian')
  await userEvent.click(within(screen.getByRole('list', { name: 'Riwayat laporan harian' })).getByRole('button', { name: 'Ubah' }))
  expect(screen.getByLabelText('Tanggal laporan')).toHaveValue('2026-08-10')
  expect(screen.getByLabelText('Instruksi pengawas / direksi')).toHaveValue('Cor sloof')
  await userEvent.click(screen.getByRole('button', { name: 'Tanggal berikutnya' }))
  await userEvent.selectOptions(screen.getByLabelText('Salin dari hari lain'), '2026-08-10')
  await userEvent.click(screen.getByRole('button', { name: 'Salin' }))
  expect(screen.getByLabelText('Tanggal laporan')).toHaveValue('2026-08-11')
  expect(screen.getByLabelText('Mandor')).toHaveValue('2')
  expect(screen.getByLabelText('Cuaca pagi')).toHaveValue('hujan')
})

test('riwayat ala Rumpaka: kelengkapan per hari dan salin ke hari ini mengisi tenaga, alat & cuaca', async () => {
  pg.data = { ...pg.data,
    harian: [{ id: 'h1', proyek_id: 'p1', tanggal: '2026-08-11', cuaca_pagi: 'cerah', cuaca_siang: 'hujan', cuaca_sore: 'cerah', catatan: '', kendala: '', dibuat_oleh: null }],
    tenaga: [{ laporan_id: 'h1', jenis: 'tukang', jumlah: 4 }], alat: [{ id: 'a1', laporan_id: 'h1', nama: 'Molen', jumlah: 1 }], kegiatan: [] }
  tampil('/proyek/p1/harian')
  const riwayat = screen.getByRole('list', { name: 'Riwayat laporan harian' })
  const hari = within(riwayat).getByRole('listitem')
  expect(hari).toHaveTextContent('11 Agustus 2026')
  expect(within(hari).getByText('Belum: kegiatan, foto')).toBeInTheDocument()
  await userEvent.click(within(hari).getByRole('button', { name: 'Salin ke hari ini' }))
  expect(screen.getByLabelText('Tanggal laporan')).toHaveValue('2026-08-12')
  expect(screen.getByLabelText('Tukang')).toHaveValue('4')
  expect(screen.getByLabelText('Cuaca siang')).toHaveValue('hujan')
  expect(screen.getByDisplayValue('Molen')).toBeInTheDocument()
})

test('?mode=mingguan: kartu minggu, yang berjalan paling atas, yang akan datang dilipat', async () => {
  tampil('/proyek/p1/harian?mode=mingguan')
  expect(screen.getByRole('heading', { name: 'Laporan mingguan' })).toBeInTheDocument()
  const daftar = screen.getByRole('list', { name: 'Daftar minggu' })
  const kartu = within(daftar).getAllByRole('listitem')
  expect(kartu).toHaveLength(2)
  expect(kartu[0]).toHaveTextContent('Minggu ke-2Berjalan')
  expect(kartu[1]).toHaveTextContent('Minggu ke-1Kosong')
  expect(within(kartu[0]).getByRole('link', { name: 'Isi minggu ke-2' })).toHaveAttribute('href', '/proyek/p1/harian/minggu/2')
  await userEvent.click(screen.getByRole('button', { name: /^Minggu yang akan datang/ }))
  expect(within(daftar).getAllByRole('listitem').length).toBeGreaterThan(2)
})

test('pita minggu: status tiap hari, dan menekan hari membuka laporan tanggal itu', async () => {
  pg.data = { ...pg.data, harian: [{ id: 'h1', proyek_id: 'p1', tanggal: '2026-08-10', cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah', catatan: 'Cor sloof', kendala: '', dibuat_oleh: null }] }
  tampil('/proyek/p1/harian')
  const pita = screen.getByRole('region', { name: 'Minggu ini' })
  expect(within(pita).getByText('2 hari minggu ini belum lengkap')).toBeInTheDocument()
  expect(within(pita).getByRole('button', { name: '11 Agustus 2026: Belum lapor' })).toBeInTheDocument()
  await userEvent.click(within(pita).getByRole('button', { name: '10 Agustus 2026: Belum lengkap' }))
  expect(screen.getByLabelText('Tanggal laporan')).toHaveValue('2026-08-10')
  expect(screen.getByLabelText('Instruksi pengawas / direksi')).toHaveValue('Cor sloof')
})

test('?tanggal= dari dashboard membuka laporan tanggal itu', () => {
  tampil('/proyek/p1/harian?tanggal=2026-08-06')
  expect(screen.getByLabelText('Tanggal laporan')).toHaveValue('2026-08-06')
})

test('form harian: bahan masuk hari ini dari Logistik hanya-baca, tanpa isian material', async () => {
  tampil('/proyek/p1/harian?isi=hari-ini')
  expect(screen.queryByLabelText('Nama material')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Tambah material' })).toBeNull()
  expect(within(screen.getByRole('region', { name: '2. Bahan diterima' })).getByText(/Pasir/)).toBeInTheDocument()
})

test('mode Mingguan memakai volume kontrak setelah CCO disetujui (sama dengan dashboard)', async () => {
  const { dataRabContoh } = await import('../ahsp-rab/rab-uji')
  rabUji.data = dataRabContoh({ status: 'disahkan' })
  pg.data = { ...pg.data,
    harian: [{ id: 'h1', proyek_id: 'p1', tanggal: '2026-08-04', cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah', catatan: '', kendala: '', dibuat_oleh: null }],
    kegiatan: [{ id: 'k1', laporan_id: 'h1', rab_item_id: 'i1', volume: '10' }] }
  ccoUji.data = { cco: [{ id: 'c1', tanggal: '2026-08-05', status: 'disetujui' }], item: [{ cco_id: 'c1', rab_item_id: 'i1', volume_menjadi: 10 }] }
  tampil('/proyek/p1/harian?mode=mingguan')
  expect(within(screen.getByRole('list', { name: 'Daftar minggu' })).getAllByRole('listitem')[1]).toHaveTextContent('Realisasi 100%')
})

test('form laporan yang sudah diubah dijaga dari muat ulang / tutup tab sampai disimpan atau ditutup', async () => {
  const tutupHalaman = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented }
  const r = tampil('/proyek/p1/harian?isi=hari-ini')
  expect(tutupHalaman()).toBe(false)
  await userEvent.type(screen.getByLabelText('Instruksi pengawas / direksi'), 'Pasang bata')
  expect(tutupHalaman()).toBe(true)
  r.unmount()
  expect(tutupHalaman()).toBe(false)
})

test('laporan tersimpan: satu pemberitahuan saja, dan Tambah foto membuka bagian Foto di laporan yang sama', async () => {
  tampil('/proyek/p1/harian?isi=hari-ini')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan laporan' }))
  const lanjut = await screen.findByRole('button', { name: 'Tambah foto' })
  expect(screen.getAllByText(/Laporan harian tersimpan/)).toHaveLength(1)
  await userEvent.click(lanjut)
  expect(screen.getByLabelText('Tanggal laporan')).toHaveValue('2026-08-12')
  expect(screen.getByRole('heading', { name: /Dokumentasi foto/ })).toBeInTheDocument()
})

test('panduan dimatikan: hanya kabar tersimpan, tanpa ajakan', async () => {
  localStorage.setItem('rs-panduan', '0')
  tampil('/proyek/p1/harian?isi=hari-ini')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan laporan' }))
  expect(await screen.findByText('Laporan harian tersimpan.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Tambah foto' })).toBeNull()
})

test('review: form laporan yang ditinggalkan lewat menu aplikasi tidak hilang — draf dipulihkan saat dibuka lagi', async () => {
  const r = tampil('/proyek/p1/harian?isi=hari-ini')
  await userEvent.type(screen.getByLabelText('Instruksi pengawas / direksi'), 'Pasang bata')
  r.unmount()
  tampil('/proyek/p1/harian?isi=hari-ini')
  expect(screen.getByLabelText('Instruksi pengawas / direksi')).toHaveValue('Pasang bata')
  expect(screen.getByText('Draf yang belum terkirim dipulihkan.')).toBeInTheDocument()
  const tanya = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  await userEvent.click(screen.getByRole('button', { name: 'Buang draf' }))
  expect(tanya).toHaveBeenCalledWith(expect.stringContaining('12 Agustus 2026'))
  expect(screen.getByLabelText('Instruksi pengawas / direksi')).toHaveValue('Pasang bata')
  await userEvent.click(screen.getByRole('button', { name: 'Buang draf' }))
  expect(screen.getByLabelText('Instruksi pengawas / direksi')).toHaveValue('')
  tanya.mockRestore()
})

test('laporan yang masih menunggu sinyal tetap tampil di formulir, dan tidak bisa dihapus dari server', () => {
  localStorage.setItem('rs-antrean-harian', JSON.stringify([{ id: 'q1', proyek_id: 'p1', tanggal: '2026-08-12', cuaca_pagi: 'hujan', cuaca_siang: null, cuaca_sore: null,
    catatan: 'Pasang bata', kendala: '', tenaga: [{ jenis: 'mandor', jumlah: 2 }], alat: [], material: [], kegiatan: [] }]))
  tampil('/proyek/p1/harian')
  expect(screen.getByText('Tersimpan di HP, menunggu sinyal')).toBeInTheDocument()
  expect(screen.getByLabelText('Instruksi pengawas / direksi')).toHaveValue('Pasang bata')
  expect(screen.getByLabelText('Mandor')).toHaveValue('2')
  expect(screen.queryByRole('button', { name: 'Hapus laporan' })).toBeNull()
})

test('gagal simpan: pesannya di dalam bar Simpan, jadi selalu terlihat', async () => {
  const api = await import('./api-pengawasan')
  ;(api.simpanHarian as Mock).mockRejectedValueOnce(new Error('Belum tersimpan karena ada gangguan.'))
  tampil('/proyek/p1/harian')
  const simpan = screen.getByRole('button', { name: 'Simpan laporan' })
  await userEvent.click(simpan)
  const galat = await screen.findByText('Belum tersimpan karena ada gangguan.')
  expect(simpan.closest('.bar-simpan')).toContainElement(galat)
})

test('tersimpan tanpa sinyal: kabarnya lewat pemberitahuan', async () => {
  const api = await import('./api-pengawasan')
  ;(api.simpanHarian as Mock).mockResolvedValueOnce('antre')
  tampil('/proyek/p1/harian')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan laporan' }))
  expect((await screen.findByText(/Tersimpan di HP\. Terkirim otomatis/)).closest('[data-toast]')).not.toBeNull()
})

test('laporan yang gagal terkirim baru dibuang setelah dikonfirmasi', async () => {
  localStorage.setItem('rs-antrean-harian-gagal', JSON.stringify([{ laporan: { id: 'g1', proyek_id: 'p1', tanggal: '2026-08-11' }, pesan: 'Ditolak' }]))
  tampil('/proyek/p1/harian')
  const tanya = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  await userEvent.click(screen.getByRole('button', { name: 'Buang' }))
  expect(tanya).toHaveBeenCalledWith(expect.stringContaining('11 Agustus 2026'))
  expect(screen.getByText('Gagal terkirim')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Buang' }))
  expect(screen.queryByText('Gagal terkirim')).toBeNull()
  tanya.mockRestore()
})

test('tanggal yang belum tiba atau sebelum proyek mulai ditolak di bawah field, hari di pita tidak bisa dipilih', async () => {
  const { fireEvent } = await import('@testing-library/react')
  tampil('/proyek/p1/harian')
  const t = screen.getByLabelText(/^Tanggal/, { selector: 'input[type=date]' })
  expect(t).toHaveValue('2026-08-12')
  fireEvent.change(t, { target: { value: '2026-08-13' } })
  expect(screen.getByText('Tanggal ini belum tiba')).toBeInTheDocument()
  expect(t).toBeInvalid()
  fireEvent.change(t, { target: { value: '2026-08-01' } })
  expect(screen.getByText(/Tanggal ini sebelum proyek mulai/)).toBeInTheDocument()
  fireEvent.change(t, { target: { value: '2026-08-10' } })
  expect(t).toBeValid()
  expect(t).toHaveValue('2026-08-10')
})

test('RAB yang belum dikunci: laporan belum bisa diisi, ada jalan ke RAB', () => {
  rabUji.data = { item: [], proyek: { status_rab: 'draf' } }
  tampil('/proyek/p1/harian')
  expect(screen.getByText('RAB belum dikunci')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Buka RAB' })).toHaveAttribute('href', '/proyek/p1/rab')
  expect(screen.queryByRole('button', { name: /Simpan/ })).toBeNull()
})
