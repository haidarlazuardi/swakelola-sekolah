import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { hariIniIso } from '../pengawasan/ringkas'
import { Beranda } from './Beranda'
import type { DataAdmin } from './beranda-core'

const s = vi.hoisted(() => ({ tl: true, memuat: false, gagalC: false, admin: undefined as unknown, keputusan: { daftar: [] as unknown[] | null, gagal: false } }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u', team_leader: s.tl } }) }))
const P = (id: string, nama: string, o = {}) => ({ id, nama_sekolah: nama, status_rab: 'disahkan', status_jadwal: 'disahkan', tanggal_mulai: '2026-01-05', durasi_hari: 3000, ...o })
vi.mock('../proyek/api', () => ({ useDaftarProyek: () => ({ data: [
  P('a', 'SDN Satu'), P('b', 'SDN Dua'), P('c', 'SDN Tiga', { status_jadwal: 'draf', tanggal_mulai: null }), P('z', 'SDN Arsip', { diarsipkan_pada: '2026-12-01' }),
] }) }))
vi.mock('../proyek/useUrutanProyek', () => ({ useUrutanProyek: () => ({ urut: ['a', 'b', 'c'] }) }))
const R = (progres: number, rencana: number, tanggal: string[]) => ({ ring: { progresFisik: progres, rencanaSekarang: rencana, deviasi: progres - rencana, mingguSekarang: 3 }, tanggalHarian: tanggal, rab: { jumlahItem: 4, tanpaAnalisa: 0, tanpaVolume: 0 } })
vi.mock('../dashboard/RingkasanProyek', async (asli) => ({ Batang: (await asli<typeof import('../dashboard/RingkasanProyek')>()).Batang,
  useRingkasanSemua: () => ({ memuat: s.memuat, ringkas: new Map(s.memuat ? [] : [['a', R(40, 55, [hariIniIso()])], ['b', R(100, 100, [])], ...(s.gagalC ? [] : [['c', { ...R(0, 0, []), ring: { progresFisik: 0, rencanaSekarang: 0, deviasi: 0, mingguSekarang: 0 } }]] as const)] as never) }) }))
vi.mock('./api-kendali', () => ({ useKeputusan: () => s.keputusan, useDataAdmin: () => ({ data: s.admin, isPending: false }) }))
vi.mock('../cco/DialogPeriksaCco', () => ({ DialogPeriksaCco: ({ ccoId }: { ccoId: string }) => <p>Dialog {ccoId}</p> }))

const kosong: DataAdmin = { transaksi: [], bayarUpah: [], transport: [], nota: [], tutup: [], dokumen: [] }
beforeEach(() => { Object.assign(s, { tl: true, memuat: false, gagalC: false, admin: { ...kosong, transaksi: [{ id: 't', proyek_id: 'a', jenis: 'masuk', kategori: 'bantuan', tanggal: hariIniIso() }] }, keputusan: { daftar: [], gagal: false } }) })
const tampil = () => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Routes><Route path="/" element={<Beranda />} /><Route path="/proyek" element={<p>Semua proyek</p>} /></Routes></MemoryRouter></QueryClientProvider>)
const bagian = (nama: string) => within(screen.getByRole('region', { name: nama }))

test('tiga realisasi dipisah per peran, di ringkasan dan per sekolah; arsip tidak ikut', () => {
  tampil()
  expect(screen.getByText(/1 berjalan, 1 belum mulai, 1 selesai$/)).toBeInTheDocument()
  // Perencana: 5/5, 5/5, dan 3/5 (tanggal mulai dan kurva S belum)
  expect(bagian('Realisasi Perencana').getByText('86,67%')).toBeInTheDocument()
  expect(bagian('Realisasi Perencana').getByText('2 dari 3 sekolah rencananya selesai')).toBeInTheDocument()
  expect(bagian('Realisasi Pengawas').getByText('46,67%')).toBeInTheDocument()
  expect(bagian('Realisasi Pengawas').getByText('Rencana 51,67%, 1 sekolah terlambat')).toBeInTheDocument()
  expect(bagian('Realisasi Admin').getByText('9,52%')).toBeInTheDocument()
  const baris = bagian('Realisasi per sekolah').getAllByRole('listitem')
  expect(baris).toHaveLength(3)
  expect(baris[0]).toHaveTextContent('SDN SatuPerencana5 dari 5Pengawas40%Admin2 dari 7-15%')
  expect(baris[1]).toHaveTextContent('Selesai')
  expect(baris[2]).toHaveTextContent('Belum mulai')
  expect(within(baris[2]).getByTitle('Belum: Data sekolah, Kurva S')).toBeInTheDocument()
  expect(within(baris[0]).getByRole('link', { name: 'SDN Satu' })).toHaveAttribute('href', '/proyek/a')
})

test('tindak lanjut: yang terlambat dibuka, CCO diperiksa di dialog, RAB ke halamannya; lebih dari enam dilipat', async () => {
  const k = (n: number, o = {}) => ({ kunci: `k${n}`, jenis: 'cco', proyekId: 'b', sekolah: 'SDN Dua', judul: `Usulan CCO-0${n}`, ket: '', oleh: null, sejak: '2026-12-01', ccoId: `c${n}`, ...o })
  s.keputusan = { daftar: [k(1), k(2, { jenis: 'rab', judul: 'RAB menunggu dicek', ccoId: undefined }), k(3), k(4), k(5), k(6)], gagal: false }
  tampil()
  const t = bagian('Perlu ditindaklanjuti')
  expect(t.getByText('7 hal')).toBeInTheDocument()
  expect(t.getByRole('link', { name: 'Buka SDN Satu: Terlambat 15% dari rencana' })).toHaveAttribute('href', '/proyek/a')
  expect(t.getByRole('link', { name: 'Periksa SDN Dua: RAB menunggu dicek' })).toHaveAttribute('href', '/proyek/b/rab')
  expect(t.getAllByRole('listitem')).toHaveLength(6)
  await userEvent.click(t.getByRole('button', { name: 'Tampilkan semua (7)' }))
  expect(t.getAllByRole('listitem')).toHaveLength(7)
  await userEvent.click(t.getByRole('button', { name: 'Periksa SDN Dua: Usulan CCO-01 menunggu keputusan' }))
  expect(screen.getByText('Dialog c1')).toBeInTheDocument()
})

test('yang belum atau gagal dimuat tidak disebut aman', () => {
  s.memuat = true
  tampil()
  expect(bagian('Realisasi Pengawas').getByText('Memuat…')).toBeInTheDocument()
  expect(screen.queryByText('Tidak ada yang perlu ditindaklanjuti.')).toBeNull()
  cleanup()
  s.memuat = false; s.gagalC = true; s.admin = undefined; s.keputusan = { daftar: null, gagal: true }
  tampil()
  expect(bagian('Realisasi Admin').getByText('Tidak bisa dimuat')).toBeInTheDocument()
  expect(screen.getByText('1 sekolah tidak bisa dimuat, jadi belum diperiksa.')).toBeInTheDocument()
  expect(screen.getByText(/Keputusan yang menunggu tidak bisa dimuat/)).toBeInTheDocument()
})

test('peran lain langsung ke Semua proyek', () => {
  s.tl = false
  tampil()
  expect(screen.getByText('Semua proyek')).toBeInTheDocument()
})
