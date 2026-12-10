# Desain: Aplikasi Revitalisasi Sekolah

Tanggal: 10 Desember 2026 · Status: draf, menunggu persetujuan Haidar
Dokumen alur untuk klien (bahasa awam): https://claude.ai/artifact/1eK3nePzQkh8yThtoq7MFi

## 1. Maksud dan alasan

Kantor klien mengerjakan banyak sekolah penerima Program Revitalisasi Satuan Pendidikan (dana APBN, swakelola P2SP, satu sekolah = satu proyek, ±Rp300–400 juta, ±120 hari kalender, dana dua tahap). Saat ini semua dokumen dibuat dari belasan file Excel/Word terpisah, dan data yang sama diketik berulang. Aplikasi ini menjadikan data diisi sekali oleh orang yang bertugas, lalu semua laporan dan dokumen keluar dari data itu.

Acuan kebutuhan: zip contoh dokumen dari klien (`Dok-Revitalisasi`) dan notes meeting Haidar (peran Pengawas, Admin, Perencana, Team Leader).

## 2. Tujuan, bukan tujuan, anti-tujuan

Tujuan:
- Satu tempat untuk banyak sekolah, dengan dashboard dari ringkasan semua proyek sampai rincian per proyek.
- Jabatan per proyek: satu orang bisa memegang beberapa jabatan di satu proyek, dan jabatan berbeda di proyek lain.
- Pustaka AHSP bersama untuk semua proyek, dengan harga dasar per daerah. Baris RAB tertaut ke AHSP, sehingga kebutuhan material dan HOK turun otomatis.
- Semua dokumen di §8 keluar sebagai PDF siap cetak dan Excel.
- Keuangan dua lapis (anggaran dari RAB, aktual kontraktor–pelaksana), ditambah buku resmi sekolah.
- Galeri foto per proyek yang terpisah dari laporan.

Bukan tujuan (versi pertama):
- Akun untuk orang sekolah (KS, Bendahara, Ketua P2SP). Mereka menandatangani hasil cetak.
- Akun untuk pelaksana. Pengeluaran mereka diinput Admin.
- Integrasi ke sistem pemerintah (ARKAS, SIPLah, dan sejenisnya).
- Monetisasi, paket, atau penjualan ke pihak lain.

Anti-tujuan (gagal walaupun aplikasinya jalan):
- Buku resmi sekolah (BKU, kas, bank, pajak, kwitansi/nota/SPK, dokumen PBJ) yang isinya dirancang dari RAB, bukan dari transaksi nyata. Buku resmi hanya dibuat dari transaksi yang dicatat beserta buktinya.
- Data diketik dua kali di dua tempat.
- Angka rekap (dashboard, ringkasan) yang bisa berbeda dari buku sumbernya.
- Perubahan pada aplikasi ini menyentuh RumpakaSupervisor.

## 3. Batasan

- Lapangan sering tanpa sinyal: input harian dan foto harus bisa antre offline lalu terkirim otomatis.
- Nama/NIP pejabat tidak tertanam di kode. Semua diambil dari data proyek.
- Tampilan mengikuti design system RumpakaSupervisor (`GEMINI.md` bagian 3: token warna light/dark, tanpa emoji, satu tombol primary per layar), supaya rasa produknya sama.
- Uang disimpan sebagai bilangan bulat rupiah; koefisien dan volume sebagai desimal tetap (numeric), bukan float.

## 4. Pendekatan yang dipertimbangkan

| Pendekatan | Untung | Rugi |
|---|---|---|
| A. Stack Rumpaka (JS vanilla satu scope, Firestore) | Infrastruktur sudah jadi, demo pertama cepat | Tampilan Rumpaka terikat ke model data yang berbeda (satu dokumen per proyek, peran per tim) sehingga tetap dibongkar; rekap keuangan di Firestore harus dihitung dan disimpan terpisah; struktur satu scope mahal dirawat |
| B. TypeScript + React + Postgres (Supabase) | Data relasional dan transaksi atomik cocok untuk buku keuangan; hak akses per jabatan di database (RLS); tipe data menangkap salah hitung; mesin AHSP/RAB bisa jadi inti bersama Maker Labs dan Mini-BIM | Fondasi dan tampilan dibangun dari awal; stack kedua yang dipegang Haidar |
| C. Laravel + MySQL | Mudah diserahkan ke developer PHP | Di luar ekosistem Haidar, tidak ada kode yang terpakai ulang |

