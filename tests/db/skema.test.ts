// @vitest-environment node
import { beforeAll, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db
let kantor: string, perencana: string, proyek: string, menu: string

const one = async <T = Record<string, unknown>>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T

beforeAll(async () => {
  db = await buatDb()
  kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  perencana = await db.buatPengguna({ kantor, nama: 'Perencana' })
  proyek = (await one<{ id: string }>(db.admin(
    `insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN 1', '20311677', 'SD', 2026, 1) returning id`, [kantor]))).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana')`, [proyek, perencana])
  menu = (await one<{ id: string }>(db.sebagai(perencana,
    `insert into rab_menu (proyek_id, urutan, kategori, nama) values ($1, 1, 'persiapan', 'Persiapan') returning id`, [proyek]))).id
}, 60_000)

test('setiap foreign key punya indeks yang diawali kolom FK-nya', async () => {
  const tanpa = await db.admin(`
    select c.conrelid::regclass::text as tabel, c.conname
    from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace and n.nspname = 'public'
    where c.contype = 'f'
      and not exists (
        select 1 from pg_index i
        where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]
      )
    order by 1, 2`)
  expect(tanpa).toEqual([])
})

test('kebijakan RLS tabel proyek tidak memanggil fungsi hak per baris', async () => {
  const per = await db.admin(`
    select tablename, policyname from pg_policies
    where schemaname = 'public'
      and (coalesce(qual, '') || coalesce(with_check, '')) ~ 'app\\.(boleh_lihat_proyek|tl_proyek|anggota_proyek|punya_jabatan|boleh_ubah_rab|boleh_unggah_foto)\\(proyek_id'
    order by 1, 2`)
  expect(per).toEqual([])
  const kantorPerBaris = await db.admin(`
    select tablename, policyname from pg_policies
    where schemaname = 'public' and (coalesce(qual, '') || coalesce(with_check, '')) ~ '= app\\.kantor_saya\\(\\)'`)
  expect(kantorPerBaris).toEqual([])
})

test('daerah berspasi atau kosong ditolak; tahun di luar 2000–2100 ditolak', async () => {
  await expect(db.sebagai(perencana, `insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, ' Bogor', 2026)`, [proyek])).rejects.toThrow(/check/)
  await expect(db.sebagai(perencana, `insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, '', 2026)`, [proyek])).rejects.toThrow(/check/)
  await expect(db.sebagai(perencana, `insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, 'Bogor', 1900)`, [proyek])).rejects.toThrow(/check/)
})

test('dibuat_oleh dan dibuat_pada tidak berubah saat update; rab_item baru punya dibuat_pada', async () => {
  const item = await one<{ id: string; dibuat_pada: string }>(db.sebagai(perencana,
    `insert into rab_item (proyek_id, menu_id, urutan, uraian, satuan, volume, harga_manual)
     values ($1, $2, 1, 'Papan', 'set', 1, 1000) returning id, dibuat_pada::text`, [proyek, menu]))
  expect(item.dibuat_pada).toBeTruthy()
  const r = await one<{ dibuat_oleh: string; dibuat_pada: string }>(db.sebagai(perencana,
    `update rab_item set dibuat_oleh = null, dibuat_pada = '2000-01-01', volume = 2 where id = $1 returning dibuat_oleh, dibuat_pada::text`, [item.id]))
  expect(r.dibuat_oleh).toBe(perencana)
  expect(r.dibuat_pada).toBe(item.dibuat_pada)
})
