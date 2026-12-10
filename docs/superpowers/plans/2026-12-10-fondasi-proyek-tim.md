# Fondasi + Proyek & Tim — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikasi yang bisa dipakai login, membuat proyek sekolah lengkap dengan pejabatnya, menugaskan orang dengan beberapa jabatan per proyek, membatasi akses lewat RLS, dan mencetak dokumen A4 pertama (papan nama proyek). Ini tahap 1 dan 2 dari §9 spec.

**Architecture:** SPA React + TypeScript (Vite, PWA) di Cloudflare Pages, berbicara langsung ke Supabase (Postgres + Auth + RLS). Satu repo, folder per modul di `src/modules/`; logika murni tiap modul di file `*-core.ts` tanpa React/Supabase. Satu Edge Function (`tambah-anggota`) untuk membuat akun anggota dengan service role.

**Tech Stack:** TypeScript 5 (strict), React 19, Vite 8, react-router-dom 7, @tanstack/react-query 5, @supabase/supabase-js 2, Tailwind CSS 3.4.19 (sama dengan Rumpaka, supaya CSS komponen bisa disalin apa adanya), vite-plugin-pwa 2.x, Vitest 5 + @testing-library/react + jsdom, @electric-sql/pglite 0.6 untuk tes RLS, Supabase CLI 2.x untuk migrasi.

**Spec:** `docs/superpowers/specs/2026-12-10-revit-sekolah-design.md`

## Global Constraints

- Semua teks UI bahasa Indonesia, Sentence case untuk judul; tanpa emoji di UI.
- Warna hanya lewat token CSS; tidak ada hex/rgb di luar blok token (`src/styles/tokens.css`).
- Maksimal 1 tombol `.btn-primary` per toolbar/area; setiap kontrol punya hover, focus-visible (`outline: 2px solid var(--accent-line); outline-offset: 2px`), disabled.
- Ikon: inline SVG 14–16px, `stroke="currentColor"`, `stroke-width="1.75"`, `fill="none"`; tombol ikon tanpa teks wajib `aria-label`.
- Angka memakai kelas `.num` (`font-variant-numeric: tabular-nums`), rata kanan di tabel.
- Input teks minimal 16px di layar HP; input angka memakai `inputmode` yang sesuai.
- Uang disimpan sebagai bilangan bulat rupiah (`bigint` di Postgres, `number` integer di TS). Koefisien/volume nanti `numeric`, bukan float.
- Nama/NIP pejabat tidak pernah tertanam di kode; selalu dari `pejabat_proyek`.
- Cetak PDF memaksa token Light (`@media print`), area A4 putih bersih.
- TypeScript `strict: true`; tidak ada `any` eksplisit.

## Review Focus

1. Anggota yang penugasannya dicabut harus langsung kehilangan akses ke proyek itu (baca dan tulis) — dites di Task 3.
2. Pengguna kantor lain yang tahu `id` proyek tidak boleh melihat apa pun — dites di Task 3.
3. Orang dengan dua jabatan di satu proyek mendapat gabungan hak; mencabut satu jabatan tidak menghapus yang lain — dites di Task 3 dan Task 7.
4. Nilai bantuan diketik gaya Indonesia (`392.426.700`, `Rp 392.426.700,00`) harus terbaca 392426700, dan NPSN dengan nol di depan (`02051234`) tetap teks — dites di Task 5.
5. Terbilang untuk 0, 11, 1.000, 1.000.000, 392.426.700 harus benar — dites di Task 8.

---

## File Structure

