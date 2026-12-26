import { jalurKritis } from './jalur-kritis-core'
import { usulanJadwal, type ItemUsulan } from './usulan-jadwal-core'

const item = (id: string, uraian: string, menuId = 'm1', kategori: ItemUsulan['kategori'] = 'bangun_baru'): ItemUsulan => ({
  id, menuId, menuUrutan: menuId === 'm1' ? 1 : 2, urutan: 1, uraian, kelompok: '', kategori, nilai: 1e6, orangHari: 10,
})
const J = (id: string, ...minggu: number[]) => ({ rab_item_id: id, minggu, porsi: null })
const DASAR = [item('galian', 'Galian tanah'), item('sloof', 'Beton sloof'), item('dinding', 'Pasangan bata'), item('pipa', 'Instalasi pipa'), item('plester', 'Plesteran'), item('cat', 'Pengecatan')]
const JADWAL = [J('galian', 1), J('sloof', 2), J('dinding', 3, 4), J('pipa', 4), J('plester', 5, 6), J('cat', 7, 8)]

test('rangkaian penentu runtut dari pekerjaan pertama sampai terakhir', () => {
  const r = jalurKritis(DASAR, JADWAL)
  expect(r.rangkaian.map((x) => x.tahap)).toEqual(['tanah', 'sloof', 'dinding', 'plester', 'cat'])
  expect(r.rangkaian.at(-1)).toMatchObject({ mulai: 7, selesai: 8, longgar: 0 })
  expect(r.longgar.get('cat')).toBe(0)
  expect(r.longgar.get('plester')).toBe(0)
})

test('memundurkan pekerjaan terakhir memberi kelonggaran pada pekerjaan sebelumnya', () => {
  const r = jalurKritis(DASAR, [...JADWAL.slice(0, 5), J('cat', 10, 11)])
  expect(r.longgar.get('cat')).toBe(0)
  expect(r.longgar.get('plester')).toBe(2)
})

test('bangunan yang selesai lebih awal longgar, item di luar urutan lapangan tidak dinilai', () => {
  const r = jalurKritis([...DASAR, item('toilet', 'Pengecatan toilet', 'm2'), item('k3', 'Biaya K3'), item('meja', 'Meja guru', 'm3', 'perabot')],
    [...JADWAL, J('toilet', 3), J('k3', 1, 2, 3), J('meja', 8)])
  expect(r.longgar.get('toilet')).toBe(5)
  expect(r.longgar.has('k3')).toBe(false)
  expect(r.longgar.has('meja')).toBe(false)
  expect(new Set(r.rangkaian.map((x) => x.menuId))).toEqual(new Set(['m1']))
})

test('item belum dijadwalkan dan jadwal kosong tidak galat', () => {
  expect(jalurKritis(DASAR, [])).toEqual({ longgar: new Map(), rangkaian: [] })
  const r = jalurKritis(DASAR, JADWAL.filter((j) => j.rab_item_id !== 'dinding'))
  expect(r.longgar.has('dinding')).toBe(false)
  expect(r.rangkaian.map((x) => x.tahap)).toEqual(['tanah', 'sloof', 'instalasi', 'plester', 'cat'])
})

test('usulan otomatis untuk durasi pas punya jalur kritis dari awal sampai akhir', () => {
  const u = usulanJadwal(DASAR, 6)
  const r = jalurKritis(DASAR, u.jadwal)
  expect(r.rangkaian[0].tahap).toBe('tanah')
  expect(r.rangkaian.at(-1)!.longgar).toBe(0)
})
