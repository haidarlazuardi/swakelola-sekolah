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

1. **Supabase** — buat project baru. Saat ini memakai paket **Free** (keputusan 11 Des 2026, lihat spec §10): database 500 MB,
   storage 1 GB, tanpa backup otomatis, dijeda setelah seminggu sepi. Naik ke Pro begitu sekolah sungguhan dikelola,
   storage lewat 70%, atau proyek pernah terjeda. Bucket privat `foto` dibuat oleh migrasi.
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-project>
   npx supabase db push                       # jalankan migrasi di supabase/migrations
   npx supabase config push                   # termasuk enable_signup=false (akun hanya dibuat Team Leader)
   npx supabase functions deploy tambah-anggota
   npx supabase functions deploy atur-sandi
   ```
2. **Team Leader pertama** — di dashboard Supabase › Authentication › Users, buat akun (email + password). Lalu:
   ```bash
   psql "$DATABASE_URL" -v email='tl@kantor.id' -v nama='Nama Team Leader' -v kantor='Nama Kantor' \
     -f supabase/seed/bootstrap.sql
   ```
   `DATABASE_URL` ada di dashboard › Project Settings › Database › Connection string.
3. **Cloudflare Pages** — hubungkan repo, build command `npm run build`, output `dist`,
   environment variables `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` (dashboard Supabase › Project Settings › API).
   Opsional `VITE_BATAS_STORAGE_MB` (default 1024, ubah ke 102400 setelah naik ke Pro) untuk indikator penyimpanan foto.
4. Cek di dashboard Supabase › Authentication › Sign In / Providers: **Allow new users to sign up** harus mati. Akun hanya dibuat Team Leader lewat Pengaturan tim.
5. Masuk sebagai Team Leader → menu **Pengaturan tim** › **Buat akun anggota**: isi nama, peran, sekolah, dan username, lalu kirim pesan loginnya.
   Anggota masuk dengan username; akun yang dibuat dengan email tetap masuk dengan emailnya.
6. **Connector Gmail** (opsional, untuk Keuangan Team Leader › Dari email). Di [Google Cloud Console](https://console.cloud.google.com):
   - Buat project, lalu aktifkan **Gmail API** (APIs & Services › Library).
   - Isi **Google Auth Platform** (Branding, Audience **External**), lalu tekan **Publish app** sampai statusnya **In production**.
     Jangan dibiarkan di Testing: izinnya habis setiap 7 hari. Verifikasi Google tidak perlu selama hanya dipakai sendiri;
     saat menghubungkan muncul peringatan aplikasi belum diverifikasi, pilih Advanced › Go to.
   - Clients › Create client › **Web application**. Authorized redirect URIs:
     `http://localhost:5173/keuangan/gmail` dan `https://<alamat-web>/keuangan/gmail`.
   - Simpan Client ID dan Client secret di Supabase › Edge Functions › Secrets sebagai `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET`,
     lalu `npx supabase functions deploy gmail`. Mengganti Client secret membuat Gmail perlu dihubungkan ulang.

## Tes database di Postgres asli

Biasanya tes database memakai PGlite (Postgres di memori, satu koneksi). Untuk menguji di Postgres asli,
termasuk uji dua koneksi bersamaan di `tests/db/bersamaan.test.ts`, isi `PG_URL` dengan akun superuser:

```bash
PG_URL="postgres://postgres@localhost:5432/postgres" npm run test:pg
```

## Backup (paket Free tidak punya backup otomatis)

Seminggu sekali, simpan di luar repo (repo ini jangan pernah berisi data):

```bash
npx supabase db dump --data-only -f ~/backup-revit/$(date +%F)-data.sql
npx supabase db dump -f ~/backup-revit/$(date +%F)-skema.sql
```

Foto di Storage tidak ikut `db dump`; unduh dari dashboard Supabase › Storage › `foto` bila perlu.

**Ukuran riwayat.** Tabel `riwayat` mencatat setiap perubahan (hanya kolom yang berubah). Perkiraan kasar ±300 byte per baris:
satu proyek dengan ±1.000 perubahan RAB dan foto ≈ 0,3 MB, jadi 100 proyek ≈ 30 MB dari batas 500 MB paket Free.
Cek ukurannya di dashboard › Database › Tables. Bila perlu dipangkas (simpan backup dulu), jalankan sebagai admin di SQL Editor:
`delete from riwayat where pada < now() - interval '3 years';`

## Struktur

- `src/modules/proyek` — data sekolah, pejabat, form proyek
- `src/modules/tim` — anggota, penugasan jabatan, hak akses (`akses-core.ts`)
- `src/modules/dokumen` — lembar A4, kop, tanda tangan, papan nama
- `supabase/migrations` — skema + RLS; tes RLS di `tests/db` (PGlite, tanpa Supabase sungguhan)
- `supabase/functions/tambah-anggota` — Edge Function pembuat akun anggota
