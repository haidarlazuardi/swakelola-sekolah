import { harusMengarahkan } from '../../test-arahan'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { dataRabContoh } from '../ahsp-rab/rab-uji'
import * as apiCco from './api-cco'
import type { Foto } from '../../lib/db-types'
import type { SegmenDb } from './api-backup'
import { useJabatan } from '../tim/useJabatan'
import { HalamanCco } from './HalamanCco'

const F = (id: string, keterangan: string, ccoId?: string): Foto => ({
  id, proyek_id: 'p1', menu_id: 'm1', rab_item_id: null, tahap: 'progres', arah: null, keterangan, diambil_pada: '2026-08-05T02:00:00Z', lat: null, lng: null, sumber: 'kamera',
  path: `p1/${id}.webp`, path_thumb: `p1/${id}-t.webp`, ukuran_byte: 1, dibuat_oleh: 'u', dibuat_pada: '2026-08-05T02:00:00Z',
  pakai: ccoId ? [{ id: `k-${id}`, tanggal: null, rab_item_id: null, cco_id: ccoId, cco: { nomor: 'CCO-01', tanggal: '2026-08-10' } }] : [],
})
const foto = [F('f1', 'Bata retak', 'c1'), F('f2', 'Talang bocor')]
const rab = dataRabContoh({ status: 'disahkan', lumpsum: true })
const backup: SegmenDb[] = [{ id: 's1', rab_item_id: 'i1', jenis: 'realisasi', urutan: 1, label: 'A', qty: 1, p: 15, l: null, t: null, koef: null }]
vi.mock('./api-cco', async (asli) => ({ ...(await asli<typeof apiCco>()), useCco: vi.fn(), simpanCco: vi.fn() }))
vi.mock('../pengawasan/api-pengawasan', async (asli) => ({ ...(await asli<object>()), usePengawasan: () => ({ data: undefined }) }))
vi.mock('../pengawasan/api-foto', async (asli) => ({ ...(await asli<object>()), useFoto: () => ({ data: foto }), useUrlTanda: () => ({ data: new Map() }) }))
vi.mock('./api-backup', async (asli) => ({ ...(await asli<object>()), useBackup: () => ({ isLoading: false, data: backup }) }))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ isLoading: false, data: rab }) }))
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { pejabat: [], proyek: { id: 'p1', nama_sekolah: 'SDN 1', nilai_bantuan: 300_000_000, tanggal_mulai: '2026-08-01', durasi_hari: 120 } } }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u', team_leader: false } }) }))

const tampil = (data: { cco: apiCco.Cco[]; item: apiCco.CcoItem[] } = { cco: [], item: [] }) => {
  ;(apiCco.useCco as Mock).mockReturnValue({ isLoading: false, data })
  ;(useJabatan as Mock).mockReturnValue(['pengawas'])
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/proyek/p1/cco']}><Routes><Route path="/proyek/:id/cco" element={<HalamanCco />} /></Routes></MemoryRouter></QueryClientProvider>)
}
/** Buka jendela ajukan lalu kirim. */
const ajukan = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Ajukan ke Team Leader' }))
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Ajukan ke Team Leader' })).getByRole('button', { name: 'Ajukan' }))
}
beforeEach(() => vi.clearAllMocks())

test('semua item bisa ditampilkan: volume CCO awal = kontrak, status Tetap', async () => {
  tampil()
  const bata = screen.getByRole('row', { name: /Pasangan bata/ })
  expect(within(bata).getByLabelText('Volume CCO Pasangan bata')).toHaveValue('12,5')
  expect(within(bata).getByText('Tetap')).toBeInTheDocument()
  expect(within(screen.getByRole('row', { name: /Papan informasi/ })).getByText('Tetap')).toBeInTheDocument()
})

