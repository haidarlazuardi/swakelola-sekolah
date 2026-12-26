// Pesan galat dari server untuk pengguna. Pesan aplikasi sendiri (berbahasa Indonesia, dari database) diteruskan apa adanya;
// pesan mentah Postgres/PostgREST diganti kalimat yang menyebut jalan keluarnya, rincian aslinya tetap disertakan.
const MENTAH = /\b(the|of|for|is|not|to|on|error|invalid|denied|violates|failed|does|expired|timeout|could|gateway|unavailable)\b/i

export function pesanServer(asli: string): string {
  const teks = asli.trim()
  if (teks && !MENTAH.test(teks)) return teks
  const rincian = teks ? ` (Rincian: ${teks})` : ''
  if (/jwt|token/i.test(teks)) return `Belum tersimpan karena sesi Anda berakhir. Masuk lagi, lalu simpan ulang.${rincian}`
  if (/row-level security|permission denied/i.test(teks)) return `Belum tersimpan. Anda tidak berhak mengubah data ini, atau datanya sudah dikunci.${rincian}`
  return `Belum tersimpan karena ada gangguan. Isian Anda masih ada di sini, coba simpan lagi.${rincian}`
}
