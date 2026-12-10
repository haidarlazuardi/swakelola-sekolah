import { KOLOM_TEMPLATE, parseAhsp, parseRab, parseSumberDaya } from './excel-core'
import { parseDes } from './desimal'

const SD = [...KOLOM_TEMPLATE.SUMBER_DAYA]
const AH = [...KOLOM_TEMPLATE.AHSP]
const RB = [...KOLOM_TEMPLATE.RAB]

test('judul kolom template', () => {
  expect(SD).toEqual(['Kode', 'Uraian', 'Jenis', 'Satuan', 'Harga'])
  expect(AH).toEqual(['Kode AHSP', 'Uraian', 'Satuan', 'Kode Sumber Daya', 'Koefisien'])
  expect(RB).toEqual(['Kategori', 'Menu', 'Jumlah Menu', 'Satuan Menu', 'Kode AHSP', 'Uraian', 'Satuan', 'Volume', 'Harga Lumpsum'])
})

test('parseSumberDaya: harga teks gaya Indonesia dan angka, jenis sinonim, baris kosong dilewati', () => {
  const r = parseSumberDaya([
    SD,
    ['M.01', 'Semen', 'Material', 'kg', '1.300'],
    [],
    [null, '', null, null, null],
    ['L.01', 'Pekerja', 'Tenaga Kerja', 'OH', 105000],
    ['E.01', 'Molen', 'peralatan', 'jam', '75.000,6'],
  ])
  expect(r.galat).toEqual([])
  expect(r.data).toEqual([
    { kode: 'M.01', nama: 'Semen', jenis: 'bahan', satuan: 'kg', harga: 1300n },
    { kode: 'L.01', nama: 'Pekerja', jenis: 'upah', satuan: 'OH', harga: 105000n },
    { kode: 'E.01', nama: 'Molen', jenis: 'alat', satuan: 'jam', harga: 75001n },
  ])
})

test('parseSumberDaya: galat per baris', () => {
  const r = parseSumberDaya([SD, ['M.01', 'Semen', 'besi', 'kg', 'mahal'], ['', 'Tanpa kode', 'bahan', 'kg', 1], ['M.01', 'Dobel', 'bahan', 'kg', 1]])
  expect(r.galat).toEqual([
    { baris: 2, pesan: "Jenis 'besi' tidak dikenal (bahan, upah, alat)" },
    { baris: 2, pesan: "Harga 'mahal' tidak terbaca" },
    { baris: 3, pesan: 'Kode wajib diisi' },
    { baris: 4, pesan: 'Kode M.01 ganda' },
  ])
})

test('judul kolom dikenali tanpa beda huruf besar dan spasi; kolom hilang = satu galat', () => {
  expect(parseSumberDaya([[' kode ', 'URAIAN', 'jenis', 'Satuan', 'harga'], ['A', 'B', 'bahan', 'kg', 1]]).galat).toEqual([])
  expect(parseRab([RB.filter((k) => k !== 'Volume')], new Set()).galat).toEqual([{ baris: 1, pesan: "Kolom 'Volume' tidak ditemukan" }])
})

test('parseAhsp: mengelompokkan baris per kode walau berselang-seling', () => {
  const r = parseAhsp(
    [AH, ['A.1', 'Pasangan bata', 'm2', 'M.01', '11,5'], ['A.2', 'Plester', 'm2', 'M.01', 0.25], ['A.1', '', '', 'L.01', '0,3']],
    new Set(['M.01', 'L.01']),
  )
  expect(r.galat).toEqual([])
  expect(r.data).toEqual([
    { kode: 'A.1', uraian: 'Pasangan bata', satuan: 'm2', komponen: [{ kode_sumber_daya: 'M.01', koefisien: parseDes('11,5') }, { kode_sumber_daya: 'L.01', koefisien: parseDes('0,3') }] },
    { kode: 'A.2', uraian: 'Plester', satuan: 'm2', komponen: [{ kode_sumber_daya: 'M.01', koefisien: parseDes('0,25') }] },
  ])
})

test('parseAhsp: kode sumber daya tak dikenal, koefisien salah, komponen ganda', () => {
  const r = parseAhsp(
    [AH, ['A.1', 'X', 'm2', 'M.01', '0'], ['A.1', '', '', 'X.99', '1'], ['A.1', '', '', 'L.01', '1'], ['A.1', '', '', 'L.01', '2']],
    new Set(['M.01', 'L.01']),
  )
  expect(r.galat).toEqual([
    { baris: 2, pesan: "Koefisien '0' harus angka lebih dari 0" },
    { baris: 3, pesan: 'Kode sumber daya X.99 tidak ada di pustaka' },
    { baris: 5, pesan: 'Sumber daya L.01 ganda di AHSP A.1' },
  ])
})

