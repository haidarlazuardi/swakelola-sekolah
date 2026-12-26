// @vitest-environment node
import { expect, test } from 'vitest'
import { buatDb } from './harness'

test('urutan proyek: tiap pengguna hanya melihat dan mengubah urutannya sendiri', async () => {
  const db = await buatDb()
  const kantor = (await db.admin(`insert into kantor (nama) values ('A') returning id`))[0].id as string
  const tl = await db.buatPengguna({ kantor, nama: 'TL', teamLeader: true })
  const w = await db.buatPengguna({ kantor, nama: 'Budi' })
  const x = '00000000-0000-0000-0000-000000000001', y = '00000000-0000-0000-0000-000000000002'
  const simpan = (oleh: string | null, untuk: string, urut: string[]) => db.sebagai(oleh,
    'insert into urutan_proyek (pengguna_id, urut) values ($1, $2) on conflict (pengguna_id) do update set urut = excluded.urut', [untuk, urut])
  await simpan(w, w, [x, y])
  await simpan(w, w, [y, x])
  expect(await db.sebagai(w, 'select urut from urutan_proyek')).toEqual([{ urut: [y, x] }])
  expect(await db.sebagai(tl, 'select urut from urutan_proyek')).toEqual([])
  await expect(simpan(tl, w, [x])).rejects.toThrow(/row-level security/)
  await expect(simpan(null, w, [x])).rejects.toThrow(/permission denied/)
  await db.sebagai(tl, `update urutan_proyek set urut = '{}'`)
  expect(await db.admin('select urut from urutan_proyek')).toEqual([{ urut: [y, x] }])
}, 60_000)
