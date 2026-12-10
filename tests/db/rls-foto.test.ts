// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db
let kantor: string
let tl: string, pengawasA: string, pengawasA2: string, adminA: string, perencanaA: string, pengawasB: string
let pA: string, pB: string, menuA: string, menuB: string

const one = async <T = Record<string, unknown>>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T

async function buatProyek(nama: string) {
  return (await one<{ id: string }>(db.admin(
    `insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan)
     values ($1, $2, '20311677', 'SD', 2026, 300000000) returning id`, [kantor, nama]))).id
}
const tugaskan = (p: string, u: string, j: string) =>
  db.admin('insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, $3)', [p, u, j])
const buatMenu = async (p: string) => (await one<{ id: string }>(db.admin(
  `insert into rab_menu (proyek_id, urutan, kategori, nama, jumlah, satuan) values ($1, 1, 'rehabilitasi', 'Ruang Kelas', 2, 'Ruang') returning id`, [p]))).id

function sisip(uid: string, p: string, o: { id?: string; path?: string; menu?: string | null } = {}) {
  const id = o.id ?? randomUUID()
  return db.sebagai(uid,
    `insert into foto (id, proyek_id, menu_id, tahap, sumber, path, path_thumb, ukuran_byte)
     values ($1, $2, $3, 'nol', 'kamera', $4, $5, 1000) on conflict (id) do nothing returning id`,
    [id, p, o.menu ?? null, o.path ?? `${p}/${id}.webp`, `${p}/${id}-t.webp`])
}
const lihat = (uid: string, p: string) => db.sebagai(uid, 'select id from foto where proyek_id = $1', [p])
const objek = (uid: string, name: string) =>
  db.sebagai(uid, `insert into storage.objects (bucket_id, name, metadata) values ('foto', $1, '{"size": 10}') returning id`, [name])

beforeEach(async () => {
  db = await buatDb()
  kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  tl = await db.buatPengguna({ kantor, nama: 'TL', teamLeader: true })
  pengawasA = await db.buatPengguna({ kantor, nama: 'Pengawas A' })
  pengawasA2 = await db.buatPengguna({ kantor, nama: 'Pengawas A2' })
  adminA = await db.buatPengguna({ kantor, nama: 'Admin A' })
  perencanaA = await db.buatPengguna({ kantor, nama: 'Perencana A' })
  pengawasB = await db.buatPengguna({ kantor, nama: 'Pengawas B' })
  pA = await buatProyek('SDN A')
  pB = await buatProyek('SDN B')
  await tugaskan(pA, pengawasA, 'pengawas')
  await tugaskan(pA, pengawasA2, 'pengawas')
  await tugaskan(pA, adminA, 'admin')
  await tugaskan(pA, perencanaA, 'perencana')
  await tugaskan(pB, pengawasB, 'pengawas')
  menuA = await buatMenu(pA)
  menuB = await buatMenu(pB)
}, 60_000)

describe('foto', () => {
  test('pengawas A menyisipkan foto proyek A dan TL, admin, perencana A bisa melihatnya', async () => {
    expect(await sisip(pengawasA, pA, { menu: menuA })).toHaveLength(1)
    for (const u of [tl, adminA, perencanaA, pengawasA]) expect(await lihat(u, pA)).toHaveLength(1)
    const r = await one<{ dibuat_oleh: string }>(db.admin('select dibuat_oleh from foto'))
    expect(r.dibuat_oleh).toBe(pengawasA)
  })

  test('admin dan perencana A tidak bisa menyisipkan foto', async () => {
    await expect(sisip(adminA, pA)).rejects.toThrow(/row-level security/)
    await expect(sisip(perencanaA, pA)).rejects.toThrow(/row-level security/)
  })

  test('pengawas B tidak melihat dan tidak bisa menyisipkan, mengubah, menghapus foto proyek A', async () => {
    const id = (await one<{ id: string }>(sisip(pengawasA, pA))).id
    expect(await lihat(pengawasB, pA)).toHaveLength(0)
    await expect(sisip(pengawasB, pA)).rejects.toThrow(/row-level security/)
    expect(await db.sebagai(pengawasB, `update foto set keterangan = 'x' where id = $1 returning id`, [id])).toHaveLength(0)
    expect(await db.sebagai(pengawasB, 'delete from foto where id = $1 returning id', [id])).toHaveLength(0)
  })

  test('insert dengan id sama dua kali lewat on conflict do nothing tidak menggandakan', async () => {
    const id = randomUUID()
    await sisip(pengawasA, pA, { id })
    expect(await sisip(pengawasA, pA, { id })).toHaveLength(0)
    expect(await lihat(pengawasA, pA)).toHaveLength(1)
  })

  test('path di luar folder proyeknya ditolak', async () => {
    await expect(sisip(pengawasA, pA, { path: `${pB}/x.webp` })).rejects.toThrow(/check/)
  })

  test('menu dari proyek lain ditolak', async () => {
    await expect(sisip(pengawasA, pA, { menu: menuB })).rejects.toThrow(/foreign key/)
  })

  test('pengawas hanya menghapus fotonya sendiri; TL menghapus foto siapa pun', async () => {
    const a = (await one<{ id: string }>(sisip(pengawasA, pA))).id
    const b = (await one<{ id: string }>(sisip(pengawasA, pA))).id
    expect(await db.sebagai(pengawasA2, 'delete from foto where id = $1 returning id', [a])).toHaveLength(0)
    expect(await db.sebagai(pengawasA, 'delete from foto where id = $1 returning id', [a])).toHaveLength(1)
    expect(await db.sebagai(tl, 'delete from foto where id = $1 returning id', [b])).toHaveLength(1)
  })

  test('pengawas lain di proyek yang sama boleh mengubah tag', async () => {
    const a = (await one<{ id: string }>(sisip(pengawasA, pA))).id
    expect(await db.sebagai(pengawasA2, `update foto set tahap = 'seratus', arah = 3 where id = $1 returning id`, [a])).toHaveLength(1)
    await expect(db.sebagai(pengawasA2, `update foto set arah = 7 where id = $1`, [a])).rejects.toThrow(/check/)
  })

  test('dibuat_oleh tidak bisa diubah', async () => {
    const a = (await one<{ id: string }>(sisip(pengawasA, pA))).id
    await expect(db.sebagai(pengawasA, 'update foto set dibuat_oleh = $2 where id = $1', [a, pengawasB])).rejects.toThrow(/permission denied/)
  })
})

