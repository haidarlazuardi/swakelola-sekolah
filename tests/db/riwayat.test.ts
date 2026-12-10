// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db
let kantor: string, tl: string, perencana: string, perencana2: string
let p1: string, p2: string, menu: string, item: string

const one = async <T = Record<string, unknown>>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T
const riwayat = (tabel: string) =>
  db.admin(`select aksi, oleh, proyek_id, kantor_id, jabatan_saat_input, data_lama, data_baru from riwayat where tabel = $1 order by id`, [tabel])

beforeEach(async () => {
  db = await buatDb()
  kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  tl = await db.buatPengguna({ kantor, nama: 'TL', teamLeader: true })
  perencana = await db.buatPengguna({ kantor, nama: 'Perencana' })
  perencana2 = await db.buatPengguna({ kantor, nama: 'Perencana Dua' })
  const buat = async (n: string) => (await one<{ id: string }>(db.admin(
    `insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, $2, '20311677', 'SD', 2026, 1) returning id`, [kantor, n]))).id
  p1 = await buat('SDN 1')
  p2 = await buat('SDN 2')
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana'), ($1, $2, 'pengawas'), ($3, $4, 'perencana')`, [p1, perencana, p2, perencana2])
  await db.admin(`insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, 'Bogor', 2026)`, [p1])
  menu = (await one<{ id: string }>(db.sebagai(perencana, `insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 1, 'persiapan', 'Persiapan') returning id`, [p1]))).id
  item = (await one<{ id: string }>(db.sebagai(perencana,
    `insert into rab_item (proyek_id, menu_id, urutan, uraian, satuan, volume, harga_manual) values ($1, $2, 1, 'Papan', 'set', 12.5, 1000) returning id`, [p1, menu]))).id
}, 60_000)

test('ubah volume tercatat hanya kolom volume, dengan pengguna dan jabatan saat input', async () => {
  await db.sebagai(perencana, `update rab_item set volume = 15 where id = $1`, [item])
  const r = (await riwayat('rab_item')).at(-1)!
  expect(r).toMatchObject({ aksi: 'ubah', oleh: perencana, proyek_id: p1, kantor_id: kantor })
  expect(r.data_lama).toEqual({ volume: 12.5 })
  expect(r.data_baru).toEqual({ volume: 15 })
  expect([...(r.jabatan_saat_input as string[])].sort()).toEqual(['pengawas', 'perencana'])
})

test('tambah tercatat dengan data baru lengkap', async () => {
  const r = (await riwayat('rab_item'))[0]
  expect(r.aksi).toBe('tambah')
  expect((r.data_baru as Record<string, unknown>).uraian).toBe('Papan')
  expect(r.data_lama).toBeNull()
})

test('sahkan_rab tetap berhasil dan perubahan status tercatat dengan jabatan team_leader', async () => {
  await db.sebagai(tl, 'select sahkan_rab($1)', [p1])
  const r = (await riwayat('proyek')).at(-1)!
  expect(r.data_baru).toEqual({ status_rab: 'disahkan' })
  expect(r.jabatan_saat_input).toEqual(['team_leader'])
})

test('update tanpa perubahan tidak dicatat', async () => {
  const sebelum = (await riwayat('rab_item')).length
  await db.sebagai(perencana, `update rab_item set volume = volume where id = $1`, [item])
  expect(await riwayat('rab_item')).toHaveLength(sebelum)
})

test('hapus menu mencatat menu dan item yang ikut terhapus', async () => {
  await db.sebagai(perencana, `delete from rab_menu where id = $1`, [menu])
  expect((await riwayat('rab_menu')).at(-1)!.aksi).toBe('hapus')
  const h = (await riwayat('rab_item')).at(-1)!
  expect(h.aksi).toBe('hapus')
  expect((h.data_lama as Record<string, unknown>).uraian).toBe('Papan')
})

test('menghapus proyek tetap bisa dan riwayatnya tetap tersimpan', async () => {
  await db.sebagai(tl, 'delete from proyek where id = $1', [p1])
  const r = await db.admin(`select count(*)::int as n from riwayat where proyek_id = $1 and aksi = 'hapus'`, [p1])
  expect((r[0].n as number)).toBeGreaterThan(0)
})

test('anggota proyek lain tidak melihat riwayat proyek; anggota sendiri dan TL melihat', async () => {
  expect(await db.sebagai(perencana2, 'select id from riwayat where proyek_id = $1', [p1])).toHaveLength(0)
  expect((await db.sebagai(perencana, 'select id from riwayat where proyek_id = $1', [p1])).length).toBeGreaterThan(0)
  expect((await db.sebagai(tl, 'select id from riwayat where proyek_id = $1', [p1])).length).toBeGreaterThan(0)
})

test('klien tidak bisa menulis riwayat', async () => {
  await expect(db.sebagai(tl, `insert into riwayat (tabel, baris_id, aksi) values ('x', 'y', 'tambah')`)).rejects.toThrow(/permission denied/)
  await expect(db.sebagai(tl, `delete from riwayat`)).rejects.toThrow(/permission denied/)
  await expect(db.sebagai(tl, `update riwayat set aksi = 'hapus'`)).rejects.toThrow(/permission denied/)
})

test('pustaka (tanpa proyek) tercatat dengan kantor dan baris_id kunci gabungan', async () => {
  const sd = (await one<{ id: string }>(db.sebagai(tl, `insert into sumber_daya (kantor_id, kode, nama, jenis, satuan) values ($1, 'M.01', 'Semen', 'bahan', 'kg') returning id`, [kantor]))).id
  await db.sebagai(tl, `insert into harga_dasar (sumber_daya_id, daerah, tahun, harga) values ($1, 'Bogor', 2026, 1300)`, [sd])
  const r = await one<{ baris_id: string; kantor_id: string; proyek_id: string | null }>(
    db.admin(`select baris_id, kantor_id, proyek_id from riwayat where tabel = 'harga_dasar'`))
  expect(r).toEqual({ baris_id: `${sd}|Bogor|2026`, kantor_id: kantor, proyek_id: null })
})
