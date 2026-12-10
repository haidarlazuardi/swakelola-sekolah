# Galeri foto (Tahap 4a) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pengawas dan Team Leader bisa memotret atau memilih foto per proyek, memberi tag (tahap, menu RAB, item, arah 1–6), dan foto terkirim walau sedang tanpa sinyal; foto dikompres di HP, galeri memakai thumbnail, dan Team Leader melihat pemakaian storage.

**Architecture:** Tabel `foto` + bucket Storage privat `foto` (path `<proyek_id>/<foto_id>.webp` dan `<proyek_id>/<foto_id>-t.webp`), keduanya dijaga RLS per jabatan. Di klien: logika murni di `foto-core.ts` (ukuran, EXIF, label, status storage, antrean), kompres lewat canvas di `kompres.ts`, antrean offline di IndexedDB (`antrean-foto.ts`) yang dikirim ulang otomatis dan idempoten (id foto dibuat di HP, unggah `upsert`, baris `insert … on conflict do nothing`).

**Tech Stack:** TypeScript strict, React 19, Supabase JS (Storage + PostgREST), IndexedDB (tes dengan `fake-indexeddb`), Vitest, PGlite.

**Spec:** `docs/superpowers/specs/2026-12-10-revit-sekolah-design.md` (§3 offline, §5 modul `pengawasan`, §6 tabel `foto`, §7 hak Pengawas, §10 keputusan hosting Free).

## Global Constraints

- Aturan `CLAUDE.md` berlaku: warna hanya token, tanpa emoji, maksimal 1 `.btn-primary` per area, ikon SVG 14–16px stroke 1.75 dengan `aria-label` bila tanpa teks, Sentence case, label form selalu terlihat, input teks ≥16px di HP.
- §3: "Lapangan sering tanpa sinyal: input harian dan foto harus bisa antre offline lalu terkirim otomatis."
- §6: `foto` (tag menu, item, tahap, arah 1–6, GPS, waktu, pengunggah, path di Storage); semua tabel isian punya `dibuat_oleh`, `dibuat_pada`.
- §7: unggah foto = Pengawas (dan Team Leader); semua anggota proyek boleh melihat.
- §10: foto dikecilkan di HP sebelum unggah (sisi terpanjang ±1600 px, WebP ±200 KB); galeri memuat thumbnail; indikator pemakaian storage; batas Free 1 GB.
- Nilai tetap rencana ini: foto penuh sisi terpanjang **1600 px, WebP kualitas 0,72** (JPEG 0,8 bila WebP tidak didukung); thumbnail **320 px, kualitas 0,6**; batas storage default **1 GiB** (`VITE_BATAS_STORAGE_MB`, default 1024); peringatan **≥70%**, bahaya **≥90%**.
- Label tahap tetap: `nol` → "Kondisi 0%", `progres` → "Progres", `lima_puluh` → "50%", `seratus` → "100%".

## Review Focus

1. Foto diambil tanpa sinyal, aplikasi ditutup lalu dibuka lagi: foto masih di antrean, terkirim saat online, dan tidak pernah tersimpan dua kali walau pengiriman diulang setelah separuh berhasil (Storage sudah, baris belum, atau sebaliknya) — dites di Task 1 (insert ganda) dan Task 4.
2. Foto sangat besar atau tidak terbaca (12 MP 8 MB, HEIC di Android/desktop, file bukan gambar): file itu ditolak dengan pesan per file, file lain dalam pilihan yang sama tetap diproses — dites di Task 3.
3. Pengawas proyek A tidak bisa melihat, mengunggah, mengubah, atau menghapus foto maupun berkas Storage proyek B; Admin/Perencana proyek itu bisa melihat tetapi tidak mengunggah — dites di Task 1.
4. Antrean ditolak server karena hak (misalnya penugasan dicabut): item tidak dicoba ulang tanpa henti dan tampil "Gagal" dengan pesannya, bisa dibuang pengguna — dites di Task 4.
5. Storage hampir penuh: Team Leader melihat angka MB yang benar dan tanda 70%/90%; pengguna non-TL tidak bisa membaca total — dites di Task 1 dan Task 6.

