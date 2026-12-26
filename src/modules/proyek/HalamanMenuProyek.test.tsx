import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { HalamanMenuProyek } from './HalamanMenuProyek'
import { HalamanInfoProyek } from './HalamanInfoProyek'
import * as berkas from './api-berkas'
import { arsipkanProyek, simpanProyek } from './api'
import { useSesi } from '../../auth/useSesi'

const proyek = {
  id: 'p1', nama_sekolah: 'SD Negeri Tegallega 2', npsn: '20219102', jenjang: 'SD', tahun_anggaran: 2026, nilai_bantuan: 300_000_000,
  kabupaten: 'Kota Bogor', provinsi: 'Jawa Barat', tanggal_mulai: '2026-08-24', durasi_hari: 120, status_rab: 'disahkan',
  rab_diajukan_pada: null as string | null, logo_path: null, kop_instansi: 'PEMERINTAH KOTA BOGOR', telepon: null, email: null, diubah_pada: 'x',
}
vi.mock('./api', async (asli) => ({
  ...(await asli<typeof import('./api')>()),
  ambilProyek: vi.fn(async () => ({ proyek: { ...proyek, provinsi: 'Diubah orang lain' }, pejabat: [{ id: 'j1', proyek_id: 'p1', peran: 'kepala_sekolah', nama: 'Hj. Nining', nip: null }] })),
  simpanProyek: vi.fn(async () => 'p1'),
  arsipkanProyek: vi.fn(async () => undefined),
  useProyek: () => ({ isLoading: false, data: { proyek, pejabat: [{ id: 'j1', proyek_id: 'p1', peran: 'kepala_sekolah', nama: 'Hj. Nining', nip: null }] } }),
}))
const ringkasan = vi.hoisted(() => ({ data: undefined as unknown, isError: false }))
vi.mock('../dashboard/RingkasanProyek', () => ({ useRingkasanProyek: () => ({ data: ringkasan.data, isError: ringkasan.isError }) }))
vi.mock('../pengawasan/api-pengawasan', async (asli) => ({ ...(await asli<object>()), usePengawasan: () => ({ data: { harian: [
  ...Array.from({ length: 7 }, (_, i) => ({ id: `h${i}`, tanggal: `2026-09-0${i + 1}`, cuaca_pagi: 'cerah', catatan: `Catatan ${i + 1}` })),
], tenaga: [{ laporan_id: 'h6', jenis: 'tukang', jumlah: 4 }, { laporan_id: 'h6', jenis: 'pekerja', jumlah: 6 }], kegiatan: [] } }) }))
vi.mock('../kendali/KendaliProyek', () => ({ KendaliProyek: () => <div>Kendali Team Leader</div> }))
vi.mock('../tim/PanelPenugasan', () => ({ PanelPenugasan: () => <div>Tim proyek</div> }))
const peran = vi.hoisted(() => ({ jabatan: [] as string[] }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: () => peran.jabatan }))
vi.mock('../keuangan/api-keuangan', async (asli) => ({ ...(await asli<object>()), useKeuangan: () => ({ data: {
  transaksi: [
    { id: 't1', tanggal: '2026-08-20', jenis: 'masuk', kas: 'bank', ke_kas: null, kategori: 'dana_masuk', nominal: 210_000_000, uraian: 'Dana tahap 1', penerima: '', nomor_bukti: 'BKM-1' },
    { id: 't2', tanggal: '2026-09-02', jenis: 'keluar', kas: 'tunai', ke_kas: null, kategori: 'bahan', nominal: 15_000_000, uraian: 'Semen 40 sak', penerima: 'TB Maju', nomor_bukti: '' },
  ],
  pajak: [{ id: 'x', transaksi_id: 't2', jenis: 'pph22', nominal: 225_000, disetor_pada: null }],
  pekerja: [], hariKerja: [], material: [], transport: [], penerima: [], pelaksana: [], aktual: [], bayarUpah: [], tutup: [], nota: [],
} }) }))
vi.mock('../dokumen-sekolah/api-dokumen-sekolah', async (asli) => ({ ...(await asli<object>()), useDokumenSekolah: () => ({ data: new Map([['pendahuluan', { jenis: 'pendahuluan', nomor: '01/P2SP', tanggal: '2026-08-01' }]]) }) }))
vi.mock('../../auth/useSesi', () => ({ useSesi: vi.fn() }))
vi.mock('./api-berkas', () => ({ useUrlBerkas: () => ({ data: undefined }), gantiLogo: vi.fn(), simpanKop: vi.fn() }))

