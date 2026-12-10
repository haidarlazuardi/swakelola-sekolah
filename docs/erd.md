# ERD — Revitalisasi Sekolah

Keadaan skema setelah tahap 1, 3, 4a dan perapian (migrasi s.d. `20261213000005`). Diagram ditulis tangan dari migrasi; bila migrasi berubah, perbarui dokumen ini.

```mermaid
erDiagram
  kantor ||--o{ pengguna : "anggota"
  kantor ||--o{ proyek : "mengelola"
  kantor ||--o{ sumber_daya : "pustaka"
  kantor ||--o{ ahsp : "pustaka"
  pengguna ||--o{ penugasan : "ditugaskan"
  proyek ||--o{ penugasan : "tim"
  proyek ||--o{ pejabat_proyek : "pejabat sekolah"
  proyek ||--o| rab_pengaturan : "daerah & tahun harga"
  proyek ||--o{ rab_menu : "menu RAB"
  rab_menu ||--o{ rab_item : "baris"
  ahsp ||--o{ rab_item : "dipakai (null = lumpsum)"
  rab_item ||--o{ rab_item_komponen : "salinan beku saat disahkan"
  ahsp ||--o{ ahsp_komponen : "koefisien (min. 1 dicek saat impor & pengesahan)"
  sumber_daya ||--o{ ahsp_komponen : "dipakai"
  sumber_daya ||--o{ harga_dasar : "harga per daerah & tahun"
  proyek ||--o{ foto : "galeri"
  rab_menu ||--o{ foto : "tag menu (opsional)"
  rab_item ||--o{ foto : "tag item (opsional)"
  pengguna ||--o{ foto : "pengunggah"

  kantor {
    uuid id PK
    text nama
  }
  pengguna {
    uuid id PK "= auth.users.id"
    uuid kantor_id FK
    bool team_leader
    bool aktif
  }
  proyek {
    uuid id PK
    uuid kantor_id FK
    text npsn "8 digit"
    text jenjang "SD | SLB | TK-PAUD"
    int tahun_anggaran "2000–2100"
    bigint nilai_bantuan "rupiah"
    text status_rab "draf | disahkan"
  }
  penugasan {
    uuid proyek_id PK
    uuid pengguna_id PK
    text jabatan PK "perencana | pengawas | admin"
  }
  pejabat_proyek {
    uuid id PK
    uuid proyek_id FK
    text peran "unik per proyek"
    text nama
    text nip
  }
  sumber_daya {
    uuid id PK
    uuid kantor_id FK
    text kode "unik per kantor"
    text jenis "bahan | upah | alat"
  }
  harga_dasar {
    uuid sumber_daya_id PK
    text daerah PK
    int tahun PK
    bigint harga
  }
  ahsp {
    uuid id PK
    uuid kantor_id FK
    text kode "unik per kantor"
  }
  ahsp_komponen {
    uuid ahsp_id PK
    uuid sumber_daya_id PK
    numeric koefisien "14,6 > 0"
  }
  rab_pengaturan {
    uuid proyek_id PK
    text daerah
    int tahun
  }
  rab_menu {
    uuid id PK
    uuid proyek_id FK
    int urutan
    text kategori "persiapan | bangun_baru | rehabilitasi | perabot"
    int jumlah
  }
  rab_item {
    uuid id PK
    uuid proyek_id FK
    uuid menu_id FK "(menu_id, proyek_id)"
    uuid ahsp_id FK "xor harga_manual"
    numeric volume "14,4"
    bigint harga_manual
  }
  rab_item_komponen {
    uuid rab_item_id PK
    uuid sumber_daya_id PK "tanpa FK: salinan"
    numeric koefisien
    bigint harga
  }
  foto {
    uuid id PK "dibuat di HP"
    uuid proyek_id FK
    uuid menu_id FK "(menu_id, proyek_id)"
    uuid rab_item_id FK "(rab_item_id, proyek_id)"
    text tahap "nol | progres | lima_puluh | seratus"
    smallint arah "1–6"
    text path "unik, <proyek_id>/…"
    uuid dibuat_oleh FK
  }
  riwayat {
    bigint id PK
    uuid kantor_id "tanpa FK, boleh null (perubahan oleh service role)"
    uuid proyek_id "tanpa FK"
    text tabel
    text baris_id
    text aksi "tambah | ubah | hapus"
    text_arr jabatan_saat_input
    jsonb data_lama "ubah: kolom berubah; hapus: baris lengkap"
    jsonb data_baru "ubah saja: kolom berubah"
  }
```

Kolom `dibuat_oleh` di `proyek`, `penugasan`, `sumber_daya`, `ahsp`, `rab_menu`, `rab_item`, `foto` semuanya FK ke `pengguna` (garis tidak digambar supaya diagram terbaca).

View `v_rab_komponen` (security invoker): komponen setiap baris RAB — dari pustaka selama RAB `draf`, dari `rab_item_komponen` setelah `disahkan`.
Storage: bucket privat `foto`, objek `<proyek_id>/<foto_id>.webp|.jpg` dan `-t` (thumbnail).

## Keputusan desain

