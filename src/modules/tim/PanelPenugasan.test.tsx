import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { TabelPenugasan } from './PanelPenugasan'
import type { Jabatan, Pengguna } from '../../lib/db-types'

const orang = (id: string, nama: string): Pengguna => ({
  id, kantor_id: 'k1', nama, email: `${id}@contoh.id`, team_leader: false, aktif: true, dibuat_pada: '2026-12-10',
})
const anggota = [orang('u1', 'Haidar Lazuardi'), orang('u2', 'Rina')]

function baris(nama: string) {
  return screen.getByRole('row', { name: new RegExp(nama) })
}

test('centang dua jabatan untuk satu orang memanggil setJabatan dengan keduanya', async () => {
  const u = userEvent.setup()
  const setJabatan = vi.fn<(id: string, j: Jabatan[]) => Promise<void>>().mockResolvedValue()
  render(<TabelPenugasan anggota={anggota} penugasan={{}} bisaUbah setJabatan={setJabatan} />)
  const r = within(baris('Haidar Lazuardi'))
  await u.click(r.getByRole('checkbox', { name: 'Perencana' }))
  await waitFor(() => expect(setJabatan).toHaveBeenLastCalledWith('u1', ['perencana']))
  await u.click(r.getByRole('checkbox', { name: 'Pengawas' }))
  await waitFor(() => expect(setJabatan).toHaveBeenLastCalledWith('u1', ['perencana', 'pengawas']))
})

test('menghapus centang pengawas memanggil setJabatan hanya dengan perencana', async () => {
  const u = userEvent.setup()
  const setJabatan = vi.fn<(id: string, j: Jabatan[]) => Promise<void>>().mockResolvedValue()
  render(
    <TabelPenugasan anggota={anggota} penugasan={{ u1: ['perencana', 'pengawas'] }} bisaUbah setJabatan={setJabatan} />,
  )
  await u.click(within(baris('Haidar Lazuardi')).getByRole('checkbox', { name: 'Pengawas' }))
  await waitFor(() => expect(setJabatan).toHaveBeenLastCalledWith('u1', ['perencana']))
})

test('panel read-only untuk non Team Leader', () => {
  render(<TabelPenugasan anggota={anggota} penugasan={{ u1: ['admin'] }} bisaUbah={false} setJabatan={vi.fn()} />)
  for (const c of screen.getAllByRole('checkbox')) expect(c).toBeDisabled()
  expect(within(baris('Haidar Lazuardi')).getByRole('checkbox', { name: 'Admin' })).toBeChecked()
})

test('gagal simpan mengembalikan centang dan menampilkan pesan', async () => {
  const u = userEvent.setup()
  const setJabatan = vi.fn().mockRejectedValue(new Error('Jaringan putus'))
  render(<TabelPenugasan anggota={anggota} penugasan={{}} bisaUbah setJabatan={setJabatan} />)
  const cb = within(baris('Rina')).getByRole('checkbox', { name: 'Admin' })
  await u.click(cb)
  await waitFor(() => expect(screen.getByText('Gagal menyimpan Rina: Jaringan putus')).toBeInTheDocument())
  expect(cb).not.toBeChecked()
})
