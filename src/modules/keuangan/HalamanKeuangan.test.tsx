import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { ToastProvider } from '../../layout/Toast'
import { HalamanKeuangan } from './HalamanKeuangan'
import * as api from './api-keuangan'
import { useJabatan } from '../tim/useJabatan'
import { useSesi } from '../../auth/useSesi'
import { HalamanCetakBuku } from '../dokumen/CetakKeuangan'

const data: api.DataKeuangan = {
  transaksi: [
    { id: 't1', tanggal: '2026-08-01', uraian: 'Dana tahap 1', jenis: 'masuk', kas: 'bank', ke_kas: null, kategori: 'dana_masuk', nominal: 210_000_000, penerima: 'Kemendikdasmen', nomor_bukti: '' },
    { id: 't2', tanggal: '2026-08-03', uraian: 'Semen 40 zak', jenis: 'keluar', kas: 'bank', ke_kas: null, kategori: 'bahan', nominal: 2_600_000, penerima: 'TB Maju', nomor_bukti: 'N-01' },
  ],
  pajak: [{ id: 'pj1', transaksi_id: 't2', jenis: 'pph22', nominal: 39_000, disetor_pada: null }],
  pekerja: [], hariKerja: [], material: [], transport: [], penerima: [], pelaksana: [], aktual: [], bayarUpah: [], tutup: [], nota: [],
}
vi.mock('./api-keuangan', async (asli) => ({ ...(await asli<typeof api>()), useKeuangan: () => ({ isLoading: false, data }), simpanTransaksi: vi.fn(), hapusTransaksi: vi.fn(), catatUpah: vi.fn(), simpanTransport: vi.fn(), tutupBuku: vi.fn(), bukaBuku: vi.fn(), aturNomorBukti: vi.fn(), setorPajak: vi.fn() }))
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { pejabat: [], proyek: {
  id: 'p1', nama_sekolah: 'SDN 1', npsn: '20311677', jenjang: 'SD', tahun_anggaran: 2026, nilai_bantuan: 300_000_000, kabupaten: 'Kota Bogor', provinsi: 'Jawa Barat',
  tanggal_mulai: '2026-08-01', durasi_hari: 120,
} } }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: vi.fn() }))

function tampil(jabatan: string[], path = '/proyek/p1/keuangan', pola = '/proyek/:id/keuangan', el = <HalamanKeuangan />) {
  ;(useJabatan as Mock).mockReturnValue(jabatan)
  ;(useSesi as Mock).mockReturnValue({ pengguna: { id: 'u', team_leader: false } })
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[path]}><ToastProvider><Routes><Route path={pola} element={el} /></Routes></ToastProvider></MemoryRouter></QueryClientProvider>)
}

