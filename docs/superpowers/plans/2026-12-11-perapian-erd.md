# Perapian ERD dan masalah tertunda tahap 3–4a — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Skema database benar terhadap spec dan efisien (indeks, RLS berbasis himpunan, jejak perubahan), dan semua temuan minor yang ditunda dari review tahap 3 dan 4a dibereskan.

**Architecture:** Satu migrasi perapian skema (indeks, RLS himpunan, check, kolom waktu, penjaga kolom pencatat), satu migrasi `riwayat` (audit generik lewat trigger), satu migrasi integritas RAB & storage. Perbaikan klien per modul. Dokumen ERD (Mermaid) di `docs/erd.md`.

**Tech Stack:** Postgres (Supabase) + PGlite untuk tes, TypeScript/React, IndexedDB.

**Spec:** `docs/superpowers/specs/2026-12-10-revit-sekolah-design.md` (§3, §6, §7, §10). Sumber temuan: ledger tahap 3 (`/home/claude/ledger-tahap3.md`) dan 4a (`/home/claude/ledger-tahap4a.md`), baris `minor (deferred)`.

## Global Constraints

- Migrasi baru saja (tidak mengubah migrasi yang sudah ada di `main`); migrasi `20261212000001_foto.sql` belum di `main` sehingga boleh diubah.
- Perilaku hak akses tidak boleh berubah: semua tes RLS yang ada tetap hijau tanpa diubah.
- §6: "Semua tabel isian: `dibuat_oleh`, `jabatan_saat_input`, `dibuat_pada`; perubahan dicatat di tabel riwayat."
- Paket Free 500 MB database: riwayat menyimpan hanya kolom yang berubah untuk update.
- Aturan UI `CLAUDE.md` berlaku.

## Review Focus

1. RLS berbasis himpunan harus memberi hasil identik dengan RLS lama untuk TL lain kantor, anggota non-aktif, dan pengguna tanpa jabatan — dijaga tes RLS lama + tes baru Task 1.
2. Trigger riwayat tidak boleh membuat tulis gagal untuk peran yang sah (termasuk fungsi `security definer` seperti `sahkan_rab`, `impor_*`) dan tidak boleh bisa ditulis langsung oleh klien — Task 2.
3. Pemindahan antrean IndexedDB ke versi 2 tidak boleh menghilangkan foto yang sudah antre di versi 1 — Task 6.
4. Penyapu berkas yatim tidak boleh menghapus berkas yang barisnya belum sempat tersimpan (antrean yang sedang dikirim) — batas umur 1 hari, Task 5.
5. Baris RAB yang ditulis bersamaan dengan pengesahan ditolak, bukan tersahkan tanpa salinan beku — Task 3.

---

### Task 1: Perapian skema (indeks, RLS himpunan, check, kolom waktu, penjaga pencatat)

**Files:** Create `supabase/migrations/20261213000001_perapian_skema.sql`; Test `tests/db/skema.test.ts`.

**Interfaces — Produces:**
- Indeks untuk setiap kolom FK yang belum terindeks (termasuk `dibuat_oleh`), plus `harga_dasar (daerah, tahun)`, `rab_menu (proyek_id, urutan)`, `rab_item (proyek_id, urutan)` (ganti indeks `rab_item(proyek_id)`), `pengguna (kantor_id)`.
- `app.proyek_terlihat() returns setof uuid`, `app.proyek_berjabatan(j text) returns setof uuid`, `app.proyek_tl() returns setof uuid`, `app.proyek_rab_terbuka() returns setof uuid` (semua `stable security definer`, `auth.uid()` di dalam).
- Semua policy proyek-terikat ditulis ulang ke bentuk `proyek_id in (select app.…())`; `kantor_id = (select app.kantor_saya())`; fungsi lama tetap ada (dipakai fungsi SQL).
- Check: `harga_dasar.daerah`, `rab_pengaturan.daerah` = `btrim` dan tidak kosong; `tahun`/`tahun_anggaran` antara 2000 dan 2100.
- Kolom `dibuat_pada timestamptz not null default now()` di `rab_menu`, `rab_item`.
- Trigger `app.jaga_pencatat()` BEFORE UPDATE: `dibuat_oleh`, `dibuat_pada` tidak berubah — dipasang di `proyek`, `sumber_daya`, `ahsp`, `rab_menu`, `rab_item`, `penugasan`.

