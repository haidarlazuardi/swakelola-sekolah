// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db, pengawas: string, perencana: string, luar: string, p: string, item: string
const one = async <T>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T
const isi = (o: Record<string, unknown> = {}, mulai = '2026-08-03') => JSON.stringify({ proyek_id: p, mulai, isi: [{ rab_item_id: item, tanggal: '2026-08-08', volume: '30', dibagi: false, ...o }] })
const semua = () => db.admin(`select mulai::text, tanggal::text, volume::float v, dibagi from volume_minggu order by mulai`)

beforeEach(async () => {
  db = await buatDb()
  const kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  pengawas = await db.buatPengguna({ kantor, nama: 'Pengawas' })
  perencana = await db.buatPengguna({ kantor, nama: 'Perencana' })
  luar = await db.buatPengguna({ kantor, nama: 'Luar' })
  p = (await one<{ id: string }>(db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan, tanggal_mulai, durasi_hari) values ($1, 'SDN', '20311677', 'SD', 2026, 1, '2026-08-03', 120) returning id`, [kantor]))).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana'), ($1, $3, 'pengawas')`, [p, perencana, pengawas])
  const m = (await one<{ id: string }>(db.admin(`insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 1, 'rehabilitasi', 'Kelas') returning id`, [p]))).id
  item = (await one<{ id: string }>(db.admin(`insert into rab_item (proyek_id, menu_id, urutan, uraian, satuan, volume, harga_manual) values ($1, $2, 1, 'Bata', 'm2', 100, 1000) returning id`, [p, m]))).id
  await db.admin(`update proyek set status_rab = 'disahkan'`)
}, 30_000)

test('pengawas menyimpan, mengganti, lalu menghapus total; harian tidak berubah', async () => {
  await db.sebagai(pengawas, `select simpan_harian($1)`, [JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', proyek_id: p, tanggal: '2026-08-05', kegiatan: [{ rab_item_id: item, volume: '12.5' }] })])
  await db.sebagai(pengawas, `select simpan_volume_minggu($1)`, [isi()])
  await db.sebagai(pengawas, `select simpan_volume_minggu($1)`, [isi({ volume: '35', tanggal: '2026-08-07' })])
  expect(await semua()).toEqual([{ mulai: '2026-08-03', tanggal: '2026-08-07', v: 35, dibagi: false }])
  await db.sebagai(pengawas, `select simpan_volume_minggu($1)`, [isi({ volume: null })])
  expect(await semua()).toEqual([])
  expect(await db.admin(`select volume::float v from harian_kegiatan`)).toEqual([{ v: 12.5 }])
  expect((await db.admin(`select aksi from riwayat where tabel = 'volume_minggu'`)).length).toBe(3)
})

test('perencana dan orang luar ditolak; orang luar tidak bisa melihat', async () => {
  for (const u of [perencana, luar]) await expect(db.sebagai(u, `select simpan_volume_minggu($1)`, [isi()])).rejects.toThrow(/Hanya Pengawas/)
  await db.sebagai(pengawas, `select simpan_volume_minggu($1)`, [isi()])
  expect(await db.sebagai(luar, `select * from volume_minggu`)).toEqual([])
  await expect(db.sebagai(perencana, `insert into volume_minggu (proyek_id, rab_item_id, mulai, tanggal, volume) values ($1, $2, '2026-08-10', '2026-08-10', 1)`, [p, item])).rejects.toThrow(/row-level/)
})

test('RAB draf, tanggal belum tiba, dan sebelum mulai ditolak', async () => {
  await expect(db.sebagai(pengawas, `select simpan_volume_minggu($1)`, [isi({ tanggal: '2099-08-05' }, '2099-08-03')])).rejects.toThrow(/belum tiba/)
  await expect(db.sebagai(pengawas, `select simpan_volume_minggu($1)`, [isi({ tanggal: '2026-07-28' }, '2026-07-27')])).rejects.toThrow(/sebelum tanggal mulai/)
  await db.admin(`update proyek set status_rab = 'draf'`)
  await expect(db.sebagai(pengawas, `select simpan_volume_minggu($1)`, [isi()])).rejects.toThrow(/RAB belum dikunci/)
})

test('minggu bertumpuk setelah tanggal mulai diganti: total lama digantikan, bukan dobel', async () => {
  await db.sebagai(pengawas, `select simpan_volume_minggu($1)`, [isi()])
  await db.sebagai(pengawas, `select simpan_volume_minggu($1)`, [isi({ volume: '40' }, '2026-08-05')])
  expect(await semua()).toEqual([{ mulai: '2026-08-05', tanggal: '2026-08-08', v: 40, dibagi: false }])
})

test('total mingguan berarti lapangan sudah mulai, dan hapus proyek tetap jalan', async () => {
  await db.sebagai(pengawas, `select simpan_volume_minggu($1)`, [isi()])
  expect(await db.admin(`select app.lapangan_mulai($1) x`, [p])).toEqual([{ x: true }])
  await db.admin(`delete from proyek where id = $1`, [p])
  expect(await semua()).toEqual([])
})
