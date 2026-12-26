import { harusMengarahkan } from '../../test-arahan'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { ToastProvider } from '../../layout/Toast'
import { HalamanJadwal } from './HalamanJadwal'
import * as api from './api-jadwal'
import { useJabatan } from '../tim/useJabatan'
import { useSesi } from '../../auth/useSesi'

vi.mock('./api-jadwal', () => ({
  simpanJadwalSemua: vi.fn(), sahkanJadwal: vi.fn(), bukaKunciJadwal: vi.fn(),
  ajukanRevisiJadwal: vi.fn(), setujuiRevisiJadwal: vi.fn(), tolakRevisiJadwal: vi.fn(), tarikRevisiJadwal: vi.fn(), ambilJadwal: vi.fn(),
}))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: vi.fn() }))
vi.mock('../tim/api', () => ({ useAnggotaKantor: () => ({ data: [{ id: 'uPengawas', nama: 'Budi' }] }) }))
vi.mock('../cco/api-cco', () => ({ useCco: () => ({ data: { cco: [], item: [] } }) }))
const st = vi.hoisted(() => ({ statusJadwal: 'draf', statusRab: 'disahkan', lapanganMulai: true, jadwal: [] as unknown[], revisi: [] as unknown[], basi: false }))
vi.mock('../proyek/api', () => ({
  useProyek: () => ({ isLoading: false, data: { pejabat: [], proyek: {
    id: 'p1', nama_sekolah: 'SDN 1', tanggal_mulai: '2026-08-03', durasi_hari: 84, status_rab: st.statusRab, status_jadwal: st.statusJadwal,
  } } }),
}))
vi.mock('../ahsp-rab/api-rab', () => ({
  useLapanganMulai: () => ({ data: st.lapanganMulai }),
  useRab: () => ({ isLoading: false, data: {
    proyek: { id: 'p1', nama_sekolah: 'SDN 1', status_rab: st.statusRab },
    pengaturan: { proyek_id: 'p1', daerah: 'Kota Bogor', tahun: 2026, pustaka_id: null },
    menu: [{ id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas', jumlah: 1, satuan: 'Ruang' }],
    item: [
      { id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: null, uraian: 'Bongkar plafon', satuan: 'ls', volume: '1', harga_manual: 1_000_000, kelompok: '', dibuat_oleh: null },
      { id: 'i2', proyek_id: 'p1', menu_id: 'm1', urutan: 2, ahsp_id: null, uraian: 'Pasang plafon', satuan: 'ls', volume: '1', harga_manual: 3_000_000, kelompok: '', dibuat_oleh: null },
    ],
    komponen: [],
  } }),
}))
vi.mock('./api-pengawasan', () => ({
  usePengawasan: () => ({ isLoading: false, isFetching: st.basi, isFetchedAfterMount: !st.basi, data: { harian: [], tenaga: [], alat: [], material: [], kegiatan: [], jadwal: st.jadwal, revisi: st.revisi, mc0: null, mc0Item: [] } }),
}))

const J = (id: string, minggu: number[]) => ({ proyek_id: 'p1', rab_item_id: id, minggu_mulai: Math.min(...minggu), minggu_selesai: Math.max(...minggu), minggu, porsi: null })
function siapkan(o: { peran: 'perencana' | 'pengawas' | 'tl'; statusJadwal?: string; jadwal?: unknown[]; revisi?: unknown[] }) {
  st.statusJadwal = o.statusJadwal ?? 'draf'
  st.jadwal = o.jadwal ?? []
  st.revisi = o.revisi ?? []
  st.basi = false
  ;(useJabatan as Mock).mockReturnValue(o.peran === 'tl' ? [] : [o.peran])
  ;(useSesi as Mock).mockReturnValue({ pengguna: { id: 'u1', team_leader: o.peran === 'tl' }, status: 'masuk' })
}
const tampil = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <ToastProvider>
      <MemoryRouter initialEntries={['/proyek/p1/jadwal']}>
        <Routes><Route path="/proyek/:id/jadwal" element={<HalamanJadwal />} /></Routes>
      </MemoryRouter>
    </ToastProvider>
  </QueryClientProvider>,
)

/** Tampilan awal per tahap; tes di bawah ini memeriksa tabel per item. */
const perItem = () => userEvent.click(screen.getByRole('radio', { name: /^(Klik minggu|Per item)$/ }))

beforeEach(() => {
  vi.clearAllMocks()
  for (const f of Object.values(api)) (f as Mock).mockResolvedValue(undefined)
  // Server menyimpan apa yang terakhir disimpan halaman ini (tidak ada penyunting lain)
  ;(api.ambilJadwal as Mock).mockImplementation(async () => {
    const terakhir = (api.simpanJadwalSemua as Mock).mock.calls.at(-1)?.[1]
    return terakhir ?? (st.jadwal as { rab_item_id: string; minggu: number[]; porsi: number[] | null }[]).map((j) => ({ rab_item_id: j.rab_item_id, minggu: j.minggu, porsi: j.porsi }))
  })
})

test('belum ada jadwal: usulan otomatis langsung tampil dan tersimpan', async () => {
  siapkan({ peran: 'perencana' })
  tampil()
  expect(screen.getByText(/Usulan otomatis dihitung dari kebutuhan tenaga/)).toBeInTheDocument()
  await waitFor(() => expect(api.simpanJadwalSemua).toHaveBeenCalled(), { timeout: 3000 })
  const [proyek, isi] = (api.simpanJadwalSemua as Mock).mock.calls[0]
  expect(proyek).toBe('p1')
  expect(isi.map((j: { rab_item_id: string }) => j.rab_item_id).sort()).toEqual(['i1', 'i2'])
})

test('klik sel minggu menyalakan minggu itu dan menyimpan', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])] })
  tampil()
  await perItem()
  const sel = screen.getByRole('button', { name: 'Pasang plafon minggu 9' })
  expect(sel).toHaveAttribute('aria-pressed', 'false')
  await userEvent.click(sel)
  expect(screen.getByRole('button', { name: 'Pasang plafon minggu 9' })).toHaveAttribute('aria-pressed', 'true')
  await waitFor(() => expect(api.simpanJadwalSemua).toHaveBeenCalledWith('p1', expect.arrayContaining([
    { rab_item_id: 'i2', minggu: [3, 4, 9], porsi: null },
  ])), { timeout: 3000 })
})

