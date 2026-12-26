import { dariBaru } from './jadwal-core'
import { kurvaRencana } from './progres-core'
import { orangHariItem, rapikanPorsi, tahapItem, usulanJadwal, type ItemUsulan } from './usulan-jadwal-core'

type Baris = [uraian: string, kelompok: string, orangHari: number | null, nilai: number]
/** Satu ruang kelas baru; orang-hari dan harga dibulatkan dari RAB nyata (total ±Rp240 juta). */
const KELAS: Baris[] = [
  ['Biaya K3', 'Pekerjaan persiapan', null, 1.5],
  ['Pengukuran & Pemasangan Bouwplank', 'Pekerjaan persiapan', 5, 1.5],
  ['Galian Tanah Biasa', 'Pekerjaan galian dan urugan', 15, 2.4],
  ['Urugan Kembali Galian Tanah', 'Pekerjaan galian dan urugan', 6, 1],
  ['Pondasi Batu Belah 1PC : 5PS', 'Pekerjaan struktur › Pondasi Batu Kali', 30, 15],
  ['Pembesian Besi Polos', 'Pekerjaan struktur › Sloof Ukr. (S 15/20)', 10, 6],
  ['Beton Mutu K-225', 'Pekerjaan struktur › Sloof Ukr. (S 15/20)', 8, 6],
  ['Bekisting Kolom', 'Pekerjaan struktur › Kolom Ukr. (K1 15/15)', 25, 14],
  ['Bekisting Balok', 'Pekerjaan struktur › Ring Balok Ukr. (R 15/20)', 30, 17],
  ['Bata Merah tebal 1/2 Bata', 'Pekerjaan pasangan', 45, 20],
  ['Kuda - Kuda Baja Ringan', 'Pekerjaan atap dan plafond', 30, 20],
  ['Atap Bitumen', 'Pekerjaan atap dan plafond', 25, 25],
  ['Instalasi Titik Lampu', 'Pekerjaan instalasi listrik', 6, 4],
  ['Plesteran 1PC : 5PS', 'Pekerjaan pasangan', 60, 14],
  ['Acian', 'Pekerjaan pasangan', 45, 10],
  ['Rangka Plafond Hollow', 'Pekerjaan atap dan plafond', 15, 7],
  ['Plafond PVC', 'Pekerjaan atap dan plafond', 10, 19],
  ['Lantai Granite 60x60', 'Pekerjaan pasangan', 25, 18],
  ['Kusen Pintu Jendela', 'Pekerjaan kusen', 15, 22],
  ['Cat Dinding Interior', 'Pekerjaan pasangan', 25, 9],
  ['Lampu SL 18 watt', 'Pekerjaan instalasi listrik', 2, 2],
]
const buat = (baris: Baris[], menu = 1): ItemUsulan[] => baris.map(([uraian, kelompok, orangHari, juta], i) => ({
  id: `${menu}-${uraian}`, menuId: `m${menu}`, menuUrutan: menu, urutan: i, uraian, kelompok, kategori: 'bangun_baru', orangHari, nilai: juta * 1e6,
}))
const kurva = (item: ItemUsulan[], n: number) => {
  const total = item.reduce((s, i) => s + i.nilai, 0)
  return kurvaRencana(item.map((i) => ({ id: i.id, bobot: (i.nilai / total) * 100 })), usulanJadwal(item, n).jadwal.map(dariBaru), n)
}

test('tahap dikenali dari uraian, lalu dari judul terdalam', () => {
  const t = (uraian: string, kelompok = '', kategori: ItemUsulan['kategori'] = 'rehabilitasi') => tahapItem({ uraian, kelompok, kategori })
  expect(t('Pembesian Besi Polos', 'Pekerjaan beton › Sloof Ukr. 15x20 Cm')).toBe('sloof')
  expect(t('Beton Mutu K-225', 'Pekerjaan beton › Ring Balok Ukr. 15x20 Cm')).toBe('balok')
  expect(t('Beton Cor K300', 'Pekerjaan beton')).toBe('kolom')
  expect(t('Rangka Plafond Hollow', 'Pekerjaan atap')).toBe('rangka_plafon')
  expect(t('Listplank GRC', 'Pekerjaan atap')).toBe('atap')
  expect(t('Cat Plafond 2 Lapis', 'Pekerjaan atap')).toBe('cat')
  expect(t('Folding Gate fin. Cat', 'Pekerjaan kusen')).toBe('kusen')
  expect(t('Bongkar plafon')).toBe('bongkar')
  expect(t('Instalasi Titik Lampu', 'Pekerjaan listrik')).toBe('instalasi')
  expect(t('Penyambungan Kembali Instalasi Listrik')).toBe('pasang')
  expect(t('Pembersihan Lokasi Setelah Pekerjaan Selesai')).toBe('akhir')
  expect(t('Meja Guru', '', 'perabot')).toBe('perabot')
  expect(t('Sesuatu')).toBe('lain')
})

