import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { ISIAN_CONTOH } from '../perencanaan/form-kerusakan-contoh'
import { HalamanCetakKerusakan } from './CetakKerusakan'

const proyek = { id: 'p1', nama_sekolah: 'SMKS BINA PUTRA MANDIRI', npsn: '20255780', alamat: 'Jl. Bina', kabupaten: 'Bogor', provinsi: 'Jawa Barat' }
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { proyek, pejabat: [] } }) }))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ isLoading: false, data: { menu: [{ id: 'm1', urutan: 1 }] } }) }))
vi.mock('../proyek/api-berkas', () => ({ useUrlBerkas: (p: string) => ({ data: `https://berkas.test/${p}` }) }))
vi.mock('../perencanaan/api-form-kerusakan', () => ({ useFormKerusakan: () => ({ isLoading: false, data: [
  { id: 'f2', menu_id: 'm1', lantai: 2, tanggal_survei: '2026-09-30', identitas: { nama_bangunan: 'Gedung B' }, isian: {}, sketsa_path: null },
  { id: 'f1', menu_id: 'm1', lantai: 1, tanggal_survei: '2026-09-30', identitas: { nama_bangunan: 'Gedung B', luas: 84, jumlah_lantai: 1, petugas: 'Ir. Survei' }, isian: ISIAN_CONTOH, sketsa_path: 'p1/sketsa-a.webp' },
] }) }))
const tampil = (x = '') => render(<MemoryRouter initialEntries={[`/proyek/p1/cetak/kerusakan${x}`]}><Routes>{['', '/:formId'].map((y) => <Route key={y} path={`/proyek/:id/cetak/kerusakan${y}`} element={<HalamanCetakKerusakan />} />)}</Routes></MemoryRouter>)

test('satu form: angka tiap baris, kesimpulan, sketsa, dan tiga tanda tangan sama dengan Excel', () => {
  tampil('/f1')
  const t = screen.getByRole('table', { name: 'Penilaian kerusakan' })
  const baris = (nama: string) => within(t).getByText(nama).closest('tr')!
  for (const x of ['18', '10', '8', 'OK', 'Tidak membahayakan keselamatan', '0,11', '0,16', '27%', '10,00%', '2,67%']) expect(baris('Kolom')).toHaveTextContent(x)
  for (const x of ['100%', '35%', '65%', '12,25', '32,50', '45%', '21,50%', '9,62%']) expect(baris('Dinding / Partisi')).toHaveTextContent(x)
  expect(baris('Instalasi Listrik')).toHaveTextContent('Sebagian besar komponen panel-panel LP rusak')
  expect(within(t).getByText('Tidak Membahayakan Keselamatan')).toBeInTheDocument()
  expect(within(t).getByText('47,36%')).toBeInTheDocument()
  expect(screen.getByText('Rusak Berat')).toBeInTheDocument()
  expect(screen.getByRole('img', { name: 'Sketsa denah bangunan' })).toBeInTheDocument()
  expect(screen.getByText('(Ir. Survei)')).toBeInTheDocument()
  for (const x of ['TIM SURVEI :', 'MENYETUJUI', 'MENGETAHUI']) expect(screen.getByText(x)).toBeInTheDocument()
})

test('cetak semua: urut lantai; form belum lengkap tidak diberi kesimpulan', () => {
  tampil()
  expect(screen.getAllByText(/^Gedung B, Lantai/).map((x) => x.textContent)).toEqual(['Gedung B, Lantai 1', 'Gedung B, Lantai 2'])
  expect(screen.getByText('Belum Lengkap')).toBeInTheDocument()
  // Komponen kosong dicetak strip, bukan 0% yang terbaca sebagai hasil penilaian
  const kolom = within(screen.getAllByRole('table', { name: 'Penilaian kerusakan' })[1]).getByText('Kolom').closest('tr')!
  expect(kolom).toHaveTextContent('Belum diisi')
  expect(kolom.lastElementChild).toHaveTextContent(/^-$/)
})