```
revit-sekolah/
  package.json, tsconfig.json, vite.config.ts, tailwind.config.cjs, postcss.config.cjs, index.html
  .env.example                      VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
  CLAUDE.md, README.md
  src/
    main.tsx                        React root + QueryClient + Router
    App.tsx                         rute
    styles/tokens.css               blok :root dan [data-theme="dark"] dari Rumpaka
    styles/components.css           .btn, .card, .badge, .list-row, .seg-btn, .check-toggle, .num, input
    styles/cetak.css                @media print, halaman A4
    lib/supabase.ts                 createClient
    lib/format.ts                   formatRupiah, parseRupiah, formatTanggal
    lib/terbilang.ts                terbilang
    lib/db-types.ts                 tipe baris tabel (ditulis tangan)
    auth/useSesi.ts, AuthGate.tsx, HalamanMasuk.tsx
    layout/AppShell.tsx, TemaToggle.tsx, tema.ts
    modules/proyek/proyek-core.ts, api.ts, DaftarProyek.tsx, FormProyek.tsx, HalamanProyek.tsx
    modules/tim/akses-core.ts, api.ts, useJabatan.ts, PanelPenugasan.tsx, HalamanAnggota.tsx
    modules/dokumen/HalamanA4.tsx, KopSekolah.tsx, BlokTandaTangan.tsx, nama-file.ts, PapanNama.tsx
  supabase/
    config.toml                     dari `supabase init`
    migrations/20261210000001_fondasi.sql
    functions/tambah-anggota/index.ts, validasi.ts
    seed/bootstrap.sql              kantor pertama + Team Leader pertama
  tests/db/auth-stub.sql, harness.ts, rls-fondasi.test.ts
```

---

### Task 1: Kerangka repo dan design system

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `tailwind.config.cjs`, `postcss.config.cjs`, `index.html`, `.env.example`, `.gitignore`, `CLAUDE.md`, `README.md`
- Create: `src/main.tsx`, `src/App.tsx`, `src/styles/tokens.css`, `src/styles/components.css`
- Test: `src/App.test.tsx`

**Interfaces:**
- Produces: kelas CSS `.btn`, `.btn-primary`, `.btn-ghost`, `.btn-danger`, `.btn-sm`, `.btn-icon`, `.seg-btn`, `.card`, `.list-row`, `.badge` (+ `.ok/.warn/.bad/.info`), `.check-toggle`, `.num`, `.input`, `.label`, `.input-error`; skrip npm `dev`, `build`, `test`, `typecheck`.

- [ ] **Step 1: Buat proyek**

`npm create vite@latest . -- --template react-ts`, lalu pasang dependensi di Tech Stack. `tsconfig` `strict: true`. Vitest memakai `environment: 'jsdom'` dan `setupFiles` yang memuat `@testing-library/jest-dom/vitest`. Skrip: `"test": "vitest run"`, `"typecheck": "tsc -b --noEmit"`.

- [ ] **Step 2: Salin token dan komponen dari Rumpaka**

`src/styles/tokens.css` = baris 6–104 `/home/claude/rumpaka-supervisor/src/styles/tailwind.css` (blok `:root` dan `[data-theme="dark"]`) apa adanya, dibungkus `@layer base`. `src/styles/components.css` = kelas yang disebut di Interfaces dari baris 155–310 file yang sama, dibungkus `@layer components`; kelas `rsx-input`/`rsx-label` dinamai ulang `.input`/`.label`. Font Inter (cadangan system-ui), `line-height: 1.5`. Tambah `.input` `font-size: 16px` di bawah 640px.

- [ ] **Step 3: Tulis tes yang gagal**

```tsx
// src/App.test.tsx
test('aplikasi tampil dengan judul', () => {
  render(<App />)  // App dibungkus MemoryRouter + QueryClientProvider di tes
  expect(screen.getByText('Revitalisasi Sekolah')).toBeInTheDocument()
})
```

- [ ] **Step 4: Jalankan, pastikan gagal** — `npm test` → FAIL (teks tidak ada).

- [ ] **Step 5: `App` sementara menampilkan judul "Revitalisasi Sekolah"** (diganti di Task 4).

- [ ] **Step 6: Verifikasi** — `npm test` PASS, `npm run typecheck` tanpa error, `npm run build` sukses.

- [ ] **Step 7: Tulis `CLAUDE.md` dan `README.md`**

`CLAUDE.md`: bahasa chat Indonesia santai, output dokumen formal; spec di `docs/superpowers/specs/`; aturan UI = Global Constraints di atas; sebelum commit `npm run typecheck && npm test`; logika murni di `*-core.ts`. `README.md`: cara jalan lokal (`npm i`, `.env`, `npm run dev`).

- [ ] **Step 8: Commit** — `git add -A && git commit -m "chore: kerangka repo, token & komponen Rumpaka"`

---

### Task 2: Supabase dan migrasi fondasi

**Files:**
- Create: `supabase/config.toml` (via `npx supabase init`), `supabase/migrations/20261210000001_fondasi.sql`, `supabase/seed/bootstrap.sql`, `src/lib/db-types.ts`