Dipilih: **B** (keputusan Haidar, 10 Des 2026, setelah awalnya memilih A). Alasan: bagian Rumpaka yang paling berharga adalah logika murni (`*-core.js`) yang bisa dipindah ke TypeScript; bagian yang hanya bisa dipakai di stack Rumpaka (tampilan) memang harus diubah. Penentu jangka panjang adalah database, karena separuh aplikasi adalah buku keuangan dan rekap.

Arsitektur: **monolith modular**, satu aplikasi dan satu database, kode dipisah per modul. Microservice ditolak karena satu transaksi harus menulis ke beberapa buku sekaligus secara atomik, dan timnya kecil.

## 5. Stack dan bentuk aplikasi

- **Bahasa:** TypeScript (strict) di seluruh kode.
- **Klien:** React + Vite, Tailwind dengan token warna Rumpaka, dibuat sebagai PWA (bisa dipasang di HP, antre offline untuk harian dan foto).
- **Data & server:** Supabase: Postgres, Auth, Storage (foto dan berkas), Row Level Security, fungsi database untuk operasi atomik. Edge Function hanya bila perlu kode server (misalnya buat PDF di server, bila nanti dibutuhkan).
- **Hosting klien:** Cloudflare Pages.
- **Dokumen:** template HTML A4 → cetak/simpan PDF dari browser (pola Rumpaka), Excel dengan ExcelJS lengkap dengan rumus.
- **Tes:** Vitest untuk logika murni; tes RLS untuk setiap jabatan; Playwright untuk alur utama.

Satu repo, folder per modul. Logika murni tiap modul (tanpa React, tanpa Supabase) terpisah supaya bisa dites dan dipakai ulang:

| Modul | Isi | Dipindah dari Rumpaka (logika saja) |
|---|---|---|
| `proyek` | Data sekolah, pejabat, kop, nilai bantuan; penugasan jabatan; Team Leader | — |
| `ahsp-rab` | Pustaka AHSP, harga dasar per daerah, RAB per menu, RKS, RPD, kurva S, BOQ, kebutuhan material & HOK, gambar, analisis kerusakan | Analisa per baris penawaran (`lnjHargaAnalisa`), produktivitas jadwal, baca Excel / smart import RAB |
| `pengawasan` | Harian, mingguan, bulanan, MC 0%, CCO/adendum, laporan 0-50-100%, galeri bertag, peta foto | Perhitungan minggu proyek, progres & kumulatif, kompres foto & cap EXIF |
| `keuangan` | Buku resmi (BKU, kas, bank, pajak), rantai PBJ, kwitansi/nota/SPK, transport P2SP, upah & HOK, material masuk/keluar, anggaran vs aktual, plafon pelaksana | `buku-core`, `material-core`, `tenaga-core`, `keuangan-core` |
| `dokumen` | Template semua dokumen §8 per jenjang, kop, blok tanda tangan, PDF, Excel, riwayat cetak | Pola cetak A4, blok tanda tangan, TTD & cap (konsepnya), terbilang |
| `dashboard` | Ringkasan semua proyek → rincian per proyek | — |

Mesin AHSP/RAB ditulis sebagai paket TypeScript murni dengan format data JSON yang terdokumentasi, supaya kelak bisa dipakai Maker Labs dan Mini-BIM.

## 6. Data (Postgres)

Tabel utama (nama final diserahkan ke builder):

