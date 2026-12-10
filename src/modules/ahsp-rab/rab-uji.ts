// Data contoh untuk tes komponen RAB (AHSP pasangan bata, total Rp 1.573.563 untuk 12,5 m2).
const BATA: [string, string, string, number][] = [
  ['M.BATA', 'bahan', '70', 750], ['M.SEMEN', 'bahan', '11.5', 1300], ['M.PASIR', 'bahan', '0.043', 270000],
  ['L.PEKERJA', 'upah', '0.3', 105000], ['L.TUKANG', 'upah', '0.1', 120000],
  ['L.KEPALA', 'upah', '0.01', 130000], ['L.MANDOR', 'upah', '0.015', 135000],
]

export function dataRabContoh(o: { volume?: string; tanpaHarga?: string; pengaturan?: boolean; status?: 'draf' | 'disahkan'; lumpsum?: boolean } = {}) {
  return {
    proyek: { id: 'p1', nama_sekolah: 'SDN 1 Merdeka', status_rab: o.status ?? 'draf' },
    pengaturan: o.pengaturan === false ? null : { proyek_id: 'p1', daerah: 'Wonogiri', tahun: 2026 },
    menu: [{ id: 'm1', proyek_id: 'p1', urutan: 1, kategori: 'rehabilitasi', nama: 'Ruang Kelas', jumlah: 2, satuan: 'Ruang', dibuat_oleh: null }],
    item: [
      { id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: 'a1', uraian: 'Pasangan bata', satuan: 'm2', volume: o.volume ?? '12.5', harga_manual: null, dibuat_oleh: null },
      ...(o.lumpsum ? [{ id: 'i2', proyek_id: 'p1', menu_id: 'm1', urutan: 2, ahsp_id: null, uraian: 'Papan informasi', satuan: 'set', volume: '1', harga_manual: 1200000, dibuat_oleh: null }] : []),
    ],
    komponen: BATA.map(([kode, jenis, koef, harga]) => ({
      proyek_id: 'p1', rab_item_id: 'i1', sumber_daya_id: kode, kode, nama: kode, jenis,
      satuan: jenis === 'upah' ? 'OH' : kode === 'M.PASIR' ? 'm3' : kode === 'M.SEMEN' ? 'kg' : 'bh',
      koefisien: koef, harga: kode === o.tanpaHarga ? null : harga, sumber: o.status === 'disahkan' ? 'beku' : 'pustaka',
    })),
  }
}
