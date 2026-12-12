// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db
let kA: string, kB: string, tlA: string, tlB: string, perencana: string, pengawas: string, pA: string

const one = async <T = Record<string, unknown>>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T
const n = async (sql: string, params: unknown[] = []) => Number((await one<{ n: number }>(db.admin(sql, params))).n)

beforeEach(async () => {
  db = await buatDb()
  kA = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  kB = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('B') returning id`))).id
  tlA = await db.buatPengguna({ kantor: kA, nama: 'TL A', teamLeader: true })
  tlB = await db.buatPengguna({ kantor: kB, nama: 'TL B', teamLeader: true })
  perencana = await db.buatPengguna({ kantor: kA, nama: 'Perencana' })
  pengawas = await db.buatPengguna({ kantor: kA, nama: 'Pengawas' })
  pA = (await one<{ id: string }>(db.admin(
    `insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN A', '20311677', 'SD', 2026, 1) returning id`, [kA]))).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana'), ($1, $2, 'pengawas'), ($1, $3, 'pengawas')`, [pA, perencana, pengawas])
}, 60_000)

test('berkas proyek yang dihapus hanya terlihat dan terhapus oleh TL kantornya sendiri', async () => {
  await db.admin(`insert into storage.objects (bucket_id, name, owner_id, created_at, updated_at) values ('foto', $1, $2, now() - interval '2 days', now() - interval '2 days')`, [`${pA}/x.webp`, pengawas])
  await db.sebagai(tlA, 'delete from proyek where id = $1', [pA])
  expect(await db.sebagai(tlB, 'select name from storage.objects where name = $1', [`${pA}/x.webp`])).toHaveLength(0)
  expect(await db.sebagai(tlB, 'select name from berkas_yatim()')).toHaveLength(0)
  expect(await db.sebagai(tlB, 'delete from storage.objects where name = $1 returning id', [`${pA}/x.webp`])).toHaveLength(0)
  expect(await db.sebagai(tlA, 'select name from berkas_yatim()')).toHaveLength(1)
  expect(await db.sebagai(tlA, 'delete from storage.objects where name = $1 returning id', [`${pA}/x.webp`])).toHaveLength(1)
})

test('berkas yang baru saja ditimpa ulang (kirim ulang antrean) tidak dianggap yatim walau dibuat lama', async () => {
  await db.admin(`insert into storage.objects (bucket_id, name, created_at, updated_at) values ('foto', $1, now() - interval '3 days', now())`, [`${pA}/kirim-ulang.webp`])
  expect(await db.sebagai(tlA, 'select name from berkas_yatim()')).toHaveLength(0)
})

test('impor ulang pustaka AHSP yang sama tidak menambah riwayat komponen; perubahan tercatat seperlunya', async () => {
  await db.sebagai(tlA, `select impor_sumber_daya('[{"kode":"M.01","nama":"Semen","jenis":"bahan","satuan":"kg","harga":1300},{"kode":"L.01","nama":"Pekerja","jenis":"upah","satuan":"OH","harga":105000}]'::jsonb, 'Bogor', 2026, (select id from pustaka where jenis = 'custom'))`)
  const data = (koef: string, pakaiL: boolean) => JSON.stringify([{ kode: 'A.1', uraian: 'Bata', satuan: 'm2', komponen: [
    { kode_sumber_daya: 'M.01', koefisien: koef }, ...(pakaiL ? [{ kode_sumber_daya: 'L.01', koefisien: '0.3' }] : []),
  ] }])
  await db.sebagai(tlA, `select impor_ahsp($1::jsonb, (select id from pustaka where jenis = 'custom'))`, [data('11.5', true)])
  const awal = await n(`select count(*) as n from riwayat where tabel in ('ahsp', 'ahsp_komponen')`)
  await db.sebagai(tlA, `select impor_ahsp($1::jsonb, (select id from pustaka where jenis = 'custom'))`, [data('11.5', true)])
  expect(await n(`select count(*) as n from riwayat where tabel in ('ahsp', 'ahsp_komponen')`)).toBe(awal)
  await db.sebagai(tlA, `select impor_ahsp($1::jsonb, (select id from pustaka where jenis = 'custom'))`, [data('12', false)])
  const r = await db.admin(`select aksi from riwayat where tabel = 'ahsp_komponen' order by id desc limit 2`)
  expect(r.map((x) => x.aksi).sort()).toEqual(['hapus', 'ubah'])
  expect(await n(`select count(*) as n from ahsp_komponen`)).toBe(1)
})

test('riwayat tambah tidak menyalin seluruh baris (baris hidup sudah menyimpannya)', async () => {
  await db.sebagai(perencana, `insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 1, 'persiapan', 'Persiapan')`, [pA])
  const r = await one<{ data_baru: unknown }>(db.admin(`select data_baru from riwayat where tabel = 'rab_menu' and aksi = 'tambah'`))
  expect(r.data_baru).toBeNull()
})

test('dibuat_oleh tidak bisa dipalsukan saat insert', async () => {
  const r = await one<{ dibuat_oleh: string }>(db.sebagai(perencana,
    `insert into rab_menu (proyek_id, urutan, kategori, nama, dibuat_oleh) values ($1, 1, 'persiapan', 'Persiapan', $2) returning dibuat_oleh`, [pA, pengawas]))
  expect(r.dibuat_oleh).toBe(perencana)
})

test('tidak ada kebijakan FOR ALL (setiap baca tidak ikut mengevaluasi syarat tulis)', async () => {
  expect(await db.admin(`select tablename, policyname from pg_policies where schemaname = 'public' and cmd = 'ALL'`)).toEqual([])
})

test('riwayat pustaka mencatat jabatan yang relevan saja; perubahan pengguna tercatat', async () => {
  await db.sebagai(perencana, `insert into sumber_daya (kantor_id, kode, nama, jenis, satuan) values ($1, 'M.09', 'Kerikil', 'bahan', 'm3')`, [kA])
  const r = await one<{ jabatan_saat_input: string[] }>(db.admin(`select jabatan_saat_input from riwayat where tabel = 'sumber_daya'`))
  expect(r.jabatan_saat_input).toEqual(['perencana'])
  await db.sebagai(tlA, 'update pengguna set aktif = false where id = $1', [pengawas])
  const p = await one<{ kantor_id: string; data_baru: unknown }>(db.admin(`select kantor_id, data_baru from riwayat where tabel = 'pengguna' and aksi = 'ubah'`))
  expect(p).toEqual({ kantor_id: kA, data_baru: { aktif: false } })
})

test('fungsi definer/immutable punya search_path tetap', async () => {
  const r = await db.admin(`
    select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('app', 'public') and p.prokind = 'f'
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`)
  expect(r).toEqual([])
})

test('tukar urutan dan pengesahan tetap berjalan dengan kunci yang lebih ringan', async () => {
  await db.admin(`insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, 'Bogor', 2026)`, [pA])
  const m = (await one<{ id: string }>(db.sebagai(perencana, `insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 1, 'persiapan', 'P') returning id`, [pA]))).id
  await db.sebagai(perencana, `insert into rab_item (id, proyek_id, menu_id, urutan, uraian, satuan, volume, harga_manual) values ($1, $2, $3, 1, 'X', 'ls', 1, 1)`, [randomUUID(), pA, m])
  await db.sebagai(perencana, 'select sahkan_rab($1)', [pA])
  expect(await db.sebagai(perencana, `update rab_item set volume = 2 where proyek_id = $1 returning id`, [pA])).toHaveLength(0)
  await expect(db.admin(`update rab_item set volume = 2 where proyek_id = $1`, [pA])).rejects.toThrow(/RAB sudah disahkan/)
})