**Interfaces:**
- Produces (SQL, dipakai Task 3, 6, 7):
  - `kantor(id uuid pk default gen_random_uuid(), nama text not null, dibuat_pada timestamptz not null default now())`
  - `pengguna(id uuid pk references auth.users on delete cascade, kantor_id uuid not null references kantor, nama text not null, email text not null, team_leader boolean not null default false, aktif boolean not null default true, dibuat_pada timestamptz not null default now())`
  - `proyek(id uuid pk default gen_random_uuid(), kantor_id uuid not null references kantor, nama_sekolah text not null, npsn text not null check (npsn ~ '^[0-9]{8}$'), jenjang text not null check (jenjang in ('SD','SLB','TK-PAUD')), alamat text, desa text, kecamatan text, kabupaten text, provinsi text, tahun_anggaran int not null, nilai_bantuan bigint not null check (nilai_bantuan >= 0), nomor_sk text, nomor_pks text, tanggal_pks date, tanggal_mulai date, durasi_hari int check (durasi_hari > 0), status_rab text not null default 'draf' check (status_rab in ('draf','disahkan')), dibuat_oleh uuid references pengguna, dibuat_pada timestamptz not null default now(), diubah_pada timestamptz not null default now())`
  - `pejabat_proyek(id uuid pk default gen_random_uuid(), proyek_id uuid not null references proyek on delete cascade, peran text not null check (peran in ('kepala_sekolah','bendahara','ketua_p2sp','pelaksana','sekretaris')), nama text not null, nip text, unique (proyek_id, peran))`
  - `penugasan(proyek_id uuid references proyek on delete cascade, pengguna_id uuid references pengguna on delete cascade, jabatan text check (jabatan in ('perencana','pengawas','admin')), dibuat_oleh uuid references pengguna, dibuat_pada timestamptz not null default now(), primary key (proyek_id, pengguna_id, jabatan))`
  - Fungsi `security definer stable` di skema `app` (search_path dikunci ke `public`): `app.kantor_saya() returns uuid`, `app.is_team_leader() returns boolean` (pengguna aktif dan team_leader), `app.anggota_proyek(p uuid) returns boolean`, `app.punya_jabatan(p uuid, j text) returns boolean`. Pengguna `aktif = false` → semua fungsi bernilai false/null.
  - Trigger `diubah_pada` di `proyek`.
- Produces (TS): tipe `Proyek`, `PejabatProyek`, `Penugasan`, `Pengguna`, `Jabatan = 'perencana' | 'pengawas' | 'admin'`, `PeranPejabat`, `Jenjang` di `src/lib/db-types.ts`, kolom sama persis dengan SQL di atas (snake_case).

- [ ] **Step 1: Tulis migrasi** dengan tabel, fungsi, trigger di atas, `enable row level security` di kelima tabel, dan kebijakan:
  - `kantor`: select bila `id = app.kantor_saya()`.
  - `pengguna`: select bila `kantor_id = app.kantor_saya()`; update kolom `aktif`, `team_leader`, `nama` hanya bila `app.is_team_leader()` dan sekantor. Insert tidak ada kebijakan (hanya service role lewat Edge Function).
  - `proyek`: select bila (`app.is_team_leader()` dan `kantor_id = app.kantor_saya()`) atau `app.anggota_proyek(id)`; insert/update/delete bila `app.is_team_leader()` dan `kantor_id = app.kantor_saya()`.
  - `pejabat_proyek`: select seperti proyek induknya; tulis bila Team Leader sekantor dengan proyek induk.
  - `penugasan`: select bila Team Leader sekantor, atau `app.anggota_proyek(proyek_id)`; insert/delete bila Team Leader sekantor dengan proyek dan `pengguna_id` juga sekantor.
- [ ] **Step 2: Tulis `supabase/seed/bootstrap.sql`**: membuat satu `kantor` dan menandai pengguna auth berdasarkan email (variabel psql `:'email'`, `:'nama'`, `:'kantor'`) sebagai `pengguna` dengan `team_leader = true`. Dijalankan Haidar sekali setelah membuat akun pertama di dashboard Supabase.
- [ ] **Step 3: Tulis `src/lib/db-types.ts`** sesuai Interfaces.
- [ ] **Step 4: Verifikasi** — migrasi dijalankan oleh harness Task 3 (belum ada tes di task ini); `npm run typecheck` lulus.
- [ ] **Step 5: Commit** — `git commit -m "feat(db): skema fondasi proyek, pejabat, penugasan"`

