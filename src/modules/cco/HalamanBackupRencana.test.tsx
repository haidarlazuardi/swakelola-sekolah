import { harusMengarahkan } from '../../test-arahan'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { dataRabContoh } from '../ahsp-rab/rab-uji'
import * as api from './api-backup'
import { useJabatan } from '../tim/useJabatan'
import { HalamanBackupRencana } from './HalamanBackupRencana'

const contoh = dataRabContoh()
const rab = { ...contoh, proyek: { ...contoh.proyek, rab_diajukan_pada: null as string | null } }
const item = rab.item[0]
const segmen = vi.hoisted(() => ({ data: [] as api.SegmenDb[] }))
vi.mock('./api-backup', async (asli) => ({ ...(await asli<typeof api>()), useBackup: () => ({ isLoading: false, data: segmen.data }), simpanBackup: vi.fn(), simpanKeteranganVolume: vi.fn() }))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ isLoading: false, data: rab }) }))
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { pejabat: [], proyek: { id: 'p1', nama_sekolah: 'SDN 1' } } }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u', team_leader: false } }) }))

const tampil = (jabatan = ['perencana']) => {
  ;(useJabatan as Mock).mockReturnValue(jabatan)
  return render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/proyek/p1/rab/backup']}><Routes><Route path="/proyek/:id/rab/backup" element={<HalamanBackupRencana />} /></Routes></MemoryRouter></QueryClientProvider>)
}
beforeEach(() => { vi.clearAllMocks(); segmen.data = []; item.volume = '0'; rab.proyek.status_rab = 'draf' })

test('tanpa foto dan tanpa segmen: tiap item punya satu kolom Perhitungan', () => {
  tampil()
  expect(screen.queryByText(/Foto/)).toBeNull()
  expect(screen.queryByRole('button', { name: /segmen/i })).toBeNull()
  expect(screen.getByLabelText(`Perhitungan ${item.uraian}`)).toBeInTheDocument()
})

