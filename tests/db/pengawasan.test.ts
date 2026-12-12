// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db, kantor: string, perencana: string, pengawas: string, luar: string, p: string, p2: string, item: string, itemLain: string
const one = async <T>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T
const buatProyek = async (npsn: string) =>
  (await one<{ id: string }>(db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan, tanggal_mulai, durasi_hari) values ($1, 'SDN', $2, 'SD', 2026, 1, '2026-08-03', 120) returning id`, [kantor, npsn]))).id
const buatItem = async (proyek: string) => {
  const m = (await one<{ id: string }>(db.admin(`insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 1, 'rehabilitasi', 'Kelas') returning id`, [proyek]))).id
  return (await one<{ id: string }>(db.admin(`insert into rab_item (proyek_id, menu_id, urutan, uraian, satuan, volume, harga_manual) values ($1, $2, 1, 'Bata', 'm2', 100, 1000) returning id`, [proyek, m]))).id
}

beforeEach(async () => {
  db = await buatDb()
  kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  perencana = await db.buatPengguna({ kantor, nama: 'Perencana' })
  pengawas = await db.buatPengguna({ kantor, nama: 'Pengawas' })
  luar = await db.buatPengguna({ kantor, nama: 'Luar' })
  p = await buatProyek('20311677')
  p2 = await buatProyek('20311678')
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana'), ($1, $3, 'pengawas'), ($4, $5, 'pengawas')`, [p, perencana, pengawas, p2, luar])
  item = await buatItem(p)
  itemLain = await buatItem(p2)
}, 30_000)

const harian = (o: Record<string, unknown> = {}) => JSON.stringify({
  id: '11111111-1111-4111-8111-111111111111', proyek_id: p, tanggal: '2026-08-05', cuaca_pagi: 'cerah', cuaca_siang: 'hujan',
  catatan: 'Pemasangan bata lantai 1', tenaga: [{ jenis: 'pekerja', jumlah: 6 }, { jenis: 'tukang', jumlah: 3 }, { jenis: 'mandor', jumlah: 0 }],
  alat: [{ nama: 'Molen', jumlah: 1 }], material: [{ nama: 'Semen', satuan: 'zak', volume: '40' }],
  kegiatan: [{ rab_item_id: item, volume: '12.5' }], ...o,
})

test('perencana mengatur jadwal item; pengawas tidak bisa', async () => {
  await db.sebagai(perencana, `insert into jadwal_item (proyek_id, rab_item_id, minggu_mulai, minggu_selesai) values ($1, $2, 2, 5)`, [p, item])
  await expect(db.sebagai(pengawas, `update jadwal_item set minggu_selesai = 9`)).resolves.toEqual([])
  expect(await db.admin(`select minggu_selesai from jadwal_item`)).toEqual([{ minggu_selesai: 5 }])
})

test('jadwal minggu selesai sebelum minggu mulai ditolak', async () => {
  await expect(db.sebagai(perencana, `insert into jadwal_item (proyek_id, rab_item_id, minggu_mulai, minggu_selesai) values ($1, $2, 5, 2)`, [p, item])).rejects.toThrow(/jadwal_urut/)
})

test('pengawas menyimpan laporan harian lengkap dalam satu panggilan; tenaga 0 tidak disimpan', async () => {
  await db.sebagai(pengawas, `select simpan_harian($1)`, [harian()])
  expect(await db.admin(`select jenis, jumlah from harian_tenaga order by jenis`)).toEqual([{ jenis: 'pekerja', jumlah: 6 }, { jenis: 'tukang', jumlah: 3 }])
  expect(await db.admin(`select volume::text v from harian_kegiatan`)).toEqual([{ v: '12.5000' }])
  expect(await db.admin(`select nama from harian_alat`)).toEqual([{ nama: 'Molen' }])
})

test('kirim ulang dari antrean (id sama) tidak menggandakan; tanggal sama dengan id lain memperbarui laporan yang ada', async () => {
  await db.sebagai(pengawas, `select simpan_harian($1)`, [harian()])
  await db.sebagai(pengawas, `select simpan_harian($1)`, [harian()])
  await db.sebagai(pengawas, `select simpan_harian($1)`, [harian({ id: '22222222-2222-4222-8222-222222222222', catatan: 'Revisi' })])
  expect(await db.admin(`select catatan from laporan_harian`)).toEqual([{ catatan: 'Revisi' }])
  expect(await db.admin(`select count(*)::int n from harian_kegiatan`)).toEqual([{ n: 1 }])
})

test('perencana tidak bisa menulis laporan harian', async () => {
  await expect(db.sebagai(perencana, `select simpan_harian($1)`, [harian()])).rejects.toThrow(/row-level security/)
})

test('kegiatan memakai item RAB proyek lain ditolak', async () => {
  await expect(db.sebagai(pengawas, `select simpan_harian($1)`, [harian({ kegiatan: [{ rab_item_id: itemLain, volume: '1' }] })])).rejects.toThrow(/foreign key/)
})

test('pengawas proyek lain tidak melihat laporan harian proyek ini', async () => {
  await db.sebagai(pengawas, `select simpan_harian($1)`, [harian()])
  expect(await db.sebagai(luar, `select id from laporan_harian`)).toEqual([])
  expect(await db.sebagai(perencana, `select id from laporan_harian`)).toHaveLength(1)
})

test('pengawas mengisi MC 0% beserta volume per item', async () => {
  await db.sebagai(pengawas, `insert into mc0 (proyek_id, tanggal, nomor) values ($1, '2026-08-10', 'BA/MC0/01')`, [p])
  await db.sebagai(pengawas, `insert into mc0_item (proyek_id, rab_item_id, volume) values ($1, $2, 104.5)`, [p, item])
  expect(await db.admin(`select volume::text v from mc0_item`)).toEqual([{ v: '104.5000' }])
  await expect(db.sebagai(perencana, `insert into mc0_item (proyek_id, rab_item_id, volume) values ($1, $2, 1)`, [p, item])).rejects.toThrow(/row-level security|duplicate/)
})
