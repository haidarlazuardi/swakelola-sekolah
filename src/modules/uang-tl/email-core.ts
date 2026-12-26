// Usulan catatan uang dari email bank dan e-wallet (murni).
import type { JenisUang, UangTl } from './uang-tl-core'

export interface UangEmail {
  id: string; sumber: string; subjek: string
  /** null = emailnya tidak terbaca; nominalnya diisi sendiri. */
  jenis: JenisUang | null; nominal: number | null
  tanggal: string; jam: string; uraian: string; pihak: string; diabaikan: boolean
}
export interface KoneksiGmail { email: string; terakhir_baca: string | null; galat: string }

const waktu = (e: UangEmail) => `${e.tanggal} ${e.jam}`
/** Yang belum dicatat dan tidak diabaikan, terbaru di atas. Menghapus catatannya membuka usulannya lagi. */
export function emailTerbuka(email: UangEmail[], uang: Pick<UangTl, 'email_id'>[]): UangEmail[] {
  const jadi = new Set(uang.map((u) => u.email_id))
  return email.filter((e) => !e.diabaikan && !jadi.has(e.id)).sort((a, b) => waktu(b).localeCompare(waktu(a)))
}

const menit = (e: UangEmail) => Date.parse(`${e.tanggal}T${e.jam}:00Z`) / 60_000
/** Uang keluar dan masuk yang nominalnya sama dalam 15 menit dari dua sumber berbeda: kemungkinan pindah antar rekening sendiri. */
export function pasanganPindah(terbuka: UangEmail[]): Map<string, UangEmail> {
  const p = new Map<string, UangEmail>()
  for (const k of terbuka) {
    if (k.jenis !== 'keluar' || !k.jam) continue
    const m = terbuka.find((x) => x.jenis === 'masuk' && x.jam && !p.has(x.id) && x.sumber !== k.sumber && x.nominal === k.nominal && Math.abs(menit(x) - menit(k)) <= 15)
    if (m) { p.set(k.id, m); p.set(m.id, k) }
  }
  return p
}

/** Perlu dibaca lagi bila belum pernah atau sudah lewat 5 menit. */
export const perluBaca = (k: KoneksiGmail, kini: number) => !k.galat && (!k.terakhir_baca || kini - Date.parse(k.terakhir_baca) > 300_000)