test('edit angka: angka sama dengan mode klik (bobot % proyek); jumlah ≠ bobot item ditolak, = bobot disimpan', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])] })
  tampil()
  await perItem()
  // Pasang plafon bobot 75%: mode klik menampilkan 37,5 per minggu, mode edit angka juga
  expect(screen.getByRole('button', { name: 'Pasang plafon minggu 3' })).toHaveTextContent('37,5')
  await userEvent.click(screen.getByRole('radio', { name: 'Edit angka' }))
  expect(screen.getByLabelText('Bobot Pasang plafon minggu 3')).toHaveValue('37,5')
  const m3 = screen.getByLabelText('Bobot Pasang plafon minggu 3')
  await userEvent.clear(m3)
  await userEvent.type(m3, '30{Enter}')
  expect(screen.getByText('Jumlah baris harus sama dengan bobot item (75%)')).toBeInTheDocument()
  const m4 = screen.getByLabelText('Bobot Pasang plafon minggu 4')
  await userEvent.clear(m4)
  await userEvent.type(m4, '45{Enter}')
  await waitFor(() => expect(api.simpanJadwalSemua).toHaveBeenCalledWith('p1', expect.arrayContaining([
    { rab_item_id: 'i2', minggu: [3, 4], porsi: [40, 60] },
  ])), { timeout: 3000 })
})