beforeEach(() => {
  vi.clearAllMocks()
  // Kas tunai data contoh kosong, jadi pengeluaran tunai selalu ditanyakan dulu
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

test('ringkasan saldo dihitung dari transaksi dan pajak', () => {
  tampil(['admin'])
  expect(screen.getByText('Rp 207.439.000,00')).toBeInTheDocument()
  expect(screen.getByText('Rp 39.000,00')).toBeInTheDocument()
})

test('admin mencatat pengeluaran beserta pajak', async () => {
  ;(api.simpanTransaksi as Mock).mockResolvedValue(undefined)
  tampil(['admin'])
  await userEvent.type(screen.getByLabelText('Uraian'), 'Besi 10 mm')
  await userEvent.type(screen.getByLabelText('Nominal (Rp)'), '15.000.000')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah pajak dipungut' }))
  await userEvent.type(screen.getByLabelText('Nominal pajak'), '225.000')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  await waitFor(() => expect(api.simpanTransaksi).toHaveBeenCalled())
  expect((api.simpanTransaksi as Mock).mock.calls[0][0]).toMatchObject({
    jenis: 'keluar', kategori: 'bahan', nominal: 15_000_000, pajak: [{ jenis: 'pph22', nominal: 225_000, disetor_pada: null }],
  })
})

test('pengeluaran menyimpan isian kuitansi BOSP (kode rekening dari daftar, kode kegiatan, wakil toko); uraian rekening tampil', async () => {
  ;(api.simpanTransaksi as Mock).mockResolvedValue(undefined)
  tampil(['admin'])
  await userEvent.type(screen.getByLabelText('Uraian'), 'Cat tembok')
  await userEvent.type(screen.getByLabelText('Nominal (Rp)'), '643.200')
  await userEvent.click(screen.getByText('Data tambahan kuitansi (opsional)'))
  await userEvent.type(screen.getByLabelText('Kode rekening'), '5.1.02.01.01.0001')
  expect(screen.getByText('Belanja Bahan-Bahan Bangunan dan Konstruksi', { selector: 'p' })).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Kode kegiatan'), '05.08.01')
  await userEvent.type(screen.getByLabelText('Nama pemilik/direktur toko'), 'Komang Ruta')
  await userEvent.type(screen.getByLabelText('Jabatan di toko'), 'Direktur')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  await waitFor(() => expect(api.simpanTransaksi).toHaveBeenCalled())
  expect((api.simpanTransaksi as Mock).mock.calls[0][0]).toMatchObject({
    kode_rekening: '5.1.02.01.01.0001', kode_kegiatan: '05.08.01', penerima_wakil: 'Komang Ruta', penerima_jabatan: 'Direktur',
  })
})

test('Ubah memuat transaksi ke form; simpan memakai id yang sama (bukan transaksi baru)', async () => {
  ;(api.simpanTransaksi as Mock).mockResolvedValue(undefined)
  tampil(['admin'])
  const baris = screen.getByText('Semen 40 zak').closest('.list-row') as HTMLElement
  await userEvent.click(within(baris).getByRole('button', { name: 'Ubah' }))
  expect(screen.getByRole('heading', { name: 'Ubah transaksi' })).toBeInTheDocument()
  expect(screen.getByLabelText('Uraian')).toHaveValue('Semen 40 zak')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  await waitFor(() => expect(api.simpanTransaksi).toHaveBeenCalled())
  expect((api.simpanTransaksi as Mock).mock.calls[0][0]).toMatchObject({ id: 't2', nominal: 2_600_000, uraian: 'Semen 40 zak' })
})

test('Ubah transaksi tidak menghapus tanggal setor pajak yang sudah dicatat', async () => {
  ;(api.simpanTransaksi as Mock).mockResolvedValue(undefined)
  data.pajak[0].disetor_pada = '2026-08-10'
  try {
    tampil(['admin'])
    const baris = screen.getByText('Semen 40 zak').closest('.list-row') as HTMLElement
    await userEvent.click(within(baris).getByRole('button', { name: 'Ubah' }))
    await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
    await waitFor(() => expect(api.simpanTransaksi).toHaveBeenCalled())
    expect((api.simpanTransaksi as Mock).mock.calls[0][0].pajak).toEqual([{ jenis: 'pph22', nominal: 39_000, disetor_pada: '2026-08-10' }])
  } finally {
    data.pajak[0].disetor_pada = null
  }
})

test('Batal mengembalikan form ke catat transaksi baru', async () => {
  tampil(['admin'])
  const baris = screen.getByText('Semen 40 zak').closest('.list-row') as HTMLElement
  await userEvent.click(within(baris).getByRole('button', { name: 'Ubah' }))
  await userEvent.click(screen.getByRole('button', { name: 'Batal' }))
  expect(screen.getByRole('heading', { name: 'Catat transaksi' })).toBeInTheDocument()
  expect(screen.getByLabelText('Uraian')).toHaveValue('')
})

test('pengeluaran baru tanpa nomor bukti diberi nomor BNU lanjutan saat disimpan', async () => {
  ;(api.simpanTransaksi as Mock).mockResolvedValue(undefined)
  tampil(['admin'])
  await userEvent.type(screen.getByLabelText('Uraian'), 'Pasir')
  await userEvent.type(screen.getByLabelText('Nominal (Rp)'), '500.000')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  await waitFor(() => expect(api.simpanTransaksi).toHaveBeenCalled())
  expect((api.simpanTransaksi as Mock).mock.calls[0][0].nomor_bukti).toMatch(/^BNU 2\/REVIT\/[IVX]+\/\d{4}$/)
})

test('pengawas hanya melihat, tanpa form dan tanpa tab aktual', () => {
  tampil(['pengawas'])
  expect(screen.queryByRole('button', { name: 'Simpan transaksi' })).not.toBeInTheDocument()
  expect(screen.queryByRole('tab', { name: 'Aktual & plafon' })).not.toBeInTheDocument()
})

test('cetak BKU Agustus: saldo akhir dan terbilang', () => {
  tampil(['admin'], '/proyek/p1/keuangan/cetak/buku/bku/2026-08', '/proyek/:id/keuangan/cetak/buku/:jenis/:bulan', <HalamanCetakBuku />)
  expect(screen.getByText(/BUKU KAS UMUM/)).toBeInTheDocument()
  expect(screen.getAllByText('207.400.000,00').length).toBeGreaterThan(0)
})

test('cetak buku bank format klien: judul BUKU BANK, kolom bernomor, saldo awal, tanpa baris pajak, TTD tiga pihak', () => {
  tampil(['admin'], '/proyek/p1/keuangan/cetak/buku/bank/2026-08', '/proyek/:id/keuangan/cetak/buku/:jenis/:bulan', <HalamanCetakBuku />)
  expect(screen.getByText('BUKU BANK')).toBeInTheDocument()
  expect(screen.getByText('Bulan Agustus 2026')).toBeInTheDocument()
  const tabel = screen.getByText('Saldo awal').closest('table')!
  expect(within(tabel).getByRole('columnheader', { name: 'Debet/ Penerimaan (Rp)' })).toBeInTheDocument()
  expect(within(tabel).getByText('Saldo awal')).toBeInTheDocument()
  expect(within(tabel).queryByText(/PPh 22/)).toBeNull()
  expect(within(tabel).getByText('Semen 40 zak')).toBeInTheDocument()
  expect(screen.getByText('Mengetahui,')).toBeInTheDocument()
  expect(screen.getByText('Kepala SDN 1,')).toBeInTheDocument()
  expect(screen.getByText('Ketua P2SP,')).toBeInTheDocument()
  expect(screen.getByText('Bendahara P2SP,')).toBeInTheDocument()
})

test('I10: simpan gagal tidak mengosongkan form; kirim ulang memakai id yang sama (tidak dobel)', async () => {
  ;(api.simpanTransaksi as Mock).mockRejectedValueOnce(new Error('Sinyal putus')).mockResolvedValue(undefined)
  tampil(['admin'])
  await userEvent.type(screen.getByLabelText('Uraian'), 'Besi 10 mm')
  await userEvent.type(screen.getByLabelText('Nominal (Rp)'), '15.000.000')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(await screen.findByText('Sinyal putus')).toBeInTheDocument()
  expect(screen.getByLabelText('Uraian')).toHaveValue('Besi 10 mm')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  await waitFor(() => expect(api.simpanTransaksi).toHaveBeenCalledTimes(2))
  const [a, b] = (api.simpanTransaksi as Mock).mock.calls.map((c) => c[0].id)
  expect(a).toBeTruthy()
  expect(a).toBe(b)
})

test('panduan: setelah pengeluaran baru tersimpan muncul tautan cetak kuitansinya', async () => {
  ;(api.simpanTransaksi as Mock).mockResolvedValue(undefined)
  tampil(['admin'])
  await userEvent.type(screen.getByLabelText('Uraian'), 'Semen 40 sak')
  await userEvent.type(screen.getByLabelText('Nominal (Rp)'), '2.600.000')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  await waitFor(() => expect(api.simpanTransaksi).toHaveBeenCalled())
  const id = (api.simpanTransaksi as Mock).mock.calls[0][0].id
  expect(await screen.findByRole('link', { name: 'Cetak kuitansi' })).toHaveAttribute('href', `/proyek/p1/keuangan/cetak/kuitansi/${id}`)
})

test('hapus banyak transaksi: satu konfirmasi, kegagalan sebagian diberitahukan', async () => {
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
  ;(api.hapusTransaksi as Mock).mockImplementation(async (id: string) => { if (id === 't1') throw new Error('Tidak berhak') })
  tampil(['admin'])
  await userEvent.click(screen.getByRole('switch', { name: 'Pilih banyak' }))
  await userEvent.click(screen.getByRole('checkbox', { name: 'Pilih semua transaksi' }))
  await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Hapus' }))
  expect(konfirmasi).toHaveBeenCalledTimes(1)
  expect(await screen.findByText('1 transaksi dihapus, 1 gagal: Tidak berhak')).toBeInTheDocument()
  expect(api.hapusTransaksi).toHaveBeenCalledTimes(2)
  konfirmasi.mockRestore()
})

test('tanpa hak kelola: klik kanan transaksi hanya cetak dan salin', () => {
  tampil(['pengawas'])
  fireEvent.contextMenu(screen.getByText('Semen 40 zak'))
  expect(screen.getAllByRole('menuitem').map((x) => x.textContent)).toEqual(['Cetak kuitansi', 'Nota dan setoran pajak', 'Pilih baris ini', 'Salin baris'])
})

test('pengeluaran melebihi saldo kas ditanyakan dulu; batal = tidak tersimpan', async () => {
  ;(window.confirm as Mock).mockReturnValue(false)
  tampil(['admin'])
  await userEvent.type(screen.getByLabelText('Uraian'), 'Upah tukang')
  await userEvent.type(screen.getByLabelText('Nominal (Rp)'), '1.000.000')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Saldo kas tunai kurang Rp 1.000.000,00'))
  expect(api.simpanTransaksi).not.toHaveBeenCalled()
  // Dari bank saldonya cukup: langsung tersimpan
  ;(window.confirm as Mock).mockClear()
  await userEvent.selectOptions(screen.getByLabelText('Kas'), 'bank')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  await waitFor(() => expect(api.simpanTransaksi).toHaveBeenCalled())
  expect(window.confirm).not.toHaveBeenCalled()
})

test('daftar transaksi bisa dicari dan disaring', async () => {
  tampil(['admin'])
  await userEvent.type(screen.getByLabelText('Cari'), 'semen')
  expect(screen.getByText('Semen 40 zak')).toBeInTheDocument()
  expect(screen.queryByText('Dana tahap 1')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Hapus saringan' }))
  await userEvent.selectOptions(screen.getByLabelText('Kategori transaksi'), 'dana_masuk')
  expect(screen.queryByText('Semen 40 zak')).toBeNull()
  await userEvent.type(screen.getByLabelText('Cari'), 'xyz')
  expect(screen.getByText('Tidak ada transaksi yang cocok.')).toBeInTheDocument()
})

test('pindah tab dengan isian belum disimpan ditanyakan dulu', async () => {
  ;(window.confirm as Mock).mockReturnValue(false)
  tampil(['admin'])
  await userEvent.type(screen.getByLabelText('Uraian'), 'Besi')
  await userEvent.click(screen.getByRole('tab', { name: 'Transport' }))
  expect(screen.getByLabelText('Uraian')).toHaveValue('Besi')
})

// ---------- Rapihan admin ----------
const dengan = async (x: Partial<api.DataKeuangan>, f: () => Promise<void>) => {
  const lama = { ...data }
  Object.assign(data, x)
  try { await f() } finally { Object.assign(data, lama) }
}
const isi = (label: string, nilai: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: nilai } })

test('nomor bukti yang sudah dipakai ditolak di bawah kolomnya', async () => {
  tampil(['admin'])
  await userEvent.type(screen.getByLabelText('Uraian'), 'Pasir')
  await userEvent.type(screen.getByLabelText('Nominal (Rp)'), '500.000')
  await userEvent.type(screen.getByLabelText('Nomor bukti'), 'n-01')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Sudah dipakai untuk "Semen 40 zak"')
  expect(api.simpanTransaksi).not.toHaveBeenCalled()
})

test('tanggal depan dan tanggal di bulan yang ditutup ditolak; transaksi bulan itu tanpa Ubah dan Hapus', () => dengan({ tutup: [{ bulan: '2026-08-01', ditutup_oleh: 'u', ditutup_pada: '2026-09-01T00:00:00Z' }] }, async () => {
  tampil(['admin'])
  expect(screen.getByText('Buku sudah ditutup sampai Agustus 2026.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Ubah' })).toBeNull()
  expect(screen.queryByRole('button', { name: /Hapus transaksi/ })).toBeNull()
  isi('Uraian', 'Pasir'); isi('Nominal (Rp)', '500.000'); isi('Tanggal', '2026-08-20')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Buku sampai 31 Agustus 2026 sudah ditutup')
  isi('Tanggal', '2099-01-01')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan transaksi' }))
  expect(screen.getByRole('alert')).toHaveTextContent('belum tiba')
  expect(api.simpanTransaksi).not.toHaveBeenCalled()
}))

