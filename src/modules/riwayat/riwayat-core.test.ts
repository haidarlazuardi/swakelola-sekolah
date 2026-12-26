import { bolehUrungkan, KUNCI_URUNGKAN, labelTabel, rencanaUrungkan, perluNama, ringkasPerubahan, tampilkanRiwayat, type Riwayat, SUMBER_NAMA } from './riwayat-core'

const R = (x: Partial<Riwayat>): Riwayat => ({
  id: 1, proyek_id: 'p1', tabel: 'rab_item', baris_id: 'i1', aksi: 'ubah', oleh: 'u1', jabatan_saat_input: ['perencana'],
  data_lama: { volume: 10 }, data_baru: { volume: 12.5 }, pada: '2026-12-17T03:00:00Z', ...x,
})

test('label modul dari nama tabel; tabel tak dikenal dirapikan', () => {
  expect(labelTabel('rab_item')).toBe('Item RAB')
  expect(labelTabel('laporan_harian')).toBe('Laporan harian')
  expect(labelTabel('tabel_baru_x')).toBe('Tabel baru x')
})

test('ringkasan perubahan: kolom berlabel, angka gaya Indonesia, kosong = —; kolom sistem disembunyikan', () => {
  expect(ringkasPerubahan(R({}))).toEqual([{ kolom: 'Volume', lama: '10', baru: '12,5' }])
  expect(ringkasPerubahan(R({ tabel: 'kerusakan', data_lama: { identitas: {}, diubah_oleh: 'u0' }, data_baru: { identitas: { luas: 63 }, diubah_oleh: 'u1' } })))
    .toEqual([{ kolom: 'Identitas', lama: '—', baru: 'luas 63' }])
  expect(ringkasPerubahan(R({ data_lama: { harga_manual: null }, data_baru: { harga_manual: 1200000 } })))
    .toEqual([{ kolom: 'Harga', lama: '—', baru: '1.200.000' }])
  expect(ringkasPerubahan(R({ aksi: 'hapus', data_lama: { id: 'i1', uraian: 'Pasangan bata', volume: 10 }, data_baru: null })))
    .toEqual([{ kolom: 'Uraian', lama: 'Pasangan bata', baru: '' }, { kolom: 'Volume', lama: '10', baru: '' }])
})

test('urungkan hanya untuk aksi ubah di tabel ber-kunci dikenal dan bila ada kolom isian yang berubah', () => {
  expect(bolehUrungkan(R({}))).toBe(true)
  expect(bolehUrungkan(R({ aksi: 'tambah', data_lama: null, data_baru: null }))).toBe(false)
  expect(bolehUrungkan(R({ aksi: 'hapus' }))).toBe(false)
  expect(bolehUrungkan(R({ tabel: 'pengguna' }))).toBe(false)
  expect(bolehUrungkan(R({ data_lama: { status_rab: 'draf' }, data_baru: { status_rab: 'disahkan' }, tabel: 'proyek' }))).toBe(false)
  expect(KUNCI_URUNGKAN.ttd_dokumen).toEqual(['proyek_id', 'dokumen'])
})

test('rencana urungkan: kunci dari baris_id, isi = data lama; ditolak bila data sudah berubah lagi', () => {
  expect(rencanaUrungkan(R({}), { volume: 12.5 })).toEqual({ tabel: 'rab_item', kunci: { id: 'i1' }, isi: { volume: 10 } })
  expect(rencanaUrungkan(R({}), { volume: '12.5' })).toEqual({ tabel: 'rab_item', kunci: { id: 'i1' }, isi: { volume: 10 } })
  expect(rencanaUrungkan(R({}), { volume: 15 })).toEqual({ galat: 'Data ini sudah diubah lagi setelah perubahan tersebut. Urungkan perubahan yang lebih baru dulu.' })
  expect(rencanaUrungkan(R({}), null)).toEqual({ galat: 'Data ini sudah dihapus.' })
  expect(rencanaUrungkan(R({ tabel: 'ttd_dokumen', baris_id: 'p1|kerusakan', data_lama: { kolom: [] }, data_baru: { kolom: [{ judul: 'A' }] } }), { kolom: [{ judul: 'A' }] }))
    .toEqual({ tabel: 'ttd_dokumen', kunci: { proyek_id: 'p1', dokumen: 'kerusakan' }, isi: { kolom: [] } })
})

