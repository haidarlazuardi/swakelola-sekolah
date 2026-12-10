import { render, screen } from '@testing-library/react'
import { CetakKebutuhanIsi, CetakRabIsi } from './CetakRab'
import { dataRabContoh } from '../ahsp-rab/rab-uji'
import type { DataRab } from '../ahsp-rab/api-rab'
import type { PejabatProyek, Proyek } from '../../lib/db-types'

const proyek: Proyek = {
  id: 'p1', kantor_id: 'k1', nama_sekolah: 'SDN 1 Merdeka', npsn: '20311677', jenjang: 'SD', alamat: null, desa: null,
  kecamatan: null, kabupaten: 'Wonogiri', provinsi: 'Jawa Tengah', tahun_anggaran: 2026, nilai_bantuan: 300000000,
  nomor_sk: null, nomor_pks: null, tanggal_pks: null, tanggal_mulai: null, durasi_hari: 120, status_rab: 'disahkan',
  dibuat_oleh: null, dibuat_pada: '', diubah_pada: '',
}
const pejabat: PejabatProyek[] = [
  { id: 'j1', proyek_id: 'p1', peran: 'kepala_sekolah', nama: 'Wawan, S.Pd.', nip: '123' },
  { id: 'j2', proyek_id: 'p1', peran: 'ketua_p2sp', nama: 'Adi Saputra', nip: null },
]

test('CetakRab memuat kop, menu, baris, total, terbilang, dan tanda tangan', () => {
  render(<CetakRabIsi proyek={proyek} pejabat={pejabat} data={dataRabContoh({ status: 'disahkan' }) as unknown as DataRab} />)
  expect(screen.getByText('RENCANA ANGGARAN BIAYA')).toBeInTheDocument()
  expect(screen.getByText('PROGRAM REVITALISASI SATUAN PENDIDIKAN SEKOLAH DASAR TAHUN 2026')).toBeInTheDocument()
  expect(screen.getByText('Rehabilitasi · Ruang Kelas (2 Ruang)')).toBeInTheDocument()
  expect(screen.getByText('Pasangan bata')).toBeInTheDocument()
  expect(screen.getByTestId('cetak-total')).toHaveTextContent('Rp 1.573.563')
  expect(screen.getByText(/Satu Juta Lima Ratus Tujuh Puluh Tiga Ribu Lima Ratus Enam Puluh Tiga Rupiah/)).toBeInTheDocument()
  expect(screen.getByText('Wawan, S.Pd.')).toBeInTheDocument()
  expect(screen.getByText('Adi Saputra')).toBeInTheDocument()
  expect(screen.queryByText('DRAF')).not.toBeInTheDocument()
})

test('CetakRab berstatus draf memuat tanda DRAF', () => {
  render(<CetakRabIsi proyek={{ ...proyek, status_rab: 'draf' }} pejabat={pejabat} data={dataRabContoh() as unknown as DataRab} />)
  expect(screen.getByText('DRAF')).toBeInTheDocument()
})

test('cetak kebutuhan menandai harga yang belum lengkap', () => {
  render(<CetakKebutuhanIsi proyek={proyek} pejabat={pejabat} data={dataRabContoh({ tanpaHarga: 'M.PASIR' }) as unknown as DataRab} />)
  expect(screen.getByText('Catatan: sebagian harga dasar belum ada, biaya belum lengkap.')).toBeInTheDocument()
})