---

### Task 3: Tes RLS dengan PGlite

**Files:**
- Create: `tests/db/auth-stub.sql`, `tests/db/harness.ts`, `tests/db/rls-fondasi.test.ts`

**Interfaces:**
- Consumes: migrasi Task 2.
- Produces: `buatDb(): Promise<Db>`; `Db.sebagai(uid: string | null, sql: string, params?: unknown[]): Promise<Row[]>` (menjalankan sebagai role `authenticated` dengan klaim `sub = uid`, atau `anon` bila null); `Db.admin(sql, params?)` (superuser); `Db.buatPengguna(opsi: { kantor: string; nama: string; teamLeader?: boolean }): Promise<string>` (mengisi `auth.users` + `pengguna`, mengembalikan uid). Dipakai lagi oleh semua tes RLS tahap berikutnya.

- [ ] **Step 1: Tulis `auth-stub.sql`** yang meniru Supabase: role `anon`, `authenticated`, `service_role`; skema `auth`, tabel `auth.users(id uuid primary key, email text)`; fungsi `auth.uid()` = `nullif(current_setting('request.jwt.claims', true)::json->>'sub','')::uuid`; grant usage/all pada skema `public` dan `app` ke `authenticated`.
- [ ] **Step 2: Tulis `harness.ts`** — PGlite baru per tes; muat `auth-stub.sql` lalu semua file di `supabase/migrations/` berurutan nama. `sebagai()` membungkus `begin; set local role authenticated; set local request.jwt.claims = '{"sub":"<uid>"}'; <sql>; commit`.
- [ ] **Step 3: Tulis tes yang gagal** (`rls-fondasi.test.ts`), dengan dua kantor A dan B; A punya Team Leader `tlA`, anggota `haidar`, `rina`; B punya `tlB`; proyek `p1`, `p2` di A:

```ts
test('team leader melihat semua proyek kantornya saja')       // tlA → 2 baris; tlB → 0 baris dari A
test('anggota hanya melihat proyek tempat ia ditugaskan')       // haidar ditugaskan p1 → hanya p1
test('pengguna kantor lain tidak melihat proyek walau tahu id')  // tlB select where id = p1 → 0 baris
test('anggota tidak bisa membuat atau mengubah proyek')          // haidar insert/update → error RLS / 0 baris terubah
test('dua jabatan di satu proyek: cabut satu, akses tetap ada')  // haidar perencana+pengawas di p1; hapus pengawas → punya_jabatan(p1,'perencana') true, (p1,'pengawas') false, proyek p1 tetap terlihat
test('cabut semua penugasan = akses hilang seketika')            // hapus semua baris haidar di p1 → select p1 = 0 baris, select pejabat_proyek p1 = 0 baris
test('pengguna nonaktif kehilangan akses')                        // set aktif=false → 0 baris
test('team leader tidak bisa menugaskan pengguna kantor lain')    // tlA insert penugasan (p1, tlB) → error
test('npsn harus 8 digit dan disimpan sebagai teks')              // '02051234' tersimpan apa adanya; '2051' → error check
```

- [ ] **Step 4: Jalankan, pastikan gagal karena alasan yang benar** — `npx vitest run tests/db` → tes yang bergantung pada kebijakan gagal bila kebijakan Task 2 belum benar; bila semua langsung lulus, periksa bahwa `sebagai()` benar-benar berpindah role (tes tambahan: `sebagai(null, 'select * from proyek')` → 0 baris).
- [ ] **Step 5: Perbaiki migrasi Task 2 sampai semua lulus.**
- [ ] **Step 6: Verifikasi** — `npm test` semua PASS.
- [ ] **Step 7: Commit** — `git commit -m "test(db): harness PGlite dan tes RLS fondasi"`

---

### Task 4: Login, sesi, kerangka aplikasi, PWA

**Files:**
- Create: `src/lib/supabase.ts`, `src/auth/useSesi.ts`, `src/auth/AuthGate.tsx`, `src/auth/HalamanMasuk.tsx`, `src/layout/AppShell.tsx`, `src/layout/TemaToggle.tsx`, `src/layout/tema.ts`
- Modify: `src/App.tsx`, `src/main.tsx`, `vite.config.ts` (vite-plugin-pwa)
- Test: `src/auth/AuthGate.test.tsx`, `src/layout/tema.test.ts`

