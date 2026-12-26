import { cleanup, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { DaftarProyek } from './DaftarProyek'

const sesi = vi.hoisted(() => ({ tl: true, peta: new Map<string, string[]>([['b', ['pengawas']], ['c', ['perencana']]]) }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u', team_leader: sesi.tl } }) }))
vi.mock('../tim/useJabatan', () => ({ usePenugasanSaya: () => sesi.peta }))
vi.mock('../pengawasan/KartuStorage', () => ({ KartuStorage: () => null }))
const P = (id: string, nama: string, npsn: string, jenjang = 'SD', nilai = 300_000_000) =>
  ({ id, nama_sekolah: nama, npsn, jenjang, kabupaten: 'Kota Bogor', nilai_bantuan: nilai, tanggal_mulai: '2026-01-05', durasi_hari: 120 })
const arsipkan = vi.hoisted(() => vi.fn().mockResolvedValue(undefined))
vi.mock('./api', () => ({ arsipkanProyek: arsipkan, useDaftarProyek: () => ({ isLoading: false, data: [
  { ...P('z', 'SD Negeri Arsip', '20210000', 'SD', 900_000_000), diarsipkan_pada: '2026-12-01T00:00:00Z' },
  P('a', 'SD Negeri Bantarjati 5', '20219105'), P('b', 'SD Negeri Cibuluh 1', '20219106'), P('c', 'SLB Negeri Bogor', '20219999', 'SLB', 400_000_000),
] }) }))
const R = (progres: number, deviasi: number, peringatan: string[] = []) => ({ ring: { progresFisik: progres, deviasi, mingguSekarang: 3, rencanaSekarang: progres - deviasi }, dok: { persen: 50 }, kas: { masuk: 0, keluar: 0, saldo: 0 }, peringatan })
const ringkasSemua = vi.hoisted(() => ({ lengkap: true }))
vi.mock('../dashboard/RingkasanProyek', () => ({
  useRingkasanSemua: () => ({ memuat: !ringkasSemua.lengkap, ringkas: new Map([['a', R(100, 0)], ...(ringkasSemua.lengkap ? [['b', R(40, -10.13, ['Terlambat 10,13%'])], ['c', R(10, 0)]] as const : [])]) }),
  KartuRingkasanProyek: ({ proyek, ringkas }: { proyek: { nama_sekolah: string }; ringkas?: boolean }) => <a href="#" className="list-row" data-ringkas={ringkas}>{proyek.nama_sekolah}</a>,
}))

const kendali = vi.hoisted(() => ({ tanda: [] as string[] }))
vi.mock('../kendali/api-kendali', () => ({ useTimSemua: (_: unknown, aktif: boolean) => (aktif ? new Map(['a', 'b', 'c'].map((id) => [id, { tim: { perencana: [], pengawas: [{ id: 'w', nama: 'Budi' }], admin: [] }, tanda: id === 'a' ? [] : kendali.tanda }])) : null) }))
vi.mock('../kendali/PerluKeputusan', () => ({ PerluKeputusan: () => <p>Daftar keputusan</p> }))
vi.mock('../uang-tl/api-uang-tl', () => ({ useUangTl: () => ({ data: [{ jenis: 'masuk', nominal: 1000, tanggal: '2026-01-01' }] }), useRencanaUang: () => ({ data: [{ id: 'r', jenis: 'keluar', nominal: 5000, tanggal: '2026-01-02', uraian: 'x' }] }) }))

const urut = vi.hoisted(() => ({ kini: [] as string[], siap: true, simpan: vi.fn() }))
vi.mock('./useUrutanProyek', () => ({ useUrutanProyek: () => ({ urut: urut.kini, siap: urut.siap, simpan: urut.simpan }) }))

const tampil = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><DaftarProyek /></MemoryRouter></QueryClientProvider>)

test('daftar proyek ala Rumpaka: satu kartu besar dengan judul, tombol proyek baru, dan empat kartu angka', () => {
  tampil()
  expect(screen.getByRole('heading', { name: 'Daftar proyek revitalisasi' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Proyek baru' })).toHaveAttribute('href', '/proyek/baru')
  const angka = (judul: string) => screen.getByText(judul).closest('.card') as HTMLElement
  expect(within(angka('Total paket proyek')).getByText('3 proyek')).toBeInTheDocument()
  expect(within(angka('Total nilai kontrak')).getByText('Rp 1.000.000.000,00')).toBeInTheDocument()
  expect(within(angka('Rata-rata realisasi fisik')).getByText('50%')).toBeInTheDocument()
  expect(within(angka('Status portofolio')).getByText('1 perlu perhatian')).toBeInTheDocument()
})

test('cari nama/NPSN dan saring: perlu perhatian, jenjang', async () => {
  tampil()
  const nama = () => screen.getAllByRole('link').filter((a) => a.classList.contains('list-row')).map((a) => a.textContent)
  await userEvent.type(screen.getByLabelText('Cari proyek'), '20219106')
  expect(nama()).toEqual(['SD Negeri Cibuluh 1'])
  await userEvent.clear(screen.getByLabelText('Cari proyek'))
  await userEvent.selectOptions(screen.getByLabelText('Saring proyek'), 'perhatian')
  expect(nama()).toEqual(['SD Negeri Cibuluh 1'])
  await userEvent.selectOptions(screen.getByLabelText('Saring proyek'), 'SLB')
  expect(nama()).toEqual(['SLB Negeri Bogor'])
  await userEvent.selectOptions(screen.getByLabelText('Saring proyek'), 'semua')
  await userEvent.type(screen.getByLabelText('Cari proyek'), 'tidak ada')
  expect(screen.getByText('Tidak ada proyek yang cocok.')).toBeInTheDocument()
})

test('saringan perlu perhatian menunggu ringkasan selesai dimuat, bukan langsung "tidak ada yang cocok"', async () => {
  ringkasSemua.lengkap = false
  try {
    tampil()
    await userEvent.selectOptions(screen.getByLabelText('Saring proyek'), 'perhatian')
    expect(screen.queryByText('Tidak ada proyek yang cocok.')).toBeNull()
    expect(screen.getByText('Memuat ringkasan proyek…')).toBeInTheDocument()
  } finally {
    ringkasSemua.lengkap = true
  }
})

test('grafik interaktif realisasi per proyek (rencana vs realisasi); batang membuka proyeknya', () => {
  ringkasSemua.lengkap = true
  tampil()
  const g = screen.getByRole('figure', { name: 'Realisasi pekerjaan per proyek' })
  expect(within(g).getByRole('link', { name: 'SD Negeri Cibuluh 1: Rencana 50,13%, Realisasi 40%' })).toHaveAttribute('href', '/proyek/b')
  expect(within(g).getAllByRole('link')).toHaveLength(3)
})

test('Team Leader tidak melihat bagian Belum diisi minggu ini', () => {
  sesi.tl = true
  tampil()
  expect(screen.queryByRole('heading', { name: 'Belum diisi minggu ini' })).toBeNull()
})

test('pengawas melihat sekolah yang belum diisi, hanya yang ia awasi', () => {
  sesi.tl = false
  tampil()
  const bagian = screen.getByRole('region', { name: 'Belum diisi minggu ini' })
  expect(within(bagian).getByText('SD Negeri Cibuluh 1')).toBeInTheDocument()
  expect(within(bagian).queryByText('SLB Negeri Bogor')).toBeNull()
  sesi.tl = true
})

test('perencana (bukan Team Leader) juga melihat tombol Proyek baru; pengawas saja tidak', () => {
  sesi.tl = false
  try {
    tampil()
    expect(screen.getByRole('link', { name: 'Proyek baru' })).toHaveAttribute('href', '/proyek/baru')
    cleanup()
    sesi.peta = new Map([['b', ['pengawas']]])
    tampil()
    expect(screen.queryByRole('link', { name: 'Proyek baru' })).toBeNull()
  } finally { sesi.tl = true; sesi.peta = new Map([['b', ['pengawas']], ['c', ['perencana']]]) }
})

test('angka gabungan menunggu semua proyek dimuat', () => {
  ringkasSemua.lengkap = false
  try {
    tampil()
    const angka = (judul: string) => screen.getByText(judul).closest('.card') as HTMLElement
    expect(within(angka('Rata-rata realisasi fisik')).getByText('Memuat…')).toBeInTheDocument()
    expect(within(angka('Status portofolio')).getByText('Memuat…')).toBeInTheDocument()
    expect(screen.queryByRole('figure', { name: 'Realisasi pekerjaan per proyek' })).toBeNull()
  } finally { ringkasSemua.lengkap = true }
})

test('proyek arsip terpisah dari daftar; hanya Team Leader yang bisa mengembalikan', async () => {
  sesi.tl = true
  tampil()
  expect(screen.getByText('Arsip (1)')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Kembalikan SD Negeri Arsip', hidden: true }))
  expect(arsipkan).toHaveBeenCalledWith('z', false)
  cleanup()
  sesi.tl = false
  try { tampil(); expect(screen.queryByRole('button', { name: 'Kembalikan SD Negeri Arsip', hidden: true })).toBeNull() } finally { sesi.tl = true }
})

test('beranda Team Leader: keputusan, proyek bermasalah dengan penanggung jawabnya, dan uangnya; peran lain tidak melihat', () => {
  kendali.tanda = ['Belum ada admin']
  tampil()
  expect(screen.getByText('Daftar keputusan')).toBeInTheDocument()
  const m = within(screen.getByRole('region', { name: 'Proyek bermasalah' }))
  expect(m.getByText('2 proyek')).toBeInTheDocument()
  expect(within(m.getByRole('list', { name: 'Masalah SD Negeri Cibuluh 1' })).getAllByRole('listitem').map((x) => x.textContent)).toEqual(['Belum ada admin', 'Terlambat 10,13%'])
  expect(m.getAllByText('Pengawas: Budi')).toHaveLength(2)
  expect(screen.getByText('1 rencana lewat tanggal')).toBeInTheDocument()
  expect(screen.getByText(/Uang kurang mulai/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Uang keluar' })).toHaveAttribute('href', '/keuangan?catat=keluar')
  expect(screen.getByRole('link', { name: 'Buka keuangan' })).toHaveAttribute('href', '/keuangan')
  cleanup()
  kendali.tanda = []; sesi.tl = false
  try { tampil(); expect(screen.queryByText('Daftar keputusan')).toBeNull(); expect(screen.queryByRole('link', { name: 'Buka keuangan' })).toBeNull() } finally { sesi.tl = true }
})

test('bagian beranda bisa dilipat satu per satu atau sekaligus; pilihannya diingat', async () => {
  localStorage.clear()
  kendali.tanda = ['Belum ada admin']
  try {
    tampil()
    const judul = (nama: string) => screen.getByRole('button', { name: nama })
    await userEvent.click(judul('Proyek bermasalah'))
    expect(judul('Proyek bermasalah')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('link', { name: 'Atur tim', hidden: true })).not.toBeVisible()
    expect(screen.getByText('2 proyek')).toBeVisible()
    expect(judul('Keuangan Team Leader')).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(judul('Ringkas semua'))
    cleanup()
    tampil()
    expect(screen.getByRole('link', { name: 'Uang keluar', hidden: true })).not.toBeVisible()
    expect(screen.getByText(/^Sisa/)).toBeVisible()
    expect(screen.getByText(/Uang kurang mulai/)).toBeVisible()
    expect(screen.queryByRole('figure', { name: 'Realisasi pekerjaan per proyek' })).toBeNull()
    expect(screen.getByRole('switch', { name: 'Kartu ringkas' })).toBeChecked()
    expect(namaKartu()).toHaveLength(3)
    expect(kartu('SLB Negeri Bogor').querySelector('a')).toHaveAttribute('data-ringkas', 'true')
    await userEvent.click(judul('Buka semua'))
    expect(screen.getByRole('link', { name: 'Uang keluar' })).toBeVisible()
    expect(screen.getByRole('switch', { name: 'Kartu ringkas' })).not.toBeChecked()
  } finally { kendali.tanda = []; localStorage.clear() }
})

const namaKartu = () => screen.getAllByRole('link').filter((a) => a.classList.contains('list-row')).map((a) => a.textContent)
const kartu = (nama: string) => screen.getAllByText(nama).map((x) => x.closest('.kartu-proyek')).find(Boolean) as HTMLElement
const pilihMenu = (nama: string) => userEvent.click(screen.getByRole('menuitem', { name: nama }))

test('kartu mengikuti urutan pilihan; menyeret kartu menyimpan urutan baru', async () => {
  urut.kini = ['c', 'a']; urut.simpan.mockClear()
  try {
    tampil()
    expect(namaKartu()).toEqual(['SLB Negeri Bogor', 'SD Negeri Bantarjati 5', 'SD Negeri Cibuluh 1'])
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' }
    const dari = kartu('SLB Negeri Bogor'), ke = kartu('SD Negeri Bantarjati 5')
    fireEvent.dragStart(dari, { dataTransfer })
    await waitFor(() => expect(dari).toHaveClass('is-seret'))
    fireEvent.dragOver(ke, { dataTransfer })
    expect(ke).toHaveClass('is-sesudah')
    const jatuh = createEvent.drop(ke, { dataTransfer })
    fireEvent(ke, jatuh)
    expect(jatuh.defaultPrevented).toBe(true)
    expect(urut.simpan).toHaveBeenCalledWith(['a', 'c', 'z', 'b'], 'SLB Negeri Bogor dipindah')
    expect(dari).not.toHaveClass('is-seret')
  } finally { urut.kini = [] }
})

test('klik kanan kartu: isi menu menurut hak, pindah urutan, dan arsipkan setelah konfirmasi', async () => {
  urut.simpan.mockClear(); arsipkan.mockClear()
  tampil()
  fireEvent.contextMenu(kartu('SD Negeri Cibuluh 1'))
  expect(screen.getAllByRole('menuitem').map((x) => x.textContent)).toEqual(['Buka', 'Buka di tab baru', 'Langsung ke', 'Ubah data sekolah', 'Atur tim', 'Urutan', 'Arsipkan', 'Pilih proyek ini', 'Salin proyek'])
  await pilihMenu('Urutan')
  await pilihMenu('Maju satu')
  expect(urut.simpan).toHaveBeenLastCalledWith(['z', 'b', 'a', 'c'], 'SD Negeri Cibuluh 1 dipindah')
  const tanya = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  fireEvent.contextMenu(kartu('SD Negeri Cibuluh 1'))
  await pilihMenu('Arsipkan')
  expect(arsipkan).not.toHaveBeenCalled()
  fireEvent.contextMenu(kartu('SD Negeri Cibuluh 1'))
  await pilihMenu('Arsipkan')
  await waitFor(() => expect(arsipkan).toHaveBeenCalledWith('b', true))
  tanya.mockRestore()
  cleanup()
  sesi.tl = false
  try {
    tampil()
    fireEvent.contextMenu(kartu('SD Negeri Cibuluh 1'))
    expect(screen.getByRole('menuitem', { name: 'Lihat data sekolah' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Arsipkan' })).toBeNull()
    expect(screen.queryByRole('menuitem', { name: 'Atur tim' })).toBeNull()
  } finally { sesi.tl = true }
})

test('urutan yang belum termuat tidak bisa ditimpa', () => {
  urut.siap = false
  try {
    tampil()
    expect(kartu('SD Negeri Cibuluh 1')).toHaveAttribute('draggable', 'false')
    fireEvent.contextMenu(kartu('SD Negeri Cibuluh 1'))
    expect(screen.getByRole('menuitem', { name: /Urutan/ })).toBeDisabled()
  } finally { urut.siap = true }
})
