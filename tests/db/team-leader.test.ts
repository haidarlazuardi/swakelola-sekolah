// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db, tl: string, tl2: string, pengawas: string, admin: string, luar: string, p: string, p2: string
const one = async <T>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T
const proyek = async (kantor: string, npsn: string) => (await one<{ id: string }>(db.admin(
  `insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN', $2, 'SD', 2026, 1) returning id`, [kantor, npsn]))).id

beforeEach(async () => {
  db = await buatDb()
  const kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  const lain = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('B') returning id`))).id
  tl = await db.buatPengguna({ kantor, nama: 'TL', teamLeader: true })
  tl2 = await db.buatPengguna({ kantor, nama: 'TL Dua', teamLeader: true })
  luar = await db.buatPengguna({ kantor: lain, nama: 'TL Luar', teamLeader: true })
  pengawas = await db.buatPengguna({ kantor, nama: 'Pengawas' })
  admin = await db.buatPengguna({ kantor, nama: 'Admin' })
  p = await proyek(kantor, '20311677'); p2 = await proyek(kantor, '20311678')
  for (const [x, u, j] of [[p, pengawas, 'pengawas'], [p2, pengawas, 'pengawas'], [p, admin, 'admin']]) await db.admin('insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, $3)', [x, u, j])
}, 60_000)

const catat = (u: string, x = p) => db.sebagai(u, `insert into uang_tl (proyek_id, tanggal, jenis, nominal, uraian) values ($1, '2026-12-01', 'masuk', 5000000, 'Titipan') returning id, dibuat_oleh`, [x])

test('buku uang Team Leader: hanya Team Leader sekantor yang membaca dan menulis, termasuk riwayat dan berkasnya', async () => {
  expect((await catat(tl))[0].dibuat_oleh).toBe(tl)
  await db.sebagai(tl, `insert into storage.objects (bucket_id, name) values ('uang-tl', $1)`, [`${p}/a/nota.jpg`])
  for (const u of [pengawas, admin, luar]) {
    await expect(catat(u)).rejects.toThrow(/row-level security/)
    await expect(db.sebagai(u, `insert into storage.objects (bucket_id, name) values ('uang-tl', $1)`, [`${p}/b/nota.jpg`])).rejects.toThrow(/row-level security/)
    expect(await db.sebagai(u, 'select id from uang_tl')).toEqual([])
    expect(await db.sebagai(u, `select id from riwayat where tabel = 'uang_tl'`)).toEqual([])
    expect(await db.sebagai(u, `select name from storage.objects where bucket_id = 'uang-tl'`)).toEqual([])
    expect(await db.sebagai(u, 'update uang_tl set nominal = 1 returning id')).toEqual([])
    expect(await db.sebagai(u, 'delete from uang_tl returning id')).toEqual([])
  }
  expect(await db.sebagai(tl2, 'select id from uang_tl')).toHaveLength(1)
  expect(await db.sebagai(tl, `select id from riwayat where tabel = 'uang_tl'`)).toHaveLength(1)
  // Riwayat tabel lain tetap terlihat oleh anggota proyek
  expect((await db.sebagai(pengawas, `select id from riwayat where tabel = 'penugasan'`)).length).toBeGreaterThan(0)
  // Tidak menyentuh buku resmi sekolah
  expect(await db.admin('select id from transaksi')).toEqual([])
})

test('rencana uang: hanya Team Leader; terjadi sekali saja, terbuka lagi bila catatannya dihapus, dan catatan bertahan bila rencananya dihapus', async () => {
  const rencana = (u: string) => db.sebagai(u, `insert into uang_tl_rencana (proyek_id, tanggal, jenis, nominal, uraian) values ($1, '2027-01-15', 'masuk', 7000000, 'Termin 2') returning id`, [p])
  const r = (await one<{ id: string }>(rencana(tl))).id
  for (const u of [pengawas, admin, luar]) {
    await expect(rencana(u)).rejects.toThrow(/row-level security/)
    expect(await db.sebagai(u, 'select id from uang_tl_rencana')).toEqual([])
    expect(await db.sebagai(u, `select id from riwayat where tabel = 'uang_tl_rencana'`)).toEqual([])
  }
  const jadi = (x = p) => db.sebagai(tl, `insert into uang_tl (proyek_id, tanggal, jenis, nominal, uraian, rencana_id) values ($1, '2027-01-16', 'masuk', 6500000, 'Termin 2', $2) returning id`, [x, r])
  await expect(jadi(p2)).rejects.toThrow(/foreign key/)
  const u1 = (await one<{ id: string }>(jadi())).id
  await expect(jadi()).rejects.toThrow(/unique/)
  await db.sebagai(tl, 'delete from uang_tl where id = $1', [u1])
  await jadi()
  await db.sebagai(tl, 'delete from uang_tl_rencana where id = $1', [r])
  expect(await db.sebagai(tl, 'select proyek_id, rencana_id from uang_tl')).toEqual([{ proyek_id: p, rencana_id: null }])
})

test('CCO dikembalikan dengan catatan: hanya Team Leader, wajib bercatatan, catatan hilang saat diajukan lagi', async () => {
  const c = (await one<{ id: string }>(db.sebagai(pengawas, `insert into cco (proyek_id, tanggal, alasan, status) values ($1, '2026-12-01', 'Plafon', 'usulan') returning id`, [p]))).id
  await expect(db.sebagai(pengawas, `select kembalikan_cco($1, 'x')`, [c])).rejects.toThrow(/Hanya Team Leader/)
  await expect(db.sebagai(luar, `select kembalikan_cco($1, 'x')`, [c])).rejects.toThrow(/Hanya Team Leader/)
  await expect(db.sebagai(tl, `select kembalikan_cco($1, ' ')`, [c])).rejects.toThrow(/Isi catatan/)
  await db.sebagai(tl, `select kembalikan_cco($1, ' Foto kurang ')`, [c])
  expect(await db.admin('select status, catatan from cco')).toEqual([{ status: 'draf', catatan: 'Foto kurang' }])
  await expect(db.sebagai(tl, `select kembalikan_cco($1, 'x')`, [c])).rejects.toThrow(/tidak sedang menunggu/)
  await db.sebagai(pengawas, 'select simpan_cco($1)', [JSON.stringify({ id: c, proyek_id: p, tanggal: '2026-12-01', alasan: 'Plafon', status: 'usulan', item: [] })])
  expect(await db.admin('select status, catatan from cco')).toEqual([{ status: 'usulan', catatan: '' }])
})

test('revisi jadwal ditolak dengan alasan; versi lama tanpa alasan tetap jalan', async () => {
  await db.admin(`update proyek set status_jadwal = 'disahkan', status_rab = 'disahkan' where id = $1`, [p])
  const usul = async () => (await one<{ id: string }>(db.sebagai(pengawas, `insert into jadwal_revisi (proyek_id, alasan, isi) values ($1, 'Hujan', '[]') returning id`, [p]))).id
  const r = await usul()
  await expect(db.sebagai(pengawas, `select tolak_revisi_jadwal(r => $1, p_catatan => 'x')`, [r])).rejects.toThrow(/Hanya Team Leader/)
  await expect(db.sebagai(tl, `select tolak_revisi_jadwal(r => $1, p_catatan => '')`, [r])).rejects.toThrow(/Isi alasan/)
  await db.sebagai(tl, `select tolak_revisi_jadwal(r => $1, p_catatan => 'Terlalu mundur')`, [r])
  expect(await db.admin('select status, catatan from jadwal_revisi')).toEqual([{ status: 'ditolak', catatan: 'Terlalu mundur' }])
  await db.sebagai(tl, 'select tolak_revisi_jadwal(r => $1)', [await usul()])
})

test('ganti petugas memindahkan semua tugas aktif, tanpa dobel dan tanpa menyentuh proyek arsip', async () => {
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'pengawas')`, [p, admin])
  await expect(db.sebagai(admin, 'select ganti_petugas($1, $2)', [pengawas, admin])).rejects.toThrow(/Hanya Team Leader/)
  await expect(db.sebagai(tl, 'select ganti_petugas($1, $2)', [pengawas, luar])).rejects.toThrow(/Pilih dua anggota/)
  await expect(db.sebagai(luar, 'select ganti_petugas($1, $2)', [pengawas, admin])).rejects.toThrow(/Pilih dua anggota/)
  await db.sebagai(tl, 'update proyek set diarsipkan_pada = now() where id = $1', [p2])
  expect(await db.sebagai(tl, 'select ganti_petugas($1, $2) n', [pengawas, admin])).toEqual([{ n: 1 }])
  expect(await db.admin('select proyek_id from penugasan where pengguna_id = $1', [pengawas])).toEqual([{ proyek_id: p2 }])
  expect(await db.admin(`select proyek_id from penugasan where pengguna_id = $1 and jabatan = 'pengawas'`, [admin])).toEqual([{ proyek_id: p }])
})

