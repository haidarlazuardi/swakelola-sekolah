import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { HalamanUangTl } from './HalamanUangTl'
import { KembaliGmail } from './KembaliGmail'
import { abaikanEmail, mulaiGmail, selesaiGmail } from './api-gmail'
import { hapusUang, simpanRencana, simpanUang } from './api-uang-tl'

const sesi = vi.hoisted(() => ({ tl: true }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u', team_leader: sesi.tl } }) }))
vi.mock('../proyek/api', () => ({ useDaftarProyek: () => ({ data: [{ id: 'a', nama_sekolah: 'SDN Satu' }, { id: 'b', nama_sekolah: 'SMPN Dua' }] }) }))
vi.mock('../tim/api', () => ({ useAnggotaKantor: () => ({ data: [{ id: 'u', nama: 'Rama' }] }) }))
vi.mock('./api-uang-tl', () => {
  const U = (id: string, proyek_id: string, jenis: string, nominal: number, uraian: string) => ({ id, proyek_id, jenis, nominal, uraian, tanggal: '2026-12-01', pihak: '', bukti_path: null, bukti_nama: '', dibuat_oleh: 'u', dibuat_pada: `2026-12-0${id}` })
  return { useUangTl: () => ({ data: [U('1', 'a', 'masuk', 5_000_000, 'Titipan'), U('2', 'a', 'keluar', 1_000_000, 'Bensin'), U('3', 'b', 'keluar', 250_000, 'Fotokopi')] }), simpanUang: vi.fn(async () => undefined), useRencanaUang: () => ({ data: [{ id: 'r1', proyek_id: 'b', jenis: 'keluar', nominal: 9_000_000, uraian: 'Sewa alat', tanggal: '2026-01-05', pihak: '', dibuat_pada: '' }] }), simpanRencana: vi.fn(async () => undefined), hapusRencana: vi.fn(), hapusUang: vi.fn(async () => undefined), urlBukti: vi.fn() }
})
const g = vi.hoisted(() => ({ koneksi: null as object | null, email: [] as object[], baca: vi.fn() }))
vi.mock('./api-gmail', () => ({
  useGmail: () => ({ koneksi: { data: g.koneksi }, baca: { mutate: g.baca } }), useUangEmail: () => ({ data: g.email }),
  mulaiGmail: vi.fn(async () => undefined), putusGmail: vi.fn(async () => undefined), abaikanEmail: vi.fn(async () => undefined), selesaiGmail: vi.fn(),
}))
const tampil = (ke = '/keuangan') => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[ke]}><HalamanUangTl /></MemoryRouter></QueryClientProvider>)
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); sesi.tl = true; g.koneksi = null; g.email = [] })

test('jumlah semua proyek dan per proyek; memilih proyek menyaring daftar dan jumlahnya', async () => {
  tampil()
  expect(within(screen.getByLabelText('Jumlah semua proyek')).getByText('Rp 3.750.000,00')).toBeInTheDocument()
  expect(within(screen.getByRole('table', { name: 'Uang per proyek' })).getByRole('row', { name: /SDN Satu/ })).toHaveTextContent('4.000.000,00')
  await userEvent.click(screen.getByRole('button', { name: 'SDN Satu' }))
  expect(within(screen.getByLabelText('Jumlah SDN Satu')).getByText('Rp 4.000.000,00')).toBeInTheDocument()
  expect(within(screen.getByRole('table', { name: 'Catatan uang' })).queryByText('Fotokopi')).toBeNull()
})

test('catat cepat: proyek terpilih, tombol Ribu, saran keterangan, catat lagi mengosongkan isian dan mengingat proyek', async () => {
  tampil('/keuangan?proyek=b&catat=keluar')
  const d = within(await screen.findByRole('dialog', { name: 'Catat uang' }))
  expect(d.getByLabelText('Proyek')).toHaveValue('b')
  expect(d.getByLabelText('Nominal (Rp)')).toHaveFocus()
  await userEvent.click(d.getByRole('button', { name: 'Simpan' }))
  expect(d.getByText('Isi nominal lebih dari 0')).toBeInTheDocument()
  expect(simpanUang).not.toHaveBeenCalled()
  await userEvent.type(d.getByLabelText('Nominal (Rp)'), '750')
  await userEvent.click(d.getByRole('button', { name: 'Kalikan seribu' }))
  await userEvent.click(d.getByRole('button', { name: 'Bensin' }))
  await userEvent.click(d.getByRole('button', { name: 'Simpan, catat lagi' }))
  await waitFor(() => expect(simpanUang).toHaveBeenCalledWith(expect.objectContaining({ proyek_id: 'b', jenis: 'keluar', nominal: 750_000, uraian: 'Bensin' }), null, undefined))
  expect(await d.findByText('1 catatan tersimpan. Lanjut yang berikutnya.')).toBeInTheDocument()
  expect(d.getByLabelText('Nominal (Rp)')).toHaveValue('')
  await userEvent.click(d.getByRole('button', { name: 'Tutup' }))
  await userEvent.click(screen.getByRole('button', { name: 'Semua proyek' }))
  await userEvent.click(screen.getByRole('button', { name: 'Uang masuk' }))
  expect(screen.getByLabelText('Proyek', { selector: '[role=dialog] select' })).toHaveValue('b')
})