const UDIN = { pekerja: [{ id: 'k1', nama: 'Udin', jenis: 'tukang' as const, upah_harian: 150_000 }], hariKerja: [{ pekerja_id: 'k1', tanggal: '2026-08-03', hari: 1 }, { pekerja_id: 'k1', tanggal: '2026-08-04', hari: 0.5 }] }
test('upah: bayar satu periode dari hari kerja, langsung ke buku kas', () => dengan(UDIN, async () => {
  ;(api.catatUpah as Mock).mockResolvedValue(undefined)
  tampil(['admin'])
  await userEvent.click(screen.getByRole('tab', { name: 'Upah & HOK' }))
  isi('Minggu mulai tanggal', '2026-08-03')
  await userEvent.click(screen.getByRole('button', { name: 'Catat Rp 225.000,00 ke buku kas' }))
  await waitFor(() => expect(api.catatUpah).toHaveBeenCalled())
  expect((api.catatUpah as Mock).mock.calls[0]).toEqual([{ proyek_id: 'p1', dari: '2026-08-03', sampai: '2026-08-09' },
    expect.objectContaining({ tanggal: '2026-08-09', kas: 'tunai', uraian: 'Upah tenaga kerja harian 3 Agustus 2026 s.d. 9 Agustus 2026', nomor_bukti: 'BNU 2/REVIT/VIII/2026' })])
}))