test('Team Leader aktif terakhir tidak bisa dicabut atau dinonaktifkan', async () => {
  await db.sebagai(tl, 'update pengguna set team_leader = false where id = $1', [tl2])
  await expect(db.sebagai(tl, 'update pengguna set team_leader = false where id = $1', [tl])).rejects.toThrow(/paling sedikit satu/)
  await expect(db.sebagai(tl, 'update pengguna set aktif = false where id = $1', [tl])).rejects.toThrow(/paling sedikit satu/)
  await db.sebagai(tl, 'update pengguna set team_leader = true where id = $1', [pengawas])
  await db.sebagai(pengawas, 'update pengguna set aktif = false where id = $1', [tl])
})

test('aktivitas terakhir hanya untuk Team Leader dan anggota kantornya', async () => {
  await db.sebagai(pengawas, `insert into cco (proyek_id, tanggal) values ($1, '2026-12-01')`, [p])
  const r = await db.sebagai(tl, 'select * from aktivitas_anggota()')
  expect(r.map((x) => x.pengguna_id).sort()).toEqual([tl, tl2, pengawas, admin].sort())
  expect(r.find((x) => x.pengguna_id === pengawas)!.terakhir).toBeTruthy()
  expect(r.find((x) => x.pengguna_id === admin)!.terakhir).toBeNull()
  expect(await db.sebagai(pengawas, 'select * from aktivitas_anggota()')).toEqual([])
})

