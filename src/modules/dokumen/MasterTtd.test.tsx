import { harusMengarahkan } from '../../test-arahan'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, type Mock } from 'vitest'
import { simpanProyek } from '../proyek/api'
import { useJabatan } from '../tim/useJabatan'
import * as apiTtd from './api-ttd'
import { MasterTtd } from './MasterTtd'

const data = { proyek: { id: 'p1', nama_sekolah: 'SDN 1' }, pejabat: [{ peran: 'kepala_sekolah', nama: 'Bu Kepala', nip: '1971' }] }
vi.mock('../proyek/api', () => ({ useProyek: () => ({ data }), ambilProyek: vi.fn(async () => data), simpanProyek: vi.fn(),
  keProyekInput: () => ({ nama_sekolah: 'SDN 1', pejabat: { kepala_sekolah: { nama: 'Bu Kepala', nip: '1971' }, bendahara: { nama: 'Pak Kas', nip: '' } } }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u1', team_leader: false } }) }))
vi.mock('./api-ttd', () => ({ simpanPenandaTangan: vi.fn(), hapusPenandaTangan: vi.fn(),
  usePenandaTangan: () => ({ data: [{ id: 't1', jabatan: 'PPK', nama: 'Pak PPK', nip: '', instansi: 'Dinas' }] }),
  useAturanDokumen: () => ({ data: { teks: {}, ttd: { 'lapangan-harian': { ukuran: {}, kolom: [{ judul: 'PPK', sumber: 'daftar', penanda_tangan_id: 't1' }] } } } }) }))

const tampil = (jabatan: string[]) => {
  vi.clearAllMocks()
  ;(useJabatan as Mock).mockReturnValue(jabatan)
  render(<QueryClientProvider client={new QueryClient()}><MasterTtd proyekId="p1" onTutup={() => {}} /></QueryClientProvider>)
}

test('mengubah pejabat menyimpan Data sekolah tanpa menghapus pejabat lain', async () => {
  tampil(['perencana'])
  const nama = screen.getByLabelText('Nama Kepala Sekolah')
  await userEvent.clear(nama)
  await userEvent.type(nama, 'Bu Baru')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan Kepala Sekolah' }))
  expect(simpanProyek).toHaveBeenCalledWith({ nama_sekolah: 'SDN 1', pejabat: { kepala_sekolah: { nama: 'Bu Baru', nip: '1971' }, bendahara: { nama: 'Pak Kas', nip: '' } } }, 'p1')
})

test('daftar kantor: pemakaian terlihat, nama wajib, hapus bertanya dulu; tanpa hak pejabat hanya dibaca', async () => {
  tampil(['pengawas'])
  expect(screen.getByLabelText('Nama Kepala Sekolah')).toHaveAttribute('readonly')
  const orang = within(screen.getByRole('group', { name: 'Pak PPK' }))
  expect(orang.getByText('Dipakai di sekolah ini: Laporan harian')).toBeInTheDocument()
  await userEvent.click(orang.getByRole('button', { name: 'Hapus Pak PPK' }))
  expect(apiTtd.hapusPenandaTangan).not.toHaveBeenCalled()
  await userEvent.click(orang.getByRole('button', { name: 'Ya, hapus' }))
  expect(apiTtd.hapusPenandaTangan).toHaveBeenCalledWith('t1')
  await userEvent.type(screen.getByLabelText('Jabatan Orang baru'), 'Pengawas Dinas')
  await harusMengarahkan(screen.getByRole('button', { name: 'Tambah Orang baru' }), 'Isi nama dulu', () => screen.getByLabelText('Nama Orang baru'))
  await userEvent.type(screen.getByLabelText('Nama Orang baru'), 'Pak Dinas')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah Orang baru' }))
  expect(apiTtd.simpanPenandaTangan).toHaveBeenCalledWith({ id: undefined, nama: 'Pak Dinas', jabatan: 'Pengawas Dinas', nip: '', instansi: '' })
})
