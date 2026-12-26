// Pertanyaan konfirmasi: memecah kalimat jadi judul + keterangan, dan menamai tombolnya dengan kata kerja pertanyaannya.
export interface OpsiTanya {
  ya?: string; batal?: string; bahaya?: boolean
  /** Jalan lain di sebelah Batal, mis. membuka halaman yang perlu dilengkapi dulu; jawabannya tetap "tidak". */
  lain?: { label: string; jalankan: () => void }
}
export interface IsiTanya { judul: string; ket: string; ya: string; batal: string; bahaya: boolean; lain?: OpsiTanya['lain'] }

const KATA_KERJA = /^(Hapus|Buang|Kunci|Buka kunci|Setujui|Tolak|Tarik|Ganti|Kembalikan|Arsipkan|Tinggalkan|Tutup|Jadikan)(?=\s)/
const BAHAYA = new Set(['Hapus', 'Buang', 'Tinggalkan'])

export function susunTanya(pesan: string, o: OpsiTanya = {}): IsiTanya {
  const batas = pesan.indexOf('? ')
  const judul = batas < 0 ? pesan : pesan.slice(0, batas + 1)
  const kata = KATA_KERJA.exec(pesan)?.[1]
  return {
    judul, ket: batas < 0 ? '' : pesan.slice(batas + 2),
    ya: o.ya ?? kata ?? 'Lanjut', batal: o.batal ?? 'Batal', bahaya: o.bahaya ?? (!!kata && BAHAYA.has(kata)), ...(o.lain ? { lain: o.lain } : {}),
  }
}
