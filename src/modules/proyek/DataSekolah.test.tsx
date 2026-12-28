import { harusMengarahkan } from '../../test-arahan'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { DataSekolah, jumlahLengkap } from './DataSekolah'
import { proyekInputKosong, type ProyekInput } from './proyek-core'

const data = (o: Partial<ProyekInput> = {}): ProyekInput => {
  const i = proyekInputKosong()
  i.pejabat.kepala_sekolah.nama = 'Wawan, S.Pd.'
  return { ...i, nama_sekolah: 'SDN Contoh', npsn: '20201234', jenjang: 'SD', tahun_anggaran: 2026, nilai_bantuan: 392426700, ...o }
}
const onSimpan = vi.fn()
beforeEach(() => { localStorage.clear(); onSimpan.mockReset().mockResolvedValue(undefined) })
const kartu = (nama: string) => screen.getByRole('region', { name: nama })

test('kartu menandai yang lengkap dan yang kurang; nilai kontrak hanya dibaca', () => {
  render(<DataSekolah data={data()} bisaUbah onSimpan={onSimpan} />)
  expect(kartu('Identitas')).toHaveTextContent('Lengkap')
  expect(kartu('Alamat')).toHaveTextContent('Kurang 5')
  expect(within(kartu('Kontrak')).getAllByText('Belum diisi')).toHaveLength(5)
  expect(kartu('Kontrak')).toHaveTextContent(/Rp 392\.426\.700/)
  expect(screen.getByText('1 dari 7 terisi')).toBeInTheDocument()
  expect(jumlahLengkap(data())).toBe(1)
})

test('kontrak: durasi dihitung dari tanggal mulai dan selesai, hanya kartu itu yang disimpan', async () => {
  const u = userEvent.setup()
  const awal = data({ nomor_pks: '1/PKS' })
  render(<DataSekolah data={awal} bisaUbah onSimpan={onSimpan} />)
  await u.click(screen.getByRole('button', { name: 'Lengkapi kontrak' }))
  await u.type(screen.getByLabelText('Tanggal mulai'), '2026-08-03')
  await u.type(screen.getByLabelText('Tanggal selesai'), '2026-08-01')
  await u.click(screen.getByRole('button', { name: 'Simpan' }))
  expect(screen.getByText('Tanggal selesai tidak boleh sebelum tanggal mulai')).toBeInTheDocument()
  expect(onSimpan).not.toHaveBeenCalled()
  await u.clear(screen.getByLabelText('Tanggal selesai'))
  await u.type(screen.getByLabelText('Tanggal selesai'), '2026-11-30')
  expect(screen.getByText('120 hari kalender')).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(onSimpan).toHaveBeenCalledWith('kontrak', expect.objectContaining({ tanggal_mulai: '2026-08-03', durasi_hari: 120, nomor_pks: '1/PKS' }), awal))
  expect(await screen.findByRole('button', { name: 'Lengkapi kontrak' })).toBeInTheDocument()
})

test('tanggal selesai terisi dari durasi tersimpan', async () => {
  render(<DataSekolah data={data({ tanggal_mulai: '2026-08-03', durasi_hari: 120 })} bisaUbah onSimpan={onSimpan} />)
  expect(kartu('Kontrak')).toHaveTextContent('30 November 2026 (120 hari)')
  await userEvent.click(screen.getByRole('button', { name: 'Lengkapi kontrak' }))
  expect(screen.getByLabelText('Tanggal selesai')).toHaveValue('2026-11-30')
})

