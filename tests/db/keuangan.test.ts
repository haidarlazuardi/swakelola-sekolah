// @vitest-environment node
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db, kantor: string, admin: string, pengawas: string, tl: string, p: string
const one = async <T>(q: Promise<Record<string, unknown>[]>) => (await q)[0] as T

beforeEach(async () => {
  db = await buatDb()
  kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  admin = await db.buatPengguna({ kantor, nama: 'Admin' })
  pengawas = await db.buatPengguna({ kantor, nama: 'Pengawas' })
  tl = await db.buatPengguna({ kantor, nama: 'TL', teamLeader: true })
  p = (await one<{ id: string }>(db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN', '20311677', 'SD', 2026, 300000000) returning id`, [kantor]))).id
  await db.admin(`insert into penugasan (proyek_id, pengguna_id, jabatan) values ($1, $2, 'admin'), ($1, $3, 'pengawas')`, [p, admin, pengawas])
}, 30_000)

const trx = (o: Record<string, unknown> = {}) => JSON.stringify({
  id: '33333333-3333-4333-8333-333333333333', proyek_id: p, tanggal: '2026-08-06', uraian: 'Beli semen 40 zak', jenis: 'keluar',
  kas: 'tunai', kategori: 'bahan', nominal: 2600000, penerima: 'TB Maju', pajak: [{ jenis: 'pph22', nominal: 39000 }], ...o,
})

test('admin mencatat transaksi beserta pajak; edit mengganti daftar pajak', async () => {
  await db.sebagai(admin, `select simpan_transaksi($1)`, [trx()])
  await db.sebagai(admin, `select simpan_transaksi($1)`, [trx({ pajak: [{ jenis: 'ppn', nominal: 286000, disetor_pada: '2026-08-10' }] })])
  expect(await db.admin(`select jenis, nominal, disetor_pada::text d from transaksi_pajak`)).toEqual([{ jenis: 'ppn', nominal: 286000, d: '2026-08-10' }])
})

test('pengawas boleh membaca transaksi tetapi tidak menulis', async () => {
  await db.sebagai(admin, `select simpan_transaksi($1)`, [trx()])
  expect(await db.sebagai(pengawas, `select uraian from transaksi`)).toEqual([{ uraian: 'Beli semen 40 zak' }])
  await expect(db.sebagai(pengawas, `select simpan_transaksi($1)`, [trx({ id: '44444444-4444-4444-8444-444444444444' })])).rejects.toThrow(/row-level security/)
})

test('pindah buku wajib punya kas tujuan berbeda', async () => {
  await expect(db.sebagai(admin, `select simpan_transaksi($1)`, [trx({ jenis: 'pindah', kategori: 'pindah_buku', kas: 'bank', ke_kas: 'bank', pajak: [] })])).rejects.toThrow(/transaksi_pindah/)
  await db.sebagai(admin, `select simpan_transaksi($1)`, [trx({ jenis: 'pindah', kategori: 'pindah_buku', kas: 'bank', ke_kas: 'tunai', pajak: [] })])
})

test('plafon & pengeluaran aktual hanya terlihat Admin dan TL', async () => {
  const pl = (await one<{ id: string }>(db.sebagai(admin, `insert into pelaksana (proyek_id, nama, plafon) values ($1, 'Pak Joko', 250000000) returning id`, [p]))).id
  await db.sebagai(admin, `insert into pengeluaran_aktual (proyek_id, pelaksana_id, tanggal, uraian, kategori, nominal) values ($1, $2, '2026-08-06', 'Semen', 'bahan', 2500000)`, [p, pl])
  expect(await db.sebagai(pengawas, `select * from pelaksana`)).toEqual([])
  expect(await db.sebagai(pengawas, `select * from pengeluaran_aktual`)).toEqual([])
  expect(await db.sebagai(tl, `select nama from pelaksana`)).toEqual([{ nama: 'Pak Joko' }])
})

test('hari kerja pekerja dicatat per tanggal; lebih dari 1,5 hari ditolak', async () => {
  const pk = (await one<{ id: string }>(db.sebagai(admin, `insert into pekerja (proyek_id, nama, jenis, upah_harian) values ($1, 'Udin', 'tukang', 145000) returning id`, [p]))).id
  await db.sebagai(admin, `insert into hari_kerja (pekerja_id, proyek_id, tanggal, hari) values ($1, $2, '2026-08-06', 1)`, [pk, p])
  await expect(db.sebagai(admin, `insert into hari_kerja (pekerja_id, proyek_id, tanggal, hari) values ($1, $2, '2026-08-07', 2)`, [pk, p])).rejects.toThrow(/check/)
})
