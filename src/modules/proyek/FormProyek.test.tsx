import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { FormProyek } from './FormProyek'
import { proyekInputKosong, type ProyekInput } from './proyek-core'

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

test('durasi dihitung otomatis dari tanggal mulai dan selesai, tidak bisa diketik', async () => {
  const u = userEvent.setup()
  const onSimpan = vi.fn<(i: ProyekInput) => Promise<void>>().mockResolvedValue()
  render(<FormProyek bisaUbah onSimpan={onSimpan} />)
  await isiMinimal(u)
  await u.type(screen.getByLabelText(/Nilai bantuan/), '1.000.000')
  await u.type(screen.getByLabelText(/Tanggal mulai/), '2026-08-03')
  await u.type(screen.getByLabelText(/Tanggal selesai/), '2026-11-30')
  const durasi = screen.getByLabelText(/Durasi/)
  expect(durasi).toHaveValue('120')
  expect(durasi).toHaveAttribute('readonly')
  await u.click(screen.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(onSimpan).toHaveBeenCalled())
  expect(onSimpan.mock.calls[0][0].durasi_hari).toBe(120)
  expect(onSimpan.mock.calls[0][0]).not.toHaveProperty('tanggal_selesai')
})

test('tanggal selesai terisi dari durasi tersimpan', () => {
  const awal = { ...proyekInputKosong(), tanggal_mulai: '2026-08-03', durasi_hari: 120 }
  render(<FormProyek awal={awal} bisaUbah onSimpan={vi.fn()} />)
  expect(screen.getByLabelText(/Tanggal selesai/)).toHaveValue('2026-11-30')
  expect(screen.getByLabelText(/Durasi/)).toHaveValue('120')
})

test('tanggal selesai sebelum tanggal mulai ditolak', async () => {
  const u = userEvent.setup()
  const onSimpan = vi.fn()
  render(<FormProyek bisaUbah onSimpan={onSimpan} />)
  await isiMinimal(u)
  await u.type(screen.getByLabelText(/Nilai bantuan/), '1.000.000')
  await u.type(screen.getByLabelText(/Tanggal mulai/), '2026-08-03')
  await u.type(screen.getByLabelText(/Tanggal selesai/), '2026-08-01')
  await u.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(screen.getByText('Tanggal selesai tidak boleh sebelum tanggal mulai')).toBeInTheDocument()
  expect(onSimpan).not.toHaveBeenCalled()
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
