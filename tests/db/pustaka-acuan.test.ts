// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db, kantor: string, perencana: string, pengawas: string, proyek: string, custom: string
const one = async <T>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T

beforeEach(async () => {
  db = await buatDb()
  kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  perencana = await db.buatPengguna({ kantor, nama: 'Perencana' })
  pengawas = await db.buatPengguna({ kantor, nama: 'Pengawas' })
  proyek = (await one<{ id: string }>(db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN', '20311677', 'SD', 2026, 1) returning id`, [kantor]))).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana'), ($1, $3, 'pengawas')`, [proyek, perencana, pengawas])
  custom = (await one<{ id: string }>(db.admin(`select id from pustaka where kantor_id = $1 and jenis = 'custom'`, [kantor]))).id
}, 30_000)

const buatAcuan = async (nama: string) =>
  (await one<{ id: string }>(db.sebagai(perencana, `insert into pustaka (kantor_id, nama, jenis) values ($1, $2, 'acuan') returning id`, [kantor, nama]))).id
const SD = (harga: number) => JSON.stringify([{ kode: 'M.01', nama: 'Semen', jenis: 'bahan', satuan: 'kg', harga }])
const AHSP = (koef: string) => JSON.stringify([{ kode: '2.2.1', uraian: 'Beton', satuan: 'm3', komponen: [{ kode_sumber_daya: 'M.01', koefisien: koef }] }])

test('kantor baru otomatis punya satu pustaka Custom yang tidak bisa dihapus', async () => {
  expect(custom).toBeTruthy()
  await db.sebagai(perencana, `delete from pustaka where id = $1`, [custom])
  expect(await db.admin(`select id from pustaka where id = $1`, [custom])).toHaveLength(1)
})

test('dua pustaka acuan boleh memakai kode AHSP yang sama dengan koefisien berbeda', async () => {
  const dki = await buatAcuan('HSPK DKI 2025')
  const jabar = await buatAcuan('SE 30/2025 Jawa Barat')
  await db.sebagai(perencana, `select impor_sumber_daya($1, 'Jakarta', 2025, $2)`, [SD(1400), dki])
  await db.sebagai(perencana, `select impor_sumber_daya($1, 'Bogor', 2025, $2)`, [SD(1300), jabar])
  await db.sebagai(perencana, `select impor_ahsp($1, $2)`, [AHSP('320'), dki])
  await db.sebagai(perencana, `select impor_ahsp($1, $2)`, [AHSP('326'), jabar])
  const r = await db.admin(`select p.nama, k.koefisien::text koef from ahsp a join pustaka p on p.id = a.pustaka_id
    join ahsp_komponen k on k.ahsp_id = a.id order by p.nama`)
  expect(r).toEqual([{ nama: 'HSPK DKI 2025', koef: '320.000000' }, { nama: 'SE 30/2025 Jawa Barat', koef: '326.000000' }])
})

test('AHSP Custom boleh memakai sumber daya pustaka acuan lewat sumber_daya_id', async () => {
  const jabar = await buatAcuan('SE Jabar')
  await db.sebagai(perencana, `select impor_sumber_daya($1, 'Bogor', 2025, $2)`, [SD(1300), jabar])
  const sd = (await one<{ id: string }>(db.admin(`select id from sumber_daya where kode = 'M.01'`))).id
  const a = [{ kode: 'C.01', uraian: 'Pekerjaan khusus', satuan: 'ls', komponen: [{ sumber_daya_id: sd, koefisien: '2' }] }]
  await db.sebagai(perencana, `select impor_ahsp($1, $2)`, [JSON.stringify(a), custom])
  expect(await db.admin(`select a.kode from ahsp a where a.pustaka_id = $1`, [custom])).toEqual([{ kode: 'C.01' }])
})

test('sumber_daya_id dari kantor lain ditolak', async () => {
  const lain = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('B') returning id`))).id
  const sdLain = (await one<{ id: string }>(db.admin(`insert into sumber_daya (kantor_id, kode, nama, jenis, satuan) values ($1, 'Z.01', 'Rahasia', 'bahan', 'kg') returning id`, [lain]))).id
  const a = [{ kode: 'C.02', uraian: 'X', satuan: 'ls', komponen: [{ sumber_daya_id: sdLain, koefisien: '1' }] }]
  await expect(db.sebagai(perencana, `select impor_ahsp($1, $2)`, [JSON.stringify(a), custom])).rejects.toThrow(/tidak ada di pustaka/)
})

