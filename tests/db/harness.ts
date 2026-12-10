import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'

const disini = dirname(fileURLToPath(import.meta.url))
const akar = join(disini, '..', '..')
const stub = readFileSync(join(disini, 'auth-stub.sql'), 'utf8')
const folderMigrasi = join(akar, 'supabase', 'migrations')
const migrasi = readdirSync(folderMigrasi)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(folderMigrasi, f), 'utf8'))

export type Row = Record<string, unknown>

export interface Db {
  /** Jalankan SQL sebagai pengguna login (uid) atau anon (null), dengan RLS aktif. */
  sebagai(uid: string | null, sql: string, params?: unknown[]): Promise<Row[]>
  /** Jalankan SQL sebagai superuser (tanpa RLS). */
  admin(sql: string, params?: unknown[]): Promise<Row[]>
  /** Buat akun auth + baris pengguna di kantor tertentu; mengembalikan uid. */
  buatPengguna(opsi: { kantor: string; nama: string; teamLeader?: boolean }): Promise<string>
}

let nomorDb = 0

/**
 * Bila PG_URL diisi (mis. postgres://postgres@localhost:5444/postgres), tes memakai Postgres asli:
 * tiap buatDb() membuat database baru berisi tiruan auth/storage + semua migrasi.
 * Tanpa PG_URL tes memakai PGlite di memori.
 */
export async function buatDb(): Promise<Db> {
  if (process.env.PG_URL) return buatDbPg(process.env.PG_URL)
  return buatDbPglite()
}

/** Koneksi tambahan ke database tes yang sama (untuk uji bersamaan). Hanya dengan PG_URL. */
export type Koneksi = Db & { tutup(): Promise<void> }

async function buatDbPg(url: string): Promise<Db & { koneksiBaru(): Promise<Koneksi> }> {
  const { Client, types } = await import('pg')
  // Seperti PostgREST/PGlite: bigint dibaca sebagai angka JSON, bukan teks.
  types.setTypeParser(20, Number)
  const induk = new Client({ connectionString: url })
  await induk.connect()
  const nama = `uji_${process.pid}_${Date.now()}_${nomorDb++}`
  await induk.query(`create database ${nama}`)
  await induk.end()
  const urlDb = url.replace(/\/[^/?]*(\?|$)/, `/${nama}$1`)

  const sambung = async (): Promise<Koneksi> => {
    const c = new Client({ connectionString: urlDb })
    await c.connect()
    const admin = async (sql: string, params: unknown[] = []) => (await c.query(sql, params)).rows as Row[]
    const sebagai = async (uid: string | null, sql: string, params: unknown[] = []) => {
      await c.query('begin')
      try {
        await c.query(`set local role ${uid ? 'authenticated' : 'anon'}`)
        await c.query(`select set_config('request.jwt.claims', $1, true)`, [
          JSON.stringify(uid ? { sub: uid, role: 'authenticated' } : { role: 'anon' }),
        ])
        const r = (await c.query(sql, params)).rows as Row[]
        await c.query('commit')
        return r
      } catch (e) {
        await c.query('rollback')
        throw e
      }
    }
    return { admin, sebagai, buatPengguna: buatPenggunaDengan(admin), tutup: () => c.end() }
  }

  const utama = await sambung()
  await utama.admin(stub)
  for (const sql of migrasi) await utama.admin(sql)
  return { ...utama, koneksiBaru: sambung }
}

const buatPenggunaDengan = (admin: Db['admin']) => async (opsi: { kantor: string; nama: string; teamLeader?: boolean }) => {
  const id = randomUUID()
  const email = `${opsi.nama.toLowerCase().replace(/\s+/g, '.')}@contoh.id`
  await admin('insert into auth.users (id, email) values ($1, $2)', [id, email])
  await admin(
    'insert into public.pengguna (id, kantor_id, nama, email, team_leader) values ($1, $2, $3, $4, $5)',
    [id, opsi.kantor, opsi.nama, email, opsi.teamLeader ?? false],
  )
  return id
}

async function buatDbPglite(): Promise<Db> {
  const pg = new PGlite()
  await pg.exec(stub)
  for (const sql of migrasi) await pg.exec(sql)

  const admin = async (sql: string, params: unknown[] = []) =>
    (await pg.query<Row>(sql, params)).rows

  const sebagai = async (uid: string | null, sql: string, params: unknown[] = []) =>
    pg.transaction(async (tx) => {
      await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
        JSON.stringify(uid ? { sub: uid, role: 'authenticated' } : { role: 'anon' }),
      ])
      return (await tx.query<Row>(sql, params)).rows
    })

  const buatPengguna = async (opsi: { kantor: string; nama: string; teamLeader?: boolean }) => {
    const id = randomUUID()
    const email = `${opsi.nama.toLowerCase().replace(/\s+/g, '.')}@contoh.id`
    await admin('insert into auth.users (id, email) values ($1, $2)', [id, email])
    await admin(
      'insert into public.pengguna (id, kantor_id, nama, email, team_leader) values ($1, $2, $3, $4, $5)',
      [id, opsi.kantor, opsi.nama, email, opsi.teamLeader ?? false],
    )
    return id
  }

  return { sebagai, admin, buatPengguna }
}
