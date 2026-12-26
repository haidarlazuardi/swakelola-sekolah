import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, type Mock } from 'vitest'
import { HalamanAnggota } from './HalamanAnggota'
import * as api from './api'

vi.mock('./api', () => ({
  daftarAnggotaKantor: vi.fn().mockResolvedValue([]),
  useAnggotaKantor: vi.fn(() => ({ data: [], isLoading: false, isError: false })),
  tambahAnggota: vi.fn(),
  setAktif: vi.fn(),
  setPeranUtama: vi.fn().mockResolvedValue(undefined),
  setTeamLeader: vi.fn().mockResolvedValue(undefined),
  gantiPetugas: vi.fn().mockResolvedValue(1),
  useAktivitasAnggota: () => ({ data: new Map([['w', '2026-12-01T00:00:00Z']]) }),
  usePenugasanSemua: () => ({ data: [{ proyek_id: 'a', pengguna_id: 'w', jabatan: 'pengawas' }] }),
  aturSandi: vi.fn().mockResolvedValue(undefined),
}))
vi.mock('../../layout/Toast', () => ({ useToast: () => ({ tampilkan: vi.fn(), tutup: vi.fn() }) }))
vi.mock('./TimBawaan', () => ({ TimBawaan: () => null }))
vi.mock('./PetugasSekolah', () => ({ PetugasSekolah: () => null }))
vi.mock('../proyek/api', () => ({ useDaftarProyek: () => ({ data: [{ id: 'a', nama_sekolah: 'SDN Satu' }] }) }))
vi.mock('../../auth/useSesi', () => ({
  useSesi: () => ({ status: 'masuk', pengguna: { id: 'tl', team_leader: true, nama: 'TL' }, pesan: null, keluar: vi.fn() }),
}))

function tampil() {
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><HalamanAnggota /></MemoryRouter></QueryClientProvider>)
}

const pilihMenu = async (nama: string, aksi: string) => { await userEvent.click(screen.getByRole('button', { name: `Menu ${nama}` })); await userEvent.click(screen.getByRole('menuitem', { name: aksi })) }

const isiAkun = async (nama = 'Rina Wati') => {
  await userEvent.click(screen.getByRole('button', { name: 'Buat akun anggota' }))
  await userEvent.type(screen.getByLabelText('Nama'), nama)
  await userEvent.click(screen.getByRole('radio', { name: 'Pengawas' }))
}

test('membuat akun sekali jadi: username dari nama, sekolah dicentang, lalu pesan siap dikirim', async () => {
  ;(api.tambahAnggota as Mock).mockResolvedValue(undefined)
  tampil()
  await isiAkun()
  expect(screen.getByLabelText('Username untuk masuk')).toHaveValue('rina')
  const sandi = (screen.getByLabelText('Kata sandi') as HTMLInputElement).value
  await userEvent.click(screen.getByRole('checkbox', { name: 'SDN Satu' }))
  await userEvent.click(screen.getByRole('button', { name: 'Buat akun' }))
  await waitFor(() => expect(api.tambahAnggota).toHaveBeenCalledWith({ nama: 'Rina Wati', username: 'rina', passwordSementara: sandi, jabatan: 'pengawas', proyekIds: ['a'] }))
  const d = await screen.findByRole('dialog', { name: 'Akun Rina Wati sudah jadi' })
  expect(d).toHaveTextContent(`Username: rina Kata sandi: ${sandi}`)
  expect(decodeURIComponent(within(d).getByRole('link', { name: 'Kirim lewat WhatsApp' }).getAttribute('href')!)).toContain(`Kata sandi: ${sandi}\n\nPeran: Pengawas\nSekolah: SDN Satu`)
})

test('isian kurang dan username terpakai: pesannya di bawah kolomnya, akun tidak dikirim dua kali', async () => {
  ;(api.tambahAnggota as Mock).mockReset().mockRejectedValue(new Error('Username sudah dipakai. Coba yang lain.'))
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Buat akun anggota' }))
  await userEvent.click(screen.getByRole('button', { name: 'Buat akun' }))
  expect(screen.getByText('Isi namanya')).toBeInTheDocument()
  expect(screen.getByText('Pilih perannya')).toBeInTheDocument()
  expect(api.tambahAnggota).not.toHaveBeenCalled()
  await userEvent.type(screen.getByLabelText('Nama'), 'Rina')
  await userEvent.click(screen.getByRole('radio', { name: 'Admin' }))
  await userEvent.click(screen.getByRole('button', { name: 'Buat akun' }))
  expect(await screen.findByText('Username sudah dipakai. Coba yang lain.')).toBeInTheDocument()
  expect(screen.getByLabelText('Username untuk masuk')).toHaveAttribute('aria-invalid', 'true')
})

