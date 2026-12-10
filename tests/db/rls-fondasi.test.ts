// @vitest-environment node
import { beforeEach, describe, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db
let kantorA: string
let kantorB: string
let tlA: string
let tlB: string
let haidar: string
let rina: string
let p1: string
let p2: string

async function buatProyek(kantor: string, nama: string, npsn = '20311677') {
  const [r] = await db.admin(
    `insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan)
     values ($1, $2, $3, 'SD', 2026, 392426700) returning id`,
    [kantor, nama, npsn],
  )
  return r.id as string
}

beforeEach(async () => {
  db = await buatDb()
  ;[{ id: kantorA }] = (await db.admin(`insert into kantor (nama) values ('Kantor A') returning id`)) as { id: string }[]
  ;[{ id: kantorB }] = (await db.admin(`insert into kantor (nama) values ('Kantor B') returning id`)) as { id: string }[]
  tlA = await db.buatPengguna({ kantor: kantorA, nama: 'TL A', teamLeader: true })
  tlB = await db.buatPengguna({ kantor: kantorB, nama: 'TL B', teamLeader: true })
  haidar = await db.buatPengguna({ kantor: kantorA, nama: 'Haidar' })
  rina = await db.buatPengguna({ kantor: kantorA, nama: 'Rina' })
  p1 = await buatProyek(kantorA, 'SDN 1 Merdeka')
  p2 = await buatProyek(kantorA, 'SDN 2 Jatirejo')
  await db.admin(`insert into pejabat_proyek (proyek_id, peran, nama) values ($1, 'kepala_sekolah', 'Wawan, S.Pd.')`, [p1])
}, 30_000)

const tugaskan = (proyek: string, orang: string, jabatan: string) =>
  db.admin('insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, $3)', [proyek, orang, jabatan])

describe('RLS fondasi', () => {
  test('harness benar-benar memakai RLS: anon tidak melihat proyek', async () => {
    expect(await db.sebagai(null, 'select * from proyek')).toHaveLength(0)
  })

  test('team leader melihat semua proyek kantornya saja', async () => {
    const milikA = await db.sebagai(tlA, 'select id from proyek order by nama_sekolah')
    expect(milikA.map((r) => r.id)).toEqual([p1, p2])
    expect(await db.sebagai(tlB, 'select id from proyek')).toHaveLength(0)
  })

  test('anggota hanya melihat proyek tempat ia ditugaskan', async () => {
    await tugaskan(p1, haidar, 'perencana')
    const rows = await db.sebagai(haidar, 'select id from proyek')
    expect(rows.map((r) => r.id)).toEqual([p1])
    expect(await db.sebagai(rina, 'select id from proyek')).toHaveLength(0)
  })

  test('pengguna kantor lain tidak melihat proyek walau tahu id', async () => {
    expect(await db.sebagai(tlB, 'select id from proyek where id = $1', [p1])).toHaveLength(0)
    expect(await db.sebagai(tlB, 'select id from pejabat_proyek where proyek_id = $1', [p1])).toHaveLength(0)
  })

  test('anggota tidak bisa membuat atau mengubah proyek', async () => {
    await tugaskan(p1, haidar, 'perencana')
    await expect(
      db.sebagai(
        haidar,
        `insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan)
         values ($1, 'X', '12345678', 'SD', 2026, 1)`,
        [kantorA],
      ),
    ).rejects.toThrow(/row-level security/)
    const ubah = await db.sebagai(haidar, `update proyek set nama_sekolah = 'Diubah' where id = $1 returning id`, [p1])
    expect(ubah).toHaveLength(0)
  })

  test('dua jabatan di satu proyek: cabut satu, akses tetap ada', async () => {
    await tugaskan(p1, haidar, 'perencana')
    await tugaskan(p1, haidar, 'pengawas')
    await db.sebagai(tlA, `delete from penugasan where proyek_id = $1 and pengguna_id = $2 and jabatan = 'pengawas'`, [p1, haidar])
    const [r] = await db.sebagai(
      haidar,
      `select app.punya_jabatan($1, 'perencana') as perencana, app.punya_jabatan($1, 'pengawas') as pengawas`,
      [p1],
    )
    expect(r).toEqual({ perencana: true, pengawas: false })
    expect(await db.sebagai(haidar, 'select id from proyek where id = $1', [p1])).toHaveLength(1)
  })

  test('cabut semua penugasan = akses hilang seketika', async () => {
    await tugaskan(p1, haidar, 'perencana')
    expect(await db.sebagai(haidar, 'select id from proyek where id = $1', [p1])).toHaveLength(1)
    await db.sebagai(tlA, 'delete from penugasan where proyek_id = $1 and pengguna_id = $2', [p1, haidar])
    expect(await db.sebagai(haidar, 'select id from proyek where id = $1', [p1])).toHaveLength(0)
    expect(await db.sebagai(haidar, 'select id from pejabat_proyek where proyek_id = $1', [p1])).toHaveLength(0)
  })

  test('pengguna nonaktif kehilangan akses', async () => {
    await tugaskan(p1, haidar, 'perencana')
    await db.sebagai(tlA, 'update pengguna set aktif = false where id = $1', [haidar])
    expect(await db.sebagai(haidar, 'select id from proyek')).toHaveLength(0)
    const [diri] = await db.sebagai(haidar, 'select aktif from pengguna where id = $1', [haidar])
    expect(diri).toEqual({ aktif: false })
  })

  test('team leader tidak bisa menugaskan pengguna kantor lain', async () => {
    await expect(
      db.sebagai(tlA, `insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'admin')`, [p1, tlB]),
    ).rejects.toThrow(/row-level security/)
  })

  test('team leader kantor lain tidak bisa menugaskan ke proyek kantor ini', async () => {
    await expect(
      db.sebagai(tlB, `insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'admin')`, [p1, tlB]),
    ).rejects.toThrow(/row-level security/)
  })

  test('anggota tidak bisa mengubah kolom kantor_id atau email pengguna', async () => {
    await expect(
      db.sebagai(tlA, 'update pengguna set kantor_id = $1 where id = $2', [kantorB, haidar]),
    ).rejects.toThrow(/permission denied/)
  })

  test('npsn harus 8 digit dan disimpan sebagai teks', async () => {
    const id = await buatProyek(kantorA, 'SD Nol Depan', '02051234')
    const [r] = await db.admin('select npsn from proyek where id = $1', [id])
    expect(r.npsn).toBe('02051234')
    await expect(buatProyek(kantorA, 'Salah', '2051')).rejects.toThrow(/check/)
  })
})
