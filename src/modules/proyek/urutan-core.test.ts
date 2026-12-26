import { geserUrutan, keUjung, urutkanProyek } from './urutan-core'

const P = (...ids: string[]) => ids.map((id) => ({ id }))

test('urutan pilihan dipakai; proyek baru di belakang menurut urutan asal; id yang sudah hilang diabaikan', () => {
  expect(urutkanProyek(P('a', 'b', 'c', 'd'), ['c', 'hilang', 'a']).map((p) => p.id)).toEqual(['c', 'a', 'b', 'd'])
  expect(urutkanProyek(P('a', 'b'), []).map((p) => p.id)).toEqual(['a', 'b'])
})

test('geser satu atau beberapa sebelum/sesudah tujuan', () => {
  expect(geserUrutan(['a', 'b', 'c', 'd'], ['a'], 'c', true)).toEqual(['b', 'c', 'a', 'd'])
  expect(geserUrutan(['a', 'b', 'c', 'd'], ['d'], 'b', false)).toEqual(['a', 'd', 'b', 'c'])
  expect(geserUrutan(['a', 'b', 'c', 'd'], ['c', 'a'], 'd', true)).toEqual(['b', 'd', 'a', 'c'])
  expect(geserUrutan(['a', 'b'], ['a'], 'a', true)).toEqual(['a', 'b'])
})

test('ke ujung depan dan belakang', () => {
  expect(keUjung(['a', 'b', 'c'], ['c'], 'depan')).toEqual(['c', 'a', 'b'])
  expect(keUjung(['a', 'b', 'c'], ['b', 'a'], 'belakang')).toEqual(['c', 'a', 'b'])
})
