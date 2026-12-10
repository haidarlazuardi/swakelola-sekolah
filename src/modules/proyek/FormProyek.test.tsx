import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { FormProyek } from './FormProyek'
import type { ProyekInput } from './proyek-core'

async function isiMinimal(u: ReturnType<typeof userEvent.setup>) {
  await u.type(screen.getByLabelText(/Nama sekolah/), 'SD Negeri 1 Merdeka')
  await u.type(screen.getByLabelText(/NPSN/), '20311677')
  await u.selectOptions(screen.getByLabelText(/Jenjang/), 'SD')
  await u.type(screen.getByLabelText(/Nama Kepala Sekolah/), 'Wawan, S.Pd.')
}

test('galat validasi tampil di bawah field saat pindah field', async () => {
  const u = userEvent.setup()
  render(<FormProyek bisaUbah onSimpan={vi.fn()} />)
  const npsn = screen.getByLabelText(/NPSN/)
  await u.type(npsn, '2051')
  await u.tab()
  const galat = screen.getByText('NPSN harus 8 digit angka')
  expect(npsn).toHaveAttribute('aria-describedby', galat.id)
  expect(npsn).toHaveAttribute('aria-invalid', 'true')
})

test('galat tidak muncul selagi mengetik sebelum pindah field', async () => {
  const u = userEvent.setup()
  render(<FormProyek bisaUbah onSimpan={vi.fn()} />)
  await u.type(screen.getByLabelText(/NPSN/), '20')
  expect(screen.queryByText('NPSN harus 8 digit angka')).not.toBeInTheDocument()
})

test('nilai bantuan diketik 392.426.700 tersimpan 392426700', async () => {
  const u = userEvent.setup()
  const onSimpan = vi.fn<(i: ProyekInput) => Promise<void>>().mockResolvedValue()
  render(<FormProyek bisaUbah onSimpan={onSimpan} />)
  await isiMinimal(u)
  await u.type(screen.getByLabelText(/Nilai bantuan/), '392.426.700')
  await u.click(screen.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(onSimpan).toHaveBeenCalled())
  const arg = onSimpan.mock.calls[0][0]
  expect(arg.nilai_bantuan).toBe(392426700)
  expect(arg.npsn).toBe('20311677')
  expect(arg.pejabat.kepala_sekolah.nama).toBe('Wawan, S.Pd.')
})

test('nilai bantuan yang tidak terbaca memberi galat dan tidak menyimpan', async () => {
  const u = userEvent.setup()
  const onSimpan = vi.fn()
  render(<FormProyek bisaUbah onSimpan={onSimpan} />)
  await isiMinimal(u)
  await u.type(screen.getByLabelText(/Nilai bantuan/), '392,4 juta')
  await u.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(screen.getByText('Tulis angka rupiah, mis. 392.426.700')).toBeInTheDocument()
  expect(onSimpan).not.toHaveBeenCalled()
})

test('tanggal selesai dihitung dari mulai + durasi', async () => {
  const u = userEvent.setup()
  render(<FormProyek bisaUbah onSimpan={vi.fn()} />)
  await u.type(screen.getByLabelText(/Tanggal mulai/), '2026-08-03')
  await u.type(screen.getByLabelText(/Durasi/), '120')
  expect(screen.getByText('Selesai: 30 November 2026')).toBeInTheDocument()
})

test('tombol Simpan dinonaktifkan selama menyimpan', async () => {
  const u = userEvent.setup()
  let selesai: () => void = () => {}
  const onSimpan = vi.fn(() => new Promise<void>((r) => { selesai = r }))
  render(<FormProyek bisaUbah onSimpan={onSimpan} />)
  await isiMinimal(u)
  await u.type(screen.getByLabelText(/Nilai bantuan/), '1.000.000')
  await u.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(screen.getByRole('button', { name: 'Menyimpan…' })).toBeDisabled()
  selesai()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Simpan' })).toBeEnabled())
})

test('tanpa hak ubah, form hanya-baca dan tanpa tombol Simpan', () => {
  render(<FormProyek bisaUbah={false} onSimpan={vi.fn()} />)
  expect(screen.getByLabelText(/Nama sekolah/)).toHaveAttribute('readonly')
  expect(screen.queryByRole('button', { name: 'Simpan' })).not.toBeInTheDocument()
})

test('nilai bantuan kosong ditolak, tidak tersimpan sebagai Rp 0', async () => {
  const u = userEvent.setup()
  const onSimpan = vi.fn()
  render(<FormProyek bisaUbah onSimpan={onSimpan} />)
  await isiMinimal(u)
  await u.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(screen.getByText('Nilai bantuan wajib diisi')).toBeInTheDocument()
  expect(onSimpan).not.toHaveBeenCalled()
})