test('usulan otomatis tampil sebagai pratinjau; batal tidak mengubah jadwal, pakai menyimpannya', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [1, 2]), J('i2', [1, 2])] })
  tampil()
  await perItem()
  await userEvent.click(screen.getByRole('button', { name: 'Usulan otomatis' }))
  expect(screen.getByRole('region', { name: 'Usulan otomatis' })).toHaveTextContent('Jadwal Anda belum berubah')
  expect(screen.queryByRole('button', { name: 'Kunci kurva S' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Batal' }))
  expect(screen.getByRole('button', { name: 'Pasang plafon minggu 2' })).toHaveAttribute('aria-pressed', 'true')
  await new Promise((r) => setTimeout(r, 1000))
  expect(api.simpanJadwalSemua).not.toHaveBeenCalled()

  await userEvent.click(screen.getByRole('button', { name: 'Usulan otomatis' }))
  await userEvent.click(screen.getByRole('button', { name: 'Pakai usulan' }))
  await waitFor(() => expect(api.simpanJadwalSemua).toHaveBeenCalled(), { timeout: 3000 })
  const isi = (api.simpanJadwalSemua as Mock).mock.calls[0][1] as { rab_item_id: string; minggu: number[] }[]
  const per = new Map(isi.map((j) => [j.rab_item_id, j.minggu]))
  expect(Math.min(...per.get('i1')!)).toBeLessThan(Math.min(...per.get('i2')!))
})

test('usulan otomatis bisa mengisi item yang belum dijadwalkan saja', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [5, 6])] })
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Usulan otomatis' }))
  await userEvent.click(screen.getByRole('button', { name: 'Isi 1 item yang kosong saja' }))
  await waitFor(() => expect(api.simpanJadwalSemua).toHaveBeenCalled(), { timeout: 3000 })
  const isi = (api.simpanJadwalSemua as Mock).mock.calls[0][1] as { rab_item_id: string; minggu: number[] }[]
  expect(isi.find((j) => j.rab_item_id === 'i1')?.minggu).toEqual([5, 6])
  expect(isi).toHaveLength(2)
})

test('jalur kritis: ditandai di tabel, bisa disembunyikan, juga tampil saat kurva S terkunci', async () => {
  siapkan({ peran: 'pengawas', statusJadwal: 'disahkan', jadwal: [J('i1', [1, 2]), J('i2', [11, 12])] })
  tampil()
  await perItem()
  expect(screen.getByRole('region', { name: 'Jalur kritis' })).toHaveTextContent('1 dari 2 item lapangan kritis')
  expect(within(screen.getByRole('row', { name: 'Pasang plafon' })).getByText('Kritis')).toBeInTheDocument()
  expect(within(screen.getByRole('row', { name: 'Bongkar plafon' })).getByText(/^\d+ minggu$/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('checkbox', { name: 'Tandai di tabel' }))
  expect(screen.queryByRole('columnheader', { name: 'Longgar' })).toBeNull()
})

const batang = (nama: string) => screen.getByRole('button', { name: new RegExp(`^${nama}, minggu`) })

test('batang per tahap: ditarik menggeser jadwal, diurungkan, lalu disimpan', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])] })
  tampil()
  const b = batang('Plafon')
  vi.spyOn(b.parentElement!, 'getBoundingClientRect').mockReturnValue({ width: 1200 } as DOMRect)
  fireEvent.pointerDown(b, { clientX: 300, button: 0, pointerId: 1 })
  fireEvent.pointerMove(b, { clientX: 510, pointerId: 1 })
  expect(batang('Plafon')).toHaveAccessibleName(/minggu 5 sampai 6/)
  fireEvent.pointerUp(b, { pointerId: 1 })
  expect(batang('Plafon')).toHaveAccessibleName(/minggu 5 sampai 6/)
  await userEvent.click(screen.getByRole('button', { name: 'Urungkan' }))
  expect(batang('Plafon')).toHaveAccessibleName(/minggu 3 sampai 4/)
  await userEvent.click(screen.getByRole('button', { name: 'Ulangi' }))
  await waitFor(() => expect(api.simpanJadwalSemua).toHaveBeenLastCalledWith('p1', expect.arrayContaining([
    { rab_item_id: 'i1', minggu: [1, 2], porsi: null }, { rab_item_id: 'i2', minggu: [5, 6], porsi: null },
  ])), { timeout: 3000 })
})

