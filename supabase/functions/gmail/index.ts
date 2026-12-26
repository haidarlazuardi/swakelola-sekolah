// Edge Function (Deno): connector Gmail untuk Keuangan Team Leader. Satu akun Gmail per Team Leader.
// Deploy: npx supabase functions deploy gmail
// Rahasia: npx supabase secrets set GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=...
import { createClient } from 'npm:@supabase/supabase-js@2'
import { alamatGmail, alamatIzin, bacaPesan, bukaSandi, buatState, cabutIzin, daftarEmail, GalatGmail, sandikan, stateSah, tokenAkses, tukarKode } from './google.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const balas = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const HARI = 86_400_000
/** Email yang datang terlambat tetap terbaca: tiap kali dibaca mundur dua hari. Yang sudah pernah masuk tidak dobel. */
const MUNDUR = 2 * HARI
const SEKALIGUS = 10

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return balas(405, { pesan: 'Metode tidak didukung' })
  const url = Deno.env.get('SUPABASE_URL')!
  const pemanggil = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: userData } = await pemanggil.auth.getUser()
  if (!userData.user) return balas(401, { pesan: 'Harus masuk' })
  const saya = userData.user.id
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data: tl } = await admin.from('pengguna').select('team_leader, aktif').eq('id', saya).maybeSingle()
  if (!tl?.team_leader || !tl.aktif) return balas(403, { pesan: 'Hanya Team Leader yang bisa menghubungkan Gmail' })
  const kunci = { id: Deno.env.get('GOOGLE_CLIENT_ID') ?? '', rahasia: Deno.env.get('GOOGLE_CLIENT_SECRET') ?? '' }
  if (!kunci.id || !kunci.rahasia) return balas(503, { pesan: 'Connector Gmail belum disiapkan di server.' })

  const b = await req.json().catch(() => null) as { aksi?: string; kembali?: string; kode?: string; state?: string } | null
  const pastikan = (r: { error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message) }
  const tokenTersimpan = async () => {
    const r = await admin.from('gmail_token').select('sandi').eq('pengguna_id', saya).maybeSingle()
    pastikan(r)
    return r.data ? await bukaSandi(r.data.sandi, kunci.rahasia) : null
  }

  try {
    if (b?.aksi === 'mulai' && b.kembali) return balas(200, { alamat: alamatIzin(kunci, b.kembali, await buatState(saya, kunci.rahasia, Date.now())) })

    if (b?.aksi === 'selesai' && b.kode && b.state && b.kembali) {
      if (!await stateSah(b.state, saya, kunci.rahasia, Date.now())) return balas(400, { pesan: 'Permintaan izin sudah kedaluwarsa. Hubungkan lagi.' })
      const t = await tukarKode(kunci, b.kode, b.kembali)
      const email = await alamatGmail(t.akses)
      const kini = Date.now()
      pastikan(await admin.from('gmail_token').upsert({ pengguna_id: saya, sandi: await sandikan(t.segar, kunci.rahasia) }))
      const lama = await admin.from('gmail_koneksi').select('email').eq('pengguna_id', saya).maybeSingle()
      pastikan(lama)
      // Akun yang sama dihubungkan ulang: lanjut dari terakhir dibaca. Akun lain: mulai dari 7 hari lalu.
      pastikan(lama.data?.email === email
        ? await admin.from('gmail_koneksi').update({ galat: '' }).eq('pengguna_id', saya)
        : await admin.from('gmail_koneksi').upsert({ pengguna_id: saya, email, mulai_dari: new Date(kini - 7 * HARI).toISOString(), terakhir_baca: null, galat: '' }))
      return balas(200, { email })
    }

    if (b?.aksi === 'baca') {
      const k = await admin.from('gmail_koneksi').select('mulai_dari, terakhir_baca').eq('pengguna_id', saya).maybeSingle()
      pastikan(k)
      const segar = await tokenTersimpan()
      if (!k.data || !segar) return balas(409, { pesan: 'Gmail belum dihubungkan.' })
      const kini = Date.now()
      const sejak = Math.max(Date.parse(k.data.mulai_dari), k.data.terakhir_baca ? Date.parse(k.data.terakhir_baca) - MUNDUR : 0)
      const akses = await tokenAkses(kunci, segar)
      const semua = await daftarEmail(akses, sejak)
      const sudah = new Set<string>()
      for (let i = 0; i < semua.length; i += 100) {
        const r = await admin.from('uang_email').select('gmail_id').eq('pengguna_id', saya).in('gmail_id', semua.slice(i, i + 100))
        pastikan(r)
        for (const x of r.data ?? []) sudah.add(x.gmail_id)
      }
      const perlu = semua.filter((id) => !sudah.has(id))
      const baris: Record<string, unknown>[] = []
      for (let i = 0; i < perlu.length; i += SEKALIGUS) {
        for (const { id, subjek, hasil } of await Promise.all(perlu.slice(i, i + SEKALIGUS).map((x) => bacaPesan(akses, x)))) {
          if (hasil.status === 'lewati') continue
          const dasar = { pengguna_id: saya, gmail_id: id, subjek: subjek.slice(0, 200), sumber: hasil.sumber }
          baris.push(hasil.status === 'ok' ? { ...dasar, ...hasil.usulan } : { ...dasar, jenis: null, nominal: null, tanggal: hasil.tanggal, jam: '', uraian: '', pihak: '' })
        }
      }
      if (baris.length) pastikan(await admin.from('uang_email').upsert(baris, { onConflict: 'pengguna_id,gmail_id', ignoreDuplicates: true }))
      pastikan(await admin.from('gmail_koneksi').update({ terakhir_baca: new Date(kini).toISOString(), galat: '' }).eq('pengguna_id', saya))
      return balas(200, { baru: baris.length })
    }

    if (b?.aksi === 'putus') {
      const segar = await tokenTersimpan().catch(() => null)
      if (segar) await cabutIzin(segar).catch((e) => console.warn('Izin Google tidak tercabut:', e))
      pastikan(await admin.from('gmail_token').delete().eq('pengguna_id', saya))
      pastikan(await admin.from('gmail_koneksi').delete().eq('pengguna_id', saya))
      return balas(200, {})
    }
    return balas(400, { pesan: 'Permintaan tidak dikenal' })
  } catch (e) {
    if (e instanceof GalatGmail) {
      if (e.putus) await admin.from('gmail_koneksi').update({ galat: e.message }).eq('pengguna_id', saya)
      return balas(e.putus ? 409 : 502, { pesan: e.message })
    }
    console.error(e)
    return balas(500, { pesan: 'Gmail gagal diproses. Coba lagi nanti.' })
  }
})
