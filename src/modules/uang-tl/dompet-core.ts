// Dompetku (murni): uang yang seharusnya masih dipegang satu Team Leader, dari semua catatannya di proyek dan di luar proyek.
import { jumlahUang, type JenisUang, type UangTl } from './uang-tl-core'

export interface MutasiDompet { uang: UangTl; /** Saldo setelah catatan ini. */ saldo: number }
export interface Dompet {
  saldo: number; masuk: number; keluar: number
  /** Bagian saldo dari catatan proyek dan dari Lainnya; jumlahnya sama dengan saldo. */
  proyek: number; lainnya: number
  /** Terbaru di atas. */
  mutasi: MutasiDompet[]
  /** Catatan bertanggal setelah hari ini, belum dihitung. */
  nanti: number
}

export function hitungDompet(uang: UangTl[], pengguna: string, hariIni: string): Dompet {
  const punya = uang.filter((u) => u.dibuat_oleh === pengguna)
  const jadi = punya.filter((u) => u.tanggal <= hariIni).sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.dibuat_pada.localeCompare(b.dibuat_pada))
  let saldo = 0
  const mutasi = jadi.map((u) => ({ uang: u, saldo: (saldo += u.jenis === 'masuk' ? u.nominal : -u.nominal) })).reverse()
  const j = jumlahUang(jadi)
  const lainnya = jumlahUang(jadi.filter((u) => !u.proyek_id)).sisa
  return { saldo, masuk: j.masuk, keluar: j.keluar, proyek: saldo - lainnya, lainnya, mutasi, nanti: punya.length - jadi.length }
}

/** Selisih uang yang benar-benar ada dengan saldo catatan, dan catatan yang perlu dibuat supaya cocok; null = sudah cocok. */
export function selisihDompet(saldo: number, ada: number): { jenis: JenisUang; nominal: number } | null {
  return ada === saldo ? null : { jenis: ada > saldo ? 'masuk' : 'keluar', nominal: Math.abs(ada - saldo) }
}