- `kantor` (satu kantor klien), `pengguna` (profil, `kantor_id`, `team_leader boolean`).
- `proyek`: sekolah (nama, NPSN, alamat sampai provinsi, jenjang SD/SLB/TK-PAUD, kop), nilai bantuan, nomor SK & PKS, mulai, durasi hari kalender, status RAB (`draf` | `disahkan`).
- `pejabat_proyek`: jabatan sekolah (KS, Bendahara, Ketua P2SP, Pelaksana, Sekretaris/Logistik), nama, NIP. Dipakai semua blok tanda tangan.
- `penugasan`: (`proyek_id`, `pengguna_id`, `jabatan`) dengan jabatan ∈ perencana, pengawas, admin. Satu orang boleh beberapa baris di satu proyek.
- Pustaka (milik kantor): `sumber_daya` (bahan/upah/alat), `harga_dasar` (sumber daya × daerah × tahun), `ahsp` + `ahsp_komponen` (koefisien).
- RAB: `rab_menu` (Persiapan; Bangun Baru per ruang; Rehab per ruang; Perabot) → `rab_item` (`ahsp_id`, volume, harga satuan). Kebutuhan material dan HOK = view dari `rab_item × ahsp_komponen`.
- Pengawasan: `laporan_harian` + baris tenaga, alat, material, cuaca per jam, kegiatan & volume; `foto` (tag menu, item, tahap, arah 1–6, GPS, waktu, pengunggah, path di Storage); `mc`, `cco` + baris semula/perubahan; jadwal rencana per minggu.
- Keuangan: `transaksi` (tanggal, uraian, nominal, kas/bank, toko, bukti) + `transaksi_pajak` (jenis, nominal); `pbj` + dokumen per langkah; `pelaksana` (nama, plafon); `pengeluaran_aktual`; `material_mutasi`; `pekerja` + `hari_kerja`; `transport` + penerima.
- Semua tabel isian: `dibuat_oleh`, `jabatan_saat_input`, `dibuat_pada`; perubahan dicatat di tabel riwayat.
  (Diterapkan 11 Des 2026: `jabatan_saat_input` dicatat di tabel `riwayat` untuk setiap tambah/ubah/hapus, bukan kolom di tiap tabel. ERD lengkap: `docs/erd.md`.)

BKU, buku kas tunai, buku bank, dan buku pajak adalah **view** dari `transaksi` dan `transaksi_pajak`, bukan data terpisah, sehingga tidak bisa berbeda dari sumbernya. Baris "diterima pajak" dan "disetor pajak" dibentuk oleh view. Jenis bukti bayar dihitung dari nominal: ≤ Rp10 juta nota, Rp10–50 juta kwitansi, > Rp50 juta SPK. Dashboard membaca view atau materialized view yang sama.

**Panggilan builder (perlu dicek Haidar):** selama RAB berstatus `draf`, perubahan AHSP atau harga dasar langsung mengubah RAB dan turunannya. Saat RAB disahkan, koefisien dan harga yang dipakai disalin ke proyek (dibekukan). Perubahan setelah itu hanya lewat CCO/adendum. Alasan: RAB yang sudah jadi dasar PKS tidak boleh berubah diam-diam karena pustaka diedit untuk proyek lain.

## 7. Hak akses

- Team Leader: semua proyek kantornya, membuat proyek, mengatur penugasan.
- Anggota: hanya proyek yang ada di `penugasan` untuknya. Di proyek itu, aksi dibatasi jabatannya:
  - Perencana: RAB, pustaka AHSP & harga dasar, RKS, RPD, kurva S, gambar, analisis kerusakan.
  - Pengawas: harian, foto, mingguan, bulanan, MC, laporan 0-50-100%, usulan CCO.
  - Admin: transaksi, PBJ, material, upah, transport, pelaksana, pengeluaran aktual, dokumen resmi.
  - Semua anggota proyek boleh membaca data proyek itu, kecuali pengeluaran aktual dan plafon (hanya Admin dan Team Leader).
- Ditegakkan dengan Row Level Security di Postgres (fungsi `punya_jabatan(proyek_id, jabatan)`), dan menu klien mengikuti hal yang sama. Tes RLS wajib untuk setiap jabatan.

## 8. Dokumen keluaran

Template HTML A4 → PDF, dan Excel ber-rumus. Template punya varian jenjang (SD, SLB, TK-PAUD) untuk judul program dan direktorat. Acuan isi: file di zip klien.