test('foto nota: setelah difoto isian terbuka dengan buktinya; berkas selain foto dan PDF ditolak', async () => {
  tampil('/keuangan?proyek=a')
  const foto = new File(['x'], 'nota.jpg', { type: 'image/jpeg' })
  await userEvent.upload(screen.getByLabelText('Foto nota'), foto)
  const d = within(screen.getByRole('dialog', { name: 'Catat uang' }))
  expect(d.getByText('nota.jpg')).toBeInTheDocument()
  await userEvent.type(d.getByLabelText('Nominal (Rp)'), '20000')
  await userEvent.type(d.getByLabelText('Keterangan'), 'Parkir')
  await userEvent.click(d.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(simpanUang).toHaveBeenCalledWith(expect.objectContaining({ nominal: 20_000, uraian: 'Parkir' }), null, foto))
  await userEvent.click(screen.getByRole('button', { name: 'Uang keluar' }))
  await userEvent.upload(screen.getByLabelText('Pilih berkas bukti'), new File(['x'], 'a.zip', { type: 'application/zip' }), { applyAccept: false })
  expect(screen.getByText('Bukti harus foto atau PDF.')).toBeInTheDocument()
})

test('cashflow: rencana lewat tanggal, uang kurang, dan rencana dicatat jadi uang yang terjadi', async () => {
  tampil('/keuangan?tab=cashflow')
  expect(screen.getByText('Uang sekarang sudah kurang', { exact: false })).toBeInTheDocument()
  expect(screen.getByText('Lewat tanggal')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Sudah terjadi: Sewa alat 5 Januari 2026' }))
  const d = within(screen.getByRole('dialog', { name: 'Catat uang' }))
  expect(d.getByLabelText('Proyek')).toBeDisabled()
  await userEvent.click(d.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(simpanUang).toHaveBeenCalledWith(expect.objectContaining({ rencana_id: 'r1', proyek_id: 'b', nominal: 9_000_000 }), null, undefined))
})

test('rencana berulang tiap bulan tersimpan beberapa sekaligus', async () => {
  tampil('/keuangan?tab=cashflow&proyek=a')
  await userEvent.click(screen.getByRole('button', { name: 'Tambah rencana' }))
  const d = within(screen.getByRole('dialog', { name: 'Tambah rencana uang' }))
  await userEvent.type(d.getByLabelText('Nominal (Rp)'), '100')
  await userEvent.type(d.getByLabelText('Keterangan'), 'Gaji')
  await userEvent.type(d.getByLabelText('Perkiraan tanggal'), '2027-01-31')
  await userEvent.selectOptions(d.getByLabelText('Berulang'), '3')
  await userEvent.click(d.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(simpanRencana).toHaveBeenCalled())
  expect((simpanRencana as Mock).mock.calls[0][0].map((x: { tanggal: string }) => x.tanggal)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31'])
})

test('hapus ditanya dulu', async () => {
  const c = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Hapus Bensin' }))
  expect(hapusUang).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Hapus Bensin' }))
  expect(hapusUang).toHaveBeenCalledWith(expect.objectContaining({ id: '2' }))
  c.mockRestore()
})

test('selain Team Leader tidak melihat isinya', () => {
  sesi.tl = false
  tampil()
  expect(screen.getByText('Halaman ini hanya untuk Team Leader.')).toBeInTheDocument()
  expect(screen.queryByText('Bensin')).toBeNull()
})

test('Lainnya: dipilih dari tabel, tercatat tanpa proyek, dan tidak ditawarkan di Cashflow', async () => {
  tampil()
  await userEvent.click(within(screen.getByRole('table', { name: 'Uang per proyek' })).getByRole('button', { name: 'Lainnya' }))
  await userEvent.click(screen.getByRole('button', { name: 'Uang keluar' }))
  const d = within(screen.getByRole('dialog', { name: 'Catat uang' }))
  expect(d.getByLabelText('Proyek')).toHaveValue('lainnya')
  expect(d.getByText(/Hanya Anda yang bisa melihatnya/)).toBeInTheDocument()
  await userEvent.type(d.getByLabelText('Nominal (Rp)'), '35000')
  await userEvent.type(d.getByLabelText('Keterangan'), 'Makan siang')
  await userEvent.click(d.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(simpanUang).toHaveBeenCalledWith(expect.objectContaining({ proyek_id: null, jenis: 'keluar', nominal: 35_000 }), null, undefined))
  await userEvent.click(screen.getByRole('tab', { name: 'Cashflow' }))
  expect(within(screen.getByLabelText('Proyek')).queryByRole('option', { name: 'Lainnya' })).toBeNull()
  expect(screen.getByLabelText('Proyek')).toHaveValue('')
})

test('Dompetku: saldo seharusnya, lalu selisih dengan uang yang ada dicatat ke Lainnya', async () => {
  tampil('/keuangan?tab=dompet')
  expect(within(screen.getByLabelText('Saldo Dompetku')).getByText('Saldo seharusnya').nextSibling).toHaveTextContent('Rp 3.750.000,00')
  const ada = screen.getByLabelText('Uang yang ada sekarang (Rp)')
  await userEvent.type(ada, '3750000')
  expect(screen.getByText('Cocok dengan catatan')).toBeInTheDocument()
  await userEvent.clear(ada)
  await userEvent.type(ada, '3700000')
  expect(screen.getByText(/uang keluar yang belum dicatat/)).toHaveTextContent('Rp 50.000,00')
  await userEvent.click(screen.getByRole('button', { name: 'Catat selisihnya' }))
  await userEvent.click(within(screen.getByRole('dialog', { name: 'Catat uang' })).getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(simpanUang).toHaveBeenCalledWith(expect.objectContaining({ proyek_id: null, jenis: 'keluar', nominal: 50_000, uraian: 'Penyesuaian saldo' }), null, undefined))
})

const surel = (id: string, x: object = {}) => ({ id, sumber: 'myBCA', subjek: 'Internet Transaction Journal', jenis: 'keluar', nominal: 25_000, tanggal: '2026-12-20', jam: '10:00', uraian: `Toko ${id}`, pihak: `Toko ${id}`, diabaikan: false, ...x })

test('Dari email: hubungkan Gmail, lalu usulan dicatat ke Lainnya, ke proyek, atau diabaikan', async () => {
  const r = tampil('/keuangan?tab=email')
  await userEvent.click(screen.getByRole('button', { name: 'Hubungkan Gmail' }))
  expect(mulaiGmail).toHaveBeenCalled()
  r.unmount()
  g.koneksi = { email: 'saya@contoh.id', terakhir_baca: null, galat: '' }
  g.email = [surel('A'), surel('B', { jam: '09:00' }), surel('C', { jam: '08:00', jenis: null, nominal: null, uraian: '' })]
  tampil('/keuangan?tab=email')
  expect(screen.getByRole('tab', { name: 'Dari email (3)' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Hubungkan Gmail' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: /Catat ke Lainnya: Toko A/ }))
  await waitFor(() => expect(simpanUang).toHaveBeenCalledWith(expect.objectContaining({ proyek_id: null, nominal: 25_000, tanggal: '2026-12-20', email_id: 'A' }), null))
  await userEvent.click(screen.getByRole('button', { name: /Pilih proyek: Toko B/ }))
  const d = within(screen.getByRole('dialog', { name: 'Catat uang' }))
  expect(d.getByLabelText('Proyek')).toHaveValue('')
  await userEvent.selectOptions(d.getByLabelText('Proyek'), 'b')
  await userEvent.click(d.getByRole('button', { name: 'Simpan' }))
  await waitFor(() => expect(simpanUang).toHaveBeenLastCalledWith(expect.objectContaining({ proyek_id: 'b', email_id: 'B' }), null, undefined))
  expect(screen.getByText('Tidak terbaca')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /^Abaikan Internet/ }))
  expect(abaikanEmail).toHaveBeenCalledWith(['C'], true)
})

test('kembali dari Google: kodenya dikirim sekali; penolakan dijelaskan', async () => {
  (selesaiGmail as Mock).mockRejectedValueOnce(new Error('Izin membaca Gmail belum dicentang.'))
  const buka = (q: string) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[`/keuangan/gmail?${q}`]}><KembaliGmail /></MemoryRouter></QueryClientProvider>)
  const r = buka('code=k&state=s')
  expect(await screen.findByRole('alert')).toHaveTextContent('belum dicentang')
  expect((selesaiGmail as Mock).mock.calls).toEqual([['k', 's']])
  r.unmount()
  buka('error=access_denied&state=s')
  expect(await screen.findByRole('alert')).toHaveTextContent('Izin Gmail tidak diberikan')
})
