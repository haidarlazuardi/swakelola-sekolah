import { harusMengarahkan } from '../../test-arahan'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi, type Mock } from 'vitest'
import { ImporExcel } from './ImporExcel'
import * as io from './excel-io'
import * as pustaka from './api-pustaka'
import * as rab from './api-rab'
import { SEMUA } from './impor-workbook-uji'
import type { Pustaka } from '../../lib/db-types'

vi.mock('./excel-io', () => ({ bacaWorkbook: vi.fn(), unduhTemplate: vi.fn() }))
vi.mock('./api-pustaka', () => ({ buatPustaka: vi.fn(), imporSumberDaya: vi.fn(), imporAhsp: vi.fn() }))
vi.mock('./api-rab', () => ({ imporRab: vi.fn(), simpanPengaturan: vi.fn() }))

const AHSP = [{ id: 'a1', kantor_id: 'k1', pustaka_id: 'pJabar', kode: 'A.1', uraian: 'Pasangan bata', satuan: 'm2', overhead_persen: 0, dibuat_oleh: null, dibuat_pada: '', komponen: [] }]
const PUSTAKA: Pustaka[] = [{ id: 'pCustom', kantor_id: 'k1', nama: 'Custom', jenis: 'custom', dibuat_pada: '' }]
function tampil(o: { pustaka?: Pustaka[]; kategoriBaru?: boolean } = {}) {
  const onSelesai = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImporExcel ahsp={AHSP} proyekId="p1" kantorId="k1" daerah="Kota Bogor" tahun={2026} pustaka={o.pustaka ?? PUSTAKA} kategoriBaru={o.kategoriBaru ?? true} onSelesai={onSelesai} />
    </QueryClientProvider>,
  )
  return { onSelesai }
}
const pilihFile = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Impor Excel' }))
  await userEvent.upload(screen.getByLabelText('Pilih file Excel RAB'), new File(['x'], 'RAB - RUANGAN - PAUD KENANGA.xlsx'))
}

beforeEach(() => {
  vi.clearAllMocks()
  ;(io.bacaWorkbook as Mock).mockResolvedValue(SEMUA)
  ;(pustaka.buatPustaka as Mock).mockResolvedValue({ id: 'pBaru', kantor_id: 'k1', nama: 'Excel KB KENANGA 2026', jenis: 'acuan', dibuat_pada: '' })
  for (const f of [pustaka.imporSumberDaya, pustaka.imporAhsp, rab.imporRab, rab.simpanPengaturan]) (f as Mock).mockResolvedValue(undefined)
})

test('pratinjau: jumlah material/upah/AHSP, sheet RAB dengan centang dari rekap, catatan', async () => {
  tampil()
  await pilihFile()
  const p = await screen.findByRole('region', { name: 'Pratinjau impor Excel tim' })
  expect(within(p).getByText(/3 material dalam 2 kategori, 3 upah, 1 alat/)).toBeInTheDocument()
  expect(within(p).getByText(/2 analisa/)).toBeInTheDocument()
  expect(within(p).getByRole('checkbox', { name: /Ruang Kelas · REHAB KELAS \(1\)/ })).toBeChecked()
  expect(within(p).getByRole('checkbox', { name: /Mebeler Ruang Kelas · MEBELER KELAS/ })).not.toBeChecked()
  expect(within(p).getByLabelText('Nama kumpulan analisa resmi')).toHaveValue('Excel KB KENANGA 2026')
  expect(within(p).getByText(/catatan/)).toBeInTheDocument()
})

test('impor: pustaka acuan baru, harga ke daerah/tahun RAB, AHSP, pengaturan RAB, lalu RAB dari sheet terpilih', async () => {
  const { onSelesai } = tampil()
  await pilihFile()
  await userEvent.click(await screen.findByRole('button', { name: 'Impor ke RAB' }))
  await waitFor(() => expect(onSelesai).toHaveBeenCalled())
  expect(pustaka.buatPustaka).toHaveBeenCalledWith('k1', 'Excel KB KENANGA 2026')
  const [sd, daerah, tahun, pid] = (pustaka.imporSumberDaya as Mock).mock.calls[0]
  expect([daerah, tahun, pid]).toEqual(['Kota Bogor', 2026, 'pBaru'])
  expect(sd).toEqual(expect.arrayContaining([expect.objectContaining({ kode: 'M.001', nama: 'Pasir Urug', kategori: 'Agregat kasar, bahan perekat & bahan jadinya' })]))
  expect((pustaka.imporAhsp as Mock).mock.calls[0][1]).toBe('pBaru')
  expect((pustaka.imporAhsp as Mock).mock.calls[0][0]).toEqual(expect.arrayContaining([expect.objectContaining({ kode: 'A.2.3.1.10.Hit', overhead_persen: 10 })]))
  expect(rab.simpanPengaturan).toHaveBeenCalledWith('p1', 'Kota Bogor', 2026, 'pBaru')
  const [proyek, data] = (rab.imporRab as Mock).mock.calls[0]
  expect(proyek).toBe('p1')
  expect(data.menu).toEqual([{ kategori: 'rehabilitasi', nama: 'Ruang Kelas', jumlah: 3, satuan: 'Ruang' }])
  expect(data.item).toHaveLength(5)
  // urutan: pustaka → harga → AHSP → pengaturan → RAB
  const urut = [pustaka.imporSumberDaya, pustaka.imporAhsp, rab.simpanPengaturan, rab.imporRab].map((f) => (f as Mock).mock.invocationCallOrder[0])
  expect([...urut].sort((a, b) => a - b)).toEqual(urut)
})