test('pejabat: tujuh baris (PPK diganti Perencana dan Pengawas); nama kepala sekolah tidak boleh kosong; galat server tidak membuang ketikan', async () => {
  const u = userEvent.setup()
  render(<DataSekolah data={data()} bisaUbah onSimpan={onSimpan} />)
  const tabel = within(screen.getByRole('table', { name: 'Pejabat sekolah' }))
  expect(tabel.getAllByRole('row')).toHaveLength(8)
  expect(tabel.getByLabelText('Nama Perencana')).toBeInTheDocument()
  expect(tabel.getByLabelText('NIP Pengawas')).toBeInTheDocument()
  expect(tabel.queryByText(/PPK/)).not.toBeInTheDocument()
  expect(screen.getByText('Perencana dan pengawas yang belum diisi memakai nama akun yang ditugaskan di sekolah ini.')).toBeInTheDocument()
  await harusMengarahkan(screen.getByRole('button', { name: 'Simpan pejabat' }), /Belum ada yang diubah/)
  await u.clear(screen.getByLabelText('Nama Kepala Sekolah'))
  await u.click(screen.getByRole('button', { name: 'Simpan pejabat' }))
  expect(screen.getByText('Nama kepala sekolah wajib diisi')).toBeInTheDocument()
  expect(screen.getByLabelText('Nama Kepala Sekolah')).toHaveFocus()
  expect(onSimpan).not.toHaveBeenCalled()
  await u.type(screen.getByLabelText('Nama Kepala Sekolah'), 'Nining')
  await u.type(screen.getByLabelText('Nama Bendahara'), 'Sari')
  onSimpan.mockRejectedValueOnce(new Error('Koneksi terputus'))
  await u.click(screen.getByRole('button', { name: 'Simpan pejabat' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Koneksi terputus')
  expect(screen.getByLabelText('Nama Bendahara')).toHaveValue('Sari')
  await u.click(screen.getByRole('button', { name: 'Simpan pejabat' }))
  await waitFor(() => expect(onSimpan).toHaveBeenCalledTimes(2))
  expect(onSimpan.mock.calls[1][0]).toBe('pejabat')
  expect(onSimpan.mock.calls[1][1].pejabat).toMatchObject({ kepala_sekolah: { nama: 'Nining' }, bendahara: { nama: 'Sari' } })
})

test('tanpa hak ubah: hanya dibaca, tanpa isian dan tombol', () => {
  render(<DataSekolah data={data()} bisaUbah={false} onSimpan={onSimpan} />)
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByRole('button', { name: /ubah|lengkapi|simpan/i })).toBeNull()
})

test('kartu bisa ditutup dan dibuka lewat judul, status tetap terlihat, dan pilihannya diingat', async () => {
  const u = userEvent.setup()
  const { unmount } = render(<DataSekolah data={data()} bisaUbah onSimpan={onSimpan} />)
  const judul = within(kartu('Alamat')).getByRole('button', { name: 'Alamat' })
  expect(judul).toHaveAttribute('aria-expanded', 'true')
  await u.click(judul)
  expect(judul).toHaveAttribute('aria-expanded', 'false')
  expect(within(kartu('Alamat')).getByText('Provinsi')).not.toBeVisible()
  expect(within(kartu('Alamat')).getByText('Kurang 5')).toBeVisible()
  expect(within(kartu('Kontrak')).getByText('Nomor SK')).toBeVisible()
  unmount()
  render(<DataSekolah data={data()} bisaUbah onSimpan={onSimpan} />)
  expect(within(kartu('Alamat')).getByRole('button', { name: 'Alamat' })).toHaveAttribute('aria-expanded', 'false')
  await u.click(screen.getByRole('button', { name: 'Lengkapi alamat' }))
  expect(screen.getByLabelText('Provinsi')).toBeVisible()
})

test('menutup kartu tidak membuang ketikan yang belum disimpan', async () => {
  const u = userEvent.setup()
  render(<DataSekolah data={data()} bisaUbah onSimpan={onSimpan} />)
  await u.type(screen.getByLabelText('Nama Bendahara'), 'Sari')
  await u.click(screen.getByRole('button', { name: 'Pejabat sekolah' }))
  expect(screen.getByText('Belum disimpan')).toBeVisible()
  await u.click(screen.getByRole('button', { name: 'Pejabat sekolah' }))
  expect(screen.getByLabelText('Nama Bendahara')).toHaveValue('Sari')
  await u.click(screen.getByRole('button', { name: 'Lengkapi alamat' }))
  await u.type(screen.getByLabelText('Provinsi'), 'Jawa Barat')
  await u.click(within(kartu('Alamat')).getByRole('button', { name: 'Alamat' }))
  expect(screen.getByText('Sedang diubah')).toBeVisible()
  await u.click(within(kartu('Alamat')).getByRole('button', { name: 'Alamat' }))
  expect(screen.getByLabelText('Provinsi')).toHaveValue('Jawa Barat')
})

test('di HP pejabat tampil bertumpuk dengan label Nama dan NIP yang terlihat', async () => {
  const asli = window.matchMedia
  window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  try {
    render(<DataSekolah data={data()} bisaUbah onSimpan={onSimpan} />)
    expect(screen.queryByRole('table', { name: 'Pejabat sekolah' })).toBeNull()
    const baris = within(screen.getByRole('list', { name: 'Pejabat sekolah' })).getAllByRole('listitem')
    expect(baris).toHaveLength(7)
    expect(within(baris[0]).getByText('Nama')).toBeVisible()
    await userEvent.type(within(baris[0]).getByLabelText('NIP Kepala Sekolah'), '1970')
    await userEvent.click(screen.getByRole('button', { name: 'Simpan pejabat' }))
    await waitFor(() => expect(onSimpan).toHaveBeenCalled())
  } finally { window.matchMedia = asli }
})