---

### Task 1: Tabel `foto`, bucket Storage, RLS, pemakaian storage

**Files:**
- Create: `supabase/migrations/20261212000001_foto.sql`
- Modify: `tests/db/auth-stub.sql` (tiruan minimal skema `storage`)
- Modify: `src/lib/db-types.ts`
- Test: `tests/db/rls-foto.test.ts`

**Interfaces:**
- Produces (SQL):
  - `public.foto(id uuid pk, proyek_id uuid not null fk proyek on delete cascade, menu_id uuid null, rab_item_id uuid null, tahap text not null default 'progres' check in ('nol','progres','lima_puluh','seratus'), arah smallint null check between 1 and 6, keterangan text not null default '', diambil_pada timestamptz null, lat numeric(9,6) null, lng numeric(9,6) null, sumber text not null check in ('kamera','galeri'), path text not null unique, path_thumb text not null unique, ukuran_byte integer not null check >= 0, dibuat_oleh uuid not null default auth.uid(), dibuat_pada timestamptz not null default now())`. FK komposit `(menu_id, proyek_id)` → `rab_menu(id, proyek_id)` on delete set null (menu_id); `(rab_item_id, proyek_id)` → `rab_item(id, proyek_id)` on delete set null (rab_item_id) — tambahkan `unique (id, proyek_id)` di `rab_item`. Indeks `(proyek_id, dibuat_pada desc)`. Check `path like proyek_id::text || '/%'` dan sama untuk `path_thumb`.
  - `app.boleh_unggah_foto(p uuid) returns boolean` = `app.punya_jabatan(p,'pengawas') or app.tl_proyek(p)`.
  - RLS `foto`: select `app.boleh_lihat_proyek(proyek_id)`; insert `app.boleh_unggah_foto(proyek_id) and dibuat_oleh = auth.uid()`; update (hanya kolom `menu_id, rab_item_id, tahap, arah, keterangan`, lewat grant kolom) `app.boleh_unggah_foto(proyek_id)`; delete `app.tl_proyek(proyek_id) or (dibuat_oleh = auth.uid() and app.boleh_unggah_foto(proyek_id))`.
  - Bucket: `insert into storage.buckets (id, name, public) values ('foto','foto',false) on conflict do nothing`.
  - Policy `storage.objects` untuk `bucket_id = 'foto'`, dengan `p := (storage.foldername(name))[1]::uuid` lewat fungsi `app.proyek_dari_path(name text) returns uuid` (null bila bukan uuid): select `app.boleh_lihat_proyek(p)`; insert dan update `app.boleh_unggah_foto(p)`; delete `app.boleh_unggah_foto(p)`.
  - `public.pemakaian_storage() returns bigint` security definer: TL → `coalesce(sum((metadata->>'size')::bigint),0)` dari `storage.objects`; selain TL → raise `'Hanya Team Leader'` errcode `42501`.
- Produces (TS, `db-types.ts`): `type TahapFoto = 'nol' | 'progres' | 'lima_puluh' | 'seratus'`, `type SumberFoto = 'kamera' | 'galeri'`, `interface Foto { id; proyek_id; menu_id: string | null; rab_item_id: string | null; tahap: TahapFoto; arah: number | null; keterangan: string; diambil_pada: string | null; lat: Numerik | null; lng: Numerik | null; sumber: SumberFoto; path: string; path_thumb: string; ukuran_byte: number; dibuat_oleh: string; dibuat_pada: string }`.

