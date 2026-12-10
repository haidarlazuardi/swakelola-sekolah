// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db
let kantorA: string
let kantorB: string
let tlA: string
let tlB: string
let haidar: string

beforeEach(async () => {
  db = await buatDb()
  ;[{ id: kantorA }] = (await db.admin(`insert into kantor (nama) values ('A') returning id`)) as { id: string }[]
  ;[{ id: kantorB }] = (await db.admin(`insert into kantor (nama) values ('B') returning id`)) as { id: string }[]
  tlA = await db.buatPengguna({ kantor: kantorA, nama: 'TL A', teamLeader: true })
  tlB = await db.buatPengguna({ kantor: kantorB, nama: 'TL B', teamLeader: true })
  haidar = await db.buatPengguna({ kantor: kantorA, nama: 'Haidar' })
}, 30_000)

const DATA = {
  nama_sekolah: 'SDN 1 Merdeka', npsn: '20311677', jenjang: 'SD', tahun_anggaran: 2026, nilai_bantuan: 392426700,
  kabupaten: 'Wonogiri',
}

test('simpan_proyek baru menyimpan proyek dan pejabat sekaligus, dibuat_oleh = pemanggil', async () => {
  const [{ id }] = (await db.sebagai(tlA, 'select simpan_proyek(null, $1, $2) as id', [
    JSON.stringify(DATA),
    JSON.stringify([{ peran: 'kepala_sekolah', nama: 'Wawan, S.Pd.', nip: '123' }]),
  ])) as { id: string }[]
  const [p] = await db.admin('select kantor_id, dibuat_oleh, nilai_bantuan, kabupaten from proyek where id = $1', [id])
  expect(p).toEqual({ kantor_id: kantorA, dibuat_oleh: tlA, nilai_bantuan: 392426700, kabupaten: 'Wonogiri' })
  expect(await db.admin('select nama, nip from pejabat_proyek where proyek_id = $1', [id])).toEqual([
    { nama: 'Wawan, S.Pd.', nip: '123' },
  ])
})

test('simpan_proyek gagal di pejabat = proyek tidak ikut tersimpan (tidak ada duplikat)', async () => {
  await expect(
    db.sebagai(tlA, 'select simpan_proyek(null, $1, $2)', [
      JSON.stringify(DATA),
      JSON.stringify([{ peran: 'peran_salah', nama: 'X' }]),
    ]),
  ).rejects.toThrow()
  expect(await db.admin('select id from proyek')).toHaveLength(0)
})

test('simpan_proyek ubah: pejabat dengan nama kosong dihapus, kantor tidak bisa dipindah', async () => {
  const [{ id }] = (await db.sebagai(tlA, 'select simpan_proyek(null, $1, $2) as id', [
    JSON.stringify(DATA),
    JSON.stringify([{ peran: 'kepala_sekolah', nama: 'Wawan' }, { peran: 'bendahara', nama: 'Mekar' }]),
  ])) as { id: string }[]
  await db.sebagai(tlA, 'select simpan_proyek($1, $2, $3)', [
    id,
    JSON.stringify({ ...DATA, nama_sekolah: 'SDN 1 Merdeka Baru', kantor_id: kantorB }),
    JSON.stringify([{ peran: 'kepala_sekolah', nama: 'Wawan' }]),
  ])
  const [p] = await db.admin('select nama_sekolah, kantor_id from proyek where id = $1', [id])
  expect(p).toEqual({ nama_sekolah: 'SDN 1 Merdeka Baru', kantor_id: kantorA })
  expect(await db.admin('select peran from pejabat_proyek where proyek_id = $1', [id])).toEqual([{ peran: 'kepala_sekolah' }])
})

test('simpan_proyek ditolak untuk anggota biasa dan TL kantor lain', async () => {
  await expect(
    db.sebagai(haidar, 'select simpan_proyek(null, $1, $2)', [JSON.stringify(DATA), '[]']),
  ).rejects.toThrow(/row-level security/)
  const [{ id }] = (await db.sebagai(tlA, 'select simpan_proyek(null, $1, $2) as id', [JSON.stringify(DATA), '[]'])) as { id: string }[]
  await expect(
    db.sebagai(tlB, 'select simpan_proyek($1, $2, $3)', [id, JSON.stringify({ ...DATA, nama_sekolah: 'Dibajak' }), '[]']),
  ).rejects.toThrow(/tidak ditemukan/)
})

test('penugasan mencatat dibuat_oleh', async () => {
  const [{ id }] = (await db.sebagai(tlA, 'select simpan_proyek(null, $1, $2) as id', [JSON.stringify(DATA), '[]'])) as { id: string }[]
  await db.sebagai(tlA, `insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'pengawas')`, [id, haidar])
  const [t] = await db.admin('select dibuat_oleh from penugasan where proyek_id = $1', [id])
  expect(t.dibuat_oleh).toBe(tlA)
})

// --- Jalur eskalasi (penjaga regresi) ---
test('anggota tidak bisa menjadikan dirinya team leader', async () => {
  expect(await db.sebagai(haidar, 'update pengguna set team_leader = true where id = $1 returning id', [haidar])).toHaveLength(0)
})

test('pengguna nonaktif tidak bisa mengaktifkan dirinya', async () => {
  await db.admin('update pengguna set aktif = false where id = $1', [haidar])
  expect(await db.sebagai(haidar, 'update pengguna set aktif = true where id = $1 returning id', [haidar])).toHaveLength(0)
})

test('anggota tidak bisa menambah pengguna atau menugaskan dirinya', async () => {
  await expect(
    db.sebagai(haidar, `insert into pengguna (id, kantor_id, nama, email) values (gen_random_uuid(), $1, 'X', 'x@x.id')`, [kantorA]),
  ).rejects.toThrow(/row-level security/)
  const [{ id }] = (await db.sebagai(tlA, 'select simpan_proyek(null, $1, $2) as id', [JSON.stringify(DATA), '[]'])) as { id: string }[]
  await expect(
    db.sebagai(haidar, `insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'admin')`, [id, haidar]),
  ).rejects.toThrow(/row-level security/)
})

test('pengguna kantor lain dan anon tidak melihat data pengguna/penugasan', async () => {
  const lihatB = await db.sebagai(tlB, 'select id from pengguna')
  expect(lihatB.map((r) => r.id)).toEqual([tlB])
  expect(await db.sebagai(null, 'select id from pengguna')).toHaveLength(0)
  expect(await db.sebagai(null, 'select * from penugasan')).toHaveLength(0)
})
