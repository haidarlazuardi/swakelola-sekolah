import type React from 'react'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { HalamanCetakBast, HalamanCetakKemajuanSekolah, HalamanCetakKuitansi, HalamanCetakPendahuluanSekolah } from './CetakSekolah'

const proyek = {
  id: 'p1', kantor_id: 'k', nama_sekolah: 'SDN 1 Merdeka', npsn: '20311677', jenjang: 'SD', alamat: 'Jl. 1', desa: 'Cibuluh', kecamatan: null,
  kabupaten: 'Kota Bogor', provinsi: 'Jawa Barat', tahun_anggaran: 2026, nilai_bantuan: 300000000, nomor_sk: 'SK/1', nomor_pks: 'PKS/1',
  tanggal_pks: '2026-07-20', tanggal_mulai: '2026-08-03', durasi_hari: 120, status_rab: 'disahkan', diubah_pada: '',
}
const pejabat = [
  { proyek_id: 'p1', peran: 'kepala_sekolah', nama: 'Wawan, S.Pd.', nip: '1980' }, { proyek_id: 'p1', peran: 'bendahara', nama: 'Rina', nip: '1994' },
  { proyek_id: 'p1', peran: 'ketua_p2sp', nama: 'Dadang', nip: null }, { proyek_id: 'p1', peran: 'ppk', nama: 'Zimmy, S.E.', nip: '19780721' },
]
vi.mock('../proyek/api', () => ({ useProyek: () => ({ isLoading: false, data: { proyek, pejabat } }) }))
vi.mock('../keuangan/api-keuangan', () => ({ useKeuangan: () => ({ isLoading: false, data: { transaksi: [
  { id: 't0', tanggal: '2026-08-04', uraian: 'Dana tahap I', jenis: 'masuk', kas: 'bank', ke_kas: null, kategori: 'dana_masuk', nominal: 210000000, penerima: 'Kemendikdasmen', nomor_bukti: '' },
  { id: 't1', tanggal: '2026-09-02', uraian: 'Cat tembok', jenis: 'keluar', kas: 'tunai', ke_kas: null, kategori: 'bahan', nominal: 643200, penerima: 'TB MURNI', nomor_bukti: '',
    kode_rekening: '5.1.02.01.01.0001', kode_kegiatan: '05.08.01', penerima_wakil: 'Komang Ruta', penerima_jabatan: 'Direktur' },
], pajak: [] } }) }))
vi.mock('../ahsp-rab/api-rab', () => ({ useRab: () => ({ isLoading: false, data: {
  proyek: { id: 'p1', nama_sekolah: 'SDN 1 Merdeka', status_rab: 'disahkan' }, pengaturan: null,
  menu: [{ id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas 1', jumlah: 1, satuan: 'Ruang', dibuat_oleh: null }],
  item: [{ id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: null, uraian: 'Pasangan bata', satuan: 'm2', volume: '100', harga_manual: 150000, dibuat_oleh: null }],
  komponen: [],
} }) }))
vi.mock('../pengawasan/api-pengawasan', async (asli) => ({ ...(await asli<object>()), usePengawasan: () => ({ isLoading: false, data: {
  harian: [{ id: 'h1', proyek_id: 'p1', tanggal: '2026-09-05', cuaca_pagi: 'cerah', cuaca_siang: null, cuaca_sore: null, catatan: '', kendala: '', dibuat_oleh: null }],
  tenaga: [], alat: [], material: [], kegiatan: [{ laporan_id: 'h1', rab_item_id: 'i1', volume: '45' }],
  jadwal: [{ proyek_id: 'p1', rab_item_id: 'i1', minggu_mulai: 1, minggu_selesai: 10 }], mc0: null, mc0Item: [],
} }) }))
const FOTO = [{ id: 'a', menu_id: 'm1', tahap: 'nol', arah: 1, path_thumb: 'p1/a.webp', diambil_pada: '2026-08-04T02:00:00Z' },
  { id: 'b', menu_id: 'm1', tahap: 'lima_puluh', arah: 1, path_thumb: 'p1/b.webp', diambil_pada: '2026-09-30T02:00:00Z' }]
vi.mock('../pengawasan/api-foto', () => ({
  useFoto: () => ({ isLoading: false, data: FOTO }),
  useUrlTanda: (ps: string[]) => ({ data: new Map(ps.map((x) => [x, `https://foto.test/${x}`])) }),
}))
vi.mock('../cco/api-cco', () => ({ useCco: () => ({ isLoading: false, data: {
  cco: [{ id: 'c1', proyek_id: 'p1', nomor: 'CCO-01', tanggal: '2026-09-20', alasan: 'x', status: 'disetujui' }],
  item: [{ id: 'ci', cco_id: 'c1', proyek_id: 'p1', rab_item_id: 'i1', uraian: 'Pasangan bata', satuan: 'm2', volume_semula: 100, volume_menjadi: 90, harga_satuan: 150000 }],
} }) }))
vi.mock('./api-dokumen-sekolah', () => ({ useDokumenSekolah: () => ({ isLoading: false, data: new Map([
  ['kemajuan', { jenis: 'kemajuan', nomor: '421/015', tanggal: '2026-09-05' }], ['bast_dinas', { jenis: 'bast_dinas', nomor: 'BAST/02', tanggal: '2026-11-30' }],
]) }) }))
vi.mock('../tim/api', () => ({
  usePenugasan: () => ({ data: [{ proyek_id: 'p1', pengguna_id: 'u2', jabatan: 'pengawas' }] }),
  useAnggotaKantor: () => ({ data: [{ id: 'u2', nama: 'Budi Pengawas' }] }),
}))

const tampil = (path: string, pola: string, el: React.ReactElement) => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[path]}><Routes><Route path={pola} element={el} /></Routes></MemoryRouter>
  </QueryClientProvider>,
)