test('urutan kerja mengikuti lapangan walau urutan di RAB terbalik', () => {
  const u = usulanJadwal(buat([...KELAS].reverse()), 12)
  const per = new Map(u.jadwal.map((j) => [j.rab_item_id.slice(2), j.minggu]))
  const mulai = (x: string) => per.get(x)![0]
  const urut = ['Galian Tanah Biasa', 'Bekisting Kolom', 'Kuda - Kuda Baja Ringan', 'Plesteran 1PC : 5PS', 'Cat Dinding Interior']
  for (let i = 1; i < urut.length; i++) expect(mulai(urut[i])).toBeGreaterThan(mulai(urut[i - 1]))
  expect(mulai('Lampu SL 18 watt')).toBeGreaterThanOrEqual(mulai('Cat Dinding Interior'))
  expect(per.get('Biaya K3')).toHaveLength(12)
  expect(u.mingguWajar).toBeNull()
  expect(u.ditaksir).toBe(0)
})

test('kurva berbentuk S dan dekat dengan jadwal yang disusun tim sendiri untuk satu ruang kelas 12 minggu', () => {
  // Jadwal pelaksanaan RKB dari Excel tim (kumulatif %)
  const tim = [4.3, 10.4, 16.5, 29.4, 42.2, 50.2, 58.1, 66, 80.7, 90.7, 100, 100]
  const k = kurva(buat(KELAS), 12)
  k.forEach((v, i) => expect(Math.abs(v - tim[i]), `minggu ${i + 1}: ${v}`).toBeLessThan(20))
  expect(k[0]).toBeLessThan(100 / 12)
  expect(k[11] - k[10]).toBeLessThan(100 / 12)
  expect(k[11]).toBeCloseTo(100, 1)
})

test('lama kerja mengikuti orang-hari, bukan harga', () => {
  const u = usulanJadwal(buat([['Galian tanah', '', 60, 1], ['Pasang genteng', '', 5, 100]]), 8)
  expect(u.jadwal[0].minggu.length).toBeGreaterThan(u.jadwal[1].minggu.length)
})

test('beberapa bangunan dikerjakan bersamaan dan tenaga per minggu wajar', () => {
  const u = usulanJadwal([1, 2, 3].flatMap((m) => buat(KELAS, m)), 16)
  const m = (id: string) => u.jadwal.find((j) => j.rab_item_id === id)!.minggu
  expect(m('3-Galian Tanah Biasa')[0]).toBeLessThan(m('1-Cat Dinding Interior')[0])
  expect(Math.max(...u.orangPerMinggu)).toBeLessThan((u.orangHari / (16 * 6)) * 2)
  expect(u.orangPerMinggu.reduce((s, x) => s + x * 6, 0)).toBeCloseTo(u.orangHari, 3)
})

test.each([1, 2, 3, 4, 8, 17, 30, 52])('durasi %i minggu: semua item terjadwal di dalam durasi, porsi 100%%', (n) => {
  const item = [...buat(KELAS), ...buat([['Meja guru', '', null, 5], ['Volume nol', '', null, 0], ['Mobilisasi dan demobilisasi', '', null, 1]], 2)]
  const u = usulanJadwal(item, n)
  expect(u.jadwal.map((j) => j.rab_item_id)).toEqual(item.map((i) => i.id))
  for (const j of u.jadwal) {
    expect(j.minggu.length).toBeGreaterThan(0)
    expect(Math.min(...j.minggu)).toBeGreaterThanOrEqual(1)
    expect(Math.max(...j.minggu)).toBeLessThanOrEqual(n)
    if (j.porsi) { expect(j.porsi).toHaveLength(j.minggu.length); expect(j.porsi.reduce((s, x) => s + x, 0)).toBe(100); expect(Math.min(...j.porsi)).toBeGreaterThan(0) }
  }
  if (n <= 4) expect(u.mingguWajar).toBeGreaterThan(n)
  if (n >= 17) expect(u.mingguWajar).toBeNull()
})

test('RAB kosong atau hanya perabot tidak galat', () => {
  expect(usulanJadwal([], 10).jadwal).toEqual([])
  expect(usulanJadwal(buat([['Kursi siswa', '', null, 5]]), 10).jadwal[0].minggu).toEqual([9, 10])
})

test('porsi: potongan kecil digabung, hampir sama jadi rata', () => {
  expect(rapikanPorsi('a', [0, 0.05, 0.6, 0.35])).toEqual({ rab_item_id: 'a', minggu: [3, 4], porsi: [65, 35] })
  expect(rapikanPorsi('a', [0.52, 0.48])).toEqual({ rab_item_id: 'a', minggu: [1, 2], porsi: null })
})

test('orang-hari = koefisien upah × volume; upah per jam dibagi 7', () => {
  const k = (jenis: string, satuan: string, koefisien: string) => ({ rab_item_id: 'a', jenis, satuan, koefisien })
  expect(orangHariItem([{ id: 'a', volume: 10 }, { id: 'b', volume: 1 }], [k('upah', 'OH', '0.3'), k('upah', 'Jam', '1.4'), k('bahan', 'kg', '9')])).toEqual(new Map([['a', 5]]))
})
