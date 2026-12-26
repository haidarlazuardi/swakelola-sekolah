import { butirAdmin, capaian, rataRata, susunTindakLanjut, tahapProyek, type DataAdmin, type KeadaanLapangan } from './beranda-core'
import type { Keputusan } from './kendali-core'

const HARI = '2026-12-27'

test('tahap proyek: selesai di 100%, berjalan sejak tanggal mulai atau sudah ada realisasi', () => {
  const t = (mulai: string | null, progres: number) => tahapProyek({ tanggal_mulai: mulai }, progres, HARI)
  expect([t('2026-10-05', 100), t(HARI, 0), t(null, 5), t('2027-01-04', 0), t(null, 0)]).toEqual(['selesai', 'berjalan', 'berjalan', 'belum', 'belum'])
})

test('capaian dan rata-rata', () => {
  expect(capaian([{ label: 'A', selesai: true }, { label: 'B', selesai: false }])).toEqual({ selesai: 1, dari: 2, persen: 50, kurang: ['B'] })
  expect([rataRata([]), rataRata([10, 20, 25])]).toEqual([0, 18.33])
})

const kosong: DataAdmin = { transaksi: [], bayarUpah: [], transport: [], nota: [], tutup: [], dokumen: [] }
const beres = (d: Partial<DataAdmin>) => butirAdmin({ ...kosong, ...d }, 'a', HARI).filter((b) => b.selesai).map((b) => b.label)

test('administrasi: tujuh hal, sekolah lain tidak ikut, dan tanpa transaksi belum ada yang beres', () => {
  expect(butirAdmin(kosong, 'a', HARI)).toHaveLength(7)
  expect(beres({})).toEqual([])
  const trx = (id: string, jenis: 'masuk' | 'keluar', kategori: string, tanggal = '2026-11-10', proyek_id = 'a') => ({ id, proyek_id, jenis, kategori, tanggal })
  const transaksi = [trx('1', 'masuk', 'bantuan'), trx('2', 'keluar', 'bahan'), trx('3', 'keluar', 'upah'), trx('x', 'keluar', 'bahan', '2026-10-01', 'b')]
  expect(beres({ transaksi, nota: [{ proyek_id: 'a', transaksi_id: '2' }] })).toEqual(['Dana masuk tercatat'])
  expect(beres({ transaksi, nota: [{ proyek_id: 'a', transaksi_id: '2' }], bayarUpah: [{ proyek_id: 'a', transaksi_id: '3' }], tutup: [{ proyek_id: 'a', bulan: '2026-11-01' }] }))
    .toEqual(['Dana masuk tercatat', 'Bukti belanja lengkap', 'Buku bulan lalu ditutup'])
  // Hanya bulan berjalan: belum ada buku yang harus ditutup
  expect(beres({ transaksi: [trx('1', 'masuk', 'bantuan', '2026-12-02')] })).toEqual(['Dana masuk tercatat', 'Buku bulan lalu ditutup'])
  expect(beres({ dokumen: [{ proyek_id: 'a', jenis: 'kemajuan', nomor: '1/X', tanggal: '2026-12-01' }, { proyek_id: 'a', jenis: 'bast_p2sp', nomor: '2/X', tanggal: null }] })).toEqual(['Laporan kemajuan'])
})

test('tindak lanjut: mendesak paling tertinggal dulu, lalu keputusan, lalu sepi laporan; foto dan proyek beres tidak ikut', () => {
  const p = (id: string, o: Partial<KeadaanLapangan>): KeadaanLapangan => ({ id, sekolah: id, mulai: '2026-10-05', selesai: '2027-01-30', progres: 50, deviasi: 0, harianTerakhir: HARI, ...o })
  const k = (o: Partial<Keputusan>) => ({ kunci: 'c', jenis: 'cco', proyekId: 'q', sekolah: 'q', judul: 'Usulan CCO-01', ket: '', oleh: null, sejak: HARI, ...o }) as Keputusan
  const h = susunTindakLanjut([
    p('sepi', { harianTerakhir: '2026-12-14' }), p('lewat', { selesai: '2026-12-20', deviasi: -7.23, progres: 92.77 }), p('jauh', { deviasi: -50.54 }),
    p('aman', { deviasi: -2 }), p('tuntas', { progres: 100, selesai: '2026-12-01' }),
  ], [k({}), k({ kunci: 'r', jenis: 'rab', judul: 'RAB menunggu dicek' })], HARI)
  expect(h.map((x) => [x.jenis, x.sekolah, x.teks])).toEqual([
    ['mendesak', 'jauh', 'Terlambat 50,54% dari rencana'],
    ['mendesak', 'lewat', 'Melewati batas waktu, progres 92,77%'],
    ['keputusan', 'q', 'Usulan CCO-01 menunggu keputusan'],
    ['keputusan', 'q', 'RAB menunggu dicek'],
    ['laporan', 'sepi', '13 hari tanpa laporan harian'],
  ])
})
