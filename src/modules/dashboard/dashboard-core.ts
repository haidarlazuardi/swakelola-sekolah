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
    { kunci: 'rab', label: 'RAB terkunci', selesai: o.statusRab === 'disahkan' },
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

/** Dana masuk, keluar, dan saldo. Saldo = saldo Buku Kas Umum: pajak yang dipungut masih di kas sampai disetor. */
export function arusKas(trx: { jenis: 'masuk' | 'keluar' | 'pindah'; nominal: number }[], pajak: { nominal: number; disetor_pada: string | null }[] = []) {
  const masuk = trx.filter((t) => t.jenis === 'masuk').reduce((s, t) => s + t.nominal, 0)
  const keluar = trx.filter((t) => t.jenis === 'keluar').reduce((s, t) => s + t.nominal, 0)
  const titipanPajak = pajak.filter((p) => !p.disetor_pada).reduce((s, p) => s + p.nominal, 0)
  return { masuk, keluar, titipanPajak, saldo: masuk - keluar + titipanPajak }
}

const selisihHari = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)
/** Batas hari tanpa laporan/foto sebelum diberi tanda. */
export const BATAS_SEPI = { harian: 3, foto: 7 }

/** Tanda untuk Team Leader: proyek terlambat dari rencana, lewat batas waktu, atau sepi laporan/foto selama pelaksanaan. */
export function peringatanProyek(o: {
  hariIni: string; mulai: string | null; selesai: string | null; deviasi: number; progres: number
  harianTerakhir: string | null; fotoTerakhir: string | null
  /** RAB masih draf dan lapangan belum mulai: laporan belum bisa diisi, jadi keterlambatannya belum bisa dihitung. */
  belumDikunci?: boolean
}): string[] {
  if (!o.mulai || o.hariIni < o.mulai || o.progres >= 100) return []
  if (o.belumDikunci) return ['RAB belum dikunci, laporan belum bisa diisi']
  const p: string[] = []
  const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 })
  if (o.selesai && o.hariIni > o.selesai) p.push(`Melewati batas waktu, progres ${fmt(o.progres)}%`)
  else if (o.deviasi < -5) p.push(`Terlambat ${fmt(-o.deviasi)}% dari rencana`)
  const berjalan = !o.selesai || o.hariIni <= o.selesai
  if (berjalan) {
    if (!o.harianTerakhir) { if (selisihHari(o.mulai, o.hariIni) > BATAS_SEPI.harian) p.push('Belum ada laporan harian') }
    else if (selisihHari(o.harianTerakhir, o.hariIni) > BATAS_SEPI.harian) p.push(`${selisihHari(o.harianTerakhir, o.hariIni)} hari tanpa laporan harian`)
    const acuanFoto = o.fotoTerakhir ?? o.mulai
    if (selisihHari(acuanFoto, o.hariIni) > BATAS_SEPI.foto) p.push(o.fotoTerakhir ? `${selisihHari(o.fotoTerakhir, o.hariIni)} hari tanpa foto baru` : 'Belum ada foto')
  }
  return p
}

/** Progres fisik per menu RAB: rata-rata progres item tertimbang bobot (0 bila menu tanpa bobot). */
export function progresPerMenu(menu: { id: string; nama: string; urutan: number }[], item: { menu_id: string; bobot: number; progres: number }[]) {
  return [...menu].sort((a, b) => a.urutan - b.urutan).map((m) => {
    const xs = item.filter((i) => i.menu_id === m.id)
    const bobot = xs.reduce((s, i) => s + i.bobot, 0)
    return { id: m.id, nama: m.nama, progres: bobot > 0 ? Math.round((xs.reduce((s, i) => s + i.bobot * i.progres, 0) / bobot) * 100) / 100 : 0 }
  })
}

type TrxRingkas = { tanggal: string; jenis: 'masuk' | 'keluar' | 'pindah'; nominal: number; kategori: string; nomor_bukti: string }

/** Dana masuk & keluar per bulan (YYYY-MM); pindah buku antar-kas tidak dihitung. */
export function arusKasBulanan(trx: TrxRingkas[]) {
  const per = new Map<string, { bulan: string; masuk: number; keluar: number }>()
  for (const t of trx) {
    if (t.jenis === 'pindah') continue
    const b = t.tanggal.slice(0, 7)
    const x = per.get(b) ?? { bulan: b, masuk: 0, keluar: 0 }
    x[t.jenis] += t.nominal
    per.set(b, x)
  }
  return [...per.values()].sort((a, b) => a.bulan.localeCompare(b.bulan))
}

export function pengeluaranPerKategori(trx: TrxRingkas[]) {
  const per = new Map<string, number>()
  for (const t of trx) if (t.jenis === 'keluar') per.set(t.kategori, (per.get(t.kategori) ?? 0) + t.nominal)
  return [...per].map(([kategori, nominal]) => ({ kategori, nominal })).sort((a, b) => b.nominal - a.nominal)
}

/** Tanda untuk Admin: hal administrasi keuangan yang belum beres. */
export function perhatianAdmin(o: { transaksi: TrxRingkas[]; pajak: { nominal: number; disetor_pada: string | null }[]; belumLengkap?: { bulan: string; jumlah: number } | null }): string[] {
  const p: string[] = []
  if (!o.transaksi.some((t) => t.jenis === 'masuk')) p.push('Dana masuk belum tercatat')
  if (arusKas(o.transaksi, o.pajak).saldo < 0) p.push('Saldo kas minus')
  const pajak = o.pajak.filter((x) => !x.disetor_pada).length
  if (pajak) p.push(`${pajak} pajak belum disetor`)
  if (o.belumLengkap) p.push(`${o.belumLengkap.bulan}: ${o.belumLengkap.jumlah} hal belum lengkap sebelum tutup buku`)
  const tanpa = o.transaksi.filter((t) => t.jenis === 'keluar' && !t.nomor_bukti.trim()).length
  if (tanpa) p.push(`${tanpa} pengeluaran tanpa nomor bukti`)
  return p
}
