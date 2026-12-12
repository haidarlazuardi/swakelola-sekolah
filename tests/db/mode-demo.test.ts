// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db, kantor: string, demo: string, biasa: string
const one = async <T>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T

beforeEach(async () => {
  db = await buatDb()
  kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('Demo') returning id`))).id
  demo = await db.buatPengguna({ kantor, nama: 'Demo', teamLeader: true })
  biasa = await db.buatPengguna({ kantor, nama: 'Biasa', teamLeader: true })
  await db.admin(`update pengguna set demo = true where id = $1`, [demo])
  for (const npsn of ['20311677', '20311678']) {
    await db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SD', $2, 'SD', 2026, 1)`, [kantor, npsn])
  }
}, 30_000)

test('akun demo berganti ke mode pengawas: bukan TL lagi, jadi pengawas di semua proyek', async () => {
  await db.sebagai(demo, `select demo_ganti_mode('pengawas')`)
  expect(await db.admin(`select team_leader from pengguna where id = $1`, [demo])).toEqual([{ team_leader: false }])
  expect(await db.admin(`select jabatan from penugasan where pengguna_id = $1`, [demo])).toEqual([{ jabatan: 'pengawas' }, { jabatan: 'pengawas' }])
})

test('kembali ke mode Team Leader menghapus penugasan mode sebelumnya', async () => {
  await db.sebagai(demo, `select demo_ganti_mode('admin')`)
  await db.sebagai(demo, `select demo_ganti_mode('team_leader')`)
  expect(await db.admin(`select team_leader from pengguna where id = $1`, [demo])).toEqual([{ team_leader: true }])
  expect(await db.admin(`select jabatan from penugasan where pengguna_id = $1`, [demo])).toEqual([])
})

test('akun biasa tidak bisa memakai mode demo', async () => {
  await expect(db.sebagai(biasa, `select demo_ganti_mode('pengawas')`)).rejects.toThrow(/Hanya akun demo/)
})

test('kolom demo tidak bisa dinyalakan dari aplikasi, bahkan oleh Team Leader', async () => {
  await expect(db.sebagai(biasa, `update pengguna set demo = true where id = $1`, [biasa])).rejects.toThrow(/Kolom demo|permission denied/)
})

test('mode tidak dikenal ditolak', async () => {
  await expect(db.sebagai(demo, `select demo_ganti_mode('kepala_sekolah')`)).rejects.toThrow(/tidak dikenal/)
})
