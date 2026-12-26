// Edge Function (Deno): Team Leader membuat akun anggota kantornya sampai jadi: login, peran utama, dan tugas sekolahnya.
// Deploy: npx supabase functions deploy tambah-anggota
import { createClient } from 'npm:@supabase/supabase-js@2'
import { namaMasuk, validasiTambahAnggota } from './validasi.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const balas = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return balas(405, { pesan: 'Metode tidak didukung' })

  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const authHeader = req.headers.get('Authorization') ?? ''

  // Pemanggil = pengguna login; cek Team Leader aktif lewat baris pengguna miliknya
  const pemanggil = createClient(url, anon, { global: { headers: { Authorization: authHeader } } })
  const { data: userData } = await pemanggil.auth.getUser()
  if (!userData.user) return balas(401, { pesan: 'Harus masuk' })

  const admin = createClient(url, service, { auth: { persistSession: false } })
  const { data: tl } = await admin.from('pengguna').select('kantor_id, team_leader, aktif').eq('id', userData.user.id).maybeSingle()
  if (!tl || !tl.team_leader || !tl.aktif) return balas(403, { pesan: 'Hanya Team Leader yang bisa menambah anggota' })

  const v = validasiTambahAnggota(await req.json().catch(() => null))
  if (!v.ok) return balas(400, { pesan: v.pesan })

  const { data: dibuat, error } = await admin.auth.admin.createUser({
    email: v.data.email,
    password: v.data.passwordSementara,
    email_confirm: true,
  })
  if (error || !dibuat.user) {
    const sudahAda = /already|registered|exists/i.test(error?.message ?? '')
    return balas(sudahAda ? 409 : 500, { pesan: sudahAda ? (namaMasuk(v.data.email) === v.data.email ? 'Email sudah terdaftar' : 'Username sudah dipakai. Coba yang lain.') : 'Gagal membuat akun' })
  }

  const { error: e2 } = await admin.from('pengguna').insert({
    id: dibuat.user.id, kantor_id: tl.kantor_id, nama: v.data.nama, email: v.data.email, jabatan_utama: v.data.jabatan,
  })
  if (e2) {
    await admin.auth.admin.deleteUser(dibuat.user.id)
    return balas(500, { pesan: 'Gagal menyimpan data anggota' })
  }
  if (v.data.proyekIds.length) {
    // Atas nama Team Leader, supaya RLS memastikan sekolahnya memang milik kantornya
    const { error: e3 } = await pemanggil.from('penugasan').insert(v.data.proyekIds.map((proyek_id) => ({ proyek_id, pengguna_id: dibuat.user.id, jabatan: v.data.jabatan })))
    if (e3) {
      await admin.auth.admin.deleteUser(dibuat.user.id)
      return balas(400, { pesan: 'Akun belum dibuat: sekolahnya tidak bisa ditugaskan. Muat ulang halaman, lalu coba lagi.' })
    }
  }
  return balas(201, { id: dibuat.user.id })
})
