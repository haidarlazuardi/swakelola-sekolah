import { harusMengarahkan } from '../../test-arahan'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi, type Mock } from 'vitest'
import { dataRabContoh } from '../ahsp-rab/rab-uji'
import { HalamanCetakKerusakanLama } from './CetakPerencanaan'
import * as apiTtd from './api-ttd'
import { RuteDokumen } from './AturDokumen'
import { useJabatan } from '../tim/useJabatan'

const proyek = { id: 'p1', kantor_id: 'k1', nama_sekolah: 'SDN 1', npsn: '1', jenjang: 'SD', kabupaten: 'Kota Bogor', provinsi: 'Jawa Barat', tahun_anggaran: 2026, status_rab: 'disahkan' }
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { proyek, pejabat: [{ id: 'j', proyek_id: 'p1', peran: 'kepala_sekolah', nama: 'Bu Kepala', nip: '1971' }] } }) }))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ isLoading: false, data: dataRabContoh({ status: 'disahkan' }) }) }))
vi.mock('../pengawasan/api-pengawasan', () => ({ usePengawasan: () => ({ isLoading: false, data: { jadwal: [] } }) }))
vi.mock('../perencanaan/api-kerusakan', () => ({ useKerusakan: () => ({ data: [{
  proyek_id: 'p1', menu_id: 'm1', tanggal_survei: '2026-07-20', kondisi_eksisting: 'Plafon jebol', identitas: { luas: 84, jumlah_lantai: 1, nup: '' },
  komponen: [
    { nama: 'Plafon', bobot: 60, rusak: 71.43, keterangan: 'Jebol', satuan: 'm2', volume: 56, kelas: [6, 0, 0, 20, 0, 0, 30] },
    { nama: 'Dinding', bobot: 40, rusak: 50, keterangan: '', tahap1: 'Tidak membahayakan keselamatan' },
  ],
}] }) }))
vi.mock('../pengawasan/api-foto', () => ({ useFoto: () => ({ data: [] }), useUrlTanda: () => ({ data: new Map() }) }))
vi.mock('../tim/api', () => ({ usePenugasan: () => ({ data: [{ pengguna_id: 'u2', jabatan: 'perencana' }] }), useAnggotaKantor: () => ({ data: [{ id: 'u2', nama: 'Ir. Perencana' }] }) }))
vi.mock('../tim/useJabatan', () => ({ useJabatan: vi.fn() }))
vi.mock('../../auth/useSesi', () => ({ useSesi: () => ({ pengguna: { id: 'u2', team_leader: false, kantor_id: 'k1' } }) }))
vi.mock('./api-ttd', async (asli) => ({ ...(await asli<object>()),
  usePenandaTangan: () => ({ data: [{ id: 't1', jabatan: 'Kepala Dinas Pendidikan', nama: 'Drs. Dinas', nip: '1965', instansi: 'Disdik Kota Bogor' }] }),
  useAturanDokumen: () => ({ isLoading: false, data: aturan }), simpanTtdDokumen: vi.fn(), hapusTtdDokumen: vi.fn(), simpanTeksDokumen: vi.fn() }))

const aturan: apiTtd.AturanDokumen = { ttd: {}, teks: {} }
beforeEach(() => { aturan.ttd = {}; aturan.teks = {}; vi.clearAllMocks() })

const tampil = (jabatan: string[]) => {
  ;(useJabatan as Mock).mockReturnValue(jabatan)
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/proyek/p1/cetak/kerusakan-lama']}><Routes><Route element={<RuteDokumen />}><Route path="/proyek/:id/cetak/kerusakan-lama" element={<HalamanCetakKerusakanLama />} /></Route></Routes></MemoryRouter></QueryClientProvider>)
}

test('format PUPR: identitas bangunan, sistem, tahap 2 per tingkat, tahap 1, perhitungan per faktor, bobot & tingkat thd massa bangunan', () => {
  tampil(['admin'])
  expect(screen.getAllByText('FORMULIR PENILAIAN KERUSAKAN BANGUNAN').length).toBeGreaterThan(0)
  const idn = screen.getByRole('table', { name: 'Identitas bangunan Ruang Kelas' })
  expect(within(idn).getByRole('row', { name: /Luas bangunan/ })).toHaveTextContent('84 m²')
  expect(within(idn).getByRole('row', { name: /NPSN/ })).toHaveTextContent('1')
  const t = screen.getByRole('table', { name: 'Penilaian kerusakan Ruang Kelas' })
  for (const f of ['0,00', '0,20', '0,35', '0,50', '0,70', '0,85', '1,00']) expect(within(t).getAllByText(f).length).toBeGreaterThan(0)
  expect(within(t).getByText('Tidak sesuai/tidak ada')).toBeInTheDocument()
  expect(within(t).getByText('Arsitektur')).toBeInTheDocument()
  const plafon = within(t).getByRole('row', { name: /Plafon/ })
  for (const x of ['56', '0,18', '0,54', '71,43%', '60%', '42,86%']) expect(plafon).toHaveTextContent(x)
  const dinding = within(t).getByRole('row', { name: /Dinding/ })
  for (const x of ['Tidak membahayakan keselamatan', '50%', '40%', '20%']) expect(dinding).toHaveTextContent(x)
  expect(within(t).getByRole('row', { name: /Tingkat kerusakan bangunan/ })).toHaveTextContent('62,86%')
  // Admin hanya membaca dokumen perencanaan
  expect(screen.queryByRole('button', { name: 'Atur TTD' })).toBeNull()
  expect(screen.queryByRole('textbox')).toBeNull()
})

