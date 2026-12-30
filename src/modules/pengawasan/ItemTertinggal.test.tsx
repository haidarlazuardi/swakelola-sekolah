import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ItemTertinggal } from './ItemTertinggal'
import { hitungTarget } from './target-core'

const item = [
  { id: 'a', menu_id: 'm2', uraian: 'Pasang keramik', satuan: 'm2', volume: 100, bobot: 60 },
  { id: 'b', menu_id: 'm3', uraian: 'Pasang keramik', satuan: 'm2', volume: 50, bobot: 40 },
]
const jadwal = item.map((i) => ({ proyek_id: 'p1', rab_item_id: i.id, minggu_mulai: 1, minggu_selesai: 1, minggu: [1], porsi: null }))
const menu = [{ id: 'm1', nama: 'Persiapan' }, { id: 'm2', nama: 'Ruang kelas' }, { id: 'm3', nama: 'Ruang guru' }]
const target = (volume: { rab_item_id: string; tanggal: string; volume: number }[]) => hitungTarget({ item, jadwal, volume, mulai: '2026-08-03', tanggal: '2026-08-10' })!

test('kekurangan disebut per item dan per bangunan; pekerjaan bernama sama dibedakan bangunannya', () => {
  render(<MemoryRouter><ItemTertinggal proyekId="p1" tanggal="2026-08-10" menu={menu} target={target([{ rab_item_id: 'a', tanggal: '2026-08-05', volume: 50 }])} /></MemoryRouter>)
  expect(screen.getByText('Pasang keramik (Ruang guru)')).toBeInTheDocument()
  const baris = screen.getByRole('row', { name: /Ruang kelas/ })
  expect(within(baris).getByText('B')).toBeInTheDocument()
  expect(within(baris).getByText('−30%')).toBeInTheDocument()
  expect(screen.queryByText('Persiapan')).toBeNull()
  expect(screen.getByRole('link', { name: 'Buka target di harian' })).toHaveAttribute('href', '/proyek/p1/harian?isi=hari-ini')
})

test('tidak tampil bila tidak ada yang tertinggal', () => {
  const { container } = render(<MemoryRouter><ItemTertinggal proyekId="p1" tanggal="2026-08-10" menu={menu} target={target([{ rab_item_id: 'a', tanggal: '2026-08-05', volume: 100 }, { rab_item_id: 'b', tanggal: '2026-08-05', volume: 50 }])} /></MemoryRouter>)
  expect(container).toBeEmptyDOMElement()
})