test('proyek arsip hanya bisa dibaca sampai dikembalikan; buku uang Team Leader tetap bisa diisi', async () => {
  const bayar = () => db.sebagai(admin, `insert into transaksi (proyek_id, tanggal, uraian, jenis, kas, kategori, nominal) values ($1, '2026-12-01', 'Semen', 'keluar', 'bank', 'bahan', 1)`, [p])
  await bayar()
  await db.sebagai(tl, 'update proyek set diarsipkan_pada = now() where id = $1', [p])
  await expect(bayar()).rejects.toThrow(/diarsipkan/)
  await expect(db.sebagai(admin, 'delete from transaksi')).rejects.toThrow(/diarsipkan/)
  await expect(db.sebagai(tl, `update proyek set nama_sekolah = 'X' where id = $1`, [p])).rejects.toThrow(/diarsipkan/)
  expect(await db.sebagai(admin, 'select id from transaksi')).toHaveLength(1)
  await catat(tl)
  await db.sebagai(tl, 'update proyek set diarsipkan_pada = null where id = $1', [p])
  await bayar()
  // Proyek arsip tetap bisa dihapus beserta isinya
  await db.sebagai(tl, 'update proyek set diarsipkan_pada = now() where id = $1', [p])
  await db.sebagai(tl, 'delete from proyek where id = $1', [p])
  expect(await db.admin('select id from transaksi')).toEqual([])
})

