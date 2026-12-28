// @vitest-environment node
// Pejabat sekolah: baris PPK diganti Perencana dan Pengawas (nama & NIP untuk blok tanda tangan dokumen).
import { beforeEach, expect, test } from 'vitest'
import { buatDb, type Db } from './harness'

let db: Db, tl: string, p: string
const one = async <T>(x: Promise<Record<string, unknown>[]>) => (await x)[0] as T
const DATA = JSON.stringify({ nama_sekolah: 'SDN', npsn: '20311677', jenjang: 'SD', tahun_anggaran: 2026, nilai_bantuan: 1 })
const simpan = (pejabat: object[]) => db.sebagai(tl, `select simpan_proyek($1, $2, $3)`, [p, DATA, JSON.stringify(pejabat)])

beforeEach(async () => {
  db = await buatDb()
  const kantor = (await one<{ id: string }>(db.admin(`insert into kantor (nama) values ('A') returning id`))).id
  tl = await db.buatPengguna({ kantor, nama: 'TL', teamLeader: true })
  p = (await one<{ id: string }>(db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'SDN', '20311677', 'SD', 2026, 1) returning id`, [kantor]))).id
}, 30_000)

test('nama & NIP perencana dan pengawas disimpan lewat simpan_proyek', async () => {
  await simpan([
    { peran: 'kepala_sekolah', nama: 'Bu Kepala', nip: '' },
    { peran: 'perencana', nama: 'Ir. Rina', nip: '198001012005012001' },
    { peran: 'pengawas', nama: 'Budi, S.T.', nip: '' },
  ])
  expect(await db.admin(`select peran, nama, nip from pejabat_proyek where proyek_id = $1 order by peran`, [p])).toEqual([
    { peran: 'kepala_sekolah', nama: 'Bu Kepala', nip: null },
    { peran: 'pengawas', nama: 'Budi, S.T.', nip: null },
    { peran: 'perencana', nama: 'Ir. Rina', nip: '198001012005012001' },
  ])
})

test('PPK lama hilang begitu pejabat disimpan tanpa PPK; peran tak dikenal ditolak', async () => {
  await db.admin(`insert into pejabat_proyek (proyek_id, peran, nama) values ($1, 'ppk', 'Pak PPK')`, [p])
  await simpan([{ peran: 'kepala_sekolah', nama: 'Bu Kepala', nip: '' }])
  expect(await db.admin(`select peran from pejabat_proyek where proyek_id = $1`, [p])).toEqual([{ peran: 'kepala_sekolah' }])
  await expect(simpan([{ peran: 'kepala_sekolah', nama: 'Bu Kepala', nip: '' }, { peran: 'bupati', nama: 'X', nip: '' }])).rejects.toThrow()
})