test('kuitansi BOSP: kode, nomor buku otomatis, terbilang, tiga penanda tangan, tombol Excel', () => {
  tampil('/proyek/p1/keuangan/cetak/kuitansi/t1', '/proyek/:id/keuangan/cetak/kuitansi/:trxId', <HalamanCetakKuitansi />)
  expect(screen.getByText('KUITANSI BOSP')).toBeInTheDocument()
  expect(screen.getByText('BNU 1/REVIT/IX/2026')).toBeInTheDocument()
  expect(screen.getByText('5.1.02.01.01.0001')).toBeInTheDocument()
  expect(screen.getByText('Enam Ratus Empat Puluh Tiga Ribu Dua Ratus Rupiah')).toBeInTheDocument()
  expect(screen.getByText('643.200,00')).toBeInTheDocument()
  expect(screen.getByText('Kota Bogor, 2 September 2026')).toBeInTheDocument()
  for (const n of ['Rina', 'Komang Ruta', 'Wawan, S.Pd.']) expect(screen.getByText(n)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Unduh Excel' })).toBeInTheDocument()
})

test('kuitansi hanya untuk pengeluaran', () => {
  tampil('/proyek/p1/keuangan/cetak/kuitansi/t0', '/proyek/:id/keuangan/cetak/kuitansi/:trxId', <HalamanCetakKuitansi />)
  expect(screen.getByRole('alert')).toHaveTextContent('Transaksi pengeluaran tidak ditemukan.')
})

test('laporan pendahuluan sekolah: tabel bantuan, dana tahap I, penanda tangan, dokumentasi foto 0%', () => {
  tampil('/proyek/p1/cetak/sekolah/pendahuluan', '/proyek/:id/cetak/sekolah/pendahuluan', <HalamanCetakPendahuluanSekolah />)
  expect(screen.getByText('LAPORAN PENDAHULUAN (0%)')).toBeInTheDocument()
  expect(screen.getByText('Rehabilitasi')).toBeInTheDocument()
  expect(screen.getByText('Rp 210.000.000,00')).toBeInTheDocument()
  expect(screen.getByText('Budi Pengawas')).toBeInTheDocument()
  expect(screen.getByAltText('Ruang Kelas 1 arah 1')).toHaveAttribute('src', 'https://foto.test/p1/a.webp')
})

test('laporan kemajuan sekolah: persen kemajuan s.d. tanggal laporan dari harian & CCO, foto berpasangan', () => {
  tampil('/proyek/p1/cetak/sekolah/kemajuan', '/proyek/:id/cetak/sekolah/kemajuan', <HalamanCetakKemajuanSekolah />)
  expect(screen.getByText('NOMOR 421/015')).toBeInTheDocument()
  // CCO 20 Sep disetujui setelah tanggal laporan 5 Sep → volume RAB 100 yang dipakai: 45/100 = 45%
  expect(screen.getByText(/kemajuan penyelesaian pekerjaan Program Revitalisasi Satuan Pendidikan sebesar 45%/)).toBeInTheDocument()
  expect(screen.getByAltText('Ruang Kelas 1 arah 1 0%')).toBeInTheDocument()
  expect(screen.getByAltText('Ruang Kelas 1 arah 1 50%')).toBeInTheDocument()
})

test('BAST sekolah ke PPK: nama PPK dikosongkan untuk diisi tangan, dasar CCO terakhir, nilai akhir, tanda belum 100%', () => {
  tampil('/proyek/p1/cetak/sekolah/bast/dinas', '/proyek/:id/cetak/sekolah/bast/:pihak', <HalamanCetakBast />)
  expect(screen.getByText('Nomor: BAST/02')).toBeInTheDocument()
  expect(screen.getByText('Pejabat Pembuat Komitmen Direktorat Sekolah Dasar')).toBeInTheDocument()
  expect(screen.queryByText('Zimmy, S.E.')).not.toBeInTheDocument()
  expect(screen.getAllByText('(..............................)').length).toBeGreaterThan(0)
  expect(screen.getByText(/Berita Acara Perubahan Pekerjaan \(CCO\) Nomor CCO-01 tanggal 20 September 2026/)).toBeInTheDocument()
  expect(screen.getAllByText('13.500.000,00').length).toBeGreaterThan(0)
  expect(screen.getByText('BELUM 100%')).toBeInTheDocument()
})