- [ ] **Step 1: Tambah tiruan Storage ke `auth-stub.sql`** — skema `storage`, tabel `storage.buckets(id text pk, name text, public boolean)`, `storage.objects(id uuid pk default gen_random_uuid(), bucket_id text, name text, owner uuid, metadata jsonb)` dengan RLS aktif, fungsi `storage.foldername(name text) returns text[]` (= `string_to_array(name,'/')` tanpa elemen terakhir), grant usage + all pada tabelnya ke `authenticated`. Komentar: hanya untuk tes, Supabase asli sudah punya skema ini.

- [ ] **Step 2: Tulis tes `tests/db/rls-foto.test.ts`** (pakai `buatDb`, satu kantor, proyek A dan B, pengguna: pengawas A, admin A, perencana A, pengawas B, TL):
  - `pengawas A menyisipkan foto proyek A dan TL, admin, perencana A bisa melihatnya`
  - `admin dan perencana A tidak bisa menyisipkan foto` (insert ditolak RLS)
  - `pengawas B tidak melihat dan tidak bisa menyisipkan, mengubah, menghapus foto proyek A` (select 0 baris; update/delete 0 baris; insert error)
  - `insert dengan id sama dua kali lewat on conflict do nothing tidak menggandakan` (Review Focus 1)
  - `path di luar folder proyeknya ditolak` (path `B/…` untuk proyek A → error check)
  - `menu dari proyek lain ditolak` (menu_id proyek B → error FK)
  - `pengawas hanya menghapus fotonya sendiri; TL menghapus foto siapa pun`
  - `dibuat_oleh tidak bisa diubah` (update kolom itu → error permission denied)
  - `storage: pengawas A boleh insert objek A/x.webp, pengawas B tidak; pengawas B tidak melihat objek A`
  - `pemakaian_storage menjumlah metadata.size untuk TL, menolak non-TL` (sisipkan 2 objek size 1000 dan 2500 sebagai admin → TL dapat 3500; pengawas → error `Hanya Team Leader`)

- [ ] **Step 3: Jalankan, pastikan gagal**
  Run: `npx vitest run tests/db/rls-foto.test.ts`
  Expected: FAIL, `relation "public.foto" does not exist`.

- [ ] **Step 4: Tulis migrasi `20261212000001_foto.sql`** sesuai Interfaces; semua fungsi `security definer set search_path = public`; `revoke update on public.foto from authenticated, anon` lalu `grant update (menu_id, rab_item_id, tahap, arah, keterangan) on public.foto to authenticated`; `grant execute on function public.pemakaian_storage() to authenticated`. Tambah tipe ke `db-types.ts`.

- [ ] **Step 5: Jalankan tes DB**
  Run: `npx vitest run tests/db`
  Expected: PASS semua (tes tahap 1–3 tetap hijau).

- [ ] **Step 6: Commit** — `feat(foto): tabel foto, bucket storage, RLS, pemakaian storage`

---

### Task 2: Logika murni foto (`foto-core.ts`)

**Files:**
- Create: `src/modules/pengawasan/foto-core.ts`
- Test: `src/modules/pengawasan/foto-core.test.ts`

**Interfaces:**
- Consumes: `TahapFoto`, `Foto` (Task 1).
- Produces:
  - `const UKURAN = { penuh: { sisi: 1600, kualitas: 0.72 }, thumb: { sisi: 320, kualitas: 0.6 } } as const`
  - `ukuranTarget(w: number, h: number, sisi: number): { w: number; h: number }` — sisi terpanjang ≤ `sisi`, rasio dijaga, dibulatkan, tidak pernah memperbesar.
  - `interface MetaExif { diambilPada: string | null; lat: number | null; lng: number | null }`; `bacaExif(buf: ArrayBuffer): MetaExif | null` — port `parseJpegExifMeta` + `camParseTiff` Rumpaka (`src/app/ui/camera-capture.js`): DateTimeOriginal (0x9003) → `YYYY-MM-DDTHH:MM:SS` (+ OffsetTimeOriginal 0x9011 bila ada), GPS (0x0002/0x0004 + ref N/S/E/W), tolak GPS 0,0 atau di luar batas.
  - `const LABEL_TAHAP: Record<TahapFoto, string>` (nilai di Global Constraints), `const URUTAN_TAHAP: TahapFoto[] = ['nol','progres','lima_puluh','seratus']`.
  - `pathFoto(proyekId: string, fotoId: string): { path: string; path_thumb: string }` → `${proyekId}/${fotoId}.webp`, `${proyekId}/${fotoId}-t.webp`.
  - `interface FilterGaleri { tahap: TahapFoto | 'semua'; menuId: string | 'semua' | 'umum' }`; `saringFoto<T extends Pick<Foto,'tahap'|'menu_id'>>(xs: T[], f: FilterGaleri): T[]` (`umum` = `menu_id === null`).
  - `statusStorage(terpakai: number, batas: number): { persen: number; tingkat: 'aman' | 'waspada' | 'bahaya'; teks: string }` — `persen` dibulatkan ke bawah 1 desimal; waspada ≥70, bahaya ≥90; `teks` = `"<MB> MB dari <MB batas> MB"` dengan MB = byte/1.048.576 dibulatkan, angka gaya Indonesia.

