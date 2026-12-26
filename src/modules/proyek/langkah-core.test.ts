import { langkahMulai, type KeadaanMulai } from './langkah-core'

const K = (x: Partial<KeadaanMulai> = {}): KeadaanMulai => ({ adaTanggal: false, tahap: 'draf', jadwalTerkunci: false, jumlahItem: 0, tanpaAnalisa: 0, tanpaVolume: 0, ...x })
const berikut = (x: Partial<KeadaanMulai>) => langkahMulai('p1', K(x)).find((l) => !l.selesai)?.id

test('langkah berikutnya mengikuti urutan kerja, dan RAB kosong belum dianggap punya volume', () => {
  expect(berikut({})).toBe('data')
  expect(berikut({ adaTanggal: true })).toBe('rab')
  expect(berikut({ adaTanggal: true, jumlahItem: 5, tanpaAnalisa: 1 })).toBe('rab')
  expect(berikut({ adaTanggal: true, jumlahItem: 5, tanpaVolume: 2 })).toBe('volume')
  expect(berikut({ adaTanggal: true, jumlahItem: 5 })).toBe('dicek')
  expect(berikut({ adaTanggal: true, jumlahItem: 5, tahap: 'terkunci' })).toBe('kurva')
  expect(berikut({ adaTanggal: true, jumlahItem: 5, tahap: 'terkunci', jadwalTerkunci: true })).toBeUndefined()
})

test('keterangan menyebut apa yang kurang dan tautannya', () => {
  const l = langkahMulai('p1', K({ jumlahItem: 20, tanpaVolume: 3 }))
  expect(l.find((x) => x.id === 'volume')).toMatchObject({ ket: '3 dari 20 pekerjaan volumenya masih 0', ke: '/proyek/p1/rab/backup', selesai: false })
})