test('ketik rumus seperti Excel: hasil langsung tampil, lalu disimpan sebagai rumus + volume', async () => {
  ;(api.simpanBackup as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.type(screen.getByLabelText(`Perhitungan ${item.uraian}`), '6,97 × 8,12 + 0,232 × 3,335')
  const baris = screen.getByRole('row', { name: new RegExp(`^${item.uraian}`) })
  expect(within(baris).getByTestId('vol-backup')).toHaveTextContent('57,37')
  await userEvent.click(screen.getByRole('button', { name: /Simpan perubahan \(1 item\)/ }))
  expect(api.simpanBackup).toHaveBeenCalledWith('p1', item.id, 'rencana', [{ label: 'B1', rumus: '6,97 × 8,12 + 0,232 × 3,335', qty: 57.3701, p: null, l: null, t: null, koef: null }])
})

test('rumus tak terbaca ditandai dan tidak disimpan', async () => {
  tampil()
  const r = screen.getByLabelText(`Perhitungan ${item.uraian}`)
  await userEvent.type(r, '6,97 × abc')
  expect(r).toHaveAttribute('aria-invalid', 'true')
  await userEvent.click(screen.getByRole('button', { name: /Simpan perubahan/ }))
  expect(api.simpanBackup).not.toHaveBeenCalled()
  expect(screen.getByRole('alert')).toHaveTextContent(/belum benar/)
})

test('mengosongkan rumus membuat volume di RAB menjadi 0', async () => {
  ;(api.simpanBackup as Mock).mockResolvedValue(undefined)
  segmen.data = [{ id: 's1', rab_item_id: item.id, jenis: 'rencana', urutan: 1, label: '', qty: 20, p: null, l: null, t: null, koef: null, rumus: '4 × 5' }]
  tampil()
  const r = screen.getByLabelText(`Perhitungan ${item.uraian}`)
  expect(r).toHaveValue('4 × 5')
  await userEvent.clear(r)
  await userEvent.click(screen.getByRole('button', { name: /Simpan perubahan/ }))
  expect(api.simpanBackup).toHaveBeenCalledWith('p1', item.id, 'rencana', [{ label: 'B1', rumus: '0', qty: 0, p: null, l: null, t: null, koef: null }])
})

test('data lama per segmen tampil sebagai satu baris rumus per segmen', async () => {
  segmen.data = [
    { id: 's1', rab_item_id: item.id, jenis: 'rencana', urutan: 1, label: 'A', qty: 1, p: 10, l: 3, t: null, koef: null },
    { id: 's2', rab_item_id: item.id, jenis: 'rencana', urutan: 2, label: 'B', qty: 2, p: 1.5, l: null, t: null, koef: null },
  ]
  tampil()
  expect(screen.getByLabelText(`Perhitungan ${item.uraian}`)).toHaveValue('1 × 10 × 3')
  expect(screen.getByLabelText(`Perhitungan 2 ${item.uraian}`)).toHaveValue('2 × 1,5')
  await harusMengarahkan(screen.getByRole('button', { name: /Simpan perubahan \(0 item\)/ }), /Belum ada yang diubah/)
  expect(api.simpanBackup).not.toHaveBeenCalled()
})

test('RAB disahkan: hanya baca', () => {
  rab.proyek.status_rab = 'disahkan'
  segmen.data = [{ id: 's1', rab_item_id: item.id, jenis: 'rencana', urutan: 1, label: '', qty: 20, p: null, l: null, t: null, koef: null, rumus: '4 × 5' }]
  tampil()
  expect(screen.queryByLabelText(`Perhitungan ${item.uraian}`)).toBeNull()
  expect(screen.getByText('4 × 5')).toBeInTheDocument()
  expect(screen.getByText(/RAB sudah terkunci/)).toBeInTheDocument()
})

test('RAB sedang menunggu dicek: hanya baca, dengan petunjuk menariknya kembali', () => {
  rab.proyek.status_rab = 'draf'
  rab.proyek.rab_diajukan_pada = '2026-12-23T03:00:00Z'
  tampil()
  expect(screen.queryByLabelText(`Perhitungan ${item.uraian}`)).toBeNull()
  expect(screen.getByText(/RAB sedang menunggu dicek/)).toBeInTheDocument()
  rab.proyek.rab_diajukan_pada = null
})

test('tombol + menambah baris di bawahnya; volume = jumlah semua baris dan tersimpan per baris', async () => {
  ;(api.simpanBackup as Mock).mockResolvedValue(undefined)
  tampil()
  const baris = screen.getByRole('row', { name: new RegExp(`^${item.uraian}`) })
  await userEvent.type(screen.getByLabelText(`Perhitungan ${item.uraian}`), '10 × 2')
  await userEvent.click(within(baris).getByRole('button', { name: `Tambah baris perhitungan ${item.uraian}` }))
  const kedua = screen.getByLabelText(`Perhitungan 2 ${item.uraian}`)
  expect(kedua).toHaveFocus()
  await userEvent.type(kedua, '10 + 1')
  expect(within(baris).getByTestId('vol-backup')).toHaveTextContent('31')
  await userEvent.click(screen.getByRole('button', { name: /Simpan perubahan \(1 item\)/ }))
  const kosong = { p: null, l: null, t: null, koef: null }
  expect(api.simpanBackup).toHaveBeenCalledWith('p1', item.id, 'rencana', [{ ...kosong, label: 'B1', rumus: '10 × 2', qty: 20 }, { ...kosong, label: 'B2', rumus: '10 + 1', qty: 11 }])
})

test('menambah baris kosong belum dianggap perubahan; baris tambahan bisa dihapus', async () => {
  segmen.data = [{ id: 's1', rab_item_id: item.id, jenis: 'rencana', urutan: 1, label: '', qty: 20, p: null, l: null, t: null, koef: null, rumus: '4 × 5' }]
  tampil()
  await userEvent.click(screen.getByRole('button', { name: `Tambah baris perhitungan ${item.uraian}` }))
  await harusMengarahkan(screen.getByRole('button', { name: /Simpan perubahan/ }), /Belum ada yang diubah/, () => screen.getByLabelText(`Perhitungan ${item.uraian}`))
  expect(api.simpanBackup).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: `Hapus baris perhitungan 2 ${item.uraian}` }))
  expect(screen.queryByLabelText(`Perhitungan 2 ${item.uraian}`)).toBeNull()
})