Perencanaan: RAB, BOQ, RKS, RPD, kurva S, kebutuhan material, kebutuhan HOK, analisis kerusakan, kondisi eksisting.
Pengawasan: Laporan Pendahuluan 0% (+ 6 foto per menu), BA MC 0% + notulen, laporan harian, laporan mingguan (format P2SP dan format fasilitator), laporan bulanan, CCO/adendum, laporan kemajuan 50% (pasangan foto 0% & ≥50% per gedung), laporan 100%/akhir, papan nama proyek.
Keuangan: BKU, buku pembantu kas tunai, buku bank, buku pembantu pajak (bulanan, dengan tanggal tutup buku), kwitansi/nota/SPK, dokumen PBJ (perencanaan per kategori barang, hasil pembandingan, negosiasi, surat pemesanan, surat hasil pemeriksaan, BAST), daftar penerima transport, laporan upah tenaga harian + rekap HOK, buku material, surat dana masuk rekening (kop sekolah), laporan pengeluaran sesuai anggaran, laporan pengeluaran aktual, LPJ final.

## 9. Urutan pengerjaan yang disarankan

1. Fondasi: repo, React + Vite + TS + Tailwind (token Rumpaka), Supabase project, login, PWA, kerangka layout dan cetak A4.
2. Proyek & Tim: data sekolah, pejabat, penugasan jabatan, RLS + tes.
3. AHSP & RAB: pustaka, harga dasar, RAB per menu, view material & HOK, pengesahan RAB, impor Excel RAB.
4. Pengawasan & Galeri: harian, foto bertag + antre offline, mingguan, bulanan, MC 0%, Laporan Pendahuluan.
5. Keuangan: transaksi + view buku resmi + pajak, kwitansi/nota/SPK, lalu PBJ, upah, transport, material, aktual & plafon.
6. Laporan 50%/100%, CCO, dashboard lintas proyek.

## 10. Ditetapkan Haidar

- Peran: Pengawas, Admin, Perencana, Team Leader. Jabatan melekat pada orang per proyek, boleh lebih dari satu.
- AHSP adalah pustaka untuk semua proyek.
- Keuangan dua lapis dengan laporan terpisah: sesuai anggaran (dari RAB) dan aktual (kontraktor–pelaksana, ber-plafon).
- Galeri: foto bisa diunggah tanpa membuat laporan, tersimpan per proyek.
- Stack: TypeScript + React + Supabase, monolith modular, logika Rumpaka dipindah (bukan tampilannya).
- Hosting (11 Des 2026): mulai di Supabase **Free**. Batas yang mengikat (dicek 11 Des 2026, supabase.com/pricing): database 500 MB, file storage 1 GB, egress 5 GB/bulan, tanpa backup otomatis, proyek dijeda setelah seminggu sepi. Akibatnya untuk tahap berikutnya:
  - Foto (galeri, harian, mingguan) wajib dikecilkan di HP sebelum unggah (sisi terpanjang ±1600 px, WebP/JPEG ±200 KB); 1 GB ≈ 5.000 foto.
  - Halaman Pengaturan menampilkan pemakaian storage supaya terlihat sebelum penuh.
  - Backup manual mingguan (`supabase db dump`) disimpan di luar repo; repo jangan pernah berisi dump data.
  - Naik ke Pro (US$25/bulan) begitu salah satu terjadi: sekolah sungguhan mulai dikelola, storage >70%, atau proyek pernah terjeda. Alternatif foto: Cloudflare R2.

## 11. Diserahkan ke builder

Nama tabel dan kolom persis, susunan menu, struktur folder di dalam modul, pustaka komponen UI, cara antre offline, format nomor dokumen, kapan view perlu dijadikan materialized view.

## 12. Masih terbuka

Dari Haidar:
- Siapa yang menanggung biaya Pro saat naik nanti (Haidar atau klien). Sementara memakai Free (lihat §10).

Dari dokumen tinjauan klien (tidak menghambat tahap 1–3):
- Pelaksana perlu akun atau tidak (versi pertama: tidak).
- Kedua versi laporan mingguan wajib atau tidak (versi pertama: keduanya disediakan).
- Jenjang yang ditangani.
- Penanda tangan tiap dokumen; TTD & cap digital.
- Persetujuan berjenjang sebelum cetak.
- Cara menentukan plafon pelaksana.
- Persentase tahap dana.
