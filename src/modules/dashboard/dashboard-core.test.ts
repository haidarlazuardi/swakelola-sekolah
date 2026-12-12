import { arusKas, statusDokumen } from './dashboard-core'

test('realisasi dokumen menghitung persentase dokumen kunci yang sudah ada', () => {
  const s = statusDokumen({ statusRab: 'disahkan', adaJadwal: true, adaMc0: true, jumlahHarian: 3, adaDanaMasuk: true, fotoTahap: ['nol'], progresFisik: 30, ccoUsulan: 1 })
  expect(s.daftar.filter((d) => !d.selesai).map((d) => d.kunci)).toEqual(['lap50', 'lap100', 'cco'])
  expect(s.persen).toBe(67)
})

test('arus kas: pindah buku tidak dihitung masuk atau keluar', () => {
  expect(arusKas([{ jenis: 'masuk', nominal: 100 }, { jenis: 'pindah', nominal: 50 }, { jenis: 'keluar', nominal: 30 }])).toEqual({ masuk: 100, keluar: 30, saldo: 70 })
})
