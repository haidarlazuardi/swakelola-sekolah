import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { vi } from 'vitest'
import { AppShell } from './AppShell'

const sesi = vi.hoisted(() => ({ demo: false, tl: true, muatUlang: vi.fn() }))
vi.mock('../auth/useSesi', () => ({
  useSesi: () => ({ status: 'masuk', pesan: null, keluar: vi.fn(), muatUlang: sesi.muatUlang,
    pengguna: { id: 'u1', kantor_id: 'k', nama: 'Admin Demo', email: 'a@b.c', team_leader: sesi.tl, aktif: true, demo: sesi.demo, dibuat_pada: '' } }),
}))
const gantiModeDemo = vi.hoisted(() => vi.fn())
vi.mock('../modules/tim/api', () => ({ useJabatanSaya: () => ['perencana'], gantiModeDemo }))
vi.mock('../modules/tim/useJabatan', () => ({ useJabatan: () => (sesi.tl ? [] : ['pengawas']), usePenugasanSaya: () => new Map() }))
vi.mock('../modules/pengawasan/ChipAntrean', () => ({ ChipAntrean: () => null }))
vi.mock('../modules/pengawasan/HalamanHarian', () => ({ useAntreanHarian: () => 0 }))
vi.mock('../modules/proyek/api', () => ({ useProyek: () => ({ data: { proyek: { id: 'p1', tanggal_mulai: null, durasi_hari: 120 } } }), useDaftarProyek: () => ({ data: [
  { id: 'p1', nama_sekolah: 'SD Negeri Bantarjati 5', npsn: '20219105', kabupaten: 'Kota Bogor' },
  { id: 'p2', nama_sekolah: 'SD Negeri Cibuluh 1', npsn: '20219106', kabupaten: 'Kota Bogor' },
] }) }))

function Lokasi() { const l = useLocation(); return <output aria-label="lokasi">{l.pathname}{l.search}</output> }
const tampil = (url = '/') => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[url]}>
      <Routes><Route path="*" element={<AppShell><Lokasi /></AppShell>} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
)