- [ ] Tes: `setiap foreign key punya indeks` (query katalog dari panduan Supabase → 0 baris); `kebijakan RLS tidak memanggil fungsi per baris` (cek `pg_policies.qual/with_check` untuk tabel proyek-terikat memuat `select app.proyek_` dan tidak memuat `app.boleh_lihat_proyek(proyek_id)`); `daerah berspasi atau kosong ditolak`; `tahun 1900 ditolak`; `dibuat_oleh tidak berubah saat update rab_item oleh perencana`; `rab_item baru punya dibuat_pada`.
- [ ] RED → migrasi → GREEN; semua `tests/db` hijau.
- [ ] Commit `perf(db): indeks FK, RLS berbasis himpunan, check daerah/tahun, penjaga kolom pencatat`.

### Task 2: Tabel `riwayat` (audit perubahan)

**Files:** Create `supabase/migrations/20261213000002_riwayat.sql`; Test `tests/db/riwayat.test.ts`; Modify `src/lib/db-types.ts`.

**Interfaces — Produces:**
- `public.riwayat(id bigint generated always as identity pk, kantor_id uuid not null, proyek_id uuid null, tabel text not null, baris_id text not null, aksi text check in ('tambah','ubah','hapus'), oleh uuid null, jabatan_saat_input text[] not null default '{}', data_lama jsonb, data_baru jsonb, pada timestamptz default now())`; indeks `(proyek_id, pada desc)`, `(kantor_id, pada desc)`, `(tabel, baris_id)`.
- `app.catat_riwayat()` trigger AFTER INSERT/UPDATE/DELETE FOR EACH ROW, `security definer`: update hanya menyimpan kolom yang berubah (lama & baru); update tanpa perubahan tidak dicatat; `jabatan_saat_input` = jabatan pengguna di proyek itu (+ `'team_leader'` bila TL); `kantor_id` dari baris/proyek/sumber daya.
- Dipasang di `proyek, pejabat_proyek, penugasan, sumber_daya, harga_dasar, ahsp, ahsp_komponen, rab_pengaturan, rab_menu, rab_item, foto`.
- RLS: select untuk `proyek_id in (select app.proyek_terlihat())` atau (proyek_id null dan kantor sama); tidak ada grant tulis.
- Keputusan: `jabatan_saat_input` dicatat di `riwayat` (satu tempat), bukan kolom di tiap tabel.

- [ ] Tes: `ubah volume tercatat hanya kolom volume dengan jabatan perencana`; `sahkan_rab tetap berhasil dan tercatat`; `anggota proyek lain tidak melihat riwayat proyek`; `klien tidak bisa insert/update/delete riwayat`; `update tanpa perubahan tidak dicatat`; `hapus menu mencatat baris menu dan item yang ikut terhapus`.
- [ ] RED → migrasi → GREEN; semua `tests/db` hijau.
- [ ] Commit `feat(db): tabel riwayat perubahan dengan jabatan saat input`.

### Task 3: Integritas RAB

**Files:** Create `supabase/migrations/20261213000003_integritas_rab.sql`; Modify `src/modules/ahsp-rab/api-rab.ts` (`pindahUrutan` → rpc), `ahsp-core.ts`; Tests `tests/db/integritas-rab.test.ts`, `ahsp-core.test.ts`, `api-rab` tes.

**Interfaces — Produces:**
- Trigger BEFORE INSERT/UPDATE/DELETE di `rab_item`, `rab_menu`, `rab_pengaturan`: `select status_rab … for share`; bila bukan `draf` → `raise 'RAB sudah disahkan'` (berlaku juga untuk role tanpa RLS). `sahkan_rab` mengunci baris proyek `for update` sebelum memeriksa.
- `sahkan_rab` menolak baris AHSP tanpa komponen: `'AHSP tanpa komponen: <kode>'`; `impor_ahsp` menolak AHSP tanpa komponen.
- `public.tukar_urutan(tabel text, a uuid, b uuid) returns void` (tabel ∈ `rab_menu`,`rab_item`; invoker; satu transaksi; kedua baris harus satu proyek/menu).
- `hitungRab`: baris AHSP dengan 0 komponen → `kurang` berisi `'(AHSP tanpa komponen)'`, total tidak lengkap.

- [ ] Tes DB: `menulis rab_item pada RAB disahkan ditolak bahkan sebagai admin`; `sahkan menolak AHSP tanpa komponen`; `impor_ahsp menolak komponen kosong`; `tukar_urutan menukar dua baris dalam satu transaksi dan menolak baris beda menu`. Tes klien: `hitungRab menandai AHSP tanpa komponen`; `pindahUrutan memanggil rpc tukar_urutan`.
- [ ] RED → implementasi → GREEN; commit `fix(rab): kunci pengesahan, tolak AHSP kosong, tukar urutan atomik`.