- [ ] **Step 1: Tulis tes**
  - `ukuranTarget(4000, 3000, 1600)` → `{ w: 1600, h: 1200 }`; `(3000, 4000, 1600)` → `{ w: 1200, h: 1600 }`; `(800, 600, 1600)` → `{ w: 800, h: 600 }`.
  - `bacaExif` pada JPEG buatan tes (helper `buatJpegExif({ waktu: '2026:12:10 08:15:30', lat: [6, 35, 24], latRef: 'S', lng: [106, 47, 60], lngRef: 'E' })` yang menulis SOI + APP1 Exif little-endian dengan IFD0 → ExifIFD (0x9003) dan GPS IFD) → `{ diambilPada: '2026-12-10T08:15:30', lat ≈ -6.59, lng ≈ 106.8 }` (toBeCloseTo 4 digit); JPEG tanpa APP1 → `null`; buffer bukan JPEG → `null`; GPS `0,0` → `lat: null, lng: null`.
  - `pathFoto('p1','f1')` → `{ path: 'p1/f1.webp', path_thumb: 'p1/f1-t.webp' }`.
  - `saringFoto` dengan 4 foto (nol/m1, progres/m1, progres/null, seratus/m2): `{tahap:'progres',menuId:'semua'}` → 2; `{tahap:'semua',menuId:'umum'}` → 1; `{tahap:'semua',menuId:'m1'}` → 2.
  - `statusStorage(734003200, 1073741824)` → `{ persen: 68.3, tingkat: 'aman', teks: '700 MB dari 1.024 MB' }`; `(751619277, 1073741824)` → tingkat `waspada`; `(966367642, 1073741824)` → `bahaya`; `(0, 1073741824)` → persen 0.

- [ ] **Step 2: Jalankan, pastikan gagal**
  Run: `npx vitest run src/modules/pengawasan/foto-core.test.ts`
  Expected: FAIL, modul tidak ada.

- [ ] **Step 3: Implementasi `foto-core.ts`** sesuai Interfaces (tanpa DOM, tanpa Supabase).

- [ ] **Step 4: Jalankan tes** — Expected: PASS.

- [ ] **Step 5: Commit** — `feat(foto): logika murni ukuran, EXIF, tag, status storage`

---

### Task 3: Kompres di HP (`kompres.ts`)

**Files:**
- Create: `src/modules/pengawasan/kompres.ts`
- Test: `src/modules/pengawasan/kompres.test.ts`
- Create (verifikasi, tidak di-commit ke src): skrip Playwright di workspace rencana

