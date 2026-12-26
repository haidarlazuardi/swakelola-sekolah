import { createClient } from '@supabase/supabase-js'

/** Alamat kembali dari Google; harus sama persis dengan yang didaftarkan di Google Cloud. */
export const JALUR_GMAIL = '/keuangan/gmail'

const url = import.meta.env.VITE_SUPABASE_URL ?? 'http://localhost:54321'
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'kunci-belum-diisi'

export const supabase = createClient(url, anonKey, {
  // Jawaban Google untuk connector Gmail juga membawa ?code atau ?error; jangan dikira hasil masuk akun
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: (u, p) => u.pathname !== JALUR_GMAIL && Boolean(p.access_token || p.error || p.error_description || p.error_code) },
})