function tampil(el: React.ReactElement, path: string, pola: string, tl = true) {
  ;(useSesi as Mock).mockReturnValue({ pengguna: { id: 'u', team_leader: tl } })
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[path]}><Routes><Route path={pola} element={el} /></Routes></MemoryRouter></QueryClientProvider>)
}

beforeEach(() => { vi.clearAllMocks(); peran.jabatan = []; localStorage.clear() })

test('membuka proyek menampilkan Dashboard & Kurva-S ala Rumpaka, bukan formulir', () => {
  ringkasan.data = {
    ring: { rencana: [10, 20, 30, 40, 50], realisasi: [8, 18, 25, 35.5, 0], mingguSekarang: 4, rencanaSekarang: 40, progresFisik: 35.5, deviasi: -4.5, nMinggu: 5 },
    dok: { persen: 60 }, kas: { masuk: 210_000_000, keluar: 150_000_000, saldo: 60_000_000 }, peringatan: ['Terlambat 4,5%'],
  }
  tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id')
  expect(screen.getByRole('heading', { name: 'Dashboard & Kurva-S' })).toBeInTheDocument()
  expect(screen.getByText(/SD Negeri Tegallega 2/)).toBeInTheDocument()
  expect(screen.queryByLabelText('Nama sekolah *')).toBeNull()
  const kartu = (judul: string) => screen.getByRole('heading', { name: judul }).closest('.card') as HTMLElement
  expect(within(kartu('Progres rencana')).getByText('40%')).toBeInTheDocument()
  expect(within(kartu('Progres rencana')).getByText('Minggu ke-4')).toBeInTheDocument()
  expect(within(kartu('Realisasi fisik')).getByText('35,5%')).toBeInTheDocument()
  expect(within(kartu('Deviasi progres')).getByText('-4,5%')).toBeInTheDocument()
  expect(within(kartu('Deviasi progres')).getByText('Terlambat dari jadwal')).toBeInTheDocument()
  expect(within(kartu('Log pengawasan')).getByText('7')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Kurva S rencana dan realisasi' })).toBeInTheDocument()
  expect(within(kartu('Keuangan proyek')).getByText('Rp 60.000.000,00')).toBeInTheDocument()
  expect(within(kartu('Keuangan proyek')).getByText('Terlambat 4,5%')).toBeInTheDocument()
  const riwayat = kartu('Riwayat laporan harian')
  expect(within(riwayat).getAllByRole('row').slice(1).map((r) => r.querySelector('td a')?.getAttribute('aria-label'))).toEqual(
    ['7 September 2026', '6 September 2026', '5 September 2026', '4 September 2026', '3 September 2026'])
  expect(within(riwayat).getAllByRole('row')[1]).toHaveTextContent('10 orang')
  expect(within(riwayat).getByRole('link', { name: 'Laporan baru' })).toHaveAttribute('href', '/proyek/p1/harian?isi=hari-ini')
})

test('dashboard proyek: ringkasan belum siap tampil kerangka, bukan angka kosong', () => {
  ringkasan.data = undefined
  tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id')
  expect(screen.getAllByLabelText('Memuat ringkasan').length).toBeGreaterThan(0)
})

test('dashboard proyek: ringkasan gagal dimuat → pesan dengan Coba lagi, bukan kerangka tanpa akhir', () => {
  Object.assign(ringkasan, { data: undefined, isError: true })
  try {
    tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id')
    expect(screen.getByRole('alert')).toHaveTextContent('Ringkasan proyek tidak bisa dimuat.')
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Memuat')).toBeNull()
  } finally { ringkasan.isError = false }
})

test('langkah berikutnya: perencana diarahkan ke langkah yang belum selesai; pengawas tidak melihatnya', () => {
  ringkasan.data = {
    ring: { rencana: [], realisasi: [], mingguSekarang: 0, rencanaSekarang: null, progresFisik: 0, deviasi: 0, nMinggu: 0 },
    rab: { jumlahItem: 4, tanpaAnalisa: 0, tanpaVolume: 1 }, dok: { persen: 0 }, kas: { masuk: 0, keluar: 0, saldo: 0 }, peringatan: [],
  }
  Object.assign(proyek, { status_rab: 'draf', rab_diajukan_pada: null })
  try {
    peran.jabatan = ['perencana']
    tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id', false)
    const kartu = within(screen.getByRole('region', { name: 'Langkah berikutnya' }))
    expect(kartu.getByRole('link', { name: 'Isi volume' })).toHaveAttribute('href', '/proyek/p1/rab/backup')
    expect(kartu.getByText('1 dari 4 pekerjaan volumenya masih 0')).toBeInTheDocument()
    cleanup()
    peran.jabatan = ['pengawas']
    tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id', false)
    expect(screen.queryByRole('region', { name: 'Langkah berikutnya' })).toBeNull()
  } finally { Object.assign(proyek, { status_rab: 'disahkan' }) }
})

test('info proyek: TL menyimpan kop surat; tidak ada unggah tanda tangan (tanda tangan basah)', async () => {
  ;(berkas.simpanKop as Mock).mockResolvedValue(undefined)
  tampil(<HalamanInfoProyek />, '/proyek/p1/info', '/proyek/:id/info')
  const telp = screen.getByLabelText('Telepon')
  await userEvent.type(telp, '0251-8321')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan kop' }))
  await waitFor(() => expect(berkas.simpanKop).toHaveBeenCalledWith('p1', { kop_instansi: 'PEMERINTAH KOTA BOGOR', telepon: '0251-8321', email: '' }))
  expect(screen.queryByLabelText(/^Tanda tangan/)).toBeNull()
  expect(screen.queryByRole('heading', { name: /Tanda tangan/ })).toBeNull()
})

test('data sekolah: menyimpan alamat memakai data terbaru dari server, hanya isian yang diubah yang ditimpa', async () => {
  tampil(<HalamanInfoProyek />, '/proyek/p1/info', '/proyek/:id/info')
  expect(screen.getByText('1 dari 4 lengkap')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Lengkapi alamat' }))
  await userEvent.type(screen.getByLabelText('Kecamatan'), 'Bogor Tengah')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(simpanProyek).toHaveBeenCalledWith(expect.objectContaining({ kecamatan: 'Bogor Tengah', kabupaten: 'Kota Bogor', provinsi: 'Diubah orang lain' }), 'p1'))
})

test('info proyek: berkas bukan gambar ditolak dengan pesan di bawah field, tanpa unggah', async () => {
  tampil(<HalamanInfoProyek />, '/proyek/p1/info', '/proyek/:id/info')
  await userEvent.upload(screen.getByLabelText('Logo sekolah'), new File(['x'], 'logo.pdf', { type: 'application/pdf' }), { applyAccept: false })
  expect(await screen.findByText('Pilih gambar PNG, JPG, atau WebP.')).toBeInTheDocument()
  expect(berkas.gantiLogo).not.toHaveBeenCalled()
})

test('info proyek: anggota bukan TL hanya melihat, tanpa kontrol unggah', () => {
  tampil(<HalamanInfoProyek />, '/proyek/p1/info', '/proyek/:id/info', false)
  expect(screen.queryByLabelText('Logo sekolah')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Simpan kop' })).toBeNull()
  expect(screen.queryByLabelText('Tanda tangan Kepala Sekolah')).toBeNull()
})

test('RAB menunggu dicek: pengawas diajak mengecek dari dashboard; perencana hanya diberi tahu; hilang setelah terkunci', () => {
  ringkasan.data = undefined
  Object.assign(proyek, { status_rab: 'draf', rab_diajukan_pada: '2026-12-23T03:00:00Z' })
  peran.jabatan = ['pengawas']
  tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id', false)
  expect(screen.getByText('Menunggu dicek')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Cek RAB' })).toHaveAttribute('href', '/proyek/p1/rab')
  cleanup()
  peran.jabatan = ['perencana']
  tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id', false)
  expect(screen.getByRole('link', { name: 'Buka RAB' })).toBeInTheDocument()
  cleanup()
  Object.assign(proyek, { status_rab: 'disahkan' })
  tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id', false)
  expect(screen.queryByText('Menunggu dicek')).toBeNull()
})

test('grafik interaktif progres per menu di dashboard', () => {
  ringkasan.data = {
    ring: { rencana: [10, 20], realisasi: [8, 18], mingguSekarang: 2, rencanaSekarang: 20, progresFisik: 18, deviasi: -2, nMinggu: 2 },
    dok: { persen: 60 }, kas: { masuk: 0, keluar: 0, saldo: 0 }, peringatan: [],
    perMenu: [{ id: 'm1', nama: 'Ruang Kelas', progres: 75 }, { id: 'm2', nama: 'Toilet', progres: 0 }],
  }
  tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id')
  const g = screen.getByRole('figure', { name: 'Progres per bangunan' })
  expect(within(g).getByRole('button', { name: 'Ruang Kelas: Realisasi 75%' })).toBeInTheDocument()
})

test('Admin (bukan TL/pengawas/perencana) melihat dashboard admin: keuangan, dokumen administrasi, perlu perhatian, transaksi terakhir; tanpa Kurva S', () => {
  peran.jabatan = ['admin']
  ringkasan.data = { ring: { rencana: [10], realisasi: [8], mingguSekarang: 1, rencanaSekarang: 10, progresFisik: 8, deviasi: -2, nMinggu: 1 }, dok: { persen: 60 }, kas: { masuk: 0, keluar: 0, saldo: 0 }, peringatan: [], perMenu: [] }
  tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id', false)
  expect(screen.getByRole('heading', { name: 'Dashboard admin' })).toBeInTheDocument()
  expect(screen.queryByRole('figure', { name: 'Kurva S rencana dan realisasi' })).toBeNull()
  const kartu = (judul: string) => screen.getByRole('heading', { name: judul }).closest('.card') as HTMLElement
  expect(kartu('Dana masuk')).toHaveTextContent('Rp 210.000.000,00')
  expect(kartu('Saldo buku kas')).toHaveTextContent('Rp 195.225.000,00')
  expect(kartu('Dokumen administrasi')).toHaveTextContent('1 dari 4')
  expect(screen.getByRole('figure', { name: 'Arus kas per bulan' })).toBeInTheDocument()
  expect(screen.getByRole('figure', { name: 'Pengeluaran per kategori' })).toBeInTheDocument()
  const perhatian = screen.getByRole('list', { name: 'Perlu perhatian admin' })
  expect(perhatian).toHaveTextContent('1 pajak belum disetor')
  expect(perhatian).toHaveTextContent('1 pengeluaran tanpa nomor bukti')
  expect(screen.getByRole('table', { name: 'Transaksi terakhir' })).toHaveTextContent('Semen 40 sak')
  expect(screen.getByRole('link', { name: 'Catat transaksi' })).toHaveAttribute('href', '/proyek/p1/keuangan')
})

test('Admin dengan Intip menyala bisa beralih ke ringkasan proyek (lihat saja)', async () => {
  peran.jabatan = ['admin']
  localStorage.setItem('rs-intip', '1')
  ringkasan.data = { ring: { rencana: [10], realisasi: [8], mingguSekarang: 1, rencanaSekarang: 10, progresFisik: 8, deviasi: -2, nMinggu: 1 }, dok: { persen: 60 }, kas: { masuk: 0, keluar: 0, saldo: 0 }, peringatan: [], perMenu: [] }
  tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id', false)
  await userEvent.click(screen.getByRole('button', { name: 'Ringkasan proyek' }))
  expect(screen.getByRole('heading', { name: 'Dashboard & Kurva-S' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Ringkasan admin' })).toHaveAttribute('aria-pressed', 'false')
})

test('proyek yang belum mulai tidak disebut sesuai jadwal', () => {
  ringkasan.data = {
    ring: { rencana: [10, 20], realisasi: [0, 0], mingguSekarang: 0, rencanaSekarang: 0, progresFisik: 0, deviasi: 0, nMinggu: 2 },
    dok: { persen: 0 }, kas: { masuk: 0, keluar: 0, saldo: 0 }, peringatan: [],
  }
  tampil(<HalamanMenuProyek />, '/proyek/p1', '/proyek/:id')
  expect(screen.getByText('Belum mulai')).toBeInTheDocument()
  expect(screen.queryByText('Sesuai / lebih cepat dari jadwal')).toBeNull()
})

test('mengarsipkan proyek: hanya Team Leader, setelah konfirmasi', async () => {
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(false)
  tampil(<HalamanInfoProyek />, '/proyek/p1/info', '/proyek/:id/info')
  await userEvent.click(screen.getByRole('button', { name: 'Arsipkan' }))
  expect(arsipkanProyek).not.toHaveBeenCalled()
  konfirmasi.mockReturnValue(true)
  await userEvent.click(screen.getByRole('button', { name: 'Arsipkan' }))
  await waitFor(() => expect(arsipkanProyek).toHaveBeenCalledWith('p1', true))
  cleanup()
  tampil(<HalamanInfoProyek />, '/proyek/p1/info', '/proyek/:id/info', false)
  expect(screen.queryByRole('button', { name: 'Arsipkan' })).toBeNull()
  konfirmasi.mockRestore()
})