### Task 4: Klien tahap 3 (minor tertunda)

**Files:** Modify `excel-core.ts`, `excel-io.ts`, `desimal.ts`, `HalamanRab.tsx`, `HalamanPustaka.tsx`, `CetakRab.tsx`, `PapanNama.tsx` + tesnya.

- `parseRab`: Jumlah/Satuan Menu beda antar baris menu sama → galat per baris `'Jumlah/Satuan Menu berbeda dengan baris sebelumnya untuk menu ini'`. `parseSumberDaya`: Uraian/Satuan kosong → galat. `parseDes(number)` di luar ±1e15 → `null` (galat per baris, bukan lempar).
- Panel impor RAB nonaktif ("Memuat pustaka AHSP…") selama AHSP belum termuat.
- Volume di Excel: bilangan bulat `#,##0`, pecahan `#,##0.####` (per sel).
- Volume ketikan dibulatkan ke 4 desimal (`bulatkan(d, 4)`) sebelum dihitung & dikirim.
- Sahkan: ambil ulang RAB lalu konfirmasi dengan total terbaru; simpan di pustaka meng-invalidasi `['rab']`.
- Cetak kebutuhan: catatan "sebagian harga dasar belum ada" bila tidak lengkap. Papan nama: tunggu RAB termuat.

- [ ] Tes per butir (RED dulu) → GREEN; commit `fix(rab): perbaikan minor impor, ekspor, pengesahan, cetak`.

### Task 5: Storage & grant (minor tertunda 4a)

**Files:** Modify `supabase/migrations/20261212000001_foto.sql`, `tests/db/auth-stub.sql`, `tests/db/rls-foto.test.ts`; Create fungsi `public.berkas_yatim(batas int default 200) returns table(name text)`.

- Grant eksplisit `app.boleh_unggah_foto`, `app.proyek_dari_path`; `pemakaian_storage` dicabut dari `public`.
- `berkas_yatim`: TL saja; objek bucket `foto` berumur > 1 hari yang tidak dirujuk `foto.path/path_thumb`, dibatasi kantor TL (folder proyek sekantor, atau proyek sudah tidak ada).
- Policy hapus storage: TL juga boleh menghapus objek yang folder proyeknya sudah tidak ada.
- [ ] Tes: `berkas_yatim mengembalikan objek tanpa baris berumur > 1 hari saja`; `bukan TL ditolak`; `TL boleh menghapus berkas proyek yang sudah dihapus`. Commit `fix(foto): penyapu berkas yatim dan grant eksplisit`.

### Task 6: Klien foto (minor tertunda 4a)

**Files:** Modify `antrean-foto.ts`, `kompres.ts`, `FormUnggah.tsx`, `HalamanGaleri.tsx`, `DetailFoto.tsx`, `api-foto.ts`, `foto-core.ts`, `useAntreanFoto.ts`, `KartuStorage.tsx` + tes.

- IndexedDB versi 2: store `antrean-foto` (tanpa blob) + `antrean-berkas` (`{id, penuh, thumb}`); upgrade dari v1 memindahkan blob. `daftarAntrean` tanpa blob; `ambilThumb(id)`.
- `navigator.storage.persist()` diminta saat antrean pertama kali diisi.
- Antre per foto segera setelah dikompres (`FormUnggah`).
- Galat jaringan menghentikan putaran hanya bila item itu baru gagal < 3 kali; setelahnya item dilewati.
- Tulis status item hanya bila item masih ada (cek & tulis dalam satu transaksi).
- Ekstensi path mengikuti tipe berkas (`.webp`/`.jpg`).
- URL bertanda dari daftar tanpa filter (kunci stabil).
- UI: "Ambil foto" bukan primary saat form unggah terbuka; dialog: Escape menutup, fokus masuk dialog dan berputar di dalamnya; pesan galat Postgres/Storage diterjemahkan (`terjemahGalat`).
- TL: penyapu berkas yatim dijalankan dari `KartuStorage` (maks sekali sehari per HP).
- [ ] Tes per butir (RED dulu) → GREEN; commit `fix(foto): antrean v2 hemat memori, persist, terjemahan galat, aksesibilitas dialog`.

### Task 7: Dokumen ERD

**Files:** Create `docs/erd.md` (Mermaid `erDiagram` semua tabel + catatan desain: kunci, indeks, RLS himpunan, salinan beku, riwayat); Modify spec §6 (catatan `jabatan_saat_input` di riwayat).
- [ ] Verifikasi penuh `npm run typecheck && npx vitest run && npm run build`; commit `docs: ERD`.
