import { keBarisRab } from './rab-data'
import { parseDes } from './desimal'
import type { RabItem, RabKomponen } from '../../lib/db-types'

const item = (o: Partial<RabItem>): RabItem => ({
  id: 'i1', proyek_id: 'p1', menu_id: 'm1', urutan: 1, ahsp_id: 'a1', uraian: 'Bata', satuan: 'm2',
  volume: 12.5, harga_manual: null, dibuat_oleh: null, ...o,
})
const komp = (o: Partial<RabKomponen>): RabKomponen => ({
  proyek_id: 'p1', rab_item_id: 'i1', sumber_daya_id: 's1', kode: 'M.01', nama: 'Semen', jenis: 'bahan', satuan: 'kg',
  koefisien: 11.5, harga: 1300, sumber: 'pustaka', ...o,
})

test('keBarisRab mengelompokkan komponen per baris dan mengubah angka ke desimal tepat', () => {
  const b = keBarisRab(
    [item({}), item({ id: 'i2', ahsp_id: null, harga_manual: 1200000, volume: '1', urutan: 2 })],
    [komp({}), komp({ sumber_daya_id: 's2', kode: 'L.01', jenis: 'upah', koefisien: '0.3', harga: null })],
  )
  expect(b).toHaveLength(2)
  expect(b[0].volume).toBe(parseDes('12,5'))
  expect(b[0].komponen.map((k) => [k.kode, k.koefisien, k.harga])).toEqual([['M.01', parseDes('11,5'), 1300n], ['L.01', parseDes('0,3'), null]])
  expect(b[1]).toMatchObject({ harga_manual: 1200000n, komponen: [] })
})

test('keBarisRab mengurutkan menurut urutan', () => {
  const b = keBarisRab([item({ id: 'b', urutan: 2 }), item({ id: 'a', urutan: 1 })], [])
  expect(b.map((x) => x.id)).toEqual(['a', 'b'])
})
