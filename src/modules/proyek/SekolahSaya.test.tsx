import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { SekolahSaya } from './SekolahSaya'
import type { Proyek } from '../../lib/db-types'

const P = (id: string, nama: string) => ({ id, nama_sekolah: nama, tanggal_mulai: '2027-01-04', durasi_hari: 120 }) as unknown as Proyek
const R = (tanggalHarian: string[]) => ({ tanggalHarian })
const tampil = (ringkas: Map<string, { tanggalHarian: string[] }>) => render(
  <MemoryRouter><SekolahSaya hariIni="2027-02-15" proyek={[P('a', 'SDN Satu'), P('c', 'SDN Tiga'), P('b', 'SDN Dua'), P('d', 'SDN Empat')]} ringkas={ringkas} /></MemoryRouter>,
)

test('hanya sekolah yang belum diisi minggu ini, dengan tautan ke minggu berjalan; satu tombol utama', () => {
  // SDN Empat ringkasannya belum termuat: tidak ditebak sebagai belum diisi
  tampil(new Map([['a', R(['2027-02-15'])], ['b', R([])], ['c', R([])]]))
  const baris = within(screen.getByRole('region', { name: 'Belum diisi minggu ini' })).getAllByRole('listitem')
  expect(baris).toHaveLength(2)
  expect(baris[0]).toHaveTextContent('SDN Dua')
  expect(baris[0]).toHaveTextContent('Minggu ke-7 dari 18')
  const isi = screen.getByRole('link', { name: 'Isi minggu ke-7 SDN Dua' })
  expect(isi).toHaveAttribute('href', '/proyek/b/harian/minggu/7')
  expect(isi).toHaveClass('btn-primary')
  expect(screen.getByRole('link', { name: 'Isi minggu ke-7 SDN Tiga' })).not.toHaveClass('btn-primary')
})

test('semua sudah diisi: satu keterangan saja', () => {
  tampil(new Map([['a', R(['2027-02-15'])]]))
  expect(screen.getByRole('status')).toHaveTextContent('Semua sekolah yang Anda awasi sudah diisi')
  expect(screen.queryByRole('listitem')).not.toBeInTheDocument()
})