test('batang: Escape membatalkan tarikan, panah dan Shift+panah mengatur lewat keyboard, Ctrl+Z mengurungkan', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])] })
  tampil()
  const b = batang('Plafon')
  vi.spyOn(b.parentElement!, 'getBoundingClientRect').mockReturnValue({ width: 1200 } as DOMRect)
  fireEvent.pointerDown(b, { clientX: 300, button: 0, pointerId: 1 })
  fireEvent.pointerMove(b, { clientX: 600, pointerId: 1 })
  fireEvent.keyDown(b, { key: 'Escape' })
  expect(batang('Plafon')).toHaveAccessibleName(/minggu 3 sampai 4/)
  batang('Plafon').focus()
  await userEvent.keyboard('{ArrowRight}{Shift>}{ArrowRight}{/Shift}')
  expect(batang('Plafon')).toHaveAccessibleName(/minggu 4 sampai 6/)
  await userEvent.keyboard('{Control>}zz{/Control}')
  expect(batang('Plafon')).toHaveAccessibleName(/minggu 3 sampai 4/)
})

test('tahap bisa dibuka per item; tahap tanpa jadwal diisi dengan klik minggunya', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [1, 2])] })
  tampil()
  await userEvent.click(screen.getByRole('button', { name: /^Bongkaran 1 item/ }))
  expect(batang('Bongkar plafon')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Jadwalkan Plafon di minggu 4' }))
  expect(batang('Plafon')).toHaveAccessibleName(/minggu 4[.,]/)
})

test('kurva S disahkan: perencana hanya membaca, pita kunci tampil', () => {
  siapkan({ peran: 'perencana', statusJadwal: 'disahkan', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])] })
  tampil()
  expect(screen.getByText('Kurva S terkunci')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /minggu \d+$/ })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Kunci kurva S' })).toBeNull()
})

test('pengawas mengajukan revisi jadwal dengan alasan', async () => {
  siapkan({ peran: 'pengawas', statusJadwal: 'disahkan', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])] })
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Ajukan revisi jadwal' }))
  await perItem()
  await userEvent.click(screen.getByRole('button', { name: 'Pasang plafon minggu 9' }))
  await userEvent.click(screen.getByRole('button', { name: 'Kirim ke Team Leader' }))
  expect(screen.getByText('Isi alasan revisi')).toBeInTheDocument()
  expect(api.ajukanRevisiJadwal).not.toHaveBeenCalled()
  await userEvent.type(screen.getByLabelText('Alasan revisi'), 'Hujan dua minggu')
  await userEvent.click(screen.getByRole('button', { name: 'Kirim ke Team Leader' }))
  await waitFor(() => expect(api.ajukanRevisiJadwal).toHaveBeenCalledWith('p1', 'Hujan dua minggu', expect.arrayContaining([
    { rab_item_id: 'i2', minggu: [3, 4, 9], porsi: null },
  ])))
  expect(api.simpanJadwalSemua).not.toHaveBeenCalled()
})

