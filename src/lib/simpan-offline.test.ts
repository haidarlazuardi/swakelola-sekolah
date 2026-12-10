import { QueryClient } from '@tanstack/react-query'
import { buatQueryClient, bolehSimpanOffline, pasangSimpanOffline } from './simpan-offline'

test('yang disimpan untuk dibuka tanpa sinyal: proyek, penugasan, RAB, foto, anggota — bukan URL bertanda atau pemakaian storage', () => {
  for (const k of [['proyek'], ['proyek', 'p1'], ['penugasan', 'p1'], ['rab', 'p1'], ['foto', 'p1'], ['anggota']]) expect(bolehSimpanOffline(k)).toBe(true)
  for (const k of [['foto-url', ['a']], ['pemakaian-storage'], ['ahsp']]) expect(bolehSimpanOffline(k)).toBe(false)
})

test('jabatan di proyek tetap tersedia setelah aplikasi ditutup dan dibuka tanpa sinyal', async () => {
  const qc1 = buatQueryClient()
  const s1 = pasangSimpanOffline(qc1, localStorage)
  await s1.pulih
  qc1.setQueryData(['penugasan', 'p1'], [{ proyek_id: 'p1', pengguna_id: 'u1', jabatan: 'pengawas' }])
  qc1.setQueryData(['pemakaian-storage'], 123)
  await new Promise((r) => setTimeout(r, 1100))
  s1.lepas()
  expect(localStorage.getItem('rs-cache')).toContain('pengawas')

  const qc2: QueryClient = buatQueryClient()
  const s2 = pasangSimpanOffline(qc2, localStorage)
  await s2.pulih
  expect(qc2.getQueryData(['penugasan', 'p1'])).toEqual([{ proyek_id: 'p1', pengguna_id: 'u1', jabatan: 'pengawas' }])
  expect(qc2.getQueryData(['pemakaian-storage'])).toBeUndefined()
  s2.lepas()
})
