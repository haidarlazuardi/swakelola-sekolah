# Revitalisasi Sekolah

Aplikasi pengelolaan administrasi dan pembangunan sekolah penerima Program Revitalisasi Satuan Pendidikan.

## Jalan lokal

```bash
npm i
cp .env.example .env   # isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY
npm run dev
```

Tes: `npm test` · Cek tipe: `npm run typecheck` · Build: `npm run build`

## Setup produksi (sekali)

1. **Supabase** — buat project baru (paket Pro disarankan untuk produksi, paket gratis dijeda setelah seminggu tidak dipakai).
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-project>
   npx supabase db push                       # jalankan migrasi di supabase/migrations
   npx supabase config push                   # termasuk enable_signup=false (akun hanya dibuat Team Leader)
   npx supabase functions deploy tambah-anggota
   ```
2. **Team Leader pertama** — di dashboard Supabase › Authentication › Users, buat akun (email + password). Lalu:
   ```bash
   psql "$DATABASE_URL" -v email='tl@kantor.id' -v nama='Nama Team Leader' -v kantor='Nama Kantor' \
     -f supabase/seed/bootstrap.sql
   ```
   `DATABASE_URL` ada di dashboard › Project Settings › Database › Connection string.
3. **Cloudflare Pages** — hubungkan repo, build command `npm run build`, output `dist`,
   environment variables `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` (dashboard Supabase › Project Settings › API).
4. Cek di dashboard Supabase › Authentication › Sign In / Providers: **Allow new users to sign up** harus mati. Akun hanya dibuat Team Leader lewat menu Anggota.
5. Masuk sebagai Team Leader → menu **Anggota** untuk menambah anggota → buat proyek → centang jabatan di **Tim proyek**.

## Struktur

- `src/modules/proyek` — data sekolah, pejabat, form proyek
- `src/modules/tim` — anggota, penugasan jabatan, hak akses (`akses-core.ts`)
- `src/modules/dokumen` — lembar A4, kop, tanda tangan, papan nama
- `supabase/migrations` — skema + RLS; tes RLS di `tests/db` (PGlite, tanpa Supabase sungguhan)
- `supabase/functions/tambah-anggota` — Edge Function pembuat akun anggota
