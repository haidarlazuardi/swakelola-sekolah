// Nilai CCO: tambah/kurang per baris dan total; nilai kontrak baru tidak boleh melebihi nilai bantuan.
export interface BarisCco { volume_semula: number; volume_menjadi: number; harga_satuan: number }

export function nilaiCco(baris: BarisCco[]) {
  let tambah = 0
  let kurang = 0
  for (const b of baris) {
    const selisih = Math.round((b.volume_menjadi - b.volume_semula) * b.harga_satuan)
    if (selisih > 0) tambah += selisih
    else kurang -= selisih
  }
  return { tambah, kurang, bersih: tambah - kurang }
}

export function cekPagu(nilaiRab: number, bersih: number, nilaiBantuan: number) {
  const baru = nilaiRab + bersih
  return { baru, melebihi: baru > nilaiBantuan }
}