test('modul saringan mengelompokkan tabel; setiap tabel ber-urungkan masuk salah satu modul', async () => {
  const { MODUL_RIWAYAT } = await import('./riwayat-core')
  expect(MODUL_RIWAYAT.map((m) => m.label)).toEqual(['RAB & jadwal', 'Laporan lapangan', 'Keuangan & PBJ', 'Dokumen, foto & CCO', 'Proyek & tim'])
  const semua = MODUL_RIWAYAT.flatMap((m) => m.tabel)
  for (const t of Object.keys(KUNCI_URUNGKAN)) expect(semua).toContain(t)
})

test('isi objek ditampilkan ringkas: {} = —, objek berisi = "kunci nilai", daftar = "n baris"', () => {
  expect(ringkasPerubahan(R({ tabel: 'kerusakan', data_lama: { identitas: {} }, data_baru: { identitas: { luas: 63, jumlah_lantai: 1 } } })))
    .toEqual([{ kolom: 'Identitas', lama: '—', baru: 'luas 63, jumlah lantai 1' }])
  expect(ringkasPerubahan(R({ tabel: 'ttd_dokumen', data_lama: { kolom: [] }, data_baru: { kolom: [{ judul: 'A' }, { judul: 'B' }] } })))
    .toEqual([{ kolom: 'Kolom', lama: '—', baru: '2 baris' }])
})

test('perubahan yang hanya menyentuh kolom sistem tidak ditampilkan', async () => {
  const { tampilkanRiwayat } = await import('./riwayat-core')
  expect(tampilkanRiwayat(R({ data_lama: { dibuat_pada: 'a' }, data_baru: { dibuat_pada: 'b' } }))).toBe(false)
  expect(tampilkanRiwayat(R({}))).toBe(true)
  expect(tampilkanRiwayat(R({ aksi: 'tambah', data_lama: null, data_baru: null }))).toBe(true)
})

test('review: transaksi tidak bisa diurungkan dari riwayat (pajak ikut baris lain); kolom *_path (logo) tidak pernah dipulihkan', () => {
  expect(bolehUrungkan(R({ tabel: 'transaksi', data_lama: { nominal: 2_000_000 }, data_baru: { nominal: 1_000_000 } }))).toBe(false)
  expect(bolehUrungkan(R({ tabel: 'proyek', baris_id: 'p1', data_lama: { logo_path: 'p1/lama.png' }, data_baru: { logo_path: 'p1/baru.png' } }))).toBe(false)
  expect(rencanaUrungkan(R({ tabel: 'proyek', baris_id: 'p1', data_lama: { logo_path: 'a', telepon: '1' }, data_baru: { logo_path: 'b', telepon: '2' } }), { telepon: '2' }))
    .toEqual({ tabel: 'proyek', kunci: { id: 'p1' }, isi: { telepon: '1' } })
})

test('status kurva S (sahkan/buka kunci) tidak bisa diurungkan dari riwayat', () => {
  expect(bolehUrungkan(R({ data_lama: { status_jadwal: 'draf' }, data_baru: { status_jadwal: 'disahkan' }, tabel: 'proyek' }))).toBe(false)
})

test('O&P yang dibekukan saat RAB disahkan tidak memenuhi riwayat', () => {
  expect(tampilkanRiwayat(R({ tabel: 'rab_item', data_lama: { overhead_persen: null }, data_baru: { overhead_persen: 10 } }))).toBe(false)
})

test('nama untuk entri tanpa isi: hanya tabel yang dikenal, tanpa pengulangan, yang sudah bernama dilewati', () => {
  const t = (x: Partial<Riwayat>) => R({ data_lama: null, data_baru: null, aksi: 'tambah', ...x })
  const perlu = perluNama([
    t({ tabel: 'transaksi', baris_id: 't1' }), t({ tabel: 'transaksi', baris_id: 't1' }), t({ tabel: 'foto', baris_id: 'f1' }),
    t({ tabel: 'harian_tenaga', baris_id: 'a|b' }), t({ tabel: 'transaksi', baris_id: 't2', aksi: 'ubah', data_lama: { uraian: 'Semen' } }), t({ tabel: 'transaksi', baris_id: 't3', aksi: 'hapus' }),
  ])
  expect([...perlu]).toEqual([['transaksi', ['t1']], ['foto', ['f1']]])
  expect(SUMBER_NAMA.foto.nama({ keterangan: '', diambil_pada: '2026-12-16T02:00:00Z' })).toBe('16 Desember 2026')
  expect(SUMBER_NAMA.laporan_harian.nama({ tanggal: '2026-12-16' })).toBe('16 Desember 2026')
  expect(SUMBER_NAMA.transaksi.nama({ uraian: ' ' })).toBeUndefined()
})
