import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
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
  pekerja: [], hariKerja: [], material: [], transport: [], penerima: [], pelaksana: [], aktual: [],
}
vi.mock('./api-keuangan', async (asli) => ({ ...(await asli<typeof api>()), useKeuangan: () => ({ isLoading: false, data }), simpanTransaksi: vi.fn() }))
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { pejabat: [], proyek: {
  id: 'p1', nama_sekolah: 'SDN 1', npsn: '20311677', jenjang: 'SD', tahun_anggaran: 2026, nilai_bantuan: 300_000_000, kabupaten: 'Kota Bogor', provinsi: 'Jawa Barat',
  tanggal_mulai: '2026-08-01', durasi_hari: 120,
} } }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: vi.fn() }))

function tampil(jabatan: string[], path = '/proyek/p1/keuangan', pola = '/proyek/:id/keuangan', el = <HalamanKeuangan />) {
  ;(useJabatan as Mock).mockReturnValue(jabatan)
  ;(useSesi as Mock).mockReturnValue({ pengguna: { id: 'u', team_leader: false } })
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[path]}><Routes><Route path={pola} element={el} /></Routes></MemoryRouter></QueryClientProvider>)
}

beforeEach(() => vi.clearAllMocks())

test('ringkasan saldo dihitung dari transaksi dan pajak', () => {
  tampil(['admin'])
  expect(screen.getByText('Rp 207.400.000')).toBeInTheDocument()
  expect(screen.getByText('Rp 39.000')).toBeInTheDocument()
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

test('pengawas hanya melihat, tanpa form dan tanpa tab aktual', () => {
  tampil(['pengawas'])
  expect(screen.queryByRole('button', { name: 'Simpan transaksi' })).not.toBeInTheDocument()
  expect(screen.queryByRole('tab', { name: 'Aktual & plafon' })).not.toBeInTheDocument()
})

test('cetak BKU Agustus: saldo akhir dan terbilang', () => {
  tampil(['admin'], '/proyek/p1/keuangan/cetak/buku/bku/2026-08', '/proyek/:id/keuangan/cetak/buku/:jenis/:bulan', <HalamanCetakBuku />)
  expect(screen.getByText(/BUKU KAS UMUM/)).toBeInTheDocument()
  expect(screen.getAllByText('Rp 207.400.000').length).toBeGreaterThan(0)
})