**Interfaces:**
- Consumes: `UKURAN`, `ukuranTarget`, `bacaExif`, `MetaExif` (Task 2).
- Produces:
  - `interface FotoSiap { penuh: Blob; thumb: Blob; meta: MetaExif; namaAsli: string }`
  - `siapkanFoto(file: File): Promise<FotoSiap>` — baca EXIF dari 128 KB pertama (JPEG saja), decode lewat `createImageBitmap(file, { imageOrientation: 'from-image' })`, gambar ke canvas ukuran `ukuranTarget`, `toBlob('image/webp', kualitas)`; bila hasil bukan `image/webp` ulangi `image/jpeg` kualitas 0,8. Galat decode → `Error('File ini bukan foto yang bisa dibaca: <nama>')`.
  - `siapkanBanyak(files: File[]): Promise<{ siap: FotoSiap[]; galat: { nama: string; pesan: string }[] }>` — berurutan (hemat memori HP), satu file gagal tidak menghentikan lainnya.

- [ ] **Step 1: Tulis tes (jsdom, `createImageBitmap` dan canvas di-mock)**
  - `siapkanBanyak dengan satu file rusak tetap memproses file lain` — mock `createImageBitmap` menolak untuk `rusak.heic`, menerima untuk `a.jpg` (bitmap 4000×3000) → `siap.length === 1`, `galat[0]` = `{ nama: 'rusak.heic', pesan: 'File ini bukan foto yang bisa dibaca: rusak.heic' }` (Review Focus 2).
  - `canvas foto penuh 1600×1200 dan thumbnail 320×240 untuk sumber 4000×3000` — mock `HTMLCanvasElement.prototype.toBlob` mencatat ukuran canvas dan tipe/kualitas.
  - `jatuh ke JPEG 0,8 bila browser tidak menghasilkan WebP` — mock `toBlob` mengembalikan Blob `image/png` untuk permintaan webp.

- [ ] **Step 2: Jalankan, pastikan gagal** — Run: `npx vitest run src/modules/pengawasan/kompres.test.ts` — Expected: FAIL, modul tidak ada.

- [ ] **Step 3: Implementasi `kompres.ts`**; tutup bitmap (`bitmap.close()`) setelah dipakai.

- [ ] **Step 4: Jalankan tes** — Expected: PASS.

- [ ] **Step 5: Verifikasi di browser sungguhan** — halaman uji sementara (Vite) yang memanggil `siapkanFoto` dengan JPEG 4000×3000 ±5 MB buatan (gradien + derau) di Chromium Playwright.
  Expected: penuh `image/webp`, sisi terpanjang 1600, < 400 KB; thumb sisi 320, < 40 KB. Catat angka di ledger.

- [ ] **Step 6: Commit** — `feat(foto): kompres foto dan thumbnail di HP`

---

### Task 4: Antrean offline dan pengirim

**Files:**
- Create: `src/modules/pengawasan/antrean-foto.ts` (penyimpanan IndexedDB + pengirim)
- Create: `src/modules/pengawasan/api-foto.ts` (bagian unggah; Task 5 menambah sisanya)
- Create: `src/modules/pengawasan/useAntreanFoto.ts`
- Create: `src/modules/pengawasan/ChipAntrean.tsx`
- Modify: `src/layout/AppShell.tsx` (pasang chip), `package.json` (devDependency `fake-indexeddb`)
- Test: `src/modules/pengawasan/antrean-foto.test.ts`, `src/modules/pengawasan/ChipAntrean.test.tsx`

