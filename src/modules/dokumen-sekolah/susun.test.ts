import type { PejabatProyek, Proyek } from '../../lib/db-types'
import { susunBast, susunKemajuan, susunKuitansi, susunPendahuluan } from './susun'

const proyek = {
  id: 'p1', nama_sekolah: 'SD Negeri 1 Kartini', npsn: '20311677', jenjang: 'SD', alamat: 'Jl. Merdeka 1', desa: 'Sukasenang', kecamatan: null,
  kabupaten: 'Kota Semarang', provinsi: 'Jawa Tengah', tahun_anggaran: 2026, nilai_bantuan: 300_000_000, nomor_sk: 'SK-01/2026',
  nomor_pks: 'PKS-77/2026', tanggal_pks: '2026-07-20',
} as unknown as Proyek
const pj = (peran: PejabatProyek['peran'], nama: string, nip: string | null = null) => ({ id: peran, proyek_id: 'p1', peran, nama, nip })
const pejabat = [pj('kepala_sekolah', 'Nurjaman, S.Pd.SD', '198000000000000'), pj('bendahara', 'Ratu, S.Pd.', '1994000000000000000'),
  pj('ketua_p2sp', 'H. Dadang'),
  // Baris PPK lama yang masih tersimpan di database: tidak lagi dipakai
  pj('ppk' as PejabatProyek['peran'], 'Zimmy Z. Iman, S.E., M.M', '19780721200801009')]

test('kuitansi BOSP: semua isian dari transaksi & pejabat; terbilang dan nominal', () => {
  const k = susunKuitansi({
    proyek, pejabat, nomorBuku: 'BNU 10/REVIT/IX/2026',
    trx: { tanggal: '2026-01-26', uraian: 'Cat tembok', nominal: 643_200, penerima: 'TB MURNI', kode_rekening: '5.1.02.01.01.0001', kode_kegiatan: '05.08.01', penerima_wakil: 'Komang Ruta', penerima_jabatan: 'Direktur' },
  })
  expect(k).toMatchObject({
    judul: 'KUITANSI BOSP', nomorBuku: 'BNU 10/REVIT/IX/2026', kodeRekening: '5.1.02.01.01.0001', kodeKegiatan: '05.08.01',
    dari: 'Bendahara SD Negeri 1 Kartini', nominal: 643_200, terbilang: 'Enam Ratus Empat Puluh Tiga Ribu Dua Ratus Rupiah',
    tempatTanggal: 'Kota Semarang, 26 Januari 2026', penerima: 'TB MURNI',
    bendahara: { nama: 'Ratu, S.Pd.', nip: '1994000000000000000' }, wakil: { nama: 'Komang Ruta', jabatan: 'Direktur' },
    mengetahui: 'Kepala SD Negeri 1 Kartini', kepala: { nama: 'Nurjaman, S.Pd.SD', nip: '198000000000000' },
  })
  expect(k.untuk).toMatch(/^Belanja Bahan-Bahan Bangunan dan Konstruksi, Cat tembok, sumber dana/)
})

const menu = [
  { id: 'm1', urutan: 1, kategori: 'persiapan' as const, nama: 'Persiapan', jumlah: 1, satuan: 'ls' },
  { id: 'm2', urutan: 2, kategori: 'rehabilitasi' as const, nama: 'Ruang Kelas 1', jumlah: 1, satuan: 'ruang' },
  { id: 'm3', urutan: 3, kategori: 'bangun_baru' as const, nama: 'Toilet Baru', jumlah: 2, satuan: 'unit' },
]

test('laporan pendahuluan sekolah: bantuan per kategori, PKS, dana tahap I, penanda tangan KS, P2SP, pengawas', () => {
  const d = susunPendahuluan({ proyek, pejabat, menu, nilai: new Map([['m1', 5e6], ['m2', 120e6], ['m3', 80e6]]),
    danaMasuk: { tanggal: '2026-08-07', nominal: 210_000_000 }, pengawas: 'Budi' })
  expect(d.bantuan.total).toBe(205_000_000)
  expect(d.isian).toEqual([
    ['Tanggal Perjanjian Kerja Sama', '20 Juli 2026'], ['Nomor Perjanjian Kerja Sama', 'PKS-77/2026'],
    ['Tanggal dana masuk ke rekening sekolah', '7 Agustus 2026'], ['Dana tahap I', 'Rp 210.000.000,00'], ['Lampiran', 'Dokumentasi 0% bangunan'],
  ])
  expect(d.ttd).toEqual([{ jabatan: 'Kepala Sekolah', nama: 'Nurjaman, S.Pd.SD' }, { jabatan: 'Ketua P2SP', nama: 'H. Dadang' }, { jabatan: 'Pengawas', nama: 'Budi' }])
})

