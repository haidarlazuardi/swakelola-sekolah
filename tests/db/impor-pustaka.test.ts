// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db, kantor: string, perencana: string, pengawas: string
beforeEach(async () => {
  db = await buatDb()
  kantor = ((await db.admin(`insert into kantor (nama) values ('A') returning id`))[0] as { id: string }).id
  perencana = await db.buatPengguna({ kantor, nama: 'Haidar' })
  pengawas = await db.buatPengguna({ kantor, nama: 'Budi' })
  const p = ((await db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN', '20311677', 'SD', 2026, 1) returning id`, [kantor]))[0] as { id: string }).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'perencana'), ($1, $3, 'pengawas')`, [p, perencana, pengawas])
}, 30_000)

const SD = [
  { kode: 'M.01', nama: 'Semen', jenis: 'bahan', satuan: 'kg', harga: 1300 },
  { kode: 'L.01', nama: 'Pekerja', jenis: 'upah', satuan: 'OH', harga: 105000 },
]

test('impor_sumber_daya menambah sumber daya dan harga dasar daerah/tahun; impor ulang memperbarui', async () => {
  await db.sebagai(perencana, `select impor_sumber_daya($1, 'Wonogiri', 2026, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify(SD)])
  await db.sebagai(perencana, `select impor_sumber_daya($1, 'Wonogiri', 2026, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify([{ ...SD[0], nama: 'Semen PC', harga: 1400 }])])
  const r = await db.admin(`select s.kode, s.nama, h.harga from sumber_daya s join harga_dasar h on h.sumber_daya_id = s.id order by s.kode`)
  expect(r).toEqual([{ kode: 'L.01', nama: 'Pekerja', harga: 105000 }, { kode: 'M.01', nama: 'Semen PC', harga: 1400 }])
})

test('impor_ahsp mengganti komponen AHSP yang sudah ada', async () => {
  await db.sebagai(perencana, `select impor_sumber_daya($1, 'Wonogiri', 2026, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify(SD)])
  const a = [{ kode: 'A.1', uraian: 'Bata', satuan: 'm2', komponen: [{ kode_sumber_daya: 'M.01', koefisien: '11.5' }, { kode_sumber_daya: 'L.01', koefisien: '0.3' }] }]
  await db.sebagai(perencana, `select impor_ahsp($1, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify(a)])
  a[0].komponen = [{ kode_sumber_daya: 'L.01', koefisien: '0.25' }]
  await db.sebagai(perencana, `select impor_ahsp($1, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify(a)])
  const r = await db.admin(`select s.kode, k.koefisien::text as koef from ahsp_komponen k join sumber_daya s on s.id = k.sumber_daya_id`)
  expect(r).toEqual([{ kode: 'L.01', koef: '0.250000' }])
})

test('impor_ahsp gagal sebagian = tidak ada yang tersimpan', async () => {
  await db.sebagai(perencana, `select impor_sumber_daya($1, 'Wonogiri', 2026, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify(SD)])
  const a = [
    { kode: 'A.1', uraian: 'Bata', satuan: 'm2', komponen: [{ kode_sumber_daya: 'M.01', koefisien: '11.5' }] },
    { kode: 'A.2', uraian: 'Salah', satuan: 'm2', komponen: [{ kode_sumber_daya: 'X.99', koefisien: '1' }] },
  ]
  await expect(db.sebagai(perencana, `select impor_ahsp($1, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify(a)])).rejects.toThrow(/X\.99/)
  expect(await db.admin('select id from ahsp')).toHaveLength(0)
})

test('impor ditolak untuk yang tidak berhak mengelola pustaka', async () => {
  await expect(db.sebagai(pengawas, `select impor_sumber_daya($1, 'Wonogiri', 2026, (select id from pustaka where jenis = 'custom'))`, [JSON.stringify(SD)])).rejects.toThrow(/row-level security/)
})
