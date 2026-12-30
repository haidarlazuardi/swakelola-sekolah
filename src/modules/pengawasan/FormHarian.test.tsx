import type React from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { vi, type Mock } from 'vitest'
import { FormHarian } from './FormHarian'
import * as api from './api-pengawasan'
import { tambahKeAntrean } from './antrean-foto'
import { pakaiTanggal } from './api-galeri'

vi.mock('./api-pengawasan', async (asli) => ({ ...(await asli<typeof api>()), simpanHarian: vi.fn(), hapusHarian: vi.fn() }))
vi.mock('./antrean-foto', async (asli) => ({ ...(await asli<object>()), tambahKeAntrean: vi.fn(), daftarAntrean: vi.fn(async () => []) }))
vi.mock('./kompres', () => ({ siapkanFoto: vi.fn(async (f: File) => ({ nama: f.name })) }))
vi.mock('./api-galeri', () => ({ pakaiTanggal: vi.fn() }))
vi.mock('./api-foto', () => ({
  useFoto: () => ({ data: [
    { id: 'f1', menu_id: null, tahap: 'progres', keterangan: 'Pasang bata', diambil_pada: '2026-08-05T02:00:00Z', path_thumb: 'p1/f1-t.webp' },
    { id: 'f2', menu_id: null, tahap: 'progres', keterangan: 'Kemarin', diambil_pada: '2026-08-04T02:00:00Z', path_thumb: 'p1/f2-t.webp' },
  ] }),
  useUrlTanda: (ps: string[]) => ({ data: new Map(ps.map((x) => [x, `https://foto.test/${x}`])) }),
}))
vi.mock('react-router-dom', async (asli) => ({ ...(await asli<object>()), Link: ({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) => <a href={to} className={className}>{children}</a> }))

const KOSONG: api.DataPengawasan = { harian: [], tenaga: [], alat: [], material: [], kegiatan: [], jadwal: [], mc0: null, mc0Item: [] }
const ITEM = [
  { id: 'i1', menu_id: 'm1', uraian: 'Pasangan bata', satuan: 'm2', volume: 100, bobot: 40 },
  { id: 'i2', menu_id: 'm1', uraian: 'Plester dinding', satuan: 'm2', volume: 50, bobot: 60 },
]
const MENU = [{ id: 'm1', nama: 'Ruang kelas 1', urutan: 1 }]
const H = (o: Partial<api.LaporanHarian>): api.LaporanHarian => ({
  id: 'h1', proyek_id: 'p1', tanggal: '2026-08-05', cuaca_pagi: 'cerah', cuaca_siang: 'cerah', cuaca_sore: 'cerah', cuaca_malam: null,
  catatan: '', kendala: '', jam_kerja_siang: '', jam_kerja_malam: '', rencana_besok: '', dibuat_oleh: null, ...o,
})
const tampil = (o: { data?: api.DataPengawasan; tanggal?: string; onSelesai?: Mock; logistik?: Parameters<typeof FormHarian>[0]['logistik'] } = {}) => render(
  <FormHarian proyekId="p1" namaProyek="SDN 1 Merdeka" tanggal={o.tanggal ?? '2026-08-05'} data={o.data ?? KOSONG} item={ITEM} menu={MENU}
    logistik={o.logistik} onSelesai={o.onSelesai ?? vi.fn()} />,
)
const payload = () => (api.simpanHarian as Mock).mock.calls[0][0] as api.HarianKirim

beforeEach(() => { localStorage.clear(); vi.clearAllMocks() })

test('tenaga pakai tombol +/−; realisasi volume ↔ persen dua arah dan tombol Sisa; simpan mengirim satu laporan', async () => {
  ;(api.simpanHarian as Mock).mockResolvedValue('terkirim')
  const onSelesai = vi.fn()
  tampil({ onSelesai })
  for (let i = 0; i < 3; i++) await userEvent.click(screen.getByRole('button', { name: 'Tambah Tukang' }))
  await userEvent.click(screen.getByRole('button', { name: 'Tambah Pelaksana' }))
  await userEvent.type(screen.getByLabelText('Pekerja'), '6')
  await userEvent.click(screen.getByRole('button', { name: 'Kurangi Pekerja' }))
  expect(screen.getByLabelText('Tukang')).toHaveValue('3')
  expect(screen.getByLabelText('Pekerja')).toHaveValue('5')
  await userEvent.type(screen.getByLabelText('Volume Pasangan bata'), '12,5')
  expect(screen.getByLabelText('Persen Pasangan bata')).toHaveValue('12,5')
  await userEvent.type(screen.getByLabelText('Persen Plester dinding'), '50')
  expect(screen.getByLabelText('Volume Plester dinding')).toHaveValue('25')
  await userEvent.click(screen.getByRole('button', { name: 'Isi sisa Plester dinding' }))
  expect(screen.getByLabelText('Volume Plester dinding')).toHaveValue('50')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan laporan' }))
  await waitFor(() => expect(onSelesai).toHaveBeenCalledWith('terkirim', expect.any(String)))
  const p = payload()
  expect(p.tanggal).toBe('2026-08-05')
  expect(p.tenaga.filter((t) => t.jumlah > 0)).toEqual([{ jenis: 'pelaksana', jumlah: 1 }, { jenis: 'tukang', jumlah: 3 }, { jenis: 'pekerja', jumlah: 5 }])
  expect(p.kegiatan).toEqual([{ rab_item_id: 'i1', volume: '12.5' }, { rab_item_id: 'i2', volume: '50' }])
  expect(p.jam_kerja_siang).toBe('08.00 s/d 16.00')
})

test('cuaca 4 waktu dengan pilihan cepat; hari sebagian terhambat wajib menulis alasan', async () => {
  ;(api.simpanHarian as Mock).mockResolvedValue('terkirim')
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Hujan siang' }))
  expect(screen.getByLabelText('Cuaca pagi')).toHaveValue('cerah')
  expect(screen.getByLabelText('Cuaca siang')).toHaveValue('hujan')
  expect(screen.getByLabelText('Cuaca sore')).toHaveValue('berawan')
  expect(screen.getByLabelText('Cuaca malam')).toHaveValue('cerah')
  await userEvent.selectOptions(screen.getByLabelText('Status hari kerja'), 'sebagian')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan laporan' }))
  expect(await screen.findByText('Tulis alasan hambatan hari ini')).toBeInTheDocument()
  expect(api.simpanHarian).not.toHaveBeenCalled()
  await userEvent.type(screen.getByLabelText('Alasan hambatan'), 'Hujan lebat 14.00–16.00')
  await userEvent.type(screen.getByLabelText('Jam kerja malam'), '19.00 s/d 22.00')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan laporan' }))
  await waitFor(() => expect(api.simpanHarian).toHaveBeenCalled())
  expect(payload()).toMatchObject({ cuaca_malam: 'cerah', kendala: 'Hujan lebat 14.00–16.00', jam_kerja_malam: '19.00 s/d 22.00' })
})

test('instruksi pengawas & rencana besok: tombol cepat menambahkan kalimat', async () => {
  ;(api.simpanHarian as Mock).mockResolvedValue('terkirim')
  tampil()
  await userEvent.type(screen.getByLabelText('Instruksi pengawas / direksi'), 'Cek ukuran.')
  await userEvent.click(screen.getByRole('button', { name: '+ Wajib APD & K3' }))
  expect(screen.getByLabelText('Instruksi pengawas / direksi')).toHaveValue('Cek ukuran. Wajib gunakan APD lengkap & jaga K3 area kerja.')
  await userEvent.click(screen.getByRole('button', { name: '+ Finishing & perapihan' }))
  await userEvent.click(screen.getByRole('button', { name: 'Simpan laporan' }))
  await waitFor(() => expect(api.simpanHarian).toHaveBeenCalled())
  expect(payload()).toMatchObject({ catatan: 'Cek ukuran. Wajib gunakan APD lengkap & jaga K3 area kerja.', rencana_besok: 'Finishing, pengecatan & perapihan area kerja.' })
})

test('bahan diterima dari Logistik hanya-baca; material lama di laporan tetap dikirim apa adanya', async () => {
  ;(api.simpanHarian as Mock).mockResolvedValue('terkirim')
  const data = { ...KOSONG, harian: [H({})], material: [{ id: 'x1', laporan_id: 'h1', nama: 'Semen', satuan: 'zak', volume: 40, keterangan: '' }] }
  const logistik = [{ id: 'mm1', proyek_id: 'p1', tanggal: '2026-08-05', nama: 'Bata merah', satuan: 'bh', jenis: 'masuk' as const, volume: 2000, keterangan: '', nomor_bpb: '' }]
  tampil({ data, logistik })
  const bahan = screen.getByRole('region', { name: '2. Bahan diterima' })
  expect(within(bahan).getByText(/Bata merah/)).toBeInTheDocument()
  expect(within(bahan).getByText(/Semen/)).toBeInTheDocument()
  expect(within(bahan).getByRole('link', { name: 'Catat bahan masuk di Logistik' })).toHaveAttribute('href', '/proyek/p1/logistik')
  await userEvent.click(screen.getByRole('button', { name: 'Simpan laporan' }))
  await waitFor(() => expect(api.simpanHarian).toHaveBeenCalled())
  expect(payload().material).toEqual([{ nama: 'Semen', satuan: 'zak', volume: '40', keterangan: '' }])
})

test('laporan tanggal yang sudah ada terisi dengan data lamanya; ada kendala = hari sebagian terhambat', () => {
  const data = { ...KOSONG, harian: [H({ cuaca_pagi: 'hujan', catatan: 'Cor kolom', kendala: 'Hujan', jam_kerja_siang: '07.00 s/d 15.00' })],
    tenaga: [{ laporan_id: 'h1', jenis: 'mandor' as const, jumlah: 1 }], kegiatan: [{ laporan_id: 'h1', rab_item_id: 'i1', volume: '7' }] }
  tampil({ data })
  expect(screen.getByLabelText('Instruksi pengawas / direksi')).toHaveValue('Cor kolom')
  expect(screen.getByLabelText('Mandor')).toHaveValue('1')
  expect(screen.getByLabelText('Cuaca pagi')).toHaveValue('hujan')
  expect(screen.getByLabelText('Status hari kerja')).toHaveValue('sebagian')
  expect(screen.getByLabelText('Alasan hambatan')).toHaveValue('Hujan')
  expect(screen.getByLabelText('Jam kerja siang')).toHaveValue('07.00 s/d 15.00')
  expect(screen.getByLabelText('Volume Pasangan bata')).toHaveValue('7')
})

test('pindah tanggal dengan tombol sebelum/berikutnya; tanggal yang sudah punya laporan memuat laporan itu', async () => {
  const data = { ...KOSONG, harian: [H({ catatan: 'Cor kolom' })] }
  tampil({ data, tanggal: '2026-08-06' })
  await userEvent.click(screen.getByRole('button', { name: 'Tanggal sebelumnya' }))
  expect(screen.getByLabelText('Tanggal laporan')).toHaveValue('2026-08-05')
  expect(screen.getByLabelText('Instruksi pengawas / direksi')).toHaveValue('Cor kolom')
})

test('tanggal baru terisi otomatis dari laporan sebelumnya (tenaga, cuaca, jam kerja, alat); bisa dikosongkan', async () => {
  const data = { ...KOSONG, harian: [H({ id: 'h0', tanggal: '2026-08-04', cuaca_siang: 'hujan', jam_kerja_siang: '07.00 s/d 15.00' })],
    tenaga: [{ laporan_id: 'h0', jenis: 'tukang' as const, jumlah: 4 }], alat: [{ id: 'a1', laporan_id: 'h0', nama: 'Molen', jumlah: 1 }],
    kegiatan: [{ laporan_id: 'h0', rab_item_id: 'i1', volume: '9' }] }
  tampil({ data })
  expect(screen.getByRole('status')).toHaveTextContent('terisi otomatis dari laporan 4 Agustus 2026')
  expect(screen.getByLabelText('Tukang')).toHaveValue('4')
  expect(screen.getByLabelText('Cuaca siang')).toHaveValue('hujan')
  expect(screen.getByLabelText('Jam kerja siang')).toHaveValue('07.00 s/d 15.00')
  expect(screen.getByDisplayValue('Molen')).toBeInTheDocument()
  expect(screen.getByLabelText('Volume Pasangan bata')).toHaveValue('')
  await userEvent.click(screen.getByRole('button', { name: 'Kosongkan form' }))
  expect(screen.getByLabelText('Tukang')).toHaveValue('0')
  expect(screen.queryByDisplayValue('Molen')).toBeNull()
})

test('peralatan: isi dari laporan kemarin', async () => {
  const data = { ...KOSONG, harian: [H({ id: 'h0', tanggal: '2026-08-04' }), H({ id: 'h1', tanggal: '2026-08-05' })],
    alat: [{ id: 'a1', laporan_id: 'h0', nama: 'Molen', jumlah: 2 }] }
  tampil({ data })
  expect(screen.queryByDisplayValue('Molen')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Isi alat dari laporan sebelumnya' }))
  expect(screen.getByDisplayValue('Molen')).toBeInTheDocument()
})

test('tabel realisasi: Aktif menyembunyikan item 100%; Semua menampilkannya; cari uraian; melebihi sisa diberi tanda', async () => {
  const data = { ...KOSONG, harian: [H({ id: 'h0', tanggal: '2026-08-01' })], kegiatan: [{ laporan_id: 'h0', rab_item_id: 'i2', volume: '50' }] }
  tampil({ data })
  const tabel = screen.getByRole('table', { name: 'Realisasi volume pekerjaan hari ini' })
  expect(within(tabel).queryByText('Plester dinding')).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Semua (termasuk 100%)' }))
  expect(within(tabel).getByText('Plester dinding')).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Cari item pekerjaan'), 'bata')
  expect(within(tabel).queryByText('Plester dinding')).toBeNull()
  await userEvent.type(screen.getByLabelText('Volume Pasangan bata'), '120')
  expect(within(tabel).getByText('Melebihi sisa 100')).toBeInTheDocument()
})

test('Simpan & kirim WA: jendela WhatsApp dibuka saat diklik lalu diarahkan ke ringkasan setelah tersimpan', async () => {
  ;(api.simpanHarian as Mock).mockResolvedValue('terkirim')
  const w = { location: { href: '' }, close: vi.fn() }
  const buka = vi.spyOn(window, 'open').mockReturnValue(w as unknown as Window)
  tampil()
  await userEvent.click(screen.getByRole('button', { name: 'Tambah Tukang' }))
  await userEvent.click(screen.getByRole('button', { name: 'Simpan & kirim WA' }))
  await waitFor(() => expect(w.location.href).toMatch(/^https:\/\/wa\.me\/\?text=/))
  expect(buka).toHaveBeenCalledTimes(1)
  expect(decodeURIComponent(w.location.href)).toContain('Tenaga (1 orang): Tukang 1')
  buka.mockRestore()
})

test('foto galeri pada tanggal laporan langsung tampil, foto tanggal lain tidak', () => {
  tampil()
  expect(screen.getByRole('img', { name: /Pasang bata/ })).toBeInTheDocument()
  expect(screen.queryByRole('img', { name: /Kemarin/ })).toBeNull()
  expect(screen.getByRole('link', { name: 'Atur di galeri' })).toHaveAttribute('href', '/proyek/p1/galeri')
})

test('form dikelompokkan seperti Rumpaka: kotak 1–5 dan tabel realisasi', () => {
  tampil()
  for (const j of ['1. Tenaga kerja', '2. Bahan diterima', '3. Peralatan', '4. Jam kerja dan cuaca', '5. Instruksi dan rencana besok', 'Realisasi volume pekerjaan hari ini']) {
    expect(screen.getByRole('region', { name: j })).toBeInTheDocument()
  }
})

test('hapus laporan yang sudah tersimpan setelah konfirmasi', async () => {
  ;(api.hapusHarian as Mock).mockResolvedValue(undefined)
  const konfirmasi = vi.spyOn(window, 'confirm').mockReturnValue(true)
  const onSelesai = vi.fn()
  tampil({ data: { ...KOSONG, harian: [H({})] }, onSelesai })
  await userEvent.click(screen.getByRole('button', { name: 'Hapus laporan' }))
  await waitFor(() => expect(api.hapusHarian).toHaveBeenCalledWith('h1'))
  expect(onSelesai).toHaveBeenCalledWith('dihapus', '2026-08-05')
  konfirmasi.mockRestore()
})

const LALU = { ...KOSONG, harian: [H({ id: 'h0', tanggal: '2026-08-04' })], kegiatan: [{ laporan_id: 'h0', rab_item_id: 'i2', volume: '10' }] }

test('item dari laporan terakhir ditaruh paling atas; bilah simpan menghitung item terisi dan bobot', async () => {
  tampil({ data: LALU })
  const isi = screen.getByRole('table', { name: 'Realisasi volume pekerjaan hari ini' }).textContent!
  expect(isi.indexOf('Item terakhir dikerjakan')).toBeLessThan(isi.indexOf('Plester dinding'))
  expect(isi.indexOf('Plester dinding')).toBeLessThan(isi.indexOf('Pasangan bata'))
  await userEvent.type(screen.getByLabelText('Volume Pasangan bata'), '25')
  // 25/100 × 40% hari ini, ditambah 10/50 × 60% kemarin
  expect(screen.getByText(/item terisi/)).toHaveTextContent('1 item terisi · Hari ini 10% · Total 22%')
})

test('foto langsung dari formulir: tersimpan untuk tanggal laporan dan pekerjaan yang dipilih; dari galeri dipakai juga di tanggal ini', async () => {
  render(<QueryClientProvider client={new QueryClient()}><FormHarian proyekId="p1" namaProyek="SDN 1" tanggal="2026-08-05" data={LALU} item={ITEM} menu={MENU} pengunggah="u1" onSelesai={vi.fn()} /></QueryClientProvider>)
  await userEvent.selectOptions(screen.getByLabelText('Foto pekerjaan'), 'i2')
  expect(screen.getByLabelText('Kamera')).toHaveAttribute('capture', 'environment')
  await userEvent.upload(screen.getByLabelText('Unggah'), new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
  await waitFor(() => expect(tambahKeAntrean).toHaveBeenCalledWith('p1', expect.anything(),
    { menu_id: 'm1', rab_item_id: 'i2', tahap: 'progres', arah: null, keterangan: 'Plester dinding', tanggal_laporan: '2026-08-05' }, 'galeri', 'u1'))
  await userEvent.click(await screen.findByRole('button', { name: 'Dari galeri' }))
  const d = screen.getByRole('dialog')
  await userEvent.click(within(d).getByRole('button', { name: /Kemarin, Harian 4 Agu/ }))
  expect(within(d).getByRole('status')).toHaveTextContent('1 foto sudah dipakai di tempat lain dan tetap ada di sana')
  await userEvent.click(within(d).getByRole('button', { name: 'Pakai 1 foto' }))
  await waitFor(() => expect(pakaiTanggal).toHaveBeenCalledWith('p1', ['f2'], '2026-08-05'))
})

describe('HP', () => {
  const asli = window.matchMedia
  beforeEach(() => { window.matchMedia = ((q: string) => ({ matches: true, media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia })
  afterEach(() => { window.matchMedia = asli })

  test('tab Progres dulu, item sebagai kartu: yang terakhir dikerjakan terbuka, lainnya dibuka dengan ditekan', async () => {
    tampil({ data: LALU })
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Progres', 'Detail', 'Foto', 'Riwayat'])
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByLabelText('Volume Pasangan bata')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Isi sisa Plester dinding' }))
    expect(screen.getByLabelText('Volume Plester dinding')).toHaveValue('40')
    await userEvent.click(screen.getByRole('button', { name: /^Pasangan bata/ }))
    await userEvent.type(screen.getByLabelText('Volume Pasangan bata'), '5')
    await userEvent.click(screen.getByRole('tab', { name: 'Detail' }))
    expect(screen.getByLabelText('Tukang')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Progres' }))
    expect(screen.getByLabelText('Volume Plester dinding')).toHaveValue('40')
  })

  test('isian wajib di tab lain: simpan memindahkan ke tab itu', async () => {
    tampil()
    await userEvent.click(screen.getByRole('tab', { name: 'Detail' }))
    await userEvent.selectOptions(screen.getByLabelText('Status hari kerja'), 'sebagian')
    await userEvent.click(screen.getByRole('tab', { name: 'Progres' }))
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Tulis alasan hambatan hari ini')).toBeInTheDocument()
    expect(screen.getByLabelText('Alasan hambatan')).toBeInTheDocument()
  })
})

test('target hari ini dari jadwal: tombol Isi memasukkan angkanya ke kolom volume', async () => {
  // Minggu pertama (Senin 3 sampai Sabtu 8 Agustus): 100 m2 dibagi enam hari kerja; tanggal 5 tersisa empat hari
  const data = { ...KOSONG, jadwal: [{ proyek_id: 'p1', rab_item_id: 'i1', minggu_mulai: 1, minggu_selesai: 1, minggu: [1], porsi: null }] }
  render(<FormHarian proyekId="p1" namaProyek="SDN 1" mulaiProyek="2026-08-03" minggu={1} tanggal="2026-08-05" data={data} item={ITEM} menu={MENU} onSelesai={vi.fn()} />)
  const kartu = screen.getByRole('region', { name: 'Target hari ini' })
  expect(within(kartu).getByText('25 m²')).toBeInTheDocument()
  await userEvent.click(within(kartu).getByRole('button', { name: 'Isi target Pasangan bata' }))
  expect(screen.getByLabelText('Volume Pasangan bata')).toHaveValue('25')
  expect(within(kartu).getByText('Terisi 25')).toBeInTheDocument()
  expect(screen.getByText('Target hari ini 25 m²')).toBeInTheDocument()
})

test('minggu yang totalnya sudah diisi di Isi mingguan: volume harian tidak menambah progres, dan itu disebut', async () => {
  const data = { ...KOSONG, mingguan: [{ proyek_id: 'p1', rab_item_id: 'i1', mulai: '2026-08-03', tanggal: '2026-08-08', volume: 50, dibagi: false }] }
  tampil({ data })
  expect(screen.getByText(/Total minggu ini 50 m² sudah diisi di Isi mingguan/)).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('Volume Pasangan bata'), '10')
  expect(screen.getAllByText('20%').length).toBeGreaterThan(0) // 50 dari 100 × bobot 40
  expect(screen.queryByText(/Melebihi sisa/)).toBeNull()
})
