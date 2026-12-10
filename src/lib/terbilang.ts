// Port dari terbilangRupiahLengkap (RumpakaSupervisor src/app/core/utils-format.js), keluaran Title Case.
const HURUF = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas']

function kata(n: number): string {
  if (n < 12) return HURUF[n]
  if (n < 20) return `${kata(n - 10)} belas`
  const sisa = (b: number) => (n % b > 0 ? ` ${kata(n % b)}` : '')
  if (n < 100) return `${kata(Math.floor(n / 10))} puluh${sisa(10)}`
  if (n < 200) return `seratus${sisa(100)}`
  if (n < 1_000) return `${kata(Math.floor(n / 100))} ratus${sisa(100)}`
  if (n < 2_000) return `seribu${sisa(1_000)}`
  if (n < 1_000_000) return `${kata(Math.floor(n / 1_000))} ribu${sisa(1_000)}`
  if (n < 1_000_000_000) return `${kata(Math.floor(n / 1_000_000))} juta${sisa(1_000_000)}`
  if (n < 1_000_000_000_000) return `${kata(Math.floor(n / 1_000_000_000))} miliar${sisa(1_000_000_000)}`
  return `${kata(Math.floor(n / 1_000_000_000_000))} triliun${sisa(1_000_000_000_000)}`
}

/** 392426700 → "Tiga Ratus Sembilan Puluh Dua Juta Empat Ratus Dua Puluh Enam Ribu Tujuh Ratus Rupiah" */
export function terbilang(n: number): string {
  const v = Math.round(Math.abs(n))
  const teks = v === 0 ? 'nol' : kata(v)
  return `${teks} rupiah`
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\p{L}/gu, (h) => h.toUpperCase())
}
