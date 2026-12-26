import { langkahPbj, pbjKosong, penyediaTermurah, periksaPbj, totalNego, totalPenawaran, validasiPbj, type Pbj } from './pbj-core'

const dasar = (): Pbj => ({
  ...pbjKosong('p1', '2026-08-04'),
  id: 'x1', kategori: 'Semen', spesifikasi: 'PCC 50 kg',
  penyedia: [
    { id: 'A', urutan: 1, nama: 'TB. Agung', alamat: 'Desa Maju', estimasi_kirim: '1 hari' },
    { id: 'B', urutan: 2, nama: 'TB. Jaya', alamat: 'Desa Baru', estimasi_kirim: '2 hari' },
  ],
  item: [
    { id: 'i1', urutan: 1, nama: 'Semen PCC', satuan: 'zak', jumlah: 100, spesifikasi: '50 kg', sesuai: null, kondisi_baik: null,
      harga: [{ penyedia_id: 'A', harga: 54_000, harga_nego: 53_000 }, { penyedia_id: 'B', harga: 55_000, harga_nego: null }] },
    { id: 'i2', urutan: 2, nama: 'Pasir', satuan: 'm3', jumlah: 2.5, spesifikasi: 'Pasir pasang', sesuai: null, kondisi_baik: null,
      harga: [{ penyedia_id: 'A', harga: 270_000, harga_nego: null }, { penyedia_id: 'B', harga: 250_001, harga_nego: null }] },
  ],
})

test('total penawaran per penyedia = Σ jumlah × harga (dibulatkan ke rupiah); kosong bila ada barang tanpa harga', () => {
  const p = dasar()
  expect(totalPenawaran(p, 'A')).toBe(5_400_000 + 675_000)
  expect(totalPenawaran(p, 'B')).toBe(5_500_000 + 625_003)
  p.item[1].harga = p.item[1].harga.filter((h) => h.penyedia_id !== 'B')
  expect(totalPenawaran(p, 'B')).toBeNull()
})

test('penyedia termurah hanya dari penawaran lengkap', () => {
  const p = dasar()
  expect(penyediaTermurah(p)).toBe('A')
  p.item[1].harga[0].harga = 400_000
  expect(penyediaTermurah(p)).toBe('B')
})

test('total hasil negosiasi memakai harga nego bila ada, harga penawaran bila tidak, ditambah biaya kirim', () => {
  const p = { ...dasar(), penyedia_terpilih: 'A', biaya_kirim: 150_000 }
  expect(totalNego(p)).toBe(5_300_000 + 675_000 + 150_000)
  expect(totalNego({ ...p, penyedia_terpilih: null })).toBeNull()
})

test('langkah PBJ selesai berurutan sesuai isian, termasuk tautan bukti bayar', () => {
  const p = dasar()
  const s = (x: Pbj) => langkahPbj(x).filter((l) => l.selesai).map((l) => l.kunci)
  expect(s(p)).toEqual(['perencanaan', 'pembandingan'])
  const q: Pbj = { ...p, penyedia_terpilih: 'A', tanggal_negosiasi: '2026-08-05', tanggal_pemesanan: '2026-08-05', tanggal_pemeriksaan: '2026-08-07',
    item: p.item.map((i) => ({ ...i, sesuai: true, kondisi_baik: true })), tanggal_bast: '2026-08-07', transaksi_id: 't1' }
  expect(s(q)).toEqual(['perencanaan', 'pembandingan', 'negosiasi', 'pemesanan', 'pemeriksaan', 'bast', 'bayar'])
  expect(langkahPbj(q).map((l) => l.label)).toEqual([
    'Dokumen perencanaan', 'Hasil pembandingan', 'Negosiasi', 'Surat pemesanan', 'Surat hasil pemeriksaan', 'Berita acara serah terima', 'Bukti pembayaran',
  ])
  // pemeriksaan belum selesai selama ada barang yang belum diperiksa
  expect(s({ ...q, item: [{ ...q.item[0], sesuai: null }, q.item[1]] })).not.toContain('pemeriksaan')
})

test('validasi: isian wajib, jumlah > 0, terpilih harus penyedia paket, dan tanggal tidak mundur dari langkah sebelumnya', () => {
  expect(validasiPbj(dasar())).toEqual([])
  const p = dasar()
  expect(validasiPbj({ ...p, kategori: ' ' })).toContain('Kategori barang/jasa wajib diisi.')
  expect(periksaPbj({ ...p, kategori: ' ', tanggal_pemesanan: '2026-08-03' }).map((x) => x.tujuan)).toEqual(['#pbj-kategori', '#ps-tanggal'])
  expect(validasiPbj({ ...p, item: [] })).toContain('Tambahkan minimal satu barang/jasa.')
  expect(validasiPbj({ ...p, item: [{ ...p.item[0], jumlah: 0 }] })).toContain('Jumlah "Semen PCC" harus lebih dari 0.')
  expect(validasiPbj({ ...p, penyedia_terpilih: 'Z' })).toContain('Penyedia terpilih tidak ada di daftar penyedia.')
  expect(validasiPbj({ ...p, tanggal_pemesanan: '2026-08-03' })).toContain('Tanggal surat pemesanan tidak boleh sebelum tanggal perencanaan.')
  expect(validasiPbj({ ...p, tanggal_negosiasi: '2026-08-06', tanggal_pemesanan: '2026-08-05' }))
    .toContain('Tanggal surat pemesanan tidak boleh sebelum tanggal negosiasi.')
  expect(validasiPbj({ ...p, penyedia: [p.penyedia[0], { ...p.penyedia[1], nama: 'tb. agung ' }] })).toContain('Nama penyedia tidak boleh sama.')
})
