/**
 * Desimal tepat untuk koefisien, volume, dan rupiah: bigint berskala 1.000.000 (6 angka di belakang koma).
 * Tidak pernah memakai float untuk hitung (0,043 × 270.000 harus tepat 11.610).
 */
export type Des = bigint

export const SKALA = 1_000_000n
const DIGIT = 6

function bagiBulat(a: bigint, b: bigint): bigint {
  // pembulatan setengah ke atas, simetris untuk negatif
  const neg = a < 0n !== b < 0n
  const ma = a < 0n ? -a : a
  const mb = b < 0n ? -b : b
  const q = (ma * 2n + mb) / (mb * 2n)
  return neg ? -q : q
}

function dariTeksBaku(t: string): Des {
  // t: "-123.4567" (titik sebagai desimal) atau "-123"
  const neg = t.startsWith('-')
  const [bulat, pecahan = ''] = (neg ? t.slice(1) : t).split('.')
  let nilai = BigInt(bulat) * SKALA
  if (pecahan) {
    const potong = pecahan.slice(0, DIGIT).padEnd(DIGIT, '0')
    nilai += BigInt(potong)
    if (pecahan.length > DIGIT && Number(pecahan[DIGIT]) >= 5) nilai += 1n
  }
  return neg ? -nilai : nilai
}

/**
 * Menerima "0,0667", "0.0667", "12,5", "1.250.000", "1.250.000,5", atau number. Selain itu null.
 * Titik dianggap pemisah ribuan hanya bila polanya ribuan dan kelompok pertama tidak diawali 0 ("0.043" = desimal).
 */
export function parseDes(x: string | number): Des | null {
  // Di luar ±1e15 presisi float sudah hilang (dan toFixed beralih ke notasi e): anggap tak terbaca.
  if (typeof x === 'number') return Number.isFinite(x) && Math.abs(x) <= 1e15 ? dariTeksBaku(x.toFixed(DIGIT)) : null
  const t = x.trim()
  if (/^-?\d{1,3}(\.\d{3})*,\d+$/.test(t) || /^-?\d+,\d+$/.test(t)) return dariTeksBaku(t.replace(/\./g, '').replace(',', '.'))
  if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t)) return dariTeksBaku(t.replace(/\./g, ''))
  if (/^-?\d+(\.\d+)?$/.test(t)) return dariTeksBaku(t)
  return null
}

/**
 * Untuk field yang diketik orang (volume, koefisien). Keypad HP sering hanya punya titik,
 * jadi satu titik tanpa koma dibaca desimal ("2.125" = 2,125). Banyak titik tetap ribuan.
 */
export function parseDesKetik(x: string): Des | null {
  const t = x.trim()
  if (/^-?\d+\.\d+$/.test(t)) return dariTeksBaku(t)
  return parseDes(t)
}

/** Bulatkan ke `digit` desimal, setengah ke atas (mis. volume disimpan numeric(14,4)). */
export function bulatkan(a: Des, digit: number): Des {
  const f = 10n ** BigInt(DIGIT - digit)
  return bagiBulat(a, f) * f
}

export const kali = (a: Des, b: Des): Des => bagiBulat(a * b, SKALA)
export const jumlah = (xs: Des[]): Des => xs.reduce((s, x) => s + x, 0n)
export const dariRupiah = (n: bigint | number): Des => BigInt(n) * SKALA
export const keRupiah = (a: Des): bigint => bagiBulat(a, SKALA)
/** a × 100 / b (persen), 0 bila b = 0 */
export const persen = (a: Des, b: Des): Des => (b === 0n ? 0n : bagiBulat(a * 100n * SKALA, b))

/** Gaya Indonesia: titik ribuan, koma desimal, nol di belakang dibuang. */
export function formatDes(a: Des, digit = 4): string {
  const skalaTampil = 10n ** BigInt(digit)
  const v = bagiBulat(a * skalaTampil, SKALA)
  const neg = v < 0n
  const m = neg ? -v : v
  const bulat = (m / skalaTampil).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const pecahan = (m % skalaTampil).toString().padStart(digit, '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${bulat}${pecahan ? `,${pecahan}` : ''}`
}

/** Des → teks baku untuk dikirim ke Postgres numeric ("12.5"). */
export function keTeksDb(a: Des): string {
  const neg = a < 0n
  const m = neg ? -a : a
  const pecahan = (m % SKALA).toString().padStart(DIGIT, '0').replace(/0+$/, '')
  return `${neg ? '-' : ''}${m / SKALA}${pecahan ? `.${pecahan}` : ''}`
}
