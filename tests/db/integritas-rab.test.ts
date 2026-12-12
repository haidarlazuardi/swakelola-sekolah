// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db
let kantor: string, perencana: string, p1: string, menu: string, menu2: string, i1: string, i2: string, ahspKosong: string

const one = async <T = Record<string, unknown>>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T
const item = async (m: string, urutan: number, uraian: string) => (await one<{ id: string }>(db.sebagai(perencana,
  `insert into rab_item (proyek_id, menu_id, urutan, uraian, satuan, volume, harga_manual) values ($1, $2, $3, $4, 'set', 1, 1000) returning id`,
  [p1, m, urutan, uraian]))).id

beforeEach(async () => {
  db = await buatDb()
  kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  perencana = await db.buatPengguna({ kantor, nama: 'Perencana' })
  p1 = (await one<{ id: string }>(db.admin(
    `insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN 1', '20311677', 'SD', 2026, 1) returning id`, [kantor]))).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana')`, [p1, perencana])
  await db.admin(`insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, 'Bogor', 2026)`, [p1])
  menu = (await one<{ id: string }>(db.sebagai(perencana, `insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 1, 'persiapan', 'Persiapan') returning id`, [p1]))).id
  menu2 = (await one<{ id: string }>(db.sebagai(perencana, `insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 2, 'perabot', 'Perabot') returning id`, [p1]))).id
  i1 = await item(menu, 1, 'Papan')
  i2 = await item(menu, 2, 'Bowplank')
  ahspKosong = (await one<{ id: string }>(db.admin(`insert into ahsp (kantor_id, kode, uraian, satuan) values ($1, 'A.0', 'Kosong', 'm2') returning id`, [kantor]))).id
}, 60_000)

test('menulis baris RAB pada RAB yang sudah disahkan ditolak, bahkan tanpa RLS', async () => {
  await db.sebagai(perencana, 'select sahkan_rab($1)', [p1])
  await expect(db.admin(`insert into rab_item (proyek_id, menu_id, urutan, uraian, satuan, volume, harga_manual) values ($1, $2, 9, 'X', 'set', 1, 1)`, [p1, menu]))
    .rejects.toThrow(/RAB sudah disahkan/)
  await expect(db.admin(`update rab_menu set nama = 'Y' where id = $1`, [menu])).rejects.toThrow(/RAB sudah disahkan/)
  await expect(db.admin(`update rab_pengaturan set tahun = 2027 where proyek_id = $1`, [p1])).rejects.toThrow(/RAB sudah disahkan/)
})

test('proyek yang RAB-nya disahkan tetap bisa dihapus (hapus berantai)', async () => {
  await db.sebagai(perencana, 'select sahkan_rab($1)', [p1])
  await db.admin('delete from proyek where id = $1', [p1])
  expect(await db.admin('select id from rab_item where proyek_id = $1', [p1])).toHaveLength(0)
})

test('buka kembali lalu ubah tetap bisa', async () => {
  await db.sebagai(perencana, 'select sahkan_rab($1)', [p1])
  await db.admin(`update proyek set status_rab = 'draf' where id = $1`, [p1])
  expect(await db.sebagai(perencana, `update rab_item set volume = 2 where id = $1 returning id`, [i1])).toHaveLength(1)
})

test('sahkan menolak baris dengan AHSP tanpa komponen', async () => {
  await db.sebagai(perencana,
    `insert into rab_item (proyek_id, menu_id, urutan, ahsp_id, uraian, satuan, volume) values ($1, $2, 3, $3, 'Kosong', 'm2', 1)`, [p1, menu, ahspKosong])
  await expect(db.sebagai(perencana, 'select sahkan_rab($1)', [p1])).rejects.toThrow(/AHSP tanpa komponen: A\.0/)
})

test('impor_ahsp menolak AHSP tanpa komponen', async () => {
  const tl = await db.buatPengguna({ kantor, nama: 'TL', teamLeader: true })
  await expect(db.sebagai(tl, `select impor_ahsp('[{"kode":"B.1","uraian":"B","satuan":"m2","komponen":[]}]'::jsonb, (select id from pustaka where jenis = 'custom'))`))
    .rejects.toThrow(/AHSP B\.1 tidak punya komponen/)
})

test('tukar_urutan menukar dua baris sekaligus dan menolak baris beda menu', async () => {
  await db.sebagai(perencana, `select tukar_urutan('rab_item', $1, $2)`, [i1, i2])
  const r = await db.admin('select id, urutan from rab_item where id in ($1, $2) order by urutan', [i1, i2])
  expect(r.map((x) => x.id)).toEqual([i2, i1])
  const i3 = await item(menu2, 1, 'Meja')
  await expect(db.sebagai(perencana, `select tukar_urutan('rab_item', $1, $2)`, [i1, i3])).rejects.toThrow(/tidak dalam kelompok yang sama/)
  await db.sebagai(perencana, `select tukar_urutan('rab_menu', $1, $2)`, [menu, menu2])
  const m = await db.admin('select id from rab_menu where proyek_id = $1 order by urutan', [p1])
  expect(m.map((x) => x.id)).toEqual([menu2, menu])
})

test('tukar_urutan menolak pengguna tanpa hak', async () => {
  const lain = await db.buatPengguna({ kantor, nama: 'Lain' })
  await expect(db.sebagai(lain, `select tukar_urutan('rab_item', $1, $2)`, [i1, i2])).rejects.toThrow(/tidak ditemukan atau Anda tidak berhak/)
})
