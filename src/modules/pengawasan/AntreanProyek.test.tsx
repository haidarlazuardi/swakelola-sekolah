import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { AntreanFoto } from './AntreanProyek'
import { cobaLagi, type ItemAntrean } from './antrean-foto'

vi.mock('./antrean-foto', () => ({ ambilBerkas: vi.fn().mockResolvedValue(undefined), buangDariAntrean: vi.fn(), cobaLagi: vi.fn(), daftarAntrean: vi.fn(), EVENT_BERUBAH: 'x' }))
const foto = (id: string, status: ItemAntrean['status'], pesan: string | null = null) => ({ id, status, pesan, tag: { keterangan: '' } }) as unknown as ItemAntrean

test('foto yang ditolak tidak disebut sedang dikirim, dan bisa dicoba lagi', async () => {
  render(<AntreanFoto xs={[foto('a', 'menunggu'), foto('b', 'gagal', 'permission denied')]} />)
  expect(screen.getByRole('status')).toHaveTextContent('1 foto menunggu dikirim')
  expect(screen.getByRole('alert')).toHaveTextContent('1 foto gagal dikirim')
  await userEvent.click(screen.getByRole('button', { name: 'Coba lagi' }))
  expect(cobaLagi).toHaveBeenCalledWith('b')
})
