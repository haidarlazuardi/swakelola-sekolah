import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LANGKAH_BERIKUT, pasangPanduan, usePanduan } from './panduan'
import { ToastProvider } from './Toast'

function Pemicu() {
  const panduan = usePanduan()
  return <button type="button" onClick={() => panduan('rab-disahkan', 'p1')}>picu</button>
}
const tampil = () => render(<MemoryRouter><ToastProvider><Pemicu /></ToastProvider></MemoryRouter>)

beforeEach(() => localStorage.clear())

test('setiap langkah berikutnya punya teks, label tombol, dan tujuan di proyek itu', () => {
  expect(Object.keys(LANGKAH_BERIKUT)).toEqual(['rab-disahkan', 'foto-eksisting', 'transaksi-tersimpan', 'backup-realisasi'])
  expect(LANGKAH_BERIKUT['rab-disahkan'].ke('p1')).toBe('/proyek/p1/jadwal')
  expect(LANGKAH_BERIKUT['foto-eksisting'].ke('p1')).toBe('/proyek/p1/dokumen')
  expect(LANGKAH_BERIKUT['transaksi-tersimpan'].ke('p1', 't9')).toBe('/proyek/p1/keuangan/cetak/kuitansi/t9')
})

test('panduan tampil sebagai toast bertautan; bisa dimatikan dari saklar (diingat per perangkat)', () => {
  tampil()
  act(() => { screen.getByText('picu').click() })
  expect(screen.getByRole('status')).toHaveTextContent('RAB dikunci')
  expect(screen.getByRole('link', { name: 'Buka kurva S' })).toHaveAttribute('href', '/proyek/p1/jadwal')
  act(() => { pasangPanduan(false) })
  expect(localStorage.getItem('rs-panduan')).toBe('0')
  act(() => { screen.getByText('picu').click() })
  expect(screen.getAllByRole('link', { name: 'Buka kurva S' })).toHaveLength(1)
})
