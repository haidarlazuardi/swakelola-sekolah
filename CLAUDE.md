# CLAUDE.md — Revitalisasi Sekolah

Aplikasi pengelolaan perencanaan, pengawasan, dan administrasi banyak sekolah penerima Program Revitalisasi Satuan Pendidikan.
Pemilik: Haidar. Chat pakai bahasa Indonesia santai (gua/lu). Output dokumen aplikasi wajib formal.

## Acuan
- Spec: `docs/superpowers/specs/2026-12-10-revit-sekolah-design.md` (acuan tertinggi).
- Rencana kerja per tahap: `docs/superpowers/plans/`.

## Stack
TypeScript (strict) · React + Vite (PWA) · Tailwind 3 · Supabase (Postgres, Auth, Storage, RLS) · Cloudflare Pages.
Monolith modular: `src/modules/<modul>/`. Logika murni (tanpa React/Supabase) di `*-core.ts` dan wajib dites.

## Aturan UI (dari design system RumpakaSupervisor)
- Warna hanya lewat token di `src/styles/tokens.css`; tidak ada hex/rgb di luar file itu. Tanpa emoji di UI.
- Pakai kelas di `src/styles/components.css` (`.btn`, `.btn-primary`, `.card`, `.badge`, `.input`, `.label`, ...), jangan bikin gaya tandingan.
- Maksimal 1 `.btn-primary` per area. Setiap kontrol punya hover, focus-visible, disabled.
- Ikon inline SVG 14–16px, stroke 1.75, `fill="none"`; tombol ikon tanpa teks wajib `aria-label`.
- Angka pakai `.num`. Input teks min 16px di HP; input angka pakai `inputmode`.
- Judul Sentence case. Label form selalu terlihat; galat di bawah field.

## Data
- Uang = bilangan bulat rupiah (`bigint`). Koefisien/volume = `numeric`.
- Nama/NIP pejabat tidak pernah ditulis di kode; selalu dari tabel `pejabat_proyek`.
- Hak akses ditegakkan RLS (migrasi di `supabase/migrations/`), dites di `tests/db/` dengan PGlite.
- Buku resmi sekolah hanya dari transaksi nyata, tidak pernah dirancang dari RAB.

## Sebelum commit
`npm run typecheck && npm test`