test('pustaka bernama sama sudah ada: dipakai ulang (impor ulang memperbarui, tidak membuat ganda)', async () => {
  tampil({ pustaka: [...PUSTAKA, { id: 'pLama', kantor_id: 'k1', nama: 'Excel KB KENANGA 2026', jenis: 'acuan', dibuat_pada: '' }] })
  await pilihFile()
  await userEvent.click(await screen.findByRole('button', { name: 'Impor ke RAB' }))
  await waitFor(() => expect(rab.imporRab).toHaveBeenCalled())
  expect(pustaka.buatPustaka).not.toHaveBeenCalled()
  expect((pustaka.imporAhsp as Mock).mock.calls[0][1]).toBe('pLama')
})

const KEPALA = ['Kategori', 'Menu', 'Jumlah Menu', 'Satuan Menu', 'Judul', 'Sub Judul', 'Kode Analisa', 'Uraian Pekerjaan', 'Satuan', 'Volume', 'Harga Satuan']

test('template web dikenali: pratinjau per bangunan, lalu impor', async () => {
  ;(io.bacaWorkbook as Mock).mockResolvedValue([{ nama: 'RAB', rows: [KEPALA,
    ['rehabilitasi', 'Ruang Kelas 1', 1, 'Ruang', 'Pekerjaan dinding', '', 'A.1', 'Pasangan bata', 'm2', 12.5, ''],
    ['rehabilitasi', 'Ruang Kelas 1', 1, 'Ruang', '', '', '', 'Papan nama', 'bh', 2, 150000],
    ['rehabilitasi', 'Ruang Kelas 1', 1, 'Ruang', '', '', '', 'Bersih-bersih', 'ls', 1, '']] }])
  const { onSelesai } = tampil()
  await pilihFile()
  const baris = within(await screen.findByRole('table', { name: 'Isi file' })).getByRole('row', { name: /Ruang Kelas 1/ })
  expect(within(baris).getAllByRole('cell').map((c) => c.textContent)).toEqual(['Ruang Kelas 1 (1 ruang)', 'Rehabilitasi', '3', '2', '300.000,00'])
  expect(screen.getByText(/2 item belum cocok dengan analisa/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Impor ke RAB' }))
  await waitFor(() => expect(onSelesai).toHaveBeenCalledWith('1 bangunan, 3 item diimpor'))
  expect((rab.imporRab as Mock).mock.calls[0][1].item.map((i: { kode_ahsp: string | null; harga_manual: bigint | null }) => [i.kode_ahsp, i.harga_manual])).toEqual([['A.1', null], [null, 150000n], [null, 0n]])
  expect(pustaka.buatPustaka).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('tabel RAB biasa dikenali walau bukan template; baris salah menahan impor', async () => {
  ;(io.bacaWorkbook as Mock).mockResolvedValue([{ nama: 'Catatan', rows: [['Halo']] }, { nama: 'Sheet1', rows: [
    ['No', 'Uraian Pekerjaan', 'Volume', 'Satuan', 'Harga Satuan'], ['A', 'REHAB KELAS'], ['1', 'Pasangan bata', 'dua', 'm2', 1000]] }])
  tampil()
  await pilihFile()
  expect(await screen.findByRole('alert')).toHaveTextContent("Baris 3: Pasangan bata: volume 'dua' tidak terbaca")
  await harusMengarahkan(screen.getByRole('button', { name: 'Impor ke RAB' }), /Perbaiki baris-baris ini/, () => document.querySelector('#impor-galat'))
  expect(rab.imporRab).not.toHaveBeenCalled()
})

test('file lain: diberi tahu apa yang kurang', async () => {
  ;(io.bacaWorkbook as Mock).mockResolvedValue([{ nama: 'Surat', rows: [['Kepada Yth.']] }])
  tampil()
  await pilihFile()
  expect(await screen.findByRole('alert')).toHaveTextContent('Tabel RAB tidak ditemukan')
})

test('gagal di tengah: pesan menyebut langkahnya', async () => {
  ;(pustaka.imporAhsp as Mock).mockRejectedValue(new Error('Kode sumber daya X tidak ada'))
  tampil()
  await pilihFile()
  await userEvent.click(await screen.findByRole('button', { name: 'Impor ke RAB' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Gagal menyimpan analisa: Kode sumber daya X tidak ada')
  expect(rab.imporRab).not.toHaveBeenCalled()
})

test('database lama yang belum mengenal Management: bangunannya masuk sebagai Persiapan supaya impor tetap jalan', async () => {
  ;(io.bacaWorkbook as Mock).mockResolvedValue([{ nama: 'RAB', rows: [KEPALA, ['Management', 'Biaya management', 1, 'Ls', '', '', '', 'Perencanaan', 'ls', 1, 1000]] }])
  tampil({ kategoriBaru: false })
  await pilihFile()
  await userEvent.click(await screen.findByRole('button', { name: 'Impor ke RAB' }))
  await waitFor(() => expect(rab.imporRab).toHaveBeenCalled())
  expect((rab.imporRab as Mock).mock.calls[0][1].menu[0].kategori).toBe('persiapan')
})