test('uang Lainnya (tanpa proyek): catatan, riwayat, dan buktinya hanya untuk pencatatnya, juga dari Team Leader sekantor', async () => {
  const pribadi = (u: string, oleh = u) => db.sebagai(u, `insert into uang_tl (proyek_id, tanggal, jenis, nominal, uraian, dibuat_oleh) values (null, '2026-12-01', 'keluar', 35000, 'Makan', $1) returning id, dibuat_oleh`, [oleh])
  const berkas = (u: string, folder: string) => db.sebagai(u, `insert into storage.objects (bucket_id, name) values ('uang-tl', $1)`, [`${folder}/a/nota.jpg`])
  const x = (await one<{ id: string; dibuat_oleh: string }>(pribadi(tl, tl2)))
  expect(x.dibuat_oleh).toBe(tl)
  await berkas(tl, tl)
  await expect(berkas(tl2, tl)).rejects.toThrow(/row-level security/)
  for (const u of [pengawas, admin]) {
    await expect(pribadi(u)).rejects.toThrow(/row-level security/)
    await expect(berkas(u, u)).rejects.toThrow(/row-level security/)
  }
  for (const u of [tl2, luar, pengawas, admin]) {
    expect(await db.sebagai(u, 'select id from uang_tl')).toEqual([])
    expect(await db.sebagai(u, `select id from riwayat where tabel = 'uang_tl'`)).toEqual([])
    expect(await db.sebagai(u, `select name from storage.objects where bucket_id = 'uang-tl'`)).toEqual([])
    expect(await db.sebagai(u, 'update uang_tl set nominal = 1 returning id')).toEqual([])
    expect(await db.sebagai(u, 'delete from uang_tl returning id')).toEqual([])
  }
  expect(await db.sebagai(tl, `select id from riwayat where tabel = 'uang_tl'`)).toHaveLength(1)
  // Catatan proyek milik Team Leader lain tidak bisa dijadikan pribadi; catatan sendiri bisa, dan bisa kembali
  const y = (await catat(tl))[0].id
  await expect(db.sebagai(tl2, 'update uang_tl set proyek_id = null where id = $1', [y])).rejects.toThrow(/row-level security/)
  await db.sebagai(tl, 'update uang_tl set proyek_id = null where id = $1', [y])
  expect(await db.sebagai(tl2, 'select id from uang_tl')).toEqual([])
  await db.sebagai(tl, 'update uang_tl set proyek_id = $2 where id = $1', [x.id, p])
  expect(await db.sebagai(tl2, 'select id from uang_tl')).toEqual([{ id: x.id }])
  await expect(db.sebagai(tl, 'update uang_tl set proyek_id = gen_random_uuid() where id = $1', [x.id])).rejects.toThrow()
})

test('email bank: hanya pemiliknya yang melihat usulannya, tokennya tidak terbaca siapa pun, dan satu email jadi satu catatan', async () => {
  const mail = (await one<{ id: string }>(db.admin(`insert into uang_email (pengguna_id, gmail_id, sumber, jenis, nominal, tanggal) values ($1, 'g1', 'myBCA', 'keluar', 25000, '2026-12-01') returning id`, [tl]))).id
  await db.admin(`insert into gmail_koneksi (pengguna_id, email, mulai_dari) values ($1, 'a@b.id', now())`, [tl])
  await db.admin(`insert into gmail_token (pengguna_id, sandi) values ($1, 'x')`, [tl])
  expect(await db.sebagai(tl, 'select id from uang_email')).toHaveLength(1)
  for (const u of [tl2, luar, pengawas, admin]) {
    expect(await db.sebagai(u, 'select id from uang_email')).toEqual([])
    expect(await db.sebagai(u, 'select email from gmail_koneksi')).toEqual([])
    expect(await db.sebagai(u, 'update uang_email set diabaikan = true returning id')).toEqual([])
  }
  await expect(db.sebagai(tl, 'select * from gmail_token')).rejects.toThrow(/permission denied/)
  await expect(db.sebagai(tl, 'update uang_email set nominal = 1')).rejects.toThrow(/permission denied/)
  await expect(db.sebagai(tl, `insert into uang_email (pengguna_id, gmail_id, sumber, tanggal) values ($1, 'g2', 'x', '2026-12-01')`, [tl])).rejects.toThrow(/permission denied/)
  const dariEmail = (u: string) => db.sebagai(u, `insert into uang_tl (proyek_id, tanggal, jenis, nominal, uraian, email_id) values ($1, '2026-12-01', 'keluar', 25000, 'Toko', $2) returning id`, [p, mail])
  await expect(dariEmail(tl2)).rejects.toThrow(/foreign key/)
  const c = (await one<{ id: string }>(dariEmail(tl))).id
  await expect(dariEmail(tl)).rejects.toThrow(/unique/)
  await db.admin('delete from uang_email')
  expect(await db.sebagai(tl, 'select id, email_id, dibuat_oleh from uang_tl')).toEqual([{ id: c, email_id: null, dibuat_oleh: tl }])
})
