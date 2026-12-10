import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { HalamanGaleri } from './HalamanGaleri'
import * as api from './api-foto'
import * as antrean from './antrean-foto'
import * as kompres from './kompres'
import { useJabatan } from '../tim/useJabatan'
import { useSesi } from '../../auth/useSesi'
import type { Foto } from '../../lib/db-types'

vi.mock('./api-foto', () => ({ useFoto: vi.fn(), useUrlTanda: vi.fn(), ubahTag: vi.fn(), hapusFoto: vi.fn() }))
vi.mock('./antrean-foto', () => ({
  daftarAntrean: vi.fn(), tambahKeAntrean: vi.fn(), buangDariAntrean: vi.fn(), cobaLagi: vi.fn(), ambilBerkas: vi.fn(), EVENT_BERUBAH: 'antrean-foto-berubah',
}))
vi.mock('./kompres', () => ({ siapkanFoto: vi.fn() }))
vi.mock('../ahsp-rab/api-rab', () => ({
  useRab: () => ({
    data: {
      proyek: { id: 'p1', nama_sekolah: 'SDN 1 Merdeka', status_rab: 'draf' },
      menu: [{ id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas', jumlah: 2, satuan: 'Ruang' }],
      item: [{ id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, uraian: 'Pasangan bata' }],
      komponen: [], pengaturan: null,
    },
  }),
}))
vi.mock('../tim/api', () => ({ useAnggotaKantor: () => ({ data: [{ id: 'u1', nama: 'Budi' }] }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: vi.fn() }))

const foto = (id: string, tahap: Foto['tahap'], menu_id: string | null, keterangan = ''): Foto => ({
  id, proyek_id: 'p1', menu_id, rab_item_id: null, tahap, arah: null, keterangan, diambil_pada: '2026-12-10T08:15:30',
  lat: '-6.590000', lng: '106.800000', sumber: 'kamera', path: `p1/${id}.webp`, path_thumb: `p1/${id}-t.webp`,
  ukuran_byte: 1000, dibuat_oleh: 'u1', dibuat_pada: '2026-12-10T09:00:00Z',
})
const SERVER = [foto('f1', 'nol', 'm1', 'Depan kelas'), foto('f2', 'lima_puluh', 'm1'), foto('f3', 'progres', null)]
const ANTRE = {
  id: 'q1', proyek_id: 'p1', tag: { menu_id: null, rab_item_id: null, tahap: 'progres', arah: null, keterangan: '' }, sumber: 'kamera',
  meta: { diambilPada: null, lat: null, lng: null }, pengguna_id: 'u1', penuh: new Blob(['x']), thumb: new Blob(['t']), dibuat: 1, status: 'menunggu', pesan: null, percobaan: 0,
}

function siapkan(o: { jabatan?: string[]; antre?: object[] } = {}) {
  ;(api.useFoto as Mock).mockReturnValue({ data: SERVER, isLoading: false })
  ;(api.useUrlTanda as Mock).mockImplementation((paths: string[]) => ({ data: new Map(paths.map((p) => [p, `https://cdn/${p}`])) }))
  ;(antrean.daftarAntrean as Mock).mockResolvedValue(o.antre ?? [ANTRE])
  ;(antrean.tambahKeAntrean as Mock).mockResolvedValue('baru')
  ;(antrean.ambilBerkas as Mock).mockResolvedValue({ id: 'q1', penuh: new Blob(['x']), thumb: new Blob(['t']) })
  ;(kompres.siapkanFoto as Mock).mockImplementation(async (f: File) => {
    if (f.name.startsWith('rusak')) throw new Error(`File ini bukan foto yang bisa dibaca: ${f.name}`)
    return { namaAsli: f.name }
  })
  ;(useJabatan as Mock).mockReturnValue(o.jabatan ?? ['pengawas'])
  ;(useSesi as Mock).mockReturnValue({ pengguna: { id: 'u1', team_leader: false }, status: 'masuk' })
}
function tampil() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/proyek/p1/galeri']}>
        <Routes><Route path="/proyek/:id/galeri" element={<HalamanGaleri />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
const jpg = (n: string) => new File([new Uint8Array([1])], n, { type: 'image/jpeg' })

beforeEach(() => {
  vi.clearAllMocks()
  URL.createObjectURL = vi.fn(() => 'blob:lokal')
  URL.revokeObjectURL = vi.fn()
})

test('menampilkan thumbnail foto server dan foto antrean bertanda "Menunggu dikirim"', async () => {
  siapkan()
  tampil()
  expect(screen.getByRole('heading', { name: 'Galeri foto · SDN 1 Merdeka' })).toBeInTheDocument()
  const gambar = screen.getAllByRole('img')
  expect(gambar.map((g) => g.getAttribute('src'))).toEqual(expect.arrayContaining(['https://cdn/p1/f1-t.webp', 'https://cdn/p1/f2-t.webp']))
  expect(await screen.findByText('Menunggu dikirim')).toBeInTheDocument()
  await waitFor(() => expect(screen.getAllByRole('img').some((g) => g.getAttribute('src') === 'blob:lokal')).toBe(true))
})

test('filter tahap 50% dan menu Umum', async () => {
  siapkan({ antre: [] })
  tampil()
  await userEvent.selectOptions(screen.getByLabelText('Filter tahap'), 'lima_puluh')
  expect(screen.getAllByRole('img').map((g) => g.getAttribute('src'))).toEqual(['https://cdn/p1/f2-t.webp'])
  await userEvent.selectOptions(screen.getByLabelText('Filter tahap'), 'semua')
  await userEvent.selectOptions(screen.getByLabelText('Filter menu'), 'umum')
  expect(screen.getAllByRole('img').map((g) => g.getAttribute('src'))).toEqual(['https://cdn/p1/f3-t.webp'])
})

test('pengawas memilih 2 file lewat Ambil foto, memberi tag, lalu simpan masuk antrean', async () => {
  siapkan({ antre: [] })
  const siap = [{ namaAsli: 'a.jpg' }, { namaAsli: 'b.jpg' }]
  tampil()
  await userEvent.upload(screen.getByLabelText('Ambil foto'), [jpg('a.jpg'), jpg('b.jpg')])
  await userEvent.selectOptions(screen.getByLabelText('Tahap'), 'nol')
  await userEvent.selectOptions(screen.getByLabelText('Menu'), 'm1')
  await userEvent.selectOptions(screen.getByLabelText('Arah'), '3')
  await userEvent.type(screen.getByLabelText('Keterangan'), 'Kondisi awal')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan 2 foto' }))
  await waitFor(() => expect(antrean.tambahKeAntrean).toHaveBeenCalledTimes(2))
  expect(antrean.tambahKeAntrean).toHaveBeenCalledWith('p1', siap[0],
    { menu_id: 'm1', rab_item_id: null, tahap: 'nol', arah: 3, keterangan: 'Kondisi awal' }, 'kamera', 'u1')
})

test('Pilih dari galeri menandai sumber galeri', async () => {
  siapkan({ antre: [] })
  tampil()
  await userEvent.upload(screen.getByLabelText('Pilih dari galeri'), [jpg('a.jpg')])
  await userEvent.click(screen.getByRole('button', { name: 'Simpan 1 foto' }))
  await waitFor(() => expect(antrean.tambahKeAntrean).toHaveBeenCalledWith('p1', expect.anything(), expect.anything(), 'galeri', 'u1'))
})

test('satu file gagal dikompres: pesan per file tampil, file lain tetap masuk antrean', async () => {
  siapkan({ antre: [] })
  tampil()
  await userEvent.upload(screen.getByLabelText('Ambil foto'), [jpg('a.jpg'), jpg('rusak.heic')])
  await userEvent.click(screen.getByRole('button', { name: 'Simpan 2 foto' }))
  expect(await screen.findByText('File ini bukan foto yang bisa dibaca: rusak.heic')).toBeInTheDocument()
  expect(antrean.tambahKeAntrean).toHaveBeenCalledTimes(1)
})

test('admin proyek tidak melihat tombol Ambil foto maupun Pilih dari galeri', () => {
  siapkan({ jabatan: ['admin'] })
  tampil()
  expect(screen.queryByLabelText('Ambil foto')).not.toBeInTheDocument()
  expect(screen.queryByLabelText('Pilih dari galeri')).not.toBeInTheDocument()
})

test('detail foto: ubah keterangan, lalu hapus dengan konfirmasi', async () => {
  siapkan({ antre: [] })
  ;(api.ubahTag as Mock).mockResolvedValue(undefined)
  ;(api.hapusFoto as Mock).mockResolvedValue(undefined)
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  tampil()
  await userEvent.click(screen.getByRole('button', { name: /Buka foto Kondisi 0%/ }))
  const d = screen.getByRole('dialog')
  expect(within(d).getByRole('img')).toHaveAttribute('src', 'https://cdn/p1/f1.webp')
  expect(within(d).getByText(/Budi/)).toBeInTheDocument()
  const ket = within(d).getByLabelText('Keterangan')
  await userEvent.clear(ket)
  await userEvent.type(ket, 'Sisi depan')
  await userEvent.click(within(d).getByRole('button', { name: 'Simpan perubahan' }))
  await waitFor(() => expect(api.ubahTag).toHaveBeenCalledWith('f1', { menu_id: 'm1', rab_item_id: null, tahap: 'nol', arah: null, keterangan: 'Sisi depan' }))
  await userEvent.click(screen.getByRole('button', { name: /Buka foto Kondisi 0%/ }))
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hapus foto' }))
  await waitFor(() => expect(api.hapusFoto).toHaveBeenCalledWith(expect.objectContaining({ id: 'f1', path: 'p1/f1.webp' })))
})

test('foto antrean gagal bisa dibuang', async () => {
  siapkan({ antre: [{ ...ANTRE, status: 'gagal', pesan: 'Foto ditolak: tidak berhak' }] })
  ;(antrean.buangDariAntrean as Mock).mockResolvedValue(undefined)
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  tampil()
  expect(await screen.findByText('Foto ditolak: tidak berhak')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Buang' }))
  expect(antrean.buangDariAntrean).toHaveBeenCalledWith('q1')
})

test('kosong', async () => {
  siapkan({ antre: [] })
  ;(api.useFoto as Mock).mockReturnValue({ data: [], isLoading: false })
  tampil()
  expect(screen.getByText('Belum ada foto untuk proyek ini.')).toBeInTheDocument()
})

test('foto antrean gagal bisa dicoba lagi', async () => {
  siapkan({ antre: [{ ...ANTRE, status: 'gagal', pesan: 'Data foto ditolak' }] })
  ;(antrean.cobaLagi as Mock).mockResolvedValue(undefined)
  tampil()
  await userEvent.click(await screen.findByRole('button', { name: 'Coba lagi' }))
  expect(antrean.cobaLagi).toHaveBeenCalledWith('q1')
})

test('foto antrean milik akun lain: ditandai dan tidak bisa dibuang', async () => {
  siapkan({ antre: [{ ...ANTRE, pengguna_id: 'lain', status: 'gagal', pesan: 'x' }] })
  tampil()
  expect(await screen.findByText('Milik akun lain')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Buang' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Coba lagi' })).not.toBeInTheDocument()
})

test('foto pertama sudah masuk antrean sebelum foto berikutnya selesai dikompres', async () => {
  siapkan({ antre: [] })
  let lepas!: () => void
  ;(kompres.siapkanFoto as Mock).mockImplementation(async (f: File) => {
    if (f.name === 'b.jpg') await new Promise<void>((ok) => (lepas = ok))
    return { namaAsli: f.name }
  })
  tampil()
  await userEvent.upload(screen.getByLabelText('Ambil foto'), [jpg('a.jpg'), jpg('b.jpg')])
  await userEvent.click(screen.getByRole('button', { name: 'Simpan 2 foto' }))
  await waitFor(() => expect(antrean.tambahKeAntrean).toHaveBeenCalledTimes(1))
  lepas()
  await waitFor(() => expect(antrean.tambahKeAntrean).toHaveBeenCalledTimes(2))
})

test('saat form unggah terbuka hanya satu tombol utama', async () => {
  siapkan({ antre: [] })
  tampil()
  await userEvent.upload(screen.getByLabelText('Ambil foto'), [jpg('a.jpg')])
  expect(document.querySelectorAll('.btn-primary')).toHaveLength(1)
  expect(screen.getByRole('button', { name: 'Simpan 1 foto' })).toHaveClass('btn-primary')
})

test('dialog foto: fokus masuk ke dialog dan Escape menutupnya', async () => {
  siapkan({ antre: [] })
  tampil()
  await userEvent.click(screen.getByRole('button', { name: /Buka foto Kondisi 0%/ }))
  const d = screen.getByRole('dialog')
  expect(d.contains(document.activeElement)).toBe(true)
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('URL bertanda dibuat dari semua foto, tidak berubah saat filter diganti', async () => {
  siapkan({ antre: [] })
  tampil()
  await userEvent.selectOptions(screen.getByLabelText('Filter tahap'), 'lima_puluh')
  const panggilan = (api.useUrlTanda as Mock).mock.calls.map((c) => [...(c[0] as string[])].sort().join(','))
  expect(new Set(panggilan.filter((x) => x.includes('-t.webp')))).toEqual(new Set(['p1/f1-t.webp,p1/f2-t.webp,p1/f3-t.webp']))
})
