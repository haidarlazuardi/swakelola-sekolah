import { belumSiapDicek, celahRab, hakRab, tahapRab, tanpaVolume } from './status-rab-core'

test('tahap RAB dari kolom proyek', () => {
  expect(tahapRab({ status_rab: 'draf' })).toBe('draf')
  expect(tahapRab({ status_rab: 'draf', rab_diajukan_pada: '2026-12-23T00:00:00Z' })).toBe('dicek')
  expect(tahapRab({ status_rab: 'disahkan', rab_diajukan_pada: null })).toBe('terkunci')
})

test('RAB siap dicek bila berisi, semua beranalisa, dan harganya lengkap', () => {
  expect(belumSiapDicek({ jumlahItem: 0, tanpaAnalisa: 0, hargaLengkap: true })).toBe('RAB masih kosong')
  expect(belumSiapDicek({ jumlahItem: 3, tanpaAnalisa: 2, hargaLengkap: true })).toBe('2 pekerjaan belum punya analisa')
  expect(belumSiapDicek({ jumlahItem: 3, tanpaAnalisa: 0, hargaLengkap: false })).toBe('Masih ada harga dasar yang belum diisi')
  expect(belumSiapDicek({ jumlahItem: 3, tanpaAnalisa: 0, hargaLengkap: true })).toBeNull()
})

test('celah RAB: bangunan yang dibuka didahulukan, analisa sebelum harga', () => {
  const item = [{ id: 'a2', menu_id: 'A', urutan: 2 }, { id: 'a1', menu_id: 'A', urutan: 1 }, { id: 'b1', menu_id: 'B', urutan: 1 }]
  const c = (analisa: string[], harga: string[] = [], dibuka?: string) =>
    celahRab({ bangunan: ['A', 'B'], dibuka, item, tanpaAnalisa: (i) => analisa.includes(i), hargaKurang: (i) => harga.includes(i) })
  expect(c([])).toBeNull()
  expect(c(['a2', 'a1', 'b1'])).toEqual({ jenis: 'analisa', bangunan: 'A', ids: ['a1', 'a2'], jumlah: 3 })
  expect(c(['a1', 'b1'], [], 'B')).toEqual({ jenis: 'analisa', bangunan: 'B', ids: ['b1'], jumlah: 2 })
  expect(c(['b1'], ['a1'], 'A')).toMatchObject({ jenis: 'analisa', bangunan: 'B' })
  expect(c([], ['a1'], 'B')).toEqual({ jenis: 'harga', bangunan: 'A', ids: ['a1'], jumlah: 1 })
  const kosong = { item: [], tanpaAnalisa: () => false, hargaKurang: () => false }
  expect(celahRab({ bangunan: [], ...kosong })).toEqual({ jenis: 'bangunan' })
  expect(celahRab({ bangunan: ['A', 'B'], dibuka: 'B', ...kosong })).toEqual({ jenis: 'item', bangunan: 'B' })
})

test('hak tiap peran per tahap', () => {
  const h = (tahap: 'draf' | 'dicek' | 'terkunci', peran: 'perencana' | 'pengawas' | 'tl', lapanganMulai = false) =>
    Object.entries(hakRab({ tahap, jabatan: peran === 'tl' ? [] : [peran], teamLeader: peran === 'tl', lapanganMulai })).filter(([, v]) => v).map(([k]) => k).join(' ')
  expect(h('draf', 'perencana')).toBe('ubah minta')
  expect(h('dicek', 'perencana')).toBe('tarik kunci')
  expect(h('dicek', 'pengawas')).toBe('kembalikan kunci')
  expect(h('terkunci', 'perencana')).toBe('buka')
  expect(h('terkunci', 'perencana', true)).toBe('')
  expect(h('terkunci', 'pengawas')).toBe('')
  expect(h('terkunci', 'tl', true)).toBe('buka')
  expect(hakRab({ tahap: 'draf', jabatan: [], teamLeader: false, lapanganMulai: false })).toMatchObject({ ubah: false, kunci: false })
})

test('pekerjaan bervolume 0 dihitung, baik angka maupun teks dari database', () => {
  expect(tanpaVolume([{ volume: '0' }, { volume: '0.0000' }, { volume: 0 }, { volume: '12.5' }])).toBe(3)
  expect(tanpaVolume([])).toBe(0)
})