test('ubah volume → status Tambah, ringkasan Adendum; ambil dari backup; samakan dengan kontrak', async () => {
  tampil()
  const vol = screen.getByLabelText('Volume CCO Papan informasi')
  await userEvent.clear(vol)
  await userEvent.type(vol, '0')
  expect(within(screen.getByRole('row', { name: /Papan informasi/ })).getByText('Dihapus')).toBeInTheDocument()
  expect(screen.getByRole('status', { name: 'Ringkasan CCO' })).toHaveTextContent('Adendum')
  await userEvent.click(screen.getByRole('button', { name: 'Ambil dari Backup volume' }))
  expect(screen.getByLabelText('Volume CCO Pasangan bata')).toHaveValue('15')
  expect(within(screen.getByRole('row', { name: /Pasangan bata/ })).getByText('Tambah')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Kembalikan ke kontrak' }))
  expect(screen.getByLabelText('Volume CCO Pasangan bata')).toHaveValue('12,5')
  expect(screen.getByLabelText('Volume CCO Papan informasi')).toHaveValue('1')
})

test('simpan hanya mengirim item yang berubah dan pekerjaan baru', async () => {
  ;(apiCco.simpanCco as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Ambil dari Backup volume' }))
  await userEvent.click(screen.getByRole('button', { name: 'Pekerjaan baru' }))
  await userEvent.type(screen.getByLabelText('Uraian pekerjaan baru 1'), 'Talang air')
  await userEvent.selectOptions(screen.getByLabelText('Satuan pekerjaan baru 1'), 'm1')
  await userEvent.type(screen.getByLabelText('Volume pekerjaan baru 1'), '6')
  await userEvent.type(screen.getByLabelText('Harga satuan pekerjaan baru 1'), '85.000')
  expect(within(screen.getByRole('row', { name: /Talang air/ })).getByText('Baru')).toBeInTheDocument()
  await ajukan()
  expect(screen.getByRole('alert')).toHaveTextContent('Tulis alasan perubahan')
  await userEvent.type(screen.getByLabelText('Alasan perubahan'), 'Ukuran lapangan')
  await userEvent.click(screen.getByRole('button', { name: 'Ajukan' }))
  expect(apiCco.simpanCco).toHaveBeenCalledWith(expect.objectContaining({ nomor: 'CCO-01', alasan: 'Ukuran lapangan', status: 'usulan' }), [
    expect.objectContaining({ rab_item_id: 'i1', uraian: 'Pasangan bata', volume_semula: 12.5, volume_menjadi: 15 }),
    { rab_item_id: null, uraian: 'Talang air', satuan: 'm1', volume_semula: 0, volume_menjadi: 6, harga_satuan: 85_000, menu_id: 'm1' },
  ])
})

test('volume dari keypad HP: satu titik = desimal (12.375 bukan 12375); isian salah diberi galat di bawah field', async () => {
  tampil()
  const vol = screen.getByLabelText('Volume CCO Pasangan bata')
  await userEvent.clear(vol)
  await userEvent.type(vol, '12.375')
  expect(within(screen.getByRole('row', { name: /Pasangan bata/ })).getByText('Kurang')).toBeInTheDocument()
  await userEvent.clear(vol)
  await userEvent.type(vol, '12,3x')
  expect(vol).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByText('Angka tidak terbaca')).toBeInTheDocument()
})

test('hapus pekerjaan baru yang sudah diisi minta konfirmasi dengan namanya; batal = tetap', async () => {
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(false)
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Pekerjaan baru' }))
  await userEvent.type(screen.getByLabelText('Uraian pekerjaan baru 1'), 'Talang air')
  await userEvent.click(screen.getByRole('button', { name: 'Hapus pekerjaan baru 1' }))
  expect(konfirmasi).toHaveBeenCalledWith('Hapus "Talang air" dari usulan?')
  expect(screen.getByLabelText('Uraian pekerjaan baru 1')).toHaveValue('Talang air')
  konfirmasi.mockRestore()
})

test('"Yang berubah saja": baris yang sedang diketik tidak hilang saat angkanya sempat sama', async () => {
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Yang berubah saja' }))
  expect(screen.getByText(/^Belum ada yang berubah di/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Ambil dari Backup volume' }))
  const vol = screen.getByLabelText('Volume CCO Pasangan bata')
  expect(vol).toHaveValue('15')
  expect(screen.queryByLabelText('Volume CCO Papan informasi')).toBeNull()
  await userEvent.clear(vol)
  await userEvent.type(vol, '12,5')
  expect(screen.getByLabelText('Volume CCO Pasangan bata')).toHaveValue('12,5')
})

test('simpan draf: boleh belum lengkap, baris kosong tidak ikut', async () => {
  ;(apiCco.simpanCco as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Pekerjaan baru' }))
  await userEvent.click(screen.getByRole('button', { name: 'Pekerjaan baru' }))
  await userEvent.type(screen.getByLabelText('Uraian pekerjaan baru 1'), 'Talang air')
  await harusMengarahkan(screen.getByRole('button', { name: 'Ajukan ke Team Leader' }), 'Pilih satuan "Talang air"', () => screen.getByLabelText('Satuan pekerjaan baru 1'))
  await userEvent.click(screen.getByRole('button', { name: 'Simpan draf' }))
  expect(apiCco.simpanCco).toHaveBeenCalledWith(expect.objectContaining({ alasan: '', status: 'draf' }),
    [{ rab_item_id: null, uraian: 'Talang air', satuan: '', volume_semula: 0, volume_menjadi: 0, harga_satuan: 0, menu_id: 'm1' }])
})

test('draf dilanjutkan lalu diajukan; foto bisa ditambah dari galeri dan dilepas', async () => {
  ;(apiCco.simpanCco as Mock).mockResolvedValue(undefined)
  tampil({ cco: [{ id: 'c1', proyek_id: 'p1', nomor: 'CCO-01', tanggal: '2026-08-10', alasan: 'Ukuran', status: 'draf' }],
    item: [{ id: 'ci', cco_id: 'c1', proyek_id: 'p1', rab_item_id: 'i1', uraian: 'Pasangan bata', satuan: 'm2', volume_semula: 12.5, volume_menjadi: 15, harga_satuan: 1 }] })
  // draf terakhir langsung terbuka
  expect(screen.getByLabelText('Volume CCO Pasangan bata')).toHaveValue('15')
  const bagian = screen.getByRole('region', { name: 'Foto CCO' })
  expect(within(bagian).getByRole('heading')).toHaveTextContent('1 foto')
  await userEvent.click(within(bagian).getByRole('button', { name: 'Dari galeri' }))
  const dlg = screen.getByRole('dialog', { name: 'Foto untuk CCO' })
  await userEvent.click(within(dlg).getByRole('button', { name: /Talang bocor/ }))
  await userEvent.click(within(dlg).getByRole('button', { name: 'Pakai 1 foto' }))
  await userEvent.click(within(bagian).getByRole('button', { name: /Lepas foto .*Bata retak/ }))
  await ajukan()
  expect(apiCco.simpanCco).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1', status: 'usulan', foto: ['f2'] }), [expect.objectContaining({ rab_item_id: 'i1', volume_menjadi: 15 })])
})

test('usulan yang sudah diajukan tidak menawarkan simpan draf; foto yang tidak diubah tidak dikirim ulang', async () => {
  ;(apiCco.simpanCco as Mock).mockResolvedValue(undefined)
  tampil({ cco: [{ id: 'c1', proyek_id: 'p1', nomor: 'CCO-01', tanggal: '2026-08-10', alasan: 'Ukuran', status: 'usulan' }],
    item: [{ id: 'ci', cco_id: 'c1', proyek_id: 'p1', rab_item_id: 'i1', uraian: 'Pasangan bata', satuan: 'm2', volume_semula: 12.5, volume_menjadi: 15, harga_satuan: 1 }] })
  await userEvent.click(screen.getByRole('button', { name: 'Ubah' }))
  expect(screen.queryByRole('button', { name: 'Simpan draf' })).toBeNull()
  await ajukan()
  expect((apiCco.simpanCco as Mock).mock.calls[0][0]).not.toHaveProperty('foto')
})

test('kartu nilai di atas dan tab Semua bangunan: tiap bangunan berjudul, pekerjaan baru memilih bangunannya', async () => {
  tampil()
  const nilai = screen.getByRole('status', { name: 'Ringkasan CCO' })
  for (const t of ['Nilai kontrak', 'Pekerjaan tambah', 'Pekerjaan kurang', 'Nilai setelah CCO']) expect(within(nilai).getByText(t)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('tab', { name: 'Semua bangunan' }))
  expect(screen.getByRole('tab', { name: 'Semua bangunan' })).toHaveAttribute('aria-selected', 'true')
  for (const m of rab.menu) expect(screen.getAllByRole('rowheader', { name: m.nama }).length).toBeGreaterThan(0)
  for (const i of rab.item) expect(screen.getByLabelText(`Volume CCO ${i.uraian}`)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Pekerjaan baru' }))
  expect(screen.getByLabelText('Bangunan pekerjaan baru 1')).toHaveValue(rab.menu[0].id)
})