test('upah: hari yang sudah dibayar terkunci dan tidak bisa dibayar dua kali', () => dengan({ ...UDIN, bayarUpah: [{ id: 'b', proyek_id: 'p1', dari: '2026-08-03', sampai: '2026-08-04', transaksi_id: 't2' }] }, async () => {
  tampil(['admin'])
  await userEvent.click(screen.getByRole('tab', { name: 'Upah & HOK' }))
  isi('Minggu mulai tanggal', '2026-08-03')
  expect(screen.getByLabelText('Hari kerja Udin 2026-08-04')).toBeDisabled()
  expect(screen.getByLabelText('Hari kerja Udin 2026-08-05')).toBeEnabled()
  expect(screen.getByText(/sudah dibayar. Pilih periode sesudahnya/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /ke buku kas/ })).toBeNull()
  expect(screen.getByRole('link', { name: 'Daftar upah' })).toHaveAttribute('href', '/proyek/p1/keuangan/cetak/daftar-upah/t2')
}))

test('transport: sekali simpan mencatat daftar penerima dan transaksinya', async () => {
  ;(api.simpanTransport as Mock).mockResolvedValue(undefined)
  tampil(['admin'])
  await userEvent.click(screen.getByRole('tab', { name: 'Transport' }))
  isi('Tanggal', '2026-08-06'); isi('Kegiatan', 'Rapat'); isi('Transport per orang (Rp)', '50.000'); isi('Penerima (satu per baris: Nama - Jabatan)', 'Dadang - Ketua\nRina')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan daftar transport' }))
  await waitFor(() => expect(api.simpanTransport).toHaveBeenCalled())
  const [t, penerima, bayar] = (api.simpanTransport as Mock).mock.calls[0]
  expect(t).toMatchObject({ proyek_id: 'p1', kegiatan: 'Rapat', nominal_per_orang: 50_000 })
  expect(penerima).toEqual([{ nama: 'Dadang', jabatan: 'Ketua' }, { nama: 'Rina', jabatan: '' }])
  expect(bayar).toMatchObject({ tanggal: '2026-08-06', kas: 'tunai', uraian: 'Transport P2SP: Rapat' })
})