**Interfaces:**
- Consumes: `FotoSiap` (Task 3), `pathFoto`, `TahapFoto` (Task 2), tabel/bucket (Task 1).
- Produces:
  - `interface TagFoto { menu_id: string | null; rab_item_id: string | null; tahap: TahapFoto; arah: number | null; keterangan: string }`
  - `interface ItemAntrean { id: string; proyek_id: string; tag: TagFoto; sumber: SumberFoto; meta: MetaExif; penuh: Blob; thumb: Blob; dibuat: number; status: 'menunggu' | 'gagal'; pesan: string | null; percobaan: number }`
  - `tambahKeAntrean(proyekId: string, foto: FotoSiap, tag: TagFoto, sumber: SumberFoto): Promise<string>` — id = `crypto.randomUUID()`, simpan ke IndexedDB DB `revit-sekolah`, store `antrean-foto`.
  - `daftarAntrean(proyekId?: string): Promise<ItemAntrean[]>`, `buangDariAntrean(id: string): Promise<void>`.
  - `interface PengirimApi { unggahBerkas(path: string, blob: Blob): Promise<void>; simpanBaris(baris: Omit<Foto, 'dibuat_oleh' | 'dibuat_pada'>): Promise<void> }`
  - `class GalatIzin extends Error` dan `class GalatJaringan extends Error` (api-foto.ts memetakan: `TypeError`/fetch gagal/status 0/5xx → jaringan; 401/403/RLS `42501`/check violation → izin).
  - `kirimAntrean(api: PengirimApi): Promise<{ terkirim: number; menunggu: number; gagal: number }>` — untuk tiap item `menunggu`: unggah penuh lalu thumb (upsert), lalu `simpanBaris` (insert on conflict do nothing); sukses → hapus item; `GalatJaringan` → berhenti memproses sisanya (masih offline), `percobaan += 1`; `GalatIzin`/lain → `status: 'gagal'`, `pesan` disimpan, lanjut item berikutnya. Satu pengiriman berjalan pada satu waktu (pengirim kedua menunggu yang pertama).
  - `apiPengirim: PengirimApi` di `api-foto.ts` — `supabase.storage.from('foto').upload(path, blob, { upsert: true, contentType: blob.type })`; `supabase.from('foto').upsert(baris, { onConflict: 'id', ignoreDuplicates: true })`.
  - `useAntreanFoto(): { menunggu: number; gagal: number; mengirim: boolean; online: boolean; kirimSekarang(): void }` — memicu `kirimAntrean` saat mount, saat event `online`, setelah `tambahKeAntrean` (event `antrean-foto-berubah` di `window`), dan tiap 30 detik bila `menunggu > 0`; setelah ada yang terkirim, invalidasi query `['foto']`.
  - `<ChipAntrean />` — tidak tampil bila 0/0; teks: offline `"Offline · N foto menunggu"`, online `"Mengirim N foto…"`, gagal `"N foto gagal dikirim"` (badge `warn`, tautan ke galeri proyek pertama yang gagal).

- [ ] **Step 1: Tulis tes `antrean-foto.test.ts`** (`import 'fake-indexeddb/auto'`, api palsu):
  - `item bertahan di IndexedDB setelah modul dimuat ulang` — tambah, `vi.resetModules()`, import ulang, `daftarAntrean()` → 1 (Review Focus 1).
  - `sukses: unggah penuh, thumb, lalu baris; item dihapus` — urutan panggilan `['p/x.webp','p/x-t.webp','baris']`.
  - `jaringan putus di thumb: item tetap menunggu, percobaan 1, item berikutnya tidak dicoba`.
  - `kirim ulang setelah separuh berhasil memakai path dan id yang sama` — percobaan 1 gagal di `simpanBaris` (jaringan), percobaan 2 sukses; `simpanBaris` menerima `id` yang sama kedua kali; `unggahBerkas` dipanggil dengan path sama (upsert) (Review Focus 1).
  - `GalatIzin: status gagal dengan pesan, item lain tetap terkirim, tidak dicoba ulang pada kirimAntrean berikutnya` (Review Focus 4).
  - `dua kirimAntrean bersamaan tidak mengunggah item yang sama dua kali`.
  - `baris yang dikirim memuat tag, sumber, meta (diambil_pada, lat, lng), path, path_thumb, ukuran_byte = penuh.size + thumb.size`.
