// Ringkasan lintas proyek (murni). Semua angka dari buku sumber: RAB, laporan harian, transaksi.
export interface CekDokumen { kunci: string; label: string; selesai: boolean }

export function statusDokumen(o: {
  statusRab: 'draf' | 'disahkan'
  adaJadwal: boolean
  adaMc0: boolean
  jumlahHarian: number
  adaDanaMasuk: boolean
  fotoTahap: string[]
  progresFisik: number
  ccoUsulan: number
}): { daftar: CekDokumen[]; persen: number } {
  const daftar: CekDokumen[] = [
    { kunci: 'rab', label: 'RAB disahkan', selesai: o.statusRab === 'disahkan' },
    { kunci: 'jadwal', label: 'Jadwal & kurva S', selesai: o.adaJadwal },
    { kunci: 'mc0', label: 'BA MC 0%', selesai: o.adaMc0 },
    { kunci: 'foto0', label: 'Foto 0%', selesai: o.fotoTahap.includes('nol') },
    { kunci: 'dana', label: 'Dana masuk tercatat', selesai: o.adaDanaMasuk },
    { kunci: 'harian', label: 'Laporan harian berjalan', selesai: o.jumlahHarian > 0 },
    { kunci: 'lap50', label: 'Laporan 50%', selesai: o.progresFisik >= 50 && o.fotoTahap.includes('lima_puluh') },
    { kunci: 'lap100', label: 'Laporan 100%', selesai: o.progresFisik >= 100 && o.fotoTahap.includes('seratus') },
    { kunci: 'cco', label: 'Tidak ada CCO tertunda', selesai: o.ccoUsulan === 0 },
  ]
  return { daftar, persen: Math.round((daftar.filter((d) => d.selesai).length / daftar.length) * 100) }
}

export function arusKas(trx: { jenis: 'masuk' | 'keluar' | 'pindah'; nominal: number }[]) {
  const masuk = trx.filter((t) => t.jenis === 'masuk').reduce((s, t) => s + t.nominal, 0)
  const keluar = trx.filter((t) => t.jenis === 'keluar').reduce((s, t) => s + t.nominal, 0)
  return { masuk, keluar, saldo: masuk - keluar }
}
