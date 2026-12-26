import { beforeEach, expect, test, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { arahkan, bersihkanArahan, lengkapDulu } from './arahkan'

beforeEach(() => { document.body.innerHTML = '' })
const el = (s: string) => document.querySelector<HTMLElement>(s)!

test('isian yang kurang difokus dan disorot, balon menyebut yang perlu diisi, lalu hilang begitu diisi', async () => {
  document.body.innerHTML = '<label for="a">Nama</label><input id="a">'
  arahkan('Isi nama dulu', '#a')
  expect(el('#a')).toHaveFocus()
  expect(el('#a')).toHaveAttribute('data-perlu')
  expect(el('#a')).toHaveAccessibleDescription('Isi nama dulu')
  expect(screen.getByRole('alert')).toHaveTextContent('Isi nama dulu')
  await userEvent.type(el('#a'), 'x')
  expect(el('#a')).not.toHaveAttribute('data-perlu')
  expect(screen.queryByRole('alert')).toBeNull()
})

test('semua yang kurang disorot; arahan berikutnya mengganti yang lama', () => {
  document.body.innerHTML = '<table><tbody><tr><td class="x"><button>1</button></td><td class="x"><button>2</button></td></tr></tbody></table><input id="b">'
  arahkan('Pilih analisa', '.x')
  expect(document.querySelectorAll('[data-perlu]')).toHaveLength(2)
  expect(screen.getByRole('button', { name: '1' })).toHaveFocus()
  arahkan('Isi b', '#b')
  expect(document.querySelectorAll('[data-perlu]')).toHaveLength(1)
  expect(screen.getAllByRole('alert')).toHaveLength(1)
})

test('isian yang baru muncul setelah pindah tab ditunggu', async () => {
  arahkan('Isi c', '#c')
  expect(screen.queryByRole('alert')).toBeNull()
  document.body.insertAdjacentHTML('beforeend', '<input id="c">')
  await waitFor(() => expect(el('#c')).toHaveFocus())
})

test('isian tersembunyi dilewati, lipatan yang tertutup dibuka', () => {
  document.body.innerHTML = '<div hidden><input class="d" id="d1"></div><details><summary>Lain</summary><input class="d" id="d2"></details>'
  arahkan('Isi d', '.d')
  expect(el('details')).toHaveAttribute('open')
  expect(el('#d2')).toHaveFocus()
  expect(el('#d1')).not.toHaveAttribute('data-perlu')
})

test('tanpa isian tujuan pesan tetap tampil, tombol aksinya jalan', async () => {
  const jalankan = vi.fn()
  arahkan('RAB belum dikunci', null, { aksi: { label: 'Buka RAB', jalankan } })
  expect(screen.getByRole('alert')).toHaveTextContent('RAB belum dikunci')
  await userEvent.click(screen.getByRole('button', { name: 'Buka RAB' }))
  expect(jalankan).toHaveBeenCalledOnce()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('lengkapDulu mengarahkan ke syarat pertama yang kurang', () => {
  document.body.innerHTML = '<input id="a"><input id="b">'
  expect(lengkapDulu([false, 'Isi a', '#a'], [true, 'Isi b', '#b'])).toBe(false)
  expect(el('#b')).toHaveFocus()
  expect(lengkapDulu([false, 'Isi a', '#a'], [false, 'Isi b', '#b'])).toBe(true)
  expect(screen.queryByRole('alert')).toBeNull()
  bersihkanArahan()
})
