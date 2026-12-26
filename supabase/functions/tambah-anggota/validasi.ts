// Dipakai Edge Function dan web (src/modules/tim, src/auth), supaya aturan username-nya satu.

/**
 * Supabase Auth butuh alamat email, jadi username disimpan sebagai <username>@DOMAIN_AKUN. Tidak pernah dikirimi email.
 * Domainnya harus milik aplikasi ini: pemilik domain lain bisa meminta tautan lupa kata sandi ke alamat itu.
 * Jangan diganti setelah ada akun; anggota lama tidak akan bisa masuk.
 */
export const DOMAIN_AKUN = 'swakelola-sekolah.pages.dev'
export const PESAN_USERNAME = 'Username 3 sampai 30 karakter, huruf kecil dan angka saja, tanpa spasi'
export const usernameSah = (u: string) => /^[a-z0-9]{3,30}$/.test(u)

/** Isian kolom masuk → alamat untuk Supabase Auth. Akun lama tetap bisa memakai emailnya. */
export function alamatMasuk(isian: string): string {
  const s = isian.trim().toLowerCase()
  return s.includes('@') ? s : `${s}@${DOMAIN_AKUN}`
}
/** Kebalikannya, untuk ditampilkan: username, atau email untuk akun lama. */
export const namaMasuk = (alamat: string) => alamat.endsWith(`@${DOMAIN_AKUN}`) ? alamat.slice(0, -DOMAIN_AKUN.length - 1) : alamat

const JABATAN = ['perencana', 'pengawas', 'admin'] as const
type Jabatan = (typeof JABATAN)[number]
export interface AnggotaBaru { email: string; nama: string; passwordSementara: string; jabatan: Jabatan | null; proyekIds: string[] }
export type HasilValidasi = { ok: true; data: AnggotaBaru } | { ok: false; pesan: string }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Menerima `username` (form sekarang) atau `email` (web versi lama yang masih terbuka). */
export function validasiTambahAnggota(body: unknown): HasilValidasi {
  if (!body || typeof body !== 'object') return { ok: false, pesan: 'Data tidak valid' }
  const b = body as Record<string, unknown>
  const teks = (k: string) => typeof b[k] === 'string' ? (b[k] as string).trim() : ''
  let email = teks('email').toLowerCase()
  if ('username' in b) {
    const username = teks('username').toLowerCase()
    if (!usernameSah(username)) return { ok: false, pesan: PESAN_USERNAME }
    email = alamatMasuk(username)
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, pesan: 'Email tidak valid' }
  const nama = teks('nama')
  if (!nama) return { ok: false, pesan: 'Nama wajib diisi' }
  const passwordSementara = typeof b.passwordSementara === 'string' ? b.passwordSementara : ''
  if (passwordSementara.length < 8) return { ok: false, pesan: 'Kata sandi minimal 8 karakter' }
  const jabatan = JABATAN.find((j) => j === b.jabatan) ?? null
  if (b.jabatan !== undefined && !jabatan) return { ok: false, pesan: 'Peran tidak dikenal' }
  const proyekIds = b.proyekIds ?? []
  if (!Array.isArray(proyekIds) || !proyekIds.every((p) => typeof p === 'string' && UUID.test(p))) return { ok: false, pesan: 'Sekolah tidak dikenal' }
  if (proyekIds.length && !jabatan) return { ok: false, pesan: 'Pilih peran dulu' }
  return { ok: true, data: { email, nama, passwordSementara, jabatan, proyekIds: [...new Set(proyekIds as string[])] } }
}
