// @vitest-environment node
// Impor pustaka sebesar SE Bina Konstruksi 30/2025 (±2.100 sumber daya, ±2.300 AHSP × 6 komponen)
// harus selesai jauh di bawah batas waktu 8 detik per permintaan di Supabase.
// Ukuran waktu hanya bermakna di Postgres asli (PG_URL); di PGlite dilewati.
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

const adaPg = !!process.env.PG_URL
let db: Db, kantor: string, perencana: string

beforeEach(async () => {
  if (!adaPg) return
  db = await buatDb()
  kantor = ((await db.admin(`insert into kantor (nama) values ('A') returning id`))[0] as { id: string }).id
  perencana = await db.buatPengguna({ kantor, nama: 'Perencana' })
  const p = ((await db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN', '20311677', 'SD', 2026, 1) returning id`, [kantor]))[0] as { id: string }).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana')`, [p, perencana])
}, 60_000)

const N_SD = 2100
const N_AHSP = 2300
const SD = Array.from({ length: N_SD }, (_, i) => ({
  kode: `M.${String(i).padStart(4, '0')}`, nama: `Bahan ${i}`, jenis: 'bahan', satuan: 'kg', harga: 1000 + i,
}))
const AHSP = Array.from({ length: N_AHSP }, (_, i) => ({
  kode: `9.${i}`, uraian: `Pekerjaan ${i}`, satuan: 'm2',
  komponen: Array.from({ length: 6 }, (_, j) => ({ kode_sumber_daya: SD[(i * 7 + j * 13) % N_SD].kode, koefisien: `0.${j + 1}5` })),
}))

async function waktu(f: () => Promise<unknown>): Promise<number> {
  const t0 = performance.now()
  await f()
  return performance.now() - t0
}

test.skipIf(!adaPg)('impor sebesar SE 30/2025 selesai cepat dan lengkap', async () => {
  const tSd = await waktu(() => db.sebagai(perencana, `select impor_sumber_daya($1, 'Bogor', 2025, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify(SD)]))
  const tAhsp = await waktu(() => db.sebagai(perencana, `select impor_ahsp($1::jsonb, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify(AHSP)]))
  const [n] = await db.admin(`select (select count(*) from sumber_daya)::int sd, (select count(*) from harga_dasar)::int hd,
    (select count(*) from ahsp)::int ahsp, (select count(*) from ahsp_komponen)::int komponen`)
  expect(n).toEqual({ sd: N_SD, hd: N_SD, ahsp: N_AHSP, komponen: N_AHSP * 6 })
  expect(tSd).toBeLessThan(1500)
  expect(tAhsp).toBeLessThan(3000)
  // impor ulang file yang sama juga cepat
  const tUlang = await waktu(() => db.sebagai(perencana, `select impor_ahsp($1::jsonb, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify(AHSP)]))
  expect(tUlang).toBeLessThan(3000)
}, 120_000)
