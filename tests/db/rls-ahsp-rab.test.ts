// @vitest-environment node
import { beforeEach, describe, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db
let kantorA: string, kantorB: string
let tlA: string, tlB: string, haidar: string, rina: string, budi: string, tanpaJabatan: string
let p1: string, p2: string
let sdPekerja: string, sdSemen: string, ahspA1: string, menu1: string, item1: string

const one = async <T = Record<string, unknown>>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T

async function buatProyek(kantor: string, nama: string) {
  const r = await one<{ id: string }>(
    db.admin(
      `insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan)
       values ($1, $2, '20311677', 'SD', 2026, 300000000) returning id`,
      [kantor, nama],
    ),
  )
  return r.id
}
const tugaskan = (p: string, u: string, j: string) =>
  db.admin('insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, $3)', [p, u, j])

beforeEach(async () => {
  db = await buatDb()
  kantorA = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  kantorB = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('B') returning id`))).id
  tlA = await db.buatPengguna({ kantor: kantorA, nama: 'TL A', teamLeader: true })
  tlB = await db.buatPengguna({ kantor: kantorB, nama: 'TL B', teamLeader: true })
  haidar = await db.buatPengguna({ kantor: kantorA, nama: 'Haidar' })
  rina = await db.buatPengguna({ kantor: kantorA, nama: 'Rina' })
  budi = await db.buatPengguna({ kantor: kantorA, nama: 'Budi' })
  tanpaJabatan = await db.buatPengguna({ kantor: kantorA, nama: 'Tanpa' })
  p1 = await buatProyek(kantorA, 'SDN 1')
  p2 = await buatProyek(kantorA, 'SDN 2')
  await tugaskan(p1, haidar, 'perencana')
  await tugaskan(p2, rina, 'perencana')
  await tugaskan(p1, budi, 'pengawas')

  sdPekerja = (await one<{ id: string }>(db.admin(
    `insert into sumber_daya (kantor_id, kode, nama, jenis, satuan) values ($1, 'L.01', 'Pekerja', 'upah', 'OH') returning id`, [kantorA]))).id
  sdSemen = (await one<{ id: string }>(db.admin(
    `insert into sumber_daya (kantor_id, kode, nama, jenis, satuan) values ($1, 'M.01', 'Semen', 'bahan', 'kg') returning id`, [kantorA]))).id
  await db.admin(`insert into harga_dasar (sumber_daya_id, daerah, tahun, harga) values ($1, 'Wonogiri', 2026, 105000), ($2, 'Wonogiri', 2026, 1300), ($2, 'Jakarta', 2026, 1500)`, [sdPekerja, sdSemen])
  ahspA1 = (await one<{ id: string }>(db.admin(
    `insert into ahsp (kantor_id, kode, uraian, satuan) values ($1, 'A.1', 'Pasangan bata', 'm2') returning id`, [kantorA]))).id
  await db.admin(`insert into ahsp_komponen (ahsp_id, sumber_daya_id, koefisien) values ($1, $2, 0.3), ($1, $3, 11.5)`, [ahspA1, sdPekerja, sdSemen])
  await db.admin(`insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, 'Wonogiri', 2026)`, [p1])
  menu1 = (await one<{ id: string }>(db.admin(
    `insert into rab_menu (proyek_id, urutan, kategori, nama, jumlah, satuan) values ($1, 1, 'rehabilitasi', 'Ruang Kelas', 2, 'Ruang') returning id`, [p1]))).id
  item1 = (await one<{ id: string }>(db.admin(
    `insert into rab_item (proyek_id, menu_id, urutan, ahsp_id, uraian, satuan, volume) values ($1, $2, 1, $3, 'Pasangan bata', 'm2', 12.5) returning id`, [p1, menu1, ahspA1]))).id
}, 60_000)

const komponen = (uid: string, p: string) =>
  db.sebagai(uid, 'select kode, koefisien::text as koef, harga, sumber from v_rab_komponen where proyek_id = $1 order by kode', [p])

describe('pustaka AHSP & RAB', () => {
  test('v_rab_komponen menyajikan koefisien dan harga dari pustaka selagi draf', async () => {
    expect(await komponen(haidar, p1)).toEqual([
      { kode: 'L.01', koef: '0.300000', harga: 105000, sumber: 'pustaka' },
      { kode: 'M.01', koef: '11.500000', harga: 1300, sumber: 'pustaka' },
    ])
  })

  test('komponen tanpa harga di daerah proyek tampil dengan harga null', async () => {
    await db.sebagai(haidar, `update rab_pengaturan set daerah = 'Jakarta' where proyek_id = $1`, [p1])
    const k = await komponen(haidar, p1)
    expect(k.map((r) => [r.kode, r.harga])).toEqual([['L.01', null], ['M.01', 1500]])
  })

  test('sahkan_rab ditolak bila ada sumber daya tanpa harga', async () => {
    await db.admin(`update rab_pengaturan set daerah = 'Jakarta' where proyek_id = $1`, [p1])
    await expect(db.sebagai(haidar, 'select sahkan_rab($1)', [p1])).rejects.toThrow(/tanpa harga dasar: L\.01/)
  })

  test('sahkan_rab ditolak untuk RAB kosong', async () => {
    await db.admin(`insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, 'Wonogiri', 2026)`, [p2])
    await expect(db.sebagai(rina, 'select sahkan_rab($1)', [p2])).rejects.toThrow(/RAB masih kosong/)
  })

  test('setelah disahkan, edit pustaka tidak mengubah komponen proyek', async () => {
    await db.sebagai(haidar, 'select sahkan_rab($1)', [p1])
    await db.sebagai(haidar, `update ahsp_komponen set koefisien = 0.5 where sumber_daya_id = $1`, [sdPekerja])
    await db.sebagai(haidar, `update harga_dasar set harga = 999999 where sumber_daya_id = $1`, [sdPekerja])
    expect(await komponen(haidar, p1)).toEqual([
      { kode: 'L.01', koef: '0.300000', harga: 105000, sumber: 'beku' },
      { kode: 'M.01', koef: '11.500000', harga: 1300, sumber: 'beku' },
    ])
    const [{ status_rab }] = await db.admin('select status_rab from proyek where id = $1', [p1])
    expect(status_rab).toBe('disahkan')
  })

  test('RAB disahkan menolak tulis dari perencananya sendiri', async () => {
    await db.sebagai(haidar, 'select sahkan_rab($1)', [p1])
    expect(await db.sebagai(haidar, `update rab_item set volume = 99 where id = $1 returning id`, [item1])).toHaveLength(0)
    await expect(
      db.sebagai(haidar, `insert into rab_item (proyek_id, menu_id, urutan, uraian, satuan, volume, harga_manual) values ($1, $2, 2, 'X', 'ls', 1, 100)`, [p1, menu1]),
    ).rejects.toThrow(/row-level security|RAB sudah disahkan/)
  })

  test('perencana proyek lain tidak bisa mengubah RAB proyek ini', async () => {
    expect(await db.sebagai(rina, `update rab_item set volume = 99 where id = $1 returning id`, [item1])).toHaveLength(0)
    await expect(db.sebagai(rina, 'select sahkan_rab($1)', [p1])).rejects.toThrow()
  })

  test('pengawas bisa membaca RAB tapi tidak mengubah', async () => {
    expect(await db.sebagai(budi, 'select id from rab_item where proyek_id = $1', [p1])).toHaveLength(1)
    expect(await komponen(budi, p1)).toHaveLength(2)
    expect(await db.sebagai(budi, `update rab_item set volume = 99 where id = $1 returning id`, [item1])).toHaveLength(0)
  })

  test('kantor lain tidak melihat pustaka maupun RAB', async () => {
    expect(await db.sebagai(tlB, 'select id from sumber_daya')).toHaveLength(0)
    expect(await db.sebagai(tlB, 'select id from ahsp')).toHaveLength(0)
    expect(await db.sebagai(tlB, 'select * from harga_dasar')).toHaveLength(0)
    expect(await db.sebagai(tlB, 'select id from rab_item')).toHaveLength(0)
    expect(await komponen(tlB, p1)).toHaveLength(0)
    expect(await db.sebagai(null, 'select * from v_rab_komponen')).toHaveLength(0)
  })

  test('perencana bisa mengelola pustaka kantornya; anggota tanpa jabatan perencana tidak', async () => {
    const [{ boleh }] = await db.sebagai(haidar, 'select boleh_kelola_pustaka() as boleh')
    expect(boleh).toBe(true)
    await db.sebagai(haidar, `insert into sumber_daya (kantor_id, kode, nama, jenis, satuan) values ($1, 'M.02', 'Pasir', 'bahan', 'm3')`, [kantorA])
    const [{ boleh: b2 }] = await db.sebagai(budi, 'select boleh_kelola_pustaka() as boleh')
    expect(b2).toBe(false)
    await expect(
      db.sebagai(budi, `insert into sumber_daya (kantor_id, kode, nama, jenis, satuan) values ($1, 'M.03', 'Kerikil', 'bahan', 'm3')`, [kantorA]),
    ).rejects.toThrow(/row-level security/)
    await expect(
      db.sebagai(tanpaJabatan, `insert into ahsp (kantor_id, kode, uraian, satuan) values ($1, 'A.9', 'X', 'm2')`, [kantorA]),
    ).rejects.toThrow(/row-level security/)
    await expect(
      db.sebagai(haidar, `insert into sumber_daya (kantor_id, kode, nama, jenis, satuan) values ($1, 'M.04', 'X', 'bahan', 'm3')`, [kantorB]),
    ).rejects.toThrow(/row-level security/)
  })

  test('hanya Team Leader yang bisa buka_kembali_rab', async () => {
    await db.sebagai(haidar, 'select sahkan_rab($1)', [p1])
    await expect(db.sebagai(haidar, 'select buka_kembali_rab($1)', [p1])).rejects.toThrow()
    await db.sebagai(tlA, 'select buka_kembali_rab($1)', [p1])
    const [{ status_rab }] = await db.admin('select status_rab from proyek where id = $1', [p1])
    expect(status_rab).toBe('draf')
    expect(await db.admin('select * from rab_item_komponen')).toHaveLength(0)
  })

  test('baris lumpsum wajib harga_manual dan tanpa ahsp', async () => {
    await expect(
      db.admin(`insert into rab_item (proyek_id, menu_id, urutan, ahsp_id, uraian, satuan, volume, harga_manual) values ($1, $2, 2, $3, 'X', 'ls', 1, 100)`, [p1, menu1, ahspA1]),
    ).rejects.toThrow(/check/)
    await expect(
      db.admin(`insert into rab_item (proyek_id, menu_id, urutan, uraian, satuan, volume) values ($1, $2, 2, 'X', 'ls', 1)`, [p1, menu1]),
    ).rejects.toThrow(/check/)
  })

  test('dibuat_oleh terisi dari pengguna yang menulis', async () => {
    const [m] = await db.sebagai(haidar, `insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 2, 'perabot', 'Meja') returning dibuat_oleh`, [p1])
    expect(m.dibuat_oleh).toBe(haidar)
  })
})