test('Team Leader melihat usulan revisi dan menyetujuinya', async () => {
  siapkan({
    peran: 'tl', statusJadwal: 'disahkan', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])],
    revisi: [{ id: 'r1', proyek_id: 'p1', nomor: 1, alasan: 'Hujan dua minggu', isi: [], sebelum: null, status: 'usulan', dibuat_oleh: 'uPengawas', dibuat_pada: '2026-09-01T02:00:00Z', diputus_oleh: null, diputus_pada: null }],
  })
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
  tampil()
  const kartu = screen.getByRole('region', { name: 'Revisi jadwal #1' })
  expect(within(kartu).getByText(/Hujan dua minggu/)).toBeInTheDocument()
  expect(within(kartu).getByText(/Budi/)).toBeInTheDocument()
  await userEvent.click(within(kartu).getByRole('button', { name: 'Setujui' }))
  expect(konfirmasi).toHaveBeenCalledWith('Setujui revisi jadwal #1? Jadwal sekarang diganti isi revisi.')
  await waitFor(() => expect(api.setujuiRevisiJadwal).toHaveBeenCalledWith('r1'))
  konfirmasi.mockRestore()
})

test('item tanpa jadwal ditandai dan kurva S belum bisa disahkan', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [1, 2])] })
  tampil()
  await perItem()
  expect(within(screen.getByRole('row', { name: /Pasang plafon/ })).getByText('Belum dijadwalkan')).toBeInTheDocument()
  expect(screen.getByText('1 item belum dijadwalkan')).toBeInTheDocument()
  // Tombolnya menunjuk item yang belum dijadwalkan, bukan mati tanpa penjelasan
  await harusMengarahkan(screen.getByRole('button', { name: 'Kunci kurva S' }), '1 item belum dijadwalkan. Tentukan dulu minggu kerjanya.',
    () => within(screen.getByRole('row', { name: /Pasang plafon/ })).getByText('Belum dijadwalkan'))
  expect(api.sahkanJadwal).not.toHaveBeenCalled()
})

test('data jadwal dari cache lama yang sedang dimuat ulang: tidak ada usulan otomatis yang tersimpan', async () => {
  siapkan({ peran: 'perencana' })
  st.basi = true
  tampil()
  expect(screen.getByLabelText('Memuat kurva S')).toBeInTheDocument()
  await new Promise((r) => setTimeout(r, 1200))
  expect(api.simpanJadwalSemua).not.toHaveBeenCalled()
})

test('edit angka: masuk-keluar sel tanpa mengubah tidak memunculkan galat pembulatan (3 minggu = 25 ×3)', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [1, 2]), J('i2', [3, 4, 5])] })
  tampil()
  await userEvent.click(screen.getByRole('radio', { name: 'Edit angka' }))
  await userEvent.click(screen.getByLabelText('Bobot Pasang plafon minggu 3'))
  await userEvent.click(screen.getByLabelText('Bobot Pasang plafon minggu 4'))
  await userEvent.tab()
  expect(screen.queryByText(/Jumlah baris harus/)).toBeNull()
  await new Promise((r) => setTimeout(r, 1000))
  expect(api.simpanJadwalSemua).not.toHaveBeenCalled()
})

test('kartu revisi menunjukkan item yang berubah: minggu lama → minggu usulan', () => {
  siapkan({
    peran: 'tl', statusJadwal: 'disahkan', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])],
    revisi: [{ id: 'r1', proyek_id: 'p1', nomor: 1, alasan: 'Hujan', sebelum: null, status: 'usulan', dibuat_oleh: 'uPengawas', dibuat_pada: '2026-09-01T02:00:00Z', diputus_oleh: null, diputus_pada: null,
      isi: [{ rab_item_id: 'i1', minggu: [1, 2], porsi: null }, { rab_item_id: 'i2', minggu: [3, 4, 6], porsi: null }] }],
  })
  tampil()
  const kartu = screen.getByRole('region', { name: 'Revisi jadwal #1' })
  const ubah = within(kartu).getByRole('list', { name: 'Perubahan jadwal' })
  expect(within(ubah).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Pasang plafon: M3, M4 → M3, M4, M6'])
})

