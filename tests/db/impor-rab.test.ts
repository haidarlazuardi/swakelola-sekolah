// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db, kantor: string, perencana: string, p: string
const one = async (q: Promise<Record<string, unknown>[]>) => (await q)[0] as { id: string }

beforeEach(async () => {
  db = await buatDb()
  kantor = (await one(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  perencana = await db.buatPengguna({ kantor, nama: 'Haidar' })
  p = (await one(db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN', '20311677', 'SD', 2026, 1) returning id`, [kantor]))).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana')`, [p, perencana])
  await db.admin(`insert into ahsp (kantor_id, kode, uraian, satuan) values ($1, 'A.1', 'Bata', 'm2')`, [kantor])
}, 30_000)

const DATA = {
  menu: [{ kategori: 'persiapan', nama: 'Persiapan', jumlah: 1, satuan: 'LS' }, { kategori: 'rehabilitasi', nama: 'Ruang Kelas', jumlah: 2, satuan: 'Ruang' }],
  item: [
    { menuIndex: 0, kode_ahsp: null, uraian: 'Papan informasi', satuan: 'set', volume: '1', harga_manual: 1200000 },
    { menuIndex: 1, kode_ahsp: 'A.1', uraian: 'Pasangan bata', satuan: 'm2', volume: '12.5', harga_manual: null },
  ],
}

test('impor_rab menyimpan menu dan item berurutan, kode AHSP dipetakan', async () => {
  await db.sebagai(perencana, 'select impor_rab($1, $2)', [p, JSON.stringify(DATA)])
  const m = await db.admin('select nama, urutan from rab_menu order by urutan')
  expect(m).toEqual([{ nama: 'Persiapan', urutan: 1 }, { nama: 'Ruang Kelas', urutan: 2 }])
  const i = await db.admin('select uraian, urutan, volume::text as vol, (ahsp_id is not null) as pakai_ahsp, harga_manual from rab_item order by uraian')
  expect(i).toEqual([
    { uraian: 'Papan informasi', urutan: 1, vol: '1.0000', pakai_ahsp: false, harga_manual: 1200000 },
    { uraian: 'Pasangan bata', urutan: 1, vol: '12.5000', pakai_ahsp: true, harga_manual: null },
  ])
})

test('impor_rab ditolak bila RAB tidak kosong', async () => {
  await db.sebagai(perencana, 'select impor_rab($1, $2)', [p, JSON.stringify(DATA)])
  await expect(db.sebagai(perencana, 'select impor_rab($1, $2)', [p, JSON.stringify(DATA)])).rejects.toThrow(/Kosongkan RAB dulu/)
})

test('impor_rab dengan kode AHSP tak dikenal tidak menyimpan apa pun', async () => {
  const salah = { ...DATA, item: [...DATA.item, { menuIndex: 1, kode_ahsp: 'Z.9', uraian: 'X', satuan: 'm2', volume: '1', harga_manual: null }] }
  await expect(db.sebagai(perencana, 'select impor_rab($1, $2)', [p, JSON.stringify(salah)])).rejects.toThrow(/Z\.9/)
  expect(await db.admin('select id from rab_menu')).toHaveLength(0)
})
