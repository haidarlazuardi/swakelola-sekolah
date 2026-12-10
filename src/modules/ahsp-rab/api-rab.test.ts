import { vi } from 'vitest'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('../../lib/supabase', () => ({ supabase: { rpc } }))

import { imporRab } from './api-rab'
import { parseDes } from './desimal'

test('imporRab memanggil impor_rab sekali dengan volume teks baku dan harga angka', async () => {
  rpc.mockResolvedValue({ data: 2, error: null })
  await imporRab('p1', {
    menu: [{ kategori: 'rehabilitasi', nama: 'Kelas', jumlah: 2, satuan: 'Ruang' }],
    item: [
      { menuIndex: 0, kode_ahsp: 'A.1', uraian: 'Bata', satuan: 'm2', volume: parseDes('12,5')!, harga_manual: null },
      { menuIndex: 0, kode_ahsp: null, uraian: 'Papan', satuan: 'set', volume: parseDes('1')!, harga_manual: 1200000n },
    ],
  })
  expect(rpc).toHaveBeenCalledTimes(1)
  const [nama, arg] = rpc.mock.calls[0]
  expect(nama).toBe('impor_rab')
  expect(arg.p).toBe('p1')
  expect(arg.data.item.map((i: { volume: string; harga_manual: number | null }) => [i.volume, i.harga_manual])).toEqual([['12.5', null], ['1', 1200000]])
})

test('imporRab meneruskan pesan galat database', async () => {
  rpc.mockResolvedValue({ data: null, error: { message: 'Kosongkan RAB dulu sebelum impor' } })
  await expect(imporRab('p1', { menu: [], item: [] })).rejects.toThrow('Kosongkan RAB dulu sebelum impor')
})

test('pindahUrutan menukar lewat satu panggilan tukar_urutan', async () => {
  rpc.mockReset()
  rpc.mockResolvedValue({ data: null, error: null })
  const { pindahUrutan } = await import('./api-rab')
  await pindahUrutan([{ id: 'a', urutan: 1 }, { id: 'b', urutan: 2 }], 'b', -1, 'rab_item')
  expect(rpc).toHaveBeenCalledWith('tukar_urutan', { tabel: 'rab_item', a: 'b', b: 'a' })
})