**Kunci dan keterikatan proyek.** FK komposit `(menu_id, proyek_id)` dan `(rab_item_id, proyek_id)` mencegah baris RAB atau foto tertaut ke menu/item proyek lain tanpa perlu trigger. `foto.path` wajib diawali `proyek_id`.

**Uang dan angka.** Rupiah `bigint` (tanpa sen), koefisien `numeric(14,6)`, volume `numeric(14,4)`. Klien menghitung dengan bilangan bulat berskala 10⁶, tanpa float.

**Salinan beku.** Saat RAB disahkan, koefisien dan harga disalin ke `rab_item_komponen` (tanpa FK ke `sumber_daya`, supaya pustaka boleh berubah atau dihapus tanpa mengubah RAB yang sudah jadi dasar PKS). Trigger `jaga_rab_draf` menolak tulis ke `rab_menu`, `rab_item`, `rab_pengaturan` selama RAB `disahkan`, untuk semua peran; `sahkan_rab` mengunci baris proyek (`for update`) dan trigger menunggu (`for share`), jadi baris yang ditulis bersamaan dengan pengesahan ditolak.

**Riwayat (spec §6).** Satu tabel `riwayat` diisi trigger untuk 11 tabel isian ditambah `pengguna`; `jabatan_saat_input` dicatat di sini (bukan kolom di tiap tabel): jabatan di proyek itu, atau `perencana` untuk perubahan pustaka, ditambah `team_leader` bila berlaku. Hemat ruang: tambah hanya mencatat siapa/kapan (isinya ada di baris hidup), ubah menyimpan kolom yang berubah saja, update tanpa perubahan tidak dicatat, dan impor ulang AHSP hanya menulis komponen yang berubah. Tanpa FK supaya riwayat bertahan setelah proyek dihapus. Klien hanya bisa membaca.

**Pencatat.** Di `proyek`, `penugasan`, `sumber_daya`, `ahsp`, `rab_menu`, `rab_item`: trigger `jaga_pencatat` mengisi `dibuat_oleh` = pengguna yang masuk dan `dibuat_pada` = sekarang saat insert (tidak bisa dipalsukan), dan menolak perubahannya saat update. `foto` menjaga lewat RLS dan grant kolom. Tabel tanpa kolom pencatat (`pejabat_proyek`, `harga_dasar`, `ahsp_komponen`, `rab_pengaturan`) dilacak lewat `riwayat`.

**Hak akses (RLS) berbasis himpunan.** Kebijakan tulis dipisah per perintah (insert/update/delete), bukan `for all`, supaya baca tidak ikut mengevaluasi syarat tulis. Fungsi `app.proyek_terlihat()`, `proyek_tl()`, `proyek_anggota()`, `proyek_berjabatan(j)`, `proyek_ubah_rab()`, `proyek_unggah_foto()` mengembalikan himpunan id proyek dan dipakai sebagai `proyek_id in (select app.…())`, sehingga dihitung sekali per kueri, bukan sekali per baris (RAB 1.000 baris = 1 kali cek, bukan 1.000). `auth.uid()` dan `app.kantor_saya()` selalu dibungkus `(select …)`. Pengecualian: kebijakan select `proyek` memakai syarat kolom untuk TL, karena baris yang baru disisipkan belum ada di himpunan pada perintah yang sama (`insert … returning`).

**Indeks.** Setiap FK punya indeks yang diawali kolom FK (dijaga tes `tests/db/skema.test.ts`). Tambahan untuk pola baca: `harga_dasar (daerah, tahun)`, `rab_menu (proyek_id, urutan)`, `rab_item (proyek_id, urutan)`, `foto (proyek_id, dibuat_pada desc)`, `riwayat (proyek_id, pada desc)`.

**Data rapi.** `daerah` tanpa spasi tepi dan tidak kosong; tahun 2000–2100; `jenjang`, `kategori`, `tahap`, `arah`, `jenis` dibatasi `check`.

**Storage.** Unggah/lihat mengikuti jabatan proyek; timpa dan hapus hanya oleh pengunggah (`owner_id`) atau TL. Berkas proyek yang sudah dihapus hanya terlihat dan terhapus oleh TL kantor pemiliknya (dibuktikan dari riwayat hapus proyek). `berkas_yatim()` mencari berkas tanpa baris foto yang unggahan terakhirnya (`updated_at`) > 1 hari (melindungi antrean yang sedang dikirim ulang), dan TL membersihkannya otomatis maksimal sekali sehari per HP.

**Pengesahan dan kunci.** `sahkan_rab`/`buka_kembali_rab` memakai `for update` pada baris proyek; trigger penjaga memakai `for key share` (cukup untuk menunggu pengesahan, dan tidak bentrok dengan perubahan data proyek oleh TL).

## Belum ada (tahap berikutnya, lihat spec §6)

`laporan_harian` dan turunannya, `mc`, `cco`, jadwal rencana; keuangan (`transaksi`, `transaksi_pajak`, `pbj`, `pelaksana`, `pengeluaran_aktual`, `material_mutasi`, `pekerja`, `hari_kerja`, `transport`) dan view buku resmi.
