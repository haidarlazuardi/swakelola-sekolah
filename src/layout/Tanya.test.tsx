import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom'
import { izinkanPindah, usePenjagaKeluar } from '../lib/penjaga-keluar'
import { PenjagaPindah } from './PenjagaPindah'
import { tanya, WadahTanya } from './Tanya'

test('tanya menampilkan kotak konfirmasi aplikasi; Batal, Escape, dan tombol utama menjawabnya', async () => {
  render(<WadahTanya />)
  const jawab: boolean[] = []
  const buka = () => act(async () => { void tanya('Hapus paket ini? Tidak bisa dikembalikan.').then((x) => jawab.push(x)) })
  await buka()
  expect(screen.getByRole('alertdialog', { name: 'Hapus paket ini?' })).toHaveTextContent('Tidak bisa dikembalikan.')
  expect(screen.getByRole('button', { name: 'Batal' })).toHaveFocus()
  await userEvent.click(screen.getByRole('button', { name: 'Hapus' }))
  await buka()
  await userEvent.keyboard('{Escape}')
  await buka()
  await userEvent.click(screen.getByRole('button', { name: 'Batal' }))
  expect(jawab).toEqual([true, false, false])
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

test('jalan lain di samping Batal: dijalankan, dan jawabannya tidak', async () => {
  render(<WadahTanya />)
  const jalankan = vi.fn()
  let jawab: boolean | undefined
  await act(async () => { void tanya('Kirim RAB? 2 volume masih 0.', { ya: 'Tetap kirim', lain: { label: 'Isi volume dulu', jalankan } }).then((x) => { jawab = x }) })
  await userEvent.click(screen.getByRole('button', { name: 'Isi volume dulu' }))
  expect(jalankan).toHaveBeenCalledOnce()
  expect(jawab).toBe(false)
})

test('tanpa wadah memakai konfirmasi peramban', async () => {
  const c = vi.spyOn(window, 'confirm').mockReturnValue(true)
  expect(await tanya('Lanjut?')).toBe(true)
  expect(c).toHaveBeenCalledWith('Lanjut?')
  c.mockRestore()
})

function Form({ pindah, simpan }: { pindah?: boolean; simpan?: () => Promise<boolean> }) {
  usePenjagaKeluar(true, { pindah, simpan })
  return <><p>Form</p><Link to="/lain">Ke lain</Link><Link to="/form?tab=2">Ganti tab</Link></>
}
const aplikasi = (pindah?: boolean, simpan?: () => Promise<boolean>) => {
  const r = createMemoryRouter([
    { path: '/form', element: <><PenjagaPindah /><Form pindah={pindah} simpan={simpan} /></> },
    { path: '/lain', element: <p>Halaman lain</p> },
  ], { initialEntries: ['/form'] })
  render(<><RouterProvider router={r} /><WadahTanya /></>)
}

test('pindah halaman dengan isian belum disimpan ditanyakan dulu; ganti tab di halaman yang sama tidak', async () => {
  aplikasi()
  await userEvent.click(screen.getByRole('link', { name: 'Ganti tab' }))
  expect(screen.queryByRole('alertdialog')).toBeNull()
  await userEvent.click(screen.getByRole('link', { name: 'Ke lain' }))
  expect(screen.queryByRole('button', { name: 'Simpan' })).toBeNull()
  await userEvent.click(await screen.findByRole('button', { name: 'Tetap di sini' }))
  expect(screen.getByText('Form')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('link', { name: 'Ke lain' }))
  await userEvent.click(await screen.findByRole('button', { name: 'Tinggalkan' }))
  expect(await screen.findByText('Halaman lain')).toBeInTheDocument()
})

test('form yang punya draf sendiri, dan pindah setelah tersimpan, tidak ditahan', async () => {
  aplikasi(false)
  await userEvent.click(screen.getByRole('link', { name: 'Ke lain' }))
  expect(await screen.findByText('Halaman lain')).toBeInTheDocument()
})
test('izinkanPindah melepas penjaga untuk satu perpindahan setelah simpan', async () => {
  aplikasi()
  izinkanPindah()
  await userEvent.click(screen.getByRole('link', { name: 'Ke lain' }))
  expect(await screen.findByText('Halaman lain')).toBeInTheDocument()
})

test('Simpan menunggu tersimpan lalu pindah; form tanpa cara menyimpan tidak menawarkannya', async () => {
  let selesai = (_: boolean) => {}
  aplikasi(true, () => new Promise((r) => { selesai = r }))
  await userEvent.click(screen.getByRole('link', { name: 'Ke lain' }))
  await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(screen.getByRole('button', { name: 'Menyimpan…' })).toBeDisabled()
  expect(screen.getByText('Form')).toBeInTheDocument()
  await act(async () => selesai(true))
  expect(await screen.findByText('Halaman lain')).toBeInTheDocument()
})
test('gagal menyimpan, atau memilih Tetap di sini selama menyimpan: tidak pindah', async () => {
  const jawab: ((ok: boolean) => void)[] = []
  aplikasi(true, () => new Promise((r) => { jawab.push(r) }))
  const simpan = async () => { await userEvent.click(screen.getByRole('link', { name: 'Ke lain' })); await userEvent.click(screen.getByRole('button', { name: 'Simpan' })) }
  await simpan()
  await act(async () => jawab[0](false))
  expect(screen.queryByRole('alertdialog')).toBeNull()
  await simpan()
  await userEvent.click(screen.getByRole('button', { name: 'Tetap di sini' }))
  await act(async () => jawab[1](true))
  expect(screen.getByText('Form')).toBeInTheDocument()
})