**Interfaces:**
- Produces: `supabase` (client); `useSesi(): { status: 'memuat' | 'keluar' | 'masuk'; pengguna: Pengguna | null; keluar(): Promise<void> }` (setelah login membaca baris `pengguna` milik `auth.uid()`; bila tidak ada atau `aktif = false` → status `keluar` dengan pesan); `<AuthGate>` (anak hanya tampil bila `masuk`, selain itu redirect `/masuk`); `<AppShell>` (sidebar: Proyek, Anggota [hanya Team Leader]; header: nama pengguna, TemaToggle, Keluar); `tema.ts`: `bacaTema(): 'light' | 'dark'`, `pasangTema(t)` (set `data-theme` di `<html>`, simpan di localStorage `rs-tema`, bawaan mengikuti `prefers-color-scheme`).
- Rute: `/masuk`, `/` (daftar proyek), `/proyek/:id`, `/proyek/:id/cetak/papan-nama`, `/anggota`.

- [ ] **Step 1: Tulis tes yang gagal**

```tsx
test('tanpa sesi diarahkan ke /masuk')                    // useSesi di-mock status 'keluar' → teks "Masuk" tampil
test('sesi ada tapi baris pengguna nonaktif → pesan')     // status 'keluar', pesan "Akun belum aktif. Hubungi Team Leader."
test('sesi masuk menampilkan nama pengguna di header')
test('menu Anggota hanya untuk Team Leader')
test('pasangTema menyimpan dan memasang data-theme')      // tema.test.ts
```

- [ ] **Step 2: Jalankan → FAIL.**
- [ ] **Step 3: Implementasi.** Login email + password (`signInWithPassword`), form dengan label terlihat, `autocomplete="email"`/`"current-password"`, tombol dinonaktifkan selama proses, pesan galat Indonesia di bawah field. Sesi Supabase disimpan di localStorage (bawaan) sehingga aplikasi terbuka saat offline; bila `navigator.onLine === false` di halaman masuk, tampilkan "Tidak ada koneksi. Masuk butuh internet." dengan tombol Coba lagi. PWA: manifest nama "Revitalisasi Sekolah", `display: standalone`, cache aset build.
- [ ] **Step 4: Verifikasi** — `npm test` PASS, `npm run build` menghasilkan `manifest.webmanifest` dan service worker.
- [ ] **Step 5: Commit** — `git commit -m "feat: login, sesi, kerangka aplikasi, tema, PWA"`

---

### Task 5: Logika proyek dan format angka

**Files:**
- Create: `src/lib/format.ts`, `src/modules/proyek/proyek-core.ts`
- Test: `src/lib/format.test.ts`, `src/modules/proyek/proyek-core.test.ts`

**Interfaces:**
- Produces:
  - `formatRupiah(n: number): string` → `"Rp 392.426.700"`; `parseRupiah(s: string): number | null` (menerima `392.426.700`, `Rp 392.426.700,00`, `392426700`; desimal `,00` diabaikan; selain itu null); `formatTanggal(iso: string): string` → `"14 Agustus 2026"`.
  - `type ProyekInput` (kolom `proyek` yang diisi form + `pejabat: Record<PeranPejabat, { nama: string; nip: string }>`).
  - `validasiProyek(i: ProyekInput): Record<string, string>` (kunci = nama field, nilai = pesan; kosong = valid). Aturan: `nama_sekolah` wajib; `npsn` tepat 8 digit ("NPSN harus 8 digit angka"); `jenjang` salah satu `SD | SLB | TK-PAUD`; `tahun_anggaran` 2020–2100; `nilai_bantuan` bilangan bulat ≥ 0; `durasi_hari` bila diisi > 0; `pejabat.kepala_sekolah.nama` wajib.
  - `tanggalSelesai(mulai: string, durasiHari: number): string` (hari kalender, hari pertama dihitung: mulai 2026-08-03 + 120 → 2026-11-30).
  - `LABEL_PERAN: Record<PeranPejabat, string>` = Kepala Sekolah, Bendahara, Ketua P2SP, Pelaksana, Sekretaris/Logistik.