const hp = (ya: boolean) => {
  window.matchMedia = ((q: string) => ({ matches: ya && q.includes('max-width'), media: q, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
}
beforeEach(() => { sesi.demo = false; sesi.tl = true; localStorage.clear(); vi.clearAllMocks(); hp(false) })

test('akun biasa tidak melihat pilihan mode demo', () => {
  tampil()
  expect(screen.queryByLabelText('Mode demo')).not.toBeInTheDocument()
})

test('akun demo berganti mode lalu sesi dimuat ulang', async () => {
  sesi.demo = true
  gantiModeDemo.mockResolvedValue(undefined)
  tampil()
  expect(screen.getByLabelText('Mode demo')).toHaveValue('team_leader')
  await userEvent.selectOptions(screen.getByLabelText('Mode demo'), 'pengawas')
  await waitFor(() => expect(gantiModeDemo).toHaveBeenCalledWith('pengawas'))
  await waitFor(() => expect(sesi.muatUlang).toHaveBeenCalled())
})

test('sidebar menampilkan nama & peran, menu master, dan tanpa dock di luar proyek', () => {
  tampil('/pustaka')
  const nav = screen.getByRole('complementary', { name: 'Navigasi' })
  expect(within(nav).getByText('Admin Demo')).toBeInTheDocument()
  expect(within(nav).getByText('Team Leader · Perencana')).toBeInTheDocument()
  expect(within(nav).getByRole('link', { name: 'Master Analisa & Harga Satuan' })).toHaveClass('is-active')
  expect(within(nav).getByRole('link', { name: 'Pengaturan tim' })).toBeInTheDocument()
  expect(within(nav).queryByLabelText('Intip pekerjaan peran lain')).toBeNull()
  expect(screen.queryByRole('navigation', { name: 'Menu proyek' })).toBeNull()
})

test('di dalam proyek: dock ala Rumpaka dengan tab aktif dan submenu (pola buka-tutup, bukan menu panah)', async () => {
  tampil('/proyek/p1/cco')
  const dock = screen.getByRole('navigation', { name: 'Menu proyek' })
  expect(within(dock).getByRole('button', { name: 'Kontrak' })).toHaveClass('is-active')
  expect(within(dock).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/proyek/p1')
  expect(within(dock).getByRole('link', { name: 'Cetak' })).toHaveAttribute('href', '/proyek/p1/laporan')
  const keu = within(dock).getByRole('button', { name: 'Keuangan' })
  expect(keu).toHaveAttribute('aria-expanded', 'false')
  await userEvent.click(keu)
  expect(keu).toHaveAttribute('aria-expanded', 'true')
  const panel = document.getElementById(keu.getAttribute('aria-controls')!)!
  expect(within(dock).queryByRole('menu')).toBeNull()
  // panel tepat setelah tombolnya: Tab dari tombol langsung masuk ke isi submenu
  expect(keu.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  await userEvent.tab()
  expect(document.activeElement).toBe(within(panel).getAllByRole('link')[0])
  await userEvent.click(within(panel).getByRole('link', { name: /PBJ/ }))
  expect(screen.getByLabelText('lokasi')).toHaveTextContent('/proyek/p1/pbj')
  expect(document.getElementById(keu.getAttribute('aria-controls')!)).toBeNull()
})

test('Esc menutup submenu dock dan fokus kembali ke tombolnya', async () => {
  tampil('/proyek/p1')
  const dock = screen.getByRole('navigation', { name: 'Menu proyek' })
  const rab = within(dock).getByRole('button', { name: 'RAB' })
  await userEvent.click(rab)
  await userEvent.tab()
  await userEvent.keyboard('{Escape}')
  expect(rab).toHaveAttribute('aria-expanded', 'false')
  expect(document.activeElement).toBe(rab)
})

test('tab dock yang aktif diumumkan ke pembaca layar (aria-current), juga di Data sekolah', () => {
  tampil('/proyek/p1/info')
  expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
})

test('pengawas hanya melihat menunya; intip menampilkan menu peran lain bertanda lihat saja', async () => {
  sesi.tl = false
  tampil('/proyek/p1')
  const dock = screen.getByRole('navigation', { name: 'Menu proyek' })
  expect(within(dock).getByRole('link', { name: 'Harian' })).toBeInTheDocument()
  expect(within(dock).getByRole('button', { name: 'Kontrak' })).toBeInTheDocument()
  expect(within(dock).queryByRole('button', { name: 'Keuangan' })).toBeNull()
  expect(within(dock).getByRole('link', { name: 'RAB' })).toHaveAttribute('href', '/proyek/p1/rab')
  expect(within(dock).queryByText('Galeri foto')).toBeNull()
  const nav = screen.getByRole('complementary', { name: 'Navigasi' })
  expect(within(nav).getByRole('link', { name: 'Galeri foto' })).toBeInTheDocument()
  expect(within(nav).getByRole('link', { name: 'Dokumen proyek' })).toHaveAttribute('href', '/proyek/p1/dokumen')
  expect(within(nav).getByRole('link', { name: 'Riwayat perubahan' })).toHaveAttribute('href', '/proyek/p1/riwayat')
  await userEvent.click(within(nav).getByLabelText('Intip pekerjaan peran lain'))
  const keu = within(dock).getByRole('button', { name: 'Keuangan' })
  await userEvent.click(keu)
  const panel = document.getElementById(keu.getAttribute('aria-controls')!)!
  expect(within(panel).getByRole('link', { name: /Transaksi & buku/ })).toHaveTextContent('lihat saja')
  expect(localStorage.getItem('rs-intip')).toBe('1')
})

test('tombol + pengawas membuka form harian hari ini', async () => {
  sesi.tl = false
  tampil('/proyek/p1/rab')
  await userEvent.click(screen.getByRole('button', { name: 'Aksi cepat' }))
  await userEvent.click(screen.getByRole('link', { name: 'Isi harian hari ini' }))
  expect(screen.getByLabelText('lokasi')).toHaveTextContent('/proyek/p1/harian?isi=hari-ini')
})

test('dock bisa diperkecil jadi tombol Menu dan dibuka lagi', async () => {
  tampil('/proyek/p1')
  await userEvent.click(screen.getByRole('button', { name: 'Perkecil menu proyek' }))
  expect(screen.queryByRole('navigation', { name: 'Menu proyek' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Tampilkan menu proyek' }))
  expect(screen.getByRole('navigation', { name: 'Menu proyek' })).toBeInTheDocument()
})

test('ganti proyek dari sidebar tetap di halaman sejenis', async () => {
  tampil('/proyek/p1/harian')
  await userEvent.selectOptions(screen.getByLabelText('Ganti proyek'), 'p2')
  expect(screen.getByLabelText('lokasi')).toHaveTextContent('/proyek/p2/harian')
})

test('sidebar bisa dilipat dan pilihan diingat', async () => {
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Lipat sidebar' }))
  expect(screen.getByRole('complementary', { name: 'Navigasi' })).toHaveClass('is-collapsed')
  expect(localStorage.getItem('rs-sidebar-kecil')).toBe('1')
})

test('HP: tombol menu membuka laci sidebar, pindah halaman menutupnya', async () => {
  hp(true)
  tampil()
  const nav = screen.getByRole('complementary', { name: 'Navigasi' })
  expect(nav).not.toHaveClass('is-open')
  await userEvent.click(screen.getByRole('button', { name: 'Buka menu navigasi' }))
  expect(nav).toHaveClass('is-open')
  await userEvent.click(within(nav).getByRole('link', { name: 'Master Analisa & Harga Satuan' }))
  expect(nav).not.toHaveClass('is-open')
})

test('HP: dock disembunyikan selama laci sidebar terbuka supaya tidak menutupi menu akun', async () => {
  tampil('/proyek/p1')
  expect(screen.getByRole('navigation', { name: 'Menu proyek' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Buka menu navigasi' }))
  expect(screen.queryByRole('navigation', { name: 'Menu proyek' })).toBeNull()
})

test('HP: laci tertutup tidak bisa dijangkau Tab/pembaca layar; saat terbuka fokus masuk ke laci, Esc menutup dan fokus kembali', async () => {
  hp(true)
  tampil('/proyek/p1')
  const nav = screen.getByRole('complementary', { name: 'Navigasi', hidden: true })
  expect(nav).toHaveAttribute('inert')
  const buka = screen.getByRole('button', { name: 'Buka menu navigasi' })
  await userEvent.click(buka)
  expect(nav).not.toHaveAttribute('inert')
  expect(nav.contains(document.activeElement)).toBe(true)
  expect(document.querySelector('.app-main-wrap')).toHaveAttribute('inert')
  await userEvent.keyboard('{Escape}')
  expect(nav).toHaveAttribute('inert')
  expect(document.activeElement).toBe(buka)
})

test('laptop: sidebar selalu bisa dijangkau (tidak inert)', () => {
  tampil()
  expect(screen.getByRole('complementary', { name: 'Navigasi' })).not.toHaveAttribute('inert')
})

test('layar diubah dari laptop ke HP (putar layar/resize): laci tertutup ikut jadi tak terjangkau', async () => {
  tampil()
  const nav = screen.getByRole('complementary', { name: 'Navigasi' })
  expect(nav).not.toHaveAttribute('inert')
  hp(true)
  await act(async () => { window.dispatchEvent(new Event('resize')) })
  expect(nav).toHaveAttribute('inert')
})

test('saklar panduan langkah berikutnya di sidebar: nyala bawaan, bisa dimatikan & diingat', async () => {
  tampil('/proyek/p1')
  const nav = screen.getByRole('complementary', { name: 'Navigasi' })
  const saklar = within(nav).getByLabelText('Panduan langkah')
  expect(saklar).toBeChecked()
  await userEvent.click(saklar)
  expect(saklar).not.toBeChecked()
  expect(localStorage.getItem('rs-panduan')).toBe('0')
})

test('breadcrumb di halaman proyek memudahkan kembali ke halaman induk', () => {
  tampil('/proyek/p1/rab/backup')
  const jejak = screen.getByRole('navigation', { name: 'Breadcrumb' })
  expect(within(jejak).getByRole('link', { name: 'Semua proyek' })).toHaveAttribute('href', '/proyek')
  expect(within(jejak).getByRole('link', { name: 'SD Negeri Bantarjati 5' })).toHaveAttribute('href', '/proyek/p1')
  expect(within(jejak).getByRole('link', { name: 'RAB' })).toHaveAttribute('href', '/proyek/p1/rab')
  expect(within(jejak).getByText('Backup volume rencana')).toHaveAttribute('aria-current', 'page')
})

test('tanpa breadcrumb di luar proyek', () => {
  tampil('/')
  expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull()
})

test('pindah halaman: judul tab berganti dan fokus pindah ke isi halaman', async () => {
  tampil('/proyek/p1/info')
  expect(document.title).toBe('Data sekolah · SD Negeri Bantarjati 5 · Revitalisasi Sekolah')
  await userEvent.click(within(screen.getByRole('navigation', { name: 'Menu proyek' })).getByRole('link', { name: 'Dashboard' }))
  expect(document.title).toBe('Dashboard · SD Negeri Bantarjati 5 · Revitalisasi Sekolah')
  expect(screen.getByRole('main')).toHaveFocus()
})
