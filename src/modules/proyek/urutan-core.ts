// Logika murni urutan kartu proyek pilihan pengguna.

/** Urut menurut pilihan pengguna; proyek yang belum pernah diatur (mis. baru dibuat) di belakang dengan urutan asalnya. */
export function urutkanProyek<P extends { id: string }>(proyek: readonly P[], urut: readonly string[]): P[] {
  const letak = new Map(urut.map((id, i) => [id, i]))
  const n = (p: P) => letak.get(p.id) ?? urut.length
  return [...proyek].sort((a, b) => n(a) - n(b))
}

/** Pindahkan `ids` (urutan di antara mereka tetap) ke sebelum atau sesudah `ke`. */
export function geserUrutan(urut: readonly string[], ids: readonly string[], ke: string, sesudah: boolean): string[] {
  const sisa = urut.filter((id) => !ids.includes(id))
  const i = sisa.indexOf(ke)
  if (i < 0) return [...urut]
  sisa.splice(i + (sesudah ? 1 : 0), 0, ...urut.filter((id) => ids.includes(id)))
  return sisa
}

export function keUjung(urut: readonly string[], ids: readonly string[], ujung: 'depan' | 'belakang'): string[] {
  const pindah = urut.filter((id) => ids.includes(id))
  const sisa = urut.filter((id) => !ids.includes(id))
  return ujung === 'depan' ? [...pindah, ...sisa] : [...sisa, ...pindah]
}