test('hitungan besi: koefisien dipilih dari daftar atau diketik, hasil panjang × koefisien', async () => {
  ;(api.simpanBackup as Mock).mockResolvedValue(undefined)
  tampil()
  const baris = screen.getByRole('row', { name: new RegExp(`^${item.uraian}`) })
  await userEvent.type(screen.getByLabelText(`Perhitungan ${item.uraian}`), '12 × 4,5')
  const koef = screen.getByLabelText(`Koefisien besi ${item.uraian}`)
  await userEvent.type(koef, 'x')
  expect(within(baris).getByText('Koefisien harus angka lebih dari 0')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /Simpan perubahan/ }))
  expect(api.simpanBackup).not.toHaveBeenCalled()
  await userEvent.selectOptions(screen.getByLabelText(`Pilih besi ${item.uraian}`), 'Ø10 / D10 mm (0,617)')
  expect(koef).toHaveValue('0,617')
  expect(within(baris).getByTestId('vol-backup')).toHaveTextContent('33,318')
  await userEvent.clear(koef)
  await userEvent.type(koef, '0,62')
  expect(screen.getByLabelText(`Pilih besi ${item.uraian}`)).toHaveDisplayValue('Isi manual')
  expect(within(baris).getByTestId('vol-backup')).toHaveTextContent('33,48')
  await userEvent.click(screen.getByRole('button', { name: /Simpan perubahan \(1 item\)/ }))
  expect(api.simpanBackup).toHaveBeenCalledWith('p1', item.id, 'rencana', [{ label: 'B1', rumus: '12 × 4,5', qty: 54, p: null, l: null, t: null, koef: 0.62 }])
})

test('nama baris: terisi otomatis, bisa diganti, baris berikutnya melanjutkan nama itu', async () => {
  ;(api.simpanBackup as Mock).mockResolvedValue(undefined)
  segmen.data = [{ id: 's1', rab_item_id: item.id, jenis: 'rencana', urutan: 1, label: '', qty: 20, p: null, l: null, t: null, koef: null, rumus: '4 × 5' }]
  tampil()
  const nama = screen.getByLabelText(`Nama baris ${item.uraian}`)
  expect(nama).toHaveValue('B1')
  await harusMengarahkan(screen.getByRole('button', { name: /Simpan perubahan/ }), /Belum ada yang diubah/, () => screen.getByLabelText(`Perhitungan ${item.uraian}`))
  expect(api.simpanBackup).not.toHaveBeenCalled()
  await userEvent.clear(nama)
  await userEvent.type(nama, 'L1')
  await userEvent.click(screen.getByRole('button', { name: `Tambah baris perhitungan ${item.uraian}` }))
  expect(screen.getByLabelText(`Nama baris 2 ${item.uraian}`)).toHaveValue('L2')
  await userEvent.type(screen.getByLabelText(`Perhitungan 2 ${item.uraian}`), '3')
  await userEvent.click(screen.getByRole('button', { name: /Simpan perubahan \(1 item\)/ }))
  const sisa = { p: null, l: null, t: null, koef: null }
  expect(api.simpanBackup).toHaveBeenCalledWith('p1', item.id, 'rencana', [{ ...sisa, label: 'L1', rumus: '4 × 5', qty: 20 }, { ...sisa, label: 'L2', rumus: '3', qty: 3 }])
})

test('keterangan: disimpan sendiri tanpa menyentuh hitungan; kolomnya tidak tampil bila database belum punya', async () => {
  const { unmount } = tampil()
  expect(screen.queryByRole('columnheader', { name: 'Keterangan' })).toBeNull()
  unmount()
  const i = item as { keterangan_volume?: string }
  i.keterangan_volume = 'Ukur dari as ke as'
  try {
    ;(api.simpanKeteranganVolume as Mock).mockResolvedValue(undefined)
    tampil()
    const ket = screen.getByLabelText(`Keterangan ${item.uraian}`)
    expect(ket).toHaveValue('Ukur dari as ke as')
    await userEvent.type(ket, ', kurangi pintu')
    await userEvent.click(screen.getByRole('button', { name: /Simpan perubahan \(1 item\)/ }))
    expect(api.simpanKeteranganVolume).toHaveBeenCalledWith('p1', item.id, 'Ukur dari as ke as, kurangi pintu')
    expect(api.simpanBackup).not.toHaveBeenCalled()
  } finally { delete i.keterangan_volume }
})

