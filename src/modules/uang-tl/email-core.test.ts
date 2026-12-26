import { emailTerbuka, pasanganPindah, perluBaca, type UangEmail } from './email-core'

const M = (id: string, x: Partial<UangEmail> = {}): UangEmail => ({ id, sumber: 'myBCA', subjek: 's', jenis: 'keluar', nominal: 1000, tanggal: '2026-12-20', jam: '10:00', uraian: id, pihak: '', diabaikan: false, ...x })

test('yang tercatat atau diabaikan tidak muncul lagi; terbaru di atas', () => {
  expect(emailTerbuka([M('a'), M('b', { jam: '11:00' }), M('c', { diabaikan: true }), M('d')], [{ email_id: 'd' }, { email_id: null }]).map((e) => e.id)).toEqual(['b', 'a'])
})
test('pindah antar rekening: nominal sama, sumber beda, paling lama 15 menit', () => {
  const masuk = (id: string, x = {}) => M(id, { jenis: 'masuk', sumber: 'blu by BCA', ...x })
  const p = pasanganPindah([M('k'), masuk('m', { jam: '10:10' }), masuk('jauh', { jam: '12:00' }), masuk('beda', { nominal: 5 })])
  expect([p.get('k')?.id, p.get('m')?.id, p.size]).toEqual(['m', 'k', 2])
  expect(pasanganPindah([M('k'), masuk('m', { sumber: 'myBCA' })]).size).toBe(0)
})
test('dibaca lagi setelah 5 menit, kecuali izinnya sudah berakhir', () => {
  const k = { email: 'a', terakhir_baca: '2026-12-20T10:00:00Z', galat: '' }, t = Date.parse(k.terakhir_baca)
  expect([perluBaca(k, t + 60_000), perluBaca(k, t + 301_000), perluBaca({ ...k, terakhir_baca: null }, t), perluBaca({ ...k, galat: 'x' }, t + 1e9)]).toEqual([false, true, true, false])
})