- [ ] **Step 1: Tulis tes yang gagal** — termasuk `parseRupiah('392.426.700') === 392426700`, `parseRupiah('Rp 392.426.700,00') === 392426700`, `parseRupiah('abc') === null`, `validasiProyek({... npsn: '02051234'})` tanpa galat npsn, `npsn: '2051'` → pesan persis di atas, `tanggalSelesai('2026-08-03', 120) === '2026-11-30'`, `formatTanggal('2026-08-14') === '14 Agustus 2026'`.
- [ ] **Step 2: Jalankan → FAIL.**
- [ ] **Step 3: Implementasi** sesuai signature.
- [ ] **Step 4: Jalankan → PASS.**
- [ ] **Step 5: Commit** — `git commit -m "feat(proyek): validasi proyek dan format rupiah/tanggal"`

---

### Task 6: Daftar proyek dan form proyek

**Files:**
- Create: `src/modules/proyek/api.ts`, `src/modules/proyek/DaftarProyek.tsx`, `src/modules/proyek/FormProyek.tsx`, `src/modules/proyek/HalamanProyek.tsx`
- Test: `src/modules/proyek/FormProyek.test.tsx`

**Interfaces:**
- Consumes: `validasiProyek`, `parseRupiah`, `formatRupiah`, `tanggalSelesai`, `LABEL_PERAN` (Task 5); `useSesi` (Task 4); tabel Task 2.
- Produces: `api.ts`: `daftarProyek(): Promise<Proyek[]>`, `ambilProyek(id): Promise<{ proyek: Proyek; pejabat: PejabatProyek[] }>`, `simpanProyek(i: ProyekInput, id?: string): Promise<string>` (insert/update proyek lalu upsert pejabat per peran yang namanya terisi; mengembalikan id). Hook react-query: `useDaftarProyek()`, `useProyek(id)`.

- [ ] **Step 1: Tulis tes yang gagal**

```tsx
test('galat validasi tampil di bawah field saat pindah field')   // NPSN '2051', blur → "NPSN harus 8 digit angka", aria-describedby terhubung
test('nilai bantuan diketik 392.426.700 tersimpan 392426700')   // simpanProyek di-mock, cek argumen
test('tanggal selesai dihitung dari mulai + durasi')              // isi 2026-08-03 dan 120 → teks "30 November 2026"
test('tombol Simpan dinonaktifkan selama menyimpan')
```

- [ ] **Step 2: Jalankan → FAIL.**
- [ ] **Step 3: Implementasi.** Daftar proyek: kartu per proyek (nama sekolah, NPSN, kabupaten, nilai bantuan `.num`, badge jenjang); empty state "Belum ada proyek" + tombol "Buat proyek" (hanya Team Leader). Form: bagian Sekolah, Bantuan & kontrak, Pejabat sekolah (5 peran, nama + NIP); `inputmode="numeric"` untuk NPSN dan nilai; validasi saat blur; konfirmasi bila menutup form dengan perubahan belum disimpan. Halaman proyek: ringkasan data + tab Tim (Task 7) + tombol Cetak papan nama (Task 8). Non-Team Leader melihat form read-only.
- [ ] **Step 4: Verifikasi** — `npm test` PASS, typecheck lulus.
- [ ] **Step 5: Commit** — `git commit -m "feat(proyek): daftar, form, dan halaman proyek"`

---

### Task 7: Anggota, penugasan jabatan, dan hak akses di klien

**Files:**
- Create: `src/modules/tim/akses-core.ts`, `src/modules/tim/api.ts`, `src/modules/tim/useJabatan.ts`, `src/modules/tim/PanelPenugasan.tsx`, `src/modules/tim/HalamanAnggota.tsx`, `supabase/functions/tambah-anggota/index.ts`, `supabase/functions/tambah-anggota/validasi.ts`
- Test: `src/modules/tim/akses-core.test.ts`, `src/modules/tim/PanelPenugasan.test.tsx`, `supabase/functions/tambah-anggota/validasi.test.ts`

