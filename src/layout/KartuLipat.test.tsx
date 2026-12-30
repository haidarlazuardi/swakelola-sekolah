import { useState } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Wrench } from 'lucide-react'
import { arahkan, bersihkanArahan } from './arahkan'
import { IsianTerkunci, KartuLipat } from './KartuLipat'
import { Kotak } from './Kotak'

beforeEach(() => { localStorage.clear(); bersihkanArahan() })
const judul = (name: string) => screen.getByRole('button', { name })

test('kartu informasi ditutup lewat judul: angka tetap tampil, isi hilang, pilihan diingat', async () => {
  const kartu = <KartuLipat kunci="uji" judul="Target" sebut="Target" kanan={<span>3 item</span>} alat={<button>Semua</button>}><p>Isi target</p></KartuLipat>
  const { unmount } = render(kartu)
  expect(screen.getByText('Isi target')).toBeVisible()
  await userEvent.click(judul('Target'))
  expect(screen.getByText('Isi target')).not.toBeVisible()
  expect(screen.getByText('3 item')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Semua' })).toBeNull()
  unmount()
  render(kartu)
  expect(judul('Target')).toHaveAttribute('aria-expanded', 'false')
})

test('ketikan di kotak yang ditutup tidak hilang, dan arahan isian membukanya lagi', async () => {
  render(<Kotak kunci="uji" judul="Alat" ikon={Wrench}><input id="alat-uji" aria-label="Nama alat" /></Kotak>)
  await userEvent.type(screen.getByLabelText('Nama alat'), 'Molen')
  await userEvent.click(judul('Alat'))
  expect(screen.getByLabelText('Nama alat')).not.toBeVisible()
  arahkan('Isi jumlah alat', '#alat-uji')
  await waitFor(() => expect(screen.getByLabelText('Nama alat')).toHaveFocus())
  expect(judul('Alat')).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByLabelText('Nama alat')).toHaveValue('Molen')
})

test('tombol di kepala kotak yang ditutup jalan sekaligus membuka kotaknya', async () => {
  const tambah = vi.fn()
  function Uji() { const [n, setN] = useState(0); return <Kotak kunci="uji" judul="Alat" ikon={Wrench} kanan={<button onClick={() => { setN(n + 1); tambah() }}>+ Alat</button>}><p>{n} baris</p></Kotak> }
  render(<Uji />)
  await userEvent.click(judul('Alat'))
  await userEvent.click(judul('+ Alat'))
  expect(tambah).toHaveBeenCalledOnce()
  expect(screen.getByText('1 baris')).toBeVisible()
})

test('isian terkunci untuk yang hanya melihat, judulnya tetap bisa ditutup', async () => {
  render(<IsianTerkunci value><Kotak kunci="uji" judul="Alat" ikon={Wrench}><input aria-label="Nama alat" /></Kotak></IsianTerkunci>)
  expect(screen.getByLabelText('Nama alat')).toBeDisabled()
  await userEvent.click(judul('Alat'))
  expect(screen.getByLabelText('Nama alat')).not.toBeVisible()
})
