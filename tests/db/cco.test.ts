// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db, kantor: string, pengawas: string, tl: string, p: string, item: string
const one = async <T>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T

beforeEach(async () => {
  db = await buatDb()
  kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  pengawas = await db.buatPengguna({ kantor, nama: 'Pengawas' })
  tl = await db.buatPengguna({ kantor, nama: 'TL', teamLeader: true })
  p = (await one<{ id: string }>(db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN', '20311677', 'SD', 2026, 1) returning id`, [kantor]))).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'pengawas')`, [p, pengawas])
  const m = (await one<{ id: string }>(db.admin(`insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 1, 'rehabilitasi', 'Kelas') returning id`, [p]))).id
  item = (await one<{ id: string }>(db.admin(`insert into rab_item (proyek_id, menu_id, urutan, uraian, satuan, volume, harga_manual) values ($1, $2, 1, 'Bata', 'm2', 100, 1000) returning id`, [p, m]))).id
}, 30_000)

const usul = async () => {
  const c = (await one<{ id: string }>(db.sebagai(pengawas, `insert into cco (proyek_id, tanggal, alasan) values ($1, '2026-09-01', 'Volume bata kurang') returning id`, [p]))).id
  await db.sebagai(pengawas, `insert into cco_item (cco_id, proyek_id, rab_item_id, uraian, satuan, volume_semula, volume_menjadi, harga_satuan) values ($1, $2, $3, 'Bata', 'm2', 100, 110, 1000)`, [c, p, item])
  return c
}

test('pengawas mengusulkan CCO; tidak bisa menyetujuinya sendiri', async () => {
  const c = await usul()
  await expect(db.sebagai(pengawas, `update cco set status = 'disetujui' where id = $1`, [c])).rejects.toThrow(/Hanya Team Leader/)
})

test('TL menyetujui; setelah itu CCO dan itemnya terkunci untuk pengawas', async () => {
  const c = await usul()
  await db.sebagai(tl, `update cco set status = 'disetujui' where id = $1`, [c])
  await expect(db.sebagai(pengawas, `update cco_item set volume_menjadi = 200 where cco_id = $1`, [c])).rejects.toThrow(/terkunci/)
  await expect(db.sebagai(pengawas, `delete from cco where id = $1`, [c])).rejects.toThrow(/terkunci/)
})

test('TL tetap bisa menghapus proyek yang punya CCO disetujui', async () => {
  const c = await usul()
  await db.sebagai(tl, `update cco set status = 'disetujui' where id = $1`, [c])
  await db.sebagai(tl, `delete from proyek where id = $1`, [p])
  expect(await db.admin(`select id from cco`)).toEqual([])
})