**Interfaces:**
- Consumes: tabel Task 2, `useSesi` (Task 4), `useProyek` (Task 6).
- Produces:
  - `type Aksi = 'ubah_proyek' | 'atur_penugasan' | 'kelola_rab' | 'isi_harian' | 'kelola_keuangan'` (tiga terakhir dipakai tahap berikutnya).
  - `bisa(o: { teamLeader: boolean; jabatan: Jabatan[] }, aksi: Aksi): boolean` — Team Leader: `ubah_proyek`, `atur_penugasan` (dan baca semua); perencana: `kelola_rab`; pengawas: `isi_harian`; admin: `kelola_keuangan`. Gabungan untuk beberapa jabatan.
  - `useJabatan(proyekId): Jabatan[]` (jabatan pengguna saat ini di proyek itu).
  - `api.ts`: `daftarAnggotaKantor(): Promise<Pengguna[]>`, `daftarPenugasan(proyekId): Promise<Penugasan[]>`, `setJabatan(proyekId, penggunaId, jabatan: Jabatan[]): Promise<void>` (insert yang baru, delete yang dicabut), `tambahAnggota(i: { email: string; nama: string; passwordSementara: string }): Promise<void>` (memanggil Edge Function).
  - `validasi.ts`: `validasiTambahAnggota(body: unknown): { ok: true; data: { email; nama; passwordSementara } } | { ok: false; pesan: string }` — email valid, nama wajib, password ≥ 8 karakter.
  - Edge Function `tambah-anggota`: hanya untuk pemanggil yang `team_leader` dan `aktif`; membuat user dengan `auth.admin.createUser({ email, password, email_confirm: true })`, lalu insert `pengguna` dengan `kantor_id` pemanggil; email sudah terdaftar → 409 "Email sudah terdaftar".

- [ ] **Step 1: Tulis tes yang gagal**

```ts
test('perencana+pengawas: bisa kelola_rab dan isi_harian, tidak bisa kelola_keuangan')
test('tanpa jabatan dan bukan team leader: semua aksi false')
test('team leader bisa atur_penugasan walau tanpa jabatan')
test('validasiTambahAnggota menolak password < 8 karakter dengan pesan')
// PanelPenugasan.test.tsx
test('centang dua jabatan untuk satu orang memanggil setJabatan dengan keduanya')
test('menghapus centang pengawas memanggil setJabatan hanya dengan perencana')
test('panel read-only untuk non Team Leader')
```

- [ ] **Step 2: Jalankan → FAIL.**
- [ ] **Step 3: Implementasi.** `PanelPenugasan`: tabel anggota kantor × kolom Perencana / Pengawas / Admin dengan `.check-toggle`; simpan per baris dengan status proses. `HalamanAnggota` (Team Leader): daftar anggota, form tambah anggota (email, nama, password sementara), saklar aktif/nonaktif dengan konfirmasi. Menu dan tombol di halaman proyek memakai `bisa()`.
- [ ] **Step 4: Verifikasi** — `npm test` PASS (termasuk tes RLS Task 3, tidak berubah).
- [ ] **Step 5: Commit** — `git commit -m "feat(tim): anggota, penugasan multi-jabatan, hak akses klien"`

---

### Task 8: Kerangka cetak A4 dan papan nama proyek

**Files:**
- Create: `src/lib/terbilang.ts`, `src/styles/cetak.css`, `src/modules/dokumen/HalamanA4.tsx`, `src/modules/dokumen/KopSekolah.tsx`, `src/modules/dokumen/BlokTandaTangan.tsx`, `src/modules/dokumen/nama-file.ts`, `src/modules/dokumen/PapanNama.tsx`
- Test: `src/lib/terbilang.test.ts`, `src/modules/dokumen/nama-file.test.ts`, `src/modules/dokumen/PapanNama.test.tsx`

