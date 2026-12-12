import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi, type Mock } from 'vitest'
import { FormHarian } from './HalamanHarian'
import * as api from './api-pengawasan'

vi.mock('./api-pengawasan', async (asli) => ({ ...(await asli<typeof api>()), simpanHarian: vi.fn() }))

const KOSONG: api.DataPengawasan = { harian: [], tenaga: [], alat: [], material: [], kegiatan: [], jadwal: [], mc0: null, mc0Item: [] }
const ITEM = [{ id: 'i1', uraian: 'Pasangan bata', satuan: 'm2' }]

test('mengisi tenaga, kegiatan, material lalu menyimpan satu laporan', async () => {
  ;(api.simpanHarian as Mock).mockResolvedValue('terkirim')
  const onSelesai = vi.fn()
  render(<FormHarian proyekId="p1" tanggal="2026-08-05" data={KOSONG} item={ITEM} onBatal={vi.fn()} onSelesai={onSelesai} />)
  await userEvent.type(screen.getByLabelText('Pekerja'), '6')
  await userEvent.type(screen.getByLabelText('Tukang'), '3')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah kegiatan' }))
  await userEvent.selectOptions(screen.getByLabelText('Item pekerjaan'), 'i1')
  await userEvent.type(screen.getByLabelText('Volume'), '12,5')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah material' }))
  await userEvent.type(screen.getByLabelText('Nama material'), 'Semen')
  await userEvent.type(screen.getByLabelText('Satuan'), 'zak')
  await userEvent.type(screen.getAllByLabelText('Volume')[1], '40')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan laporan' }))
  await waitFor(() => expect(onSelesai).toHaveBeenCalledWith('terkirim'))
  const p = (api.simpanHarian as Mock).mock.calls[0][0] as api.HarianKirim
  expect(p.tanggal).toBe('2026-08-05')
  expect(p.tenaga.filter((t) => t.jumlah > 0)).toEqual([{ jenis: 'pekerja', jumlah: 6 }, { jenis: 'tukang', jumlah: 3 }])
  expect(p.kegiatan).toEqual([{ rab_item_id: 'i1', volume: '12.5' }])
  expect(p.material).toEqual([{ nama: 'Semen', satuan: 'zak', volume: '40', keterangan: '' }])
})

test('kegiatan tanpa volume ditolak dengan pesan', async () => {
  render(<FormHarian proyekId="p1" tanggal="2026-08-05" data={KOSONG} item={ITEM} onBatal={vi.fn()} onSelesai={vi.fn()} />)
  await userEvent.click(screen.getByRole('button', { name: 'Tambah kegiatan' }))
  await userEvent.selectOptions(screen.getByLabelText('Item pekerjaan'), 'i1')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan laporan' }))
  expect(screen.getByText(/perlu item pekerjaan dan volume/)).toBeInTheDocument()
  expect(api.simpanHarian).not.toHaveBeenCalled()
})

test('laporan tanggal yang sudah ada terisi dengan data lamanya', () => {
  const data = { ...KOSONG, harian: [{ id: 'h1', proyek_id: 'p1', tanggal: '2026-08-05', cuaca_pagi: 'hujan' as const, cuaca_siang: null, cuaca_sore: null, catatan: 'Cor kolom', kendala: '', dibuat_oleh: null }],
    tenaga: [{ laporan_id: 'h1', jenis: 'mandor' as const, jumlah: 1 }] }
  render(<FormHarian proyekId="p1" tanggal="2026-08-05" data={data} item={ITEM} onBatal={vi.fn()} onSelesai={vi.fn()} />)
  expect(screen.getByLabelText('Catatan pekerjaan')).toHaveValue('Cor kolom')
  expect(screen.getByLabelText('Mandor')).toHaveValue('1')
  expect(screen.getByLabelText('Cuaca pagi')).toHaveValue('hujan')
})