describe('storage', () => {
  test('pengawas A boleh insert objek folder A, pengawas B tidak; pengawas B tidak melihat objek A', async () => {
    expect(await objek(pengawasA, `${pA}/x.webp`)).toHaveLength(1)
    await expect(objek(pengawasB, `${pA}/y.webp`)).rejects.toThrow(/row-level security/)
    await expect(objek(adminA, `${pA}/z.webp`)).rejects.toThrow(/row-level security/)
    expect(await db.sebagai(pengawasB, `select id from storage.objects where name like $1`, [`${pA}/%`])).toHaveLength(0)
    expect(await db.sebagai(adminA, `select id from storage.objects where name like $1`, [`${pA}/%`])).toHaveLength(1)
  })

  test('path bukan folder proyek ditolak tanpa galat tak terduga', async () => {
    await expect(objek(pengawasA, 'bukan-uuid/x.webp')).rejects.toThrow(/row-level security/)
  })

  test('pemakaian_storage menjumlah metadata.size untuk TL, menolak non-TL', async () => {
    await db.admin(`insert into storage.objects (bucket_id, name, metadata) values ('foto', $1, '{"size": 1000}'), ('foto', $2, '{"size": 2500}')`,
      [`${pA}/a.webp`, `${pA}/b.webp`])
    const r = await one<{ n: string }>(db.sebagai(tl, 'select pemakaian_storage()::text as n'))
    expect(r.n).toBe('3500')
    await expect(db.sebagai(pengawasA, 'select pemakaian_storage()')).rejects.toThrow(/Hanya Team Leader/)
  })
})

describe('storage milik sendiri', () => {
  test('pengawas lain di proyek yang sama tidak bisa menghapus atau menimpa berkas foto orang lain; pemilik dan TL bisa', async () => {
    await objek(pengawasA, `${pA}/f.webp`)
    expect(await db.sebagai(pengawasA2, `delete from storage.objects where name = $1 returning id`, [`${pA}/f.webp`])).toHaveLength(0)
    expect(await db.sebagai(pengawasA2, `update storage.objects set metadata = '{"size": 1}' where name = $1 returning id`, [`${pA}/f.webp`])).toHaveLength(0)
    expect(await db.sebagai(pengawasA, `update storage.objects set metadata = '{"size": 2}' where name = $1 returning id`, [`${pA}/f.webp`])).toHaveLength(1)
    expect(await db.sebagai(tl, `delete from storage.objects where name = $1 returning id`, [`${pA}/f.webp`])).toHaveLength(1)
  })
})

describe('berkas yatim', () => {
  test('berkas_yatim hanya mengembalikan objek tanpa baris foto yang berumur lebih dari 1 hari; bukan TL ditolak', async () => {
    const id = randomUUID()
    await sisip(pengawasA, pA, { id })
    await db.admin(`insert into storage.objects (bucket_id, name, created_at, updated_at) values
      ('foto', $1, now() - interval '2 days', now() - interval '2 days'), ('foto', $2, now() - interval '2 days', now() - interval '2 days'), ('foto', $3, now(), now())`,
      [`${pA}/${id}.webp`, `${pA}/yatim.webp`, `${pA}/baru-diunggah.webp`])
    const r = await db.sebagai(tl, 'select name from berkas_yatim()')
    expect(r.map((x) => x.name)).toEqual([`${pA}/yatim.webp`])
    await expect(db.sebagai(pengawasA, 'select * from berkas_yatim()')).rejects.toThrow(/Hanya Team Leader/)
  })

  test('TL boleh menghapus berkas milik proyek yang sudah dihapus', async () => {
    await db.admin(`insert into storage.objects (bucket_id, name, owner_id) values ('foto', $1, $2)`, [`${pB}/x.webp`, pengawasB])
    await db.admin('delete from proyek where id = $1', [pB])
    expect(await db.sebagai(tl, `delete from storage.objects where name = $1 returning id`, [`${pB}/x.webp`])).toHaveLength(1)
  })

  test('pemakaian_storage tidak bisa dipanggil anon', async () => {
    await expect(db.sebagai(null, 'select pemakaian_storage()')).rejects.toThrow(/permission denied/)
  })
})