const bukaPanel = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Atur TTD' }))
  return within(screen.getByRole('dialog', { name: 'Atur TTD' }))
}

test('tanda tangan bawaan: Petugas Survei (perencana), Kepala Sekolah, Dinas; diubah dengan pratinjau langsung lalu disimpan', async () => {
  tampil(['perencana'])
  expect(screen.getByText('Petugas Survei,')).toBeInTheDocument()
  expect(screen.getByText('Ir. Perencana')).toBeInTheDocument()
  expect(screen.getByText('Bu Kepala')).toBeInTheDocument()
  const panel = await bukaPanel()
  await harusMengarahkan(panel.getByRole('button', { name: 'Simpan' }), /Belum ada yang diubah/, () => panel.getByLabelText('Orang kolom 1'))
  await userEvent.selectOptions(panel.getByLabelText('Orang kolom 3'), 'daftar:t1')
  expect(screen.getByText('Drs. Dinas')).toBeInTheDocument()
  expect(screen.getByText('NIP. 1965')).toBeInTheDocument()
  const j = panel.getByLabelText('Jabatan kolom 1')
  await userEvent.clear(j)
  await userEvent.type(j, 'Tim Survei')
  expect(screen.getByText('Tim Survei,')).toBeInTheDocument()
  await userEvent.click(panel.getByRole('button', { name: 'Besarkan tinggi ruang tanda tangan' }))
  await userEvent.click(panel.getByRole('button', { name: 'Simpan' }))
  expect(apiTtd.simpanTtdDokumen).toHaveBeenCalledWith('p1', ['kerusakan'], { ukuran: { ruang: 25 }, kolom: [
    { judul: 'Tim Survei', sumber: 'bawaan', asal: 0, pengantar: undefined },
    expect.objectContaining({ sumber: 'bawaan', asal: 1 }),
    expect.objectContaining({ sumber: 'daftar', penanda_tangan_id: 't1', nama: 'Drs. Dinas', nip: '1965' }),
  ] })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('susunan tersimpan versi lama tetap terbaca; jabatan kosong ditolak; tutup saat ada perubahan bertanya dulu', async () => {
  aturan.ttd.kerusakan = { ukuran: {}, kolom: [{ judul: 'Surveyor', sumber: 'perencana' }, { judul: 'Saksi', sumber: 'tulis', nama: 'Pak Saksi' }] }
  tampil(['perencana'])
  expect(screen.getByText('Surveyor,')).toBeInTheDocument()
  expect(screen.getByText('Ir. Perencana')).toBeInTheDocument()
  expect(screen.getByText('Pak Saksi')).toBeInTheDocument()
  const panel = await bukaPanel()
  await userEvent.click(panel.getByRole('button', { name: 'Tambah kolom' }))
  await harusMengarahkan(panel.getByRole('button', { name: 'Simpan' }), 'Isi jabatan kolom 3 dulu', () => panel.getByLabelText('Jabatan kolom 3'))
  expect(apiTtd.simpanTtdDokumen).not.toHaveBeenCalled()
  await userEvent.click(panel.getByRole('button', { name: 'Tutup Atur TTD' }))
  await userEvent.click(panel.getByRole('button', { name: 'Buang' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('Surveyor,')).toBeInTheDocument()
  const lagi = await bukaPanel()
  await userEvent.click(lagi.getByRole('button', { name: 'Kembali ke awal' }))
  expect(apiTtd.hapusTtdDokumen).toHaveBeenCalledWith('p1', 'kerusakan')
})

test('judul diketik di kertas: tersimpan saat ditinggalkan, Escape membatalkan, gagal simpan tidak membuang ketikan', async () => {
  tampil(['perencana'])
  const judul = screen.getAllByRole('textbox', { name: 'Judul' })[0]
  expect(judul).toHaveTextContent('REKAPITULASI PENILAIAN KERUSAKAN BANGUNAN')
  const ketik = (t: string) => { judul.focus(); judul.textContent = t }
  ketik('batal')
  fireEvent.keyDown(judul, { key: 'Escape' })
  expect(judul).toHaveTextContent('REKAPITULASI PENILAIAN KERUSAKAN BANGUNAN')
  expect(apiTtd.simpanTeksDokumen).not.toHaveBeenCalled()
  ;(apiTtd.simpanTeksDokumen as Mock).mockRejectedValueOnce(new Error('jaringan putus'))
  ketik('REKAP KERUSAKAN')
  fireEvent.blur(judul)
  expect(await screen.findByRole('alert')).toHaveTextContent('jaringan putus')
  expect(judul).toHaveTextContent('REKAP KERUSAKAN')
  ;(apiTtd.simpanTeksDokumen as Mock).mockResolvedValue(undefined)
  fireEvent.blur(judul)
  expect(apiTtd.simpanTeksDokumen).toHaveBeenLastCalledWith('p1', { dokumen: 'kerusakan', lembar: 'kerusakan', kunci: 'judul' }, 'REKAP KERUSAKAN')
})

test('teks yang pernah diubah tampil dan bisa dikembalikan ke teks awal', async () => {
  aturan.teks['kerusakan|kerusakan|judul'] = 'JUDUL LAIN'
  tampil(['perencana'])
  expect(screen.getByText('JUDUL LAIN')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Kembalikan teks awal Judul' }))
  expect(apiTtd.simpanTeksDokumen).toHaveBeenCalledWith('p1', { dokumen: 'kerusakan', lembar: 'kerusakan', kunci: 'judul' }, null)
})