test('impor ke pustaka kantor lain ditolak', async () => {
  const lain = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('B') returning id`))).id
  const pLain = (await one<{ id: string }>(db.admin(`select id from pustaka where kantor_id = $1`, [lain]))).id
  await expect(db.sebagai(perencana, `select impor_sumber_daya($1, 'Bogor', 2025, $2)`, [SD(1), pLain])).rejects.toThrow(/Pustaka tidak ditemukan/)
})

test('pengawas tidak bisa membuat pustaka acuan', async () => {
  await expect(db.sebagai(pengawas, `insert into pustaka (kantor_id, nama, jenis) values ($1, 'X', 'acuan')`, [kantor])).rejects.toThrow(/row-level security/)
})

test('impor RAB mencari kode di pustaka acuan proyek lalu di Custom', async () => {
  const dki = await buatAcuan('DKI')
  const jabar = await buatAcuan('Jabar')
  await db.sebagai(perencana, `select impor_sumber_daya($1, 'Bogor', 2025, $2)`, [SD(1300), dki])
  await db.sebagai(perencana, `select impor_sumber_daya($1, 'Bogor', 2025, $2)`, [SD(1300), jabar])
  await db.sebagai(perencana, `select impor_ahsp($1, $2)`, [AHSP('1'), dki])
  await db.sebagai(perencana, `select impor_ahsp($1, $2)`, [AHSP('2'), jabar])
  const sd = (await one<{ id: string }>(db.admin(`select id from sumber_daya where pustaka_id = $1`, [jabar]))).id
  await db.sebagai(perencana, `select impor_ahsp($1, $2)`, [JSON.stringify([{ kode: 'C.01', uraian: 'Khusus', satuan: 'ls', komponen: [{ sumber_daya_id: sd, koefisien: '1' }] }]), custom])
  await db.sebagai(perencana, `insert into rab_pengaturan (proyek_id, daerah, tahun, pustaka_id) values ($1, 'Bogor', 2025, $2)`, [proyek, jabar])
  const data = { menu: [{ kategori: 'rehabilitasi', nama: 'Kelas', jumlah: 1, satuan: 'Ruang' }],
    item: [{ menuIndex: 0, kode_ahsp: '2.2.1', uraian: 'Beton', satuan: 'm3', volume: '1', harga_manual: null },
      { menuIndex: 0, kode_ahsp: 'C.01', uraian: 'Khusus', satuan: 'ls', volume: '1', harga_manual: null }] }
  await db.sebagai(perencana, `select impor_rab($1, $2)`, [proyek, JSON.stringify(data)])
  const r = await db.admin(`select p.nama from rab_item i join ahsp a on a.id = i.ahsp_id join pustaka p on p.id = a.pustaka_id order by i.urutan`)
  expect(r).toEqual([{ nama: 'Jabar' }, { nama: 'Custom' }])
})

test('impor RAB tanpa pustaka acuan dan kode ganda di beberapa pustaka meminta memilih acuan', async () => {
  const dki = await buatAcuan('DKI')
  const jabar = await buatAcuan('Jabar')
  for (const p of [dki, jabar]) {
    await db.sebagai(perencana, `select impor_sumber_daya($1, 'Bogor', 2025, $2)`, [SD(1300), p])
    await db.sebagai(perencana, `select impor_ahsp($1, $2)`, [AHSP('1'), p])
  }
  await db.sebagai(perencana, `insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, 'Bogor', 2025)`, [proyek])
  const data = { menu: [{ kategori: 'rehabilitasi', nama: 'Kelas', jumlah: 1, satuan: 'Ruang' }],
    item: [{ menuIndex: 0, kode_ahsp: '2.2.1', uraian: 'Beton', satuan: 'm3', volume: '1', harga_manual: null }] }
  await expect(db.sebagai(perencana, `select impor_rab($1, $2)`, [proyek, JSON.stringify(data)])).rejects.toThrow(/Pilih pustaka acuan/)
})
