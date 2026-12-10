const bersih = (s: string) =>
  s.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim()

/** "Papan Nama Proyek - SD Negeri 1 Merdeka.pdf" — hanya huruf, angka, spasi, . _ - */
export function namaFileDokumen(jenis: string, namaSekolah: string, tanggal?: string): string {
  const bagian = [bersih(jenis), bersih(namaSekolah), tanggal ? bersih(tanggal) : ''].filter(Boolean)
  return `${bagian.join(' - ')}.pdf`
}