test('sahkan kurva S berhenti bila perubahan terakhir gagal tersimpan', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])] })
  ;(api.simpanJadwalSemua as Mock).mockRejectedValue(new Error('Sinyal putus'))
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
  tampil()
  await perItem()
  await userEvent.click(screen.getByRole('button', { name: 'Pasang plafon minggu 9' }))
  await userEvent.click(screen.getByRole('button', { name: 'Kunci kurva S' }))
  await waitFor(() => expect(api.simpanJadwalSemua).toHaveBeenCalled())
  expect(konfirmasi).not.toHaveBeenCalled()
  expect(api.sahkanJadwal).not.toHaveBeenCalled()
  expect(await screen.findByText(/Perubahan terakhir belum tersimpan/)).toBeInTheDocument()
  konfirmasi.mockRestore()
})

test('pengawas bisa menarik usulan revisinya sendiri', async () => {
  siapkan({
    peran: 'pengawas', statusJadwal: 'disahkan', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])],
    revisi: [{ id: 'r1', proyek_id: 'p1', nomor: 1, alasan: 'Hujan', sebelum: null, status: 'usulan', dibuat_oleh: 'u1', dibuat_pada: '2026-09-01T02:00:00Z', diputus_oleh: null, diputus_pada: null,
      isi: [{ rab_item_id: 'i2', minggu: [3, 4, 6], porsi: null }] }],
  })
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
  tampil()
  const kartu = screen.getByRole('region', { name: 'Revisi jadwal #1' })
  expect(within(kartu).queryByRole('button', { name: 'Setujui' })).toBeNull()
  await userEvent.click(within(kartu).getByRole('button', { name: 'Tarik usulan' }))
  await waitFor(() => expect(api.tarikRevisiJadwal).toHaveBeenCalledWith('r1'))
  konfirmasi.mockRestore()
})

test('jadwal diubah orang lain sejak halaman dibuka: simpan otomatis berhenti dan memberi tahu, tidak menimpa', async () => {
  siapkan({ peran: 'perencana', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])] })
  ;(api.ambilJadwal as Mock).mockResolvedValue([{ rab_item_id: 'i1', minggu: [1, 2, 3], porsi: null }, { rab_item_id: 'i2', minggu: [5], porsi: null }])
  tampil()
  await perItem()
  await userEvent.click(screen.getByRole('button', { name: 'Pasang plafon minggu 9' }))
  expect(await screen.findByText(/baru saja diubah orang lain/, {}, { timeout: 3000 })).toBeInTheDocument()
  expect(api.simpanJadwalSemua).not.toHaveBeenCalled()
})

test('Team Leader menolak revisi dengan alasan; pengawas melihat alasannya', async () => {
  const rev = { id: 'r1', proyek_id: 'p1', nomor: 1, alasan: 'Hujan', isi: [], sebelum: null, status: 'usulan', dibuat_oleh: 'uPengawas', dibuat_pada: '2026-09-01T02:00:00Z', diputus_oleh: null, diputus_pada: null }
  siapkan({ peran: 'tl', statusJadwal: 'disahkan', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])], revisi: [rev] })
  const { unmount } = tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Tolak' }))
  const d = within(screen.getByRole('dialog', { name: 'Tolak revisi jadwal #1' }))
  await userEvent.click(d.getByRole('button', { name: 'Tolak' }))
  expect(api.tolakRevisiJadwal).not.toHaveBeenCalled()
  await userEvent.type(d.getByLabelText('Alasan menolak'), 'Terlalu mundur')
  await userEvent.click(d.getByRole('button', { name: 'Tolak' }))
  await waitFor(() => expect(api.tolakRevisiJadwal).toHaveBeenCalledWith('r1', 'Terlalu mundur'))
  unmount()
  siapkan({ peran: 'pengawas', statusJadwal: 'disahkan', jadwal: [J('i1', [1, 2]), J('i2', [3, 4])], revisi: [{ ...rev, status: 'ditolak', catatan: 'Terlalu mundur' }] })
  tampil()
  expect(screen.getByText('Revisi jadwal #1 ditolak Team Leader')).toBeInTheDocument()
  expect(screen.getByText('Terlalu mundur')).toBeInTheDocument()
})