test('Team Leader membuat kata sandi baru lalu mengirimnya; sesama Team Leader tidak bisa diatur', async () => {
  ;(api.useAnggotaKantor as Mock).mockReturnValue({ isLoading: false, isError: false, data: [
    { id: 'tl', nama: 'TL', email: 'tl@uji.id', team_leader: true, aktif: true }, { id: 'r', nama: 'Rina', email: 'rina@swakelola-sekolah.pages.dev', team_leader: false, aktif: true }] })
  tampil()
  expect(screen.queryByRole('button', { name: 'Menu TL' })).toBeNull()
  await pilihMenu('Rina', 'Buat kata sandi baru')
  const kolom = screen.getByLabelText('Kata sandi')
  await userEvent.clear(kolom)
  await userEvent.type(kolom, 'pendek')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan kata sandi' }))
  expect(screen.getByText('Minimal 8 karakter')).toBeInTheDocument()
  await userEvent.type(kolom, '-jadi-panjang')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan kata sandi' }))
  expect(api.aturSandi).toHaveBeenCalledWith('r', 'pendek-jadi-panjang')
  expect(await screen.findByRole('dialog', { name: 'Kata sandi Rina sudah diganti' })).toHaveTextContent('Username: rina Kata sandi: pendek-jadi-panjang')
})

test('anggota: beban dan aktivitas terlihat, tugasnya bisa dipindah, dan bisa dijadikan Team Leader', async () => {
  ;(api.useAnggotaKantor as Mock).mockReturnValue({ data: [{ id: 'w', nama: 'Budi', email: 'b@x', aktif: true, team_leader: false }, { id: 'r', nama: 'Rani', email: 'r@x', aktif: true, team_leader: false }] })
  const c = vi.spyOn(window, 'confirm').mockReturnValue(true)
  tampil()
  expect(screen.getByRole('button', { name: 'Pilih Budi, 1 sekolah' }).closest('li')).toHaveAttribute('title', 'b@x · Terakhir mengisi 1 Desember 2026')
  expect(within(screen.getByRole('region', { name: 'Pengawas' })).getByText('Budi')).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Belum ada peran' })).getByText('Rani')).toBeInTheDocument()
  await pilihMenu('Budi', 'Ganti dengan orang lain')
  await userEvent.selectOptions(screen.getByLabelText('Pengganti'), 'r')
  await userEvent.click(screen.getByRole('button', { name: 'Pindahkan tugas' }))
  await waitFor(() => expect(api.gantiPetugas).toHaveBeenCalledWith('w', 'r'))
  expect(await screen.findByText('Tugas Budi sudah dipindah ke Rani.')).toBeInTheDocument()
  await pilihMenu('Rani', 'Jadikan Team Leader')
  await waitFor(() => expect(api.setTeamLeader).toHaveBeenCalledWith('r', true))
  await pilihMenu('Budi', 'Nonaktifkan')
  expect(c).toHaveBeenLastCalledWith(expect.stringContaining('masih bertugas di 1 sekolah'))
  c.mockRestore()
})

test('peran utama bisa diberikan tanpa proyek: lewat menu, atau menyeret ke kelompok peran', async () => {
  ;(api.useAnggotaKantor as Mock).mockReturnValue({ data: [{ id: 'r', nama: 'Rani', email: 'r@x', aktif: true, team_leader: false }] })
  tampil()
  await pilihMenu('Rani', 'Peran utama')
  await userEvent.click(screen.getByRole('menuitem', { name: 'Perencana' }))
  await waitFor(() => expect(api.setPeranUtama).toHaveBeenCalledWith('r', 'perencana'))
  fireEvent.dragStart(screen.getByRole('button', { name: /^Pilih Rani/ }).closest('li')!, { dataTransfer: { setData: vi.fn() } })
  const admin = await screen.findByRole('region', { name: 'Admin' })
  await waitFor(() => expect(admin).toHaveClass('is-terima'))
  fireEvent.drop(admin)
  await waitFor(() => expect(api.setPeranUtama).toHaveBeenLastCalledWith('r', 'admin'))
})