test('laporan kemajuan sekolah: pernyataan KS dengan hari/tanggal terbilang, SK, PKS, nilai & persen kemajuan', () => {
  const d = susunKemajuan({ proyek, pejabat, menu, dok: { nomor: '421/015/SD', tanggal: '2026-10-01' }, persen: 52.37 })
  expect(d.nomor).toBe('421/015/SD')
  expect(d.pembuka).toBe('Pada hari ini Kamis tanggal Satu bulan Oktober tahun Dua Ribu Dua Puluh Enam, yang bertanda tangan di bawah ini:')
  expect(d.identitas).toEqual([['Nama', 'Nurjaman, S.Pd.SD'], ['Jabatan', 'Kepala Satuan Pendidikan SD Negeri 1 Kartini'], ['Alamat', 'Jl. Merdeka 1, Sukasenang, Kota Semarang, Jawa Tengah']])
  expect(d.pernyataan[0]).toBe('Berdasarkan Surat Keputusan Nomor SK-01/2026 dan Perjanjian Kerja Sama Nomor PKS-77/2026 mendapatkan bantuan Program Revitalisasi Satuan Pendidikan berupa Bangunan baru Toilet Baru (2 unit) dan Rehabilitasi Ruang Kelas 1 dengan nilai bantuan sebesar Rp 300.000.000,00 (Tiga Ratus Juta Rupiah).')
  expect(d.pernyataan[1]).toBe('Sampai dengan tanggal 1 Oktober 2026, kemajuan penyelesaian pekerjaan Program Revitalisasi Satuan Pendidikan sebesar 52,37%, dengan foto-foto kemajuan pekerjaan sebagaimana terlampir.')
  expect(d.tempatTanggal).toBe('Kota Semarang, 1 Oktober 2026')
})

test('BAST P2SP→KS dan KS→PPK: pihak dari data pejabat (nama PPK diisi tangan), dasar CCO terakhir, rincian nilai akhir & total', () => {
  const dasar = { proyek, pejabat, menu, nilaiAkhir: { perMenu: new Map([['m1', 5e6], ['m2', 119e6], ['m3', 80e6]]), pekerjaanBaru: 1_500_000, total: 205_500_000 },
    progresMenu: new Map([['m1', 100], ['m2', 100], ['m3', 96.5]]), progres: 98.7, cco: { nomor: 'CCO-01', tanggal: '2026-09-20' }, dok: { nomor: 'BAST/01', tanggal: '2026-11-30' } }
  const a = susunBast({ ...dasar, pihak: 'p2sp' })
  expect(a.pihak1).toEqual({ nama: 'H. Dadang', nip: null, jabatan: 'Ketua Panitia Pembangunan Satuan Pendidikan (P2SP) SD Negeri 1 Kartini', alamat: 'Jl. Merdeka 1, Sukasenang, Kota Semarang, Jawa Tengah' })
  expect(a.pihak2.jabatan).toBe('Kepala SD Negeri 1 Kartini')
  expect(a.dasar).toContain('Berita Acara Perubahan Pekerjaan (CCO) Nomor CCO-01 tanggal 20 September 2026')
  expect(a.baris.map((b) => [b.uraian, b.nilai, b.progres])).toEqual([
    ['Bangunan baru · Toilet Baru (2 unit)', 80e6, 96.5], ['Rehabilitasi · Ruang Kelas 1 (1 ruang)', 119e6, 100], ['Persiapan · Persiapan (1 ls)', 5e6, 100],
    ['Pekerjaan tambah (CCO)', 1_500_000, null],
  ])
  expect(a.baris.map((b) => b.kondisi)).toEqual(['Belum selesai', 'Baik', 'Baik', 'Belum selesai'])
  expect(a.dasar).toContain('dengan kemajuan fisik sebesar 98,7%, berdasarkan')
  expect(a.dasar).not.toContain('baik dan lengkap')
  const tuntas = susunBast({ ...dasar, pihak: 'p2sp', progres: 100, progresMenu: new Map([['m1', 100], ['m2', 100], ['m3', 100]]) })
  expect(tuntas.dasar).toContain('dalam keadaan baik dan lengkap, berdasarkan')
  expect(new Set(tuntas.baris.map((b) => b.kondisi))).toEqual(new Set(['Baik']))
  expect(a.total).toBe(205_500_000)
  expect(a.terbilang).toBe('Dua Ratus Lima Juta Lima Ratus Ribu Rupiah')
  const b = susunBast({ ...dasar, pihak: 'dinas', cco: null })
  expect(b.pihak1.nama).toBe('Nurjaman, S.Pd.SD')
  expect(b.pihak2).toMatchObject({ nama: '', nip: null, jabatan: 'Pejabat Pembuat Komitmen Direktorat Sekolah Dasar' })
  expect(b.dasar).not.toContain('CCO')
})

test('NIP kosong dianggap tidak ada (tidak mencetak "NIP. " kosong)', () => {
  const d = susunKemajuan({ proyek, pejabat: [pj('kepala_sekolah', 'Nurjaman', '')], menu, dok: undefined, persen: 0 })
  expect(d.kepala.nip).toBeNull()
})
