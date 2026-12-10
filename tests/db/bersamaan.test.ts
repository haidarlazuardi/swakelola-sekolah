// @vitest-environment node
// Uji dua koneksi sungguhan: hanya berjalan dengan PG_URL (Postgres asli), dilewati di PGlite.
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db, type Koneksi } from './harness'

const adaPg = !!process.env.PG_URL
let db: Db & { koneksiBaru?: () => Promise<Koneksi> }
let perencana: string, p: string, menu: string, ahsp: string

const one = async <T = Record<string, unknown>>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T
const masuk = async (k: Koneksi, uid: string) => {
  await k.admin('begin')
  await k.admin('set local role authenticated')
  await k.admin(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: 'authenticated' })])
}
const tunggu = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
const sisipItem = (k: Koneksi, uraian: string) =>
  k.admin(`insert into rab_item (proyek_id, menu_id, urutan, ahsp_id, uraian, satuan, volume) values ($1, $2, 9, $3, $4, 'm2', 2)`, [p, menu, ahsp, uraian])

beforeEach(async () => {
  if (!adaPg) return
  db = await buatDb()
  const kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  perencana = await db.buatPengguna({ kantor, nama: 'Perencana' })
  p = (await one<{ id: string }>(db.admin(
    `insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN 1', '20311677', 'SD', 2026, 1) returning id`, [kantor]))).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana')`, [p, perencana])
  await db.admin(`insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, 'Bogor', 2026)`, [p])
  const sd = (await one<{ id: string }>(db.admin(`insert into sumber_daya (kantor_id, kode, nama, jenis, satuan) values ($1, 'M.01', 'Semen', 'bahan', 'kg') returning id`, [kantor]))).id
  await db.admin(`insert into harga_dasar (sumber_daya_id, daerah, tahun, harga) values ($1, 'Bogor', 2026, 1300)`, [sd])
  ahsp = (await one<{ id: string }>(db.admin(`insert into ahsp (kantor_id, kode, uraian, satuan) values ($1, 'A.1', 'Plester', 'm2') returning id`, [kantor]))).id
  await db.admin(`insert into ahsp_komponen (ahsp_id, sumber_daya_id, koefisien) values ($1, $2, 5)`, [ahsp, sd])
  menu = (await one<{ id: string }>(db.admin(`insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 1, 'rehabilitasi', 'Kelas') returning id`, [p]))).id
  await db.admin(`insert into rab_item (proyek_id, menu_id, urutan, ahsp_id, uraian, satuan, volume) values ($1, $2, 1, $3, 'Awal', 'm2', 1)`, [p, menu, ahsp])
}, 60_000)

test.skipIf(!adaPg)('baris ditulis saat pengesahan sedang berjalan: ditolak setelah pengesahan selesai', async () => {
  const a = await db.koneksiBaru!()
  const b = await db.koneksiBaru!()
  try {
    await masuk(a, perencana)
    await a.admin('select sahkan_rab($1)', [p]) // belum commit: kunci proyek masih dipegang
    await masuk(b, perencana)
    let selesai = false
    const tulis = sisipItem(b, 'Susulan').finally(() => (selesai = true))
    tulis.catch(() => undefined)
    await tunggu(300)
    expect(selesai).toBe(false) // menunggu kunci
    await a.admin('commit')
    await expect(tulis).rejects.toThrow(/RAB sudah disahkan/)
    await b.admin('rollback')
  } finally {
    await a.tutup()
    await b.tutup()
  }
})

test.skipIf(!adaPg)('baris ditulis sebelum pengesahan (belum commit): pengesahan menunggu lalu ikut membekukan baris itu', async () => {
  const a = await db.koneksiBaru!()
  const b = await db.koneksiBaru!()
  try {
    await masuk(b, perencana)
    await sisipItem(b, 'Duluan') // belum commit
    await masuk(a, perencana)
    let selesai = false
    const sahkan = a.admin('select sahkan_rab($1)', [p]).finally(() => (selesai = true))
    sahkan.catch(() => undefined)
    await tunggu(300)
    expect(selesai).toBe(false) // menunggu transaksi penulis
    await b.admin('commit')
    await sahkan
    await a.admin('commit')
    const beku = await db.admin(
      `select r.uraian, count(k.*)::int as n from rab_item r left join rab_item_komponen k on k.rab_item_id = r.id
       where r.proyek_id = $1 group by r.uraian order by r.uraian`, [p])
    expect(beku).toEqual([{ uraian: 'Awal', n: 1 }, { uraian: 'Duluan', n: 1 }])
  } finally {
    await a.tutup()
    await b.tutup()
  }
})