- [ ] **Step 2: Tulis tes `ChipAntrean.test.tsx`** — mock `useAntreanFoto`: `{menunggu:3,online:false}` → teks `Offline · 3 foto menunggu`; `{menunggu:2,online:true}` → `Mengirim 2 foto…`; `{gagal:1}` → `1 foto gagal dikirim`; 0/0 → kosong.
- [ ] **Step 3: Jalankan, pastikan gagal** — Run: `npx vitest run src/modules/pengawasan` — Expected: FAIL, modul tidak ada.
- [ ] **Step 4: Pasang `fake-indexeddb` (devDependency), implementasi** sesuai Interfaces; IndexedDB dibungkus fungsi kecil berbasis Promise (tanpa pustaka tambahan di runtime). Pasang `<ChipAntrean />` di header `AppShell`.
- [ ] **Step 5: Jalankan** — Run: `npx vitest run src/modules/pengawasan src/layout` — Expected: PASS.
- [ ] **Step 6: Commit** — `feat(foto): antrean offline foto yang terkirim otomatis`

---

### Task 5: Halaman galeri

**Files:**
- Modify: `src/modules/pengawasan/api-foto.ts`
- Create: `src/modules/pengawasan/HalamanGaleri.tsx`, `src/modules/pengawasan/FormUnggah.tsx`, `src/modules/pengawasan/DetailFoto.tsx`
- Modify: `src/App.tsx` (route `/proyek/:id/galeri`), `src/modules/proyek/HalamanProyek.tsx` (tautan "Galeri foto"), `src/modules/tim/akses-core.ts` (aksi `unggah_foto` untuk pengawas dan Team Leader)
- Test: `src/modules/pengawasan/HalamanGaleri.test.tsx`, `src/modules/tim/akses-core.test.ts` (tambah kasus)

**Interfaces:**
- Consumes: semua dari Task 1–4; `ambilSemua` (`src/lib/ambil-semua.ts`); `useRab` (`api-rab.ts`) untuk daftar menu dan item; `useJabatan`, `useSesi`.
- Produces:
  - `daftarFoto(proyekId: string): Promise<Foto[]>` (berhalaman, urut `dibuat_pada desc, id`), `useFoto(proyekId)` query key `['foto', proyekId]`.
  - `urlTanda(paths: string[], detik = 3600): Promise<Map<string, string>>` — `createSignedUrls` sekali per halaman galeri; `useUrlTanda(paths)` (staleTime 50 menit).
  - `ubahTag(id: string, tag: TagFoto): Promise<void>` (0 baris → `'Tidak tersimpan: Anda tidak berhak'`).
  - `hapusFoto(f: Pick<Foto,'id'|'path'|'path_thumb'>): Promise<void>` — hapus baris dulu (0 baris → galat), lalu `storage.remove([path, path_thumb])`; gagal hapus berkas tidak membatalkan (dicatat di konsol).
  - Aksi `'unggah_foto'` di `bisa()`: pengawas dan Team Leader.
  - UI:
    - Header: judul "Galeri foto · <nama sekolah>", tombol "Ambil foto" (`btn-primary`, `<input type=file accept="image/*" capture="environment" multiple>`) dan "Pilih dari galeri" (`btn`) — keduanya hanya untuk yang `bisa(…,'unggah_foto')`.
    - Setelah memilih file: `FormUnggah` (tahap — default `progres`; menu — opsional, pilihan dari RAB + "Umum"; item — opsional, dari menu terpilih; arah — opsional 1–6, tampil hanya bila tahap `nol`/`lima_puluh`/`seratus`; keterangan) → "Simpan N foto": `siapkanBanyak` lalu `tambahKeAntrean` per foto, galat per file tampil di bawah form.
    - Filter: tahap (Semua + 4 label) dan menu (Semua, Umum, tiap menu).
    - Grid thumbnail; foto antrean tampil dari Blob lokal (`URL.createObjectURL`, dicabut saat unmount) dengan badge "Menunggu dikirim" atau "Gagal" + tombol "Buang".
    - Klik foto → `DetailFoto` (dialog): foto penuh (URL bertanda), waktu ambil, sumber, koordinat (tautan peta `https://www.google.com/maps?q=lat,lng`), pengunggah, tag bisa diubah, "Hapus foto" dengan konfirmasi.
    - Kosong: "Belum ada foto untuk proyek ini."