test('tutup buku: daftar periksa menunjuk transaksi, menutup setelah konfirmasi; hanya Team Leader bisa membuka', () => dengan({ tutup: [{ bulan: '2026-07-01', ditutup_oleh: 'u', ditutup_pada: '2026-08-02T00:00:00Z' }] }, async () => {
  ;(api.tutupBuku as Mock).mockResolvedValue(undefined)
  tampil(['admin'], '/proyek/p1/keuangan?tab=tutup')
  expect(screen.getByLabelText('Bulan buku')).toHaveValue('2026-08')
  expect(screen.queryByRole('button', { name: 'Buka lagi' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Tutup buku Agustus 2026' }))
  await waitFor(() => expect(api.tutupBuku).toHaveBeenCalledWith('p1', '2026-08'))
  const nota = screen.getByText('Nota atau bukti toko sudah dilampirkan').closest('li') as HTMLElement
  await userEvent.click(within(nota).getByRole('button', { name: 'Lihat transaksinya' }))
  expect(screen.getByText('Semen 40 zak')).toBeInTheDocument()
  expect(screen.queryByText('Dana tahap 1')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Tampilkan semua' }))
  expect(screen.getByText('Dana tahap 1')).toBeInTheDocument()
}))

test('setoran pajak: tanggal dan NTPN disimpan dari kotak nota', async () => {
  ;(api.setorPajak as Mock).mockResolvedValue(undefined)
  tampil(['admin'])
  await userEvent.click(screen.getByRole('button', { name: 'Catat setoran' }))
  isi('Tanggal setor', '2026-08-10'); isi('NTPN (dari bukti setor)', 'ab12')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan setoran' }))
  await waitFor(() => expect(api.setorPajak).toHaveBeenCalledWith('pj1', { disetor_pada: '2026-08-10', ntpn: 'AB12' }))
})
