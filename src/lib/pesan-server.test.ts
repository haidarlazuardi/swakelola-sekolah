import { pesanServer } from './pesan-server'

test('pesan aplikasi sendiri diteruskan apa adanya', () => {
  for (const p of ['Sudah ada laporan harian tanggal 24-12-2026. Buka laporan itu untuk mengubahnya.', 'CCO sudah disetujui dan terkunci', 'Hanya Team Leader yang bisa menyetujui CCO']) expect(pesanServer(p)).toBe(p)
})
test('pesan mentah server diganti kalimat dengan jalan keluar, rinciannya tetap ada', () => {
  expect(pesanServer('canceling statement due to statement timeout')).toMatch(/^Belum tersimpan karena ada gangguan\..*coba simpan lagi\. \(Rincian: canceling/)
  expect(pesanServer('new row violates row-level security policy for table "foto"')).toMatch(/tidak berhak/)
  expect(pesanServer('JWT expired')).toMatch(/sesi Anda berakhir/)
  expect(pesanServer('')).toBe('Belum tersimpan karena ada gangguan. Isian Anda masih ada di sini, coba simpan lagi.')
})