**Interfaces:**
- Consumes: `useProyek` (Task 6), `formatRupiah`, `formatTanggal`, `LABEL_PERAN` (Task 5).
- Produces (dipakai semua dokumen tahap berikutnya):
  - `terbilang(n: number): string` — Title Case + " Rupiah", port dari `terbilangRupiahLengkap` di `/home/claude/rumpaka-supervisor/src/app/core/utils-format.js` (aturan sebelas/belas/seratus/seribu sama).
  - `namaFileDokumen(jenis: string, namaSekolah: string, tanggal?: string): string` → `"Papan Nama Proyek - SD Negeri 1 Merdeka.pdf"`; karakter di luar huruf, angka, spasi, `. _ -` dibuang.
  - `<HalamanA4 orientasi?: 'portrait' | 'landscape'>`: satu lembar A4, margin 20 mm, putih; tombol "Cetak / simpan PDF" (`window.print()`, `document.title` diisi `namaFileDokumen`).
  - `<KopSekolah proyek>`: judul program per jenjang — SD: "PROGRAM REVITALISASI SATUAN PENDIDIKAN SEKOLAH DASAR TAHUN {tahun_anggaran}"; SLB: "PROGRAM REVITALISASI SATUAN PENDIDIKAN" + baris direktorat "DIREKTORAT PENDIDIKAN KHUSUS DAN PENDIDIKAN LAYANAN KHUSUS"; TK-PAUD: "PROGRAM REVITALISASI SATUAN PENDIDIKAN PAUD TAHUN {tahun_anggaran}"; lalu nama sekolah, NPSN, kabupaten, provinsi.
  - `<BlokTandaTangan kolom: { judul: string; peran: PeranPejabat }[] pejabat lokasi tanggal>`: nama & NIP dari `pejabat_proyek`; peran yang belum diisi menampilkan garis titik-titik, bukan nama.
  - `cetak.css`: `@media print` memaksa token Light, menyembunyikan semua kecuali `.halaman-a4`, `@page { size: A4; margin: 0 }`.

- [ ] **Step 1: Tulis tes yang gagal**

```ts
expect(terbilang(0)).toBe('Nol Rupiah')
expect(terbilang(11)).toBe('Sebelas Rupiah')
expect(terbilang(1000)).toBe('Seribu Rupiah')
expect(terbilang(1_000_000)).toBe('Satu Juta Rupiah')
expect(terbilang(100_300_000)).toBe('Seratus Juta Tiga Ratus Ribu Rupiah')
expect(terbilang(392_426_700)).toBe('Tiga Ratus Sembilan Puluh Dua Juta Empat Ratus Dua Puluh Enam Ribu Tujuh Ratus Rupiah')
expect(namaFileDokumen('Papan Nama Proyek', "SD Negeri 1 Merdeka / Wonogiri")).toBe('Papan Nama Proyek - SD Negeri 1 Merdeka Wonogiri.pdf')
// PapanNama.test.tsx
test('papan nama memuat jumlah dana, sumber dana APBN, pelaksana P2SP, dan waktu 120 HK')
// isi persis mengikuti papan-nama-proyek_.docx: "Bantuan Pemerintah Program Revitalisasi Satuan Pendidikan Tahun {tahun}", "Rp 392.426.700", "APBN Tahun Anggaran {tahun}", "Panitia Pembangunan Satuan Pendidikan (P2SP)", "120 HK (Hari Kalender)"
```

- [ ] **Step 2: Jalankan → FAIL.**
- [ ] **Step 3: Implementasi.** Papan nama mengikuti tata letak `Dok-Revitalisasi/papan-nama-proyek_.docx` (zip klien di `/home/claude/dok/`): Nama Kegiatan, Pekerjaan (nama sekolah), Jumlah dana bantuan, Sumber dana, Pelaksana, Waktu pelaksanaan, lalu nama P2SP dan alamat sekolah. Daftar rincian pekerjaan (menu rehab/bangun baru) dikosongkan dulu dengan catatan "terisi dari RAB" — RAB datang di tahap 3. Rute `/proyek/:id/cetak/papan-nama`.
- [ ] **Step 4: Verifikasi** — `npm test` PASS; buka rute di `npm run dev`, cetak ke PDF dari browser, pastikan satu halaman A4 tanpa elemen aplikasi.
- [ ] **Step 5: Commit** — `git commit -m "feat(dokumen): kerangka A4, kop, tanda tangan, terbilang, papan nama"`

---

### Task 9: Siap deploy

**Files:**
- Modify: `README.md`
- Create: `public/_redirects` (SPA fallback Cloudflare Pages: `/* /index.html 200`)

- [ ] **Step 1: Tulis langkah setup di `README.md`**: buat project Supabase; `npx supabase link`; `npx supabase db push`; `npx supabase functions deploy tambah-anggota`; buat akun pertama di dashboard Auth; jalankan `psql "$DATABASE_URL" -v email=... -v nama=... -v kantor=... -f supabase/seed/bootstrap.sql`; Cloudflare Pages: build `npm run build`, output `dist`, env `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- [ ] **Step 2: Verifikasi** — `npm run typecheck && npm test && npm run build` semuanya lulus; `dist/_redirects` ada.
- [ ] **Step 3: Commit** — `git commit -m "chore: siap deploy Cloudflare Pages + Supabase"`
