const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

/** 392426700 → "Rp 392.426.700" */
export function formatRupiah(n: number): string {
  const bulat = Math.round(n)
  const teks = Math.abs(bulat).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${bulat < 0 ? '-' : ''}Rp ${teks}`
}

/** Membaca rupiah gaya Indonesia: "392.426.700", "Rp 392.426.700,00", "392426700". Selain itu null. */
export function parseRupiah(s: string): number | null {
  const t = s.trim().replace(/^rp\.?\s*/i, '')
  if (!/^\d{1,3}(\.\d{3})*(,00?)?$/.test(t) && !/^\d+(,00?)?$/.test(t)) return null
  const angka = Number(t.replace(/,\d+$/, '').replace(/\./g, ''))
  return Number.isSafeInteger(angka) ? angka : null
}

/** "2026-08-14" → "14 Agustus 2026" */
export function formatTanggal(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} ${BULAN[m - 1]} ${y}`
}
