// @vitest-environment node
// Biaya manajemen sebagai persen dari biaya fisik dan mebeler berharga ketik. Rumus database harus sama dengan aplikasi.
import { beforeEach, expect, test } from 'vitest'
import { randomUUID } from 'node:crypto'
import type { RabItem, RabKomponen, RabMenu } from '../../src/lib/db-types'
import { isiPersenFisik } from '../../src/modules/ahsp-rab/persen-fisik-core'
import { buatDb, type Db } from './harness'

let db: Db, tl: string, p: string, bata: string
const fisik = randomUUID(), sanitasi = randomUUID(), manajemen = randomUUID(), mebel = randomUUID()
const id1 = async (q: Promise<Record<string, unknown>[]>) => (await q)[0].id as string
const simpan = (data: object) => db.sebagai(tl, 'select simpan_lembar_rab($1, $2)', [p, JSON.stringify(data)])
const item = (menu_id: string, uraian: string, x: object) => ({ id: randomUUID(), baru: true, menu_id, urutan: 1, uraian, satuan: 'Ls', volume: '1', ahsp_id: null, harga_manual: 0, ...x })
const ajukan = () => db.sebagai(tl, 'select ajukan_rab($1, 1000)', [p])
const persen = () => db.admin(`select uraian, harga_manual::text h, volume::float v from rab_item where persen_fisik is not null order by uraian`)

/** Yang tampil di layar untuk isi database sekarang. */
async function diAplikasi() {
  const menu = await db.admin('select id, kategori from rab_menu') as unknown as RabMenu[]
  const isi = await db.admin(`select i.id, i.menu_id, i.urutan, i.ahsp_id, i.uraian, i.satuan, i.volume::text volume, i.harga_manual::text harga_manual, i.persen_fisik::text persen_fisik, a.overhead_persen::text overhead_persen
    from rab_item i left join ahsp a on a.id = i.ahsp_id`) as unknown as RabItem[]
  const komponen = await db.admin('select rab_item_id, sumber_daya_id, kode, nama, jenis, satuan, koefisien::text koefisien, harga::text harga from v_rab_komponen') as unknown as RabKomponen[]
  return isiPersenFisik(menu, isi, komponen).filter((i) => i.persen_fisik != null).sort((a, b) => a.uraian.localeCompare(b.uraian)).map((i) => ({ uraian: i.uraian, h: String(i.harga_manual), v: Number(i.volume) }))
}

beforeEach(async () => {
  db = await buatDb()
  const kantor = await id1(db.admin(`insert into kantor (nama) values ('A') returning id`))
  tl = await db.buatPengguna({ kantor, nama: 'TL', teamLeader: true })
  p = await id1(db.admin(`insert into proyek (kantor_id, nama_sekolah, npsn, jenjang, tahun_anggaran, nilai_bantuan) values ($1, 'KB X', '20311677', 'SD', 2026, 0) returning id`, [kantor]))
  await db.admin(`insert into rab_pengaturan (proyek_id, daerah, tahun) values ($1, 'Bogor', 2026)`, [p])
  const pustaka = await id1(db.admin(`insert into pustaka (kantor_id, nama, jenis) values ($1, 'Resmi', 'acuan') returning id`, [kantor]))
  await db.sebagai(tl, 'select impor_sumber_daya($1, $2, $3, $4)', [JSON.stringify([{ kode: 'M.01', nama: 'Bata', jenis: 'bahan', satuan: 'bh', harga: 1237 }, { kode: 'L.01', nama: 'Tukang', jenis: 'upah', satuan: 'OH', harga: 135001 }]), 'Bogor', 2026, pustaka])
  bata = await id1(db.admin(`insert into ahsp (kantor_id, pustaka_id, kode, uraian, satuan, overhead_persen) values ($1, $2, 'A.1', 'Bata', 'm2', 7.5) returning id`, [kantor, pustaka]))
  await db.admin(`insert into ahsp_komponen (ahsp_id, sumber_daya_id, koefisien) select $1, id, 0.3337 from sumber_daya`, [bata])
  await simpan({
    menu: ([[fisik, 'rehabilitasi'], [sanitasi, 'sanitasi'], [manajemen, 'management'], [mebel, 'perabot']] as const).map(([id, kategori], i) => ({ id, baru: true, urutan: i + 1, kategori, nama: kategori, jumlah: 1, satuan: 'Ls' })),
    item: [
      item(fisik, 'Bata', { satuan: 'm2', ahsp_id: bata, harga_manual: null, volume: '1234.5678' }), item(sanitasi, 'Septictank', { harga_manual: 46206560 }),
      item(manajemen, 'Pengelolaan', { persen_fisik: '2.59' }), item(manajemen, 'Pengawasan', { urutan: 2, persen_fisik: '2.43', volume: '3' }), item(manajemen, 'Perencanaan', { urutan: 3, persen_fisik: '2.075' }),
      item(manajemen, 'Biaya lain', { urutan: 4, harga_manual: 999 }), item(mebel, 'Kursi siswa', { satuan: 'bh', volume: '30', harga_manual: 510700 }),
    ],
  })
}, 60_000)

test('mebeler bh berharga ketik lolos Minta dicek; di bangunan lain dan tanpa harga tetap ditolak', async () => {
  await db.admin(`update rab_item set menu_id = $1, urutan = 9 where uraian = 'Kursi siswa'`, [fisik])
  await expect(ajukan()).rejects.toThrow(/1 pekerjaan belum punya analisa/)
  await db.admin(`update rab_item set menu_id = $1, harga_manual = 0 where uraian = 'Kursi siswa'`, [mebel])
  await expect(ajukan()).rejects.toThrow(/1 pekerjaan belum punya analisa/)
  await db.admin(`update rab_item set harga_manual = 510700 where uraian = 'Kursi siswa'`)
  await ajukan()
})

test('rupiah persen ditulis saat diminta dicek, sama dengan hitungan aplikasi, dan ikut harga terbaru saat dikunci', async () => {
  const layar = await diAplikasi()
  expect(layar.every((x) => Number(x.h) > 1_000_000 && x.v === 1)).toBe(true)
  await ajukan()
  expect(await persen()).toEqual(layar)
  // Harga dasar berubah selagi menunggu dicek
  await db.admin(`update harga_dasar set harga = 199999 where sumber_daya_id = (select id from sumber_daya where kode = 'L.01')`)
  const baru = await diAplikasi()
  expect(baru).not.toEqual(layar)
  await db.sebagai(tl, 'select sahkan_rab($1, 1000)', [p])
  expect(await persen()).toEqual(baru)
})

test('persen di luar 0 sampai 100 ditolak; memilih analisa melepas persennya', async () => {
  const id = await id1(db.admin(`select id from rab_item where uraian = 'Perencanaan'`))
  for (const x of ['0', '101']) await expect(simpan({ item: [{ id, persen_fisik: x }] })).rejects.toThrow(/persen_fisik/)
  await simpan({ item: [{ id, ahsp_id: bata, harga_manual: null, satuan: 'm2' }] })
  expect((await db.admin('select persen_fisik from rab_item where id = $1', [id]))[0].persen_fisik).toBeNull()
})

test('fungsi hitungnya tidak bisa dipanggil langsung oleh pengguna', async () => {
  await expect(db.sebagai(tl, 'select app.hitung_persen_fisik($1)', [p])).rejects.toThrow(/permission denied/)
})