- [ ] **Step 1: Tulis tes `HalamanGaleri.test.tsx`** (mock `api-foto`, `antrean-foto`, `kompres`, `api-rab`, `useJabatan`, `useSesi`; `URL.createObjectURL` di-stub):
  - `menampilkan thumbnail foto server dan foto antrean bertanda "Menunggu dikirim"`.
  - `filter tahap 50% hanya menampilkan foto tahap itu`; `filter menu Umum hanya foto tanpa menu`.
  - `pengawas memilih 2 file, isi tahap Kondisi 0%, menu Ruang Kelas, arah 3, simpan → tambahKeAntrean dipanggil 2× dengan tag itu dan sumber 'kamera' untuk tombol Ambil foto`.
  - `satu file gagal dikompres: pesan per file tampil, file lain tetap masuk antrean` (Review Focus 2).
  - `admin proyek tidak melihat tombol Ambil foto maupun Pilih dari galeri` (Review Focus 3).
  - `detail foto: ubah keterangan memanggil ubahTag; hapus meminta konfirmasi lalu memanggil hapusFoto`.
  - `foto antrean gagal bisa dibuang`.
- [ ] **Step 2: Tambah kasus `akses-core.test.ts`** — `bisa({teamLeader:false,jabatan:['pengawas']},'unggah_foto') === true`; admin → false; TL tanpa jabatan → true.
- [ ] **Step 3: Jalankan, pastikan gagal** — Run: `npx vitest run src/modules/pengawasan/HalamanGaleri.test.tsx src/modules/tim` — Expected: FAIL.
- [ ] **Step 4: Implementasi** sesuai Interfaces; route dan tautan.
- [ ] **Step 5: Jalankan** — Run: `npx vitest run src/modules` — Expected: PASS.
- [ ] **Step 6: Commit** — `feat(foto): halaman galeri per proyek dengan tag, filter, dan antrean`

---

### Task 6: Indikator storage dan dokumentasi

**Files:**
- Create: `src/modules/pengawasan/KartuStorage.tsx`
- Modify: `src/modules/pengawasan/api-foto.ts` (`pemakaianStorage(): Promise<number>`, `usePemakaianStorage(aktif: boolean)`), `src/modules/proyek/DaftarProyek.tsx` (kartu untuk TL), `README.md` (bucket dibuat migrasi; `VITE_BATAS_STORAGE_MB`; backup manual mingguan `supabase db dump` disimpan di luar repo), `.env.example`
- Test: `src/modules/pengawasan/KartuStorage.test.tsx`

**Interfaces:**
- Consumes: `statusStorage` (Task 2), `pemakaian_storage()` (Task 1).
- Produces: `<KartuStorage />` — hanya untuk TL (query tidak dijalankan untuk non-TL); judul "Penyimpanan foto", `teks` dari `statusStorage`, bilah persen (`role="progressbar"`, `aria-valuenow`), badge `warn` "Hampir penuh" (waspada) atau `danger` "Segera naik ke Pro atau kosongkan" (bahaya).

- [ ] **Step 1: Tulis tes** — TL dengan pemakaian 751.619.277 byte dan batas default → teks `717 MB dari 1.024 MB`, badge "Hampir penuh", `aria-valuenow="70"`; 966.367.642 → badge bahaya; non-TL → kartu tidak dirender dan `pemakaianStorage` tidak dipanggil (Review Focus 5).
- [ ] **Step 2: Jalankan, pastikan gagal** — Run: `npx vitest run src/modules/pengawasan/KartuStorage.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implementasi + README + `.env.example`.**
- [ ] **Step 4: Verifikasi penuh** — Run: `npm run typecheck && npx vitest run && npm run build` — Expected: typecheck bersih, semua tes lulus, build sukses.
- [ ] **Step 5: Commit** — `feat(foto): indikator pemakaian storage untuk Team Leader`