test('volume dari impor Excel tampil sebagai perhitungan awal dan belum dianggap perubahan; tidak ada kolom deviasi', async () => {
  item.volume = '12.5'
  tampil()
  expect(screen.getByLabelText(`Perhitungan ${item.uraian}`)).toHaveValue('12,5')
  expect(screen.getByTestId('vol-backup')).toHaveTextContent('12,5')
  await harusMengarahkan(screen.getByRole('button', { name: /Simpan perubahan/ }), /Belum ada yang diubah/, () => screen.getByLabelText(`Perhitungan ${item.uraian}`))
  expect(api.simpanBackup).not.toHaveBeenCalled()
  expect(screen.queryByRole('columnheader', { name: /Deviasi|Volume RAB/ })).toBeNull()
})

test('tab per bangunan seperti RAB: berpindah tab tidak menghilangkan ketikan, tersimpan sekaligus', async () => {
  ;(api.simpanBackup as Mock).mockResolvedValue(undefined)
  rab.menu.push({ ...rab.menu[0], id: 'm2', urutan: 2, nama: 'Toilet' })
  rab.item.push({ ...item, id: 'i9', menu_id: 'm2', uraian: 'Pasang kloset', kelompok: 'Pekerjaan sanitair' } as unknown as typeof item)
  try {
    tampil()
    await userEvent.type(screen.getByLabelText(`Perhitungan ${item.uraian}`), '2')
    await userEvent.click(screen.getByRole('tab', { name: /Toilet/ }))
    expect(screen.queryByLabelText(`Perhitungan ${item.uraian}`)).toBeNull()
    expect(screen.getByRole('row', { name: /Pekerjaan sanitair/ })).toHaveTextContent('I')
    await userEvent.type(screen.getByLabelText('Perhitungan Pasang kloset'), 'x')
    await userEvent.click(screen.getByRole('tab', { name: /Ruang Kelas/ }))
    expect(screen.getByLabelText(`Perhitungan ${item.uraian}`)).toHaveValue('2')
    // Isian yang salah di tab lain: tabnya dibuka
    await userEvent.click(screen.getByRole('button', { name: /Simpan perubahan \(2 item\)/ }))
    const salah = screen.getByLabelText('Perhitungan Pasang kloset')
    await userEvent.clear(salah)
    await userEvent.type(salah, '3')
    await userEvent.click(screen.getByRole('button', { name: /Simpan perubahan \(2 item\)/ }))
    expect(api.simpanBackup).toHaveBeenCalledTimes(2)
  } finally { rab.menu.pop(); rab.item.pop() }
})

test('pilih banyak: baris hitungan terpilih dihapus dari draf, sisanya tetap', async () => {
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
  tampil()
  await userEvent.type(screen.getByLabelText(`Perhitungan ${item.uraian}`), '10')
  for (const [n, isi] of [[2, '20'], [3, '30']] as const) {
    await userEvent.click(screen.getByRole('button', { name: `Tambah baris perhitungan ${item.uraian}` }))
    await userEvent.type(screen.getByLabelText(`Perhitungan ${n} ${item.uraian}`), isi)
  }
  await userEvent.click(screen.getByRole('switch', { name: 'Pilih banyak' }))
  await userEvent.click(screen.getByRole('checkbox', { name: `Pilih ${item.uraian}` }))
  await userEvent.click(screen.getByRole('checkbox', { name: `Pilih baris 3 ${item.uraian}` }))
  await userEvent.click(within(screen.getByRole('toolbar')).getByRole('button', { name: 'Hapus baris' }))
  expect(konfirmasi).toHaveBeenCalledOnce()
  expect(screen.getByLabelText(`Perhitungan ${item.uraian}`)).toHaveValue('20')
  expect(screen.queryByLabelText(`Perhitungan 2 ${item.uraian}`)).toBeNull()
  expect(screen.queryByRole('toolbar')).toBeNull()
  konfirmasi.mockRestore()
})

test('pekerjaan tanpa satuan diberi tahu bahwa satuannya datang dari analisa di RAB', () => {
  const lama = item.satuan
  item.satuan = ''
  try {
    tampil()
    expect(screen.getByText('Pilih analisa')).toBeInTheDocument()
  } finally { item.satuan = lama }
})