test('parseRab: menu dan item, kategori sinonim, lumpsum', () => {
  const r = parseRab(
    [
      RB,
      ['Persiapan', 'Pekerjaan persiapan', 1, 'LS', '', 'Papan informasi', 'set', 1, '1.200.000'],
      ['Rehab', 'Ruang Kelas', 2, 'Ruang', 'A.1', 'Pasangan bata', 'm2', '12,5', ''],
      ['Rehab', 'Ruang Kelas', 2, 'Ruang', 'A.2', 'Plester', 'm2', 25, null],
      ['bangun baru', 'Toilet', 1, 'Unit', 'A.1', 'Pasangan bata', 'm2', 8, null],
    ],
    new Set(['A.1', 'A.2']),
  )
  expect(r.galat).toEqual([])
  expect(r.data.menu).toEqual([
    { kategori: 'persiapan', nama: 'Pekerjaan persiapan', jumlah: 1, satuan: 'LS' },
    { kategori: 'rehabilitasi', nama: 'Ruang Kelas', jumlah: 2, satuan: 'Ruang' },
    { kategori: 'bangun_baru', nama: 'Toilet', jumlah: 1, satuan: 'Unit' },
  ])
  expect(r.data.item.map((i) => [i.menuIndex, i.kode_ahsp, i.harga_manual])).toEqual([
    [0, null, 1200000n], [1, 'A.1', null], [1, 'A.2', null], [2, 'A.1', null],
  ])
  expect(r.data.item[1].volume).toBe(parseDes('12,5'))
})

test('parseRab: galat AHSP dan lumpsum', () => {
  const r = parseRab(
    [RB, ['Rehab', 'Kelas', 1, 'Ruang', 'A.1', 'X', 'm2', 1, 5000], ['Rehab', 'Kelas', 1, 'Ruang', 'Z.9', 'Y', 'm2', 1, ''], ['Rehab', 'Kelas', 1, 'Ruang', '', 'Z', 'ls', 1, ''], ['Atap', 'Kelas', 1, 'Ruang', 'A.1', 'X', 'm2', '1,2,3', '']],
    new Set(['A.1']),
  )
  expect(r.galat).toEqual([
    { baris: 2, pesan: 'Isi Kode AHSP atau Harga Lumpsum, tidak keduanya' },
    { baris: 3, pesan: 'Kode AHSP Z.9 tidak ada di pustaka' },
    { baris: 4, pesan: 'Baris tanpa Kode AHSP wajib punya Harga Lumpsum' },
    { baris: 5, pesan: "Kategori 'Atap' tidak dikenal (persiapan, bangun baru, rehabilitasi, perabot)" },
    { baris: 5, pesan: "Volume '1,2,3' tidak terbaca" },
  ])
})

test('parseRab: Jumlah/Satuan Menu berbeda untuk menu yang sama jadi galat per baris', () => {
  const r = parseRab(
    [RB, ['Rehab', 'Kelas', 2, 'Ruang', '', 'Papan', 'ls', 1, 1000], ['Rehab', 'Kelas', 3, 'Ruang', '', 'Bowplank', 'ls', 1, 1000], ['Rehab', 'Kelas', 2, 'Unit', '', 'Pagar', 'ls', 1, 1000]],
    new Set(),
  )
  expect(r.galat).toEqual([
    { baris: 3, pesan: 'Jumlah/Satuan Menu berbeda dengan baris sebelumnya untuk menu ini' },
    { baris: 4, pesan: 'Jumlah/Satuan Menu berbeda dengan baris sebelumnya untuk menu ini' },
  ])
})

test('parseSumberDaya: Uraian dan Satuan wajib', () => {
  const r = parseSumberDaya([SD, ['M.01', '', 'bahan', 'kg', 1000], ['M.02', 'Pasir', 'bahan', '', 1000]])
  expect(r.galat).toEqual([
    { baris: 2, pesan: 'Uraian wajib diisi' },
    { baris: 3, pesan: 'Satuan wajib diisi' },
  ])
})

test('angka raksasa jadi galat per baris, tidak menggagalkan seluruh file', () => {
  const r = parseSumberDaya([SD, ['M.01', 'Semen', 'bahan', 'kg', 1e21], ['M.02', 'Pasir', 'bahan', 'm3', 270000]])
  expect(r.galat).toEqual([{ baris: 2, pesan: "Harga '1e+21' tidak terbaca" }])
  expect(r.data).toHaveLength(1)
})
