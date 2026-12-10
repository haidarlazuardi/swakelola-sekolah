export type HasilValidasi =
  | { ok: true; data: { email: string; nama: string; passwordSementara: string } }
  | { ok: false; pesan: string }

export function validasiTambahAnggota(body: unknown): HasilValidasi {
  if (!body || typeof body !== 'object') return { ok: false, pesan: 'Data tidak valid' }
  const b = body as Record<string, unknown>
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : ''
  const nama = typeof b.nama === 'string' ? b.nama.trim() : ''
  const passwordSementara = typeof b.passwordSementara === 'string' ? b.passwordSementara : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, pesan: 'Email tidak valid' }
  if (!nama) return { ok: false, pesan: 'Nama wajib diisi' }
  if (passwordSementara.length < 8) return { ok: false, pesan: 'Password sementara minimal 8 karakter' }
  return { ok: true, data: { email, nama, passwordSementara } }
}
