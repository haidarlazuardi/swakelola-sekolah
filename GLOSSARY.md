# Revitalisasi Sekolah

Pengelolaan perencanaan, pengawasan, dan administrasi sekolah penerima Program Revitalisasi Satuan Pendidikan.

## Susunan RAB

**RAB**:
Daftar pekerjaan satu proyek sekolah beserta volume dan harganya, yang menjadi dasar **Nilai kontrak**.

**Bangunan**:
Tingkat teratas dalam **RAB**, tampil sebagai satu tab: satu ruang, bangunan, atau kelompok biaya, misalnya Ruang Kelas 1. Tiga kelas yang sama berarti tiga tab.
_Avoid_: Ruang, Menu

**Kategori bangunan**:
Rehabilitasi, Bangunan baru, Sanitasi, Management, atau Mebeler. Menentukan letaknya di **RPD**.
_Avoid_: Perabot, Persiapan (hanya masih terbaca di RAB lama)

**Judul**:
Kelompok pekerjaan di dalam satu **Bangunan**, misalnya Pekerjaan atap. Bisa dibagi lagi menjadi **Sub judul**.

**Sub judul**:
Pembagian lebih rinci di dalam satu **Judul**. Bernomor huruf kecil (a, b, c), karena huruf besar dipakai untuk **Bangunan**.

**Item**:
Satu baris pekerjaan dalam **RAB** yang punya satuan, volume, dan harga satuan.

**Biaya fisik**:
Jumlah semua **Bangunan** selain Management dan Mebeler, tanpa PPN. Dasar persen biaya manajemen.

**RPD**:
Rencana penggunaan dana: A fisik (Rehabilitasi, Bangunan baru, Sanitasi), B administrasi (Management), C Mebeler. Dihitung dari **RAB** tanpa PPN.

**Nilai kontrak**:
Total **RAB** setelah dibulatkan, termasuk PPN bila dinyalakan di proyek itu. Tidak pernah diketik terpisah dari **RAB**.
_Avoid_: Nilai bantuan

## Status RAB

**Draf**:
**RAB** yang masih disusun perencana.

**Menunggu dicek**:
**RAB** yang sudah dikirim perencana untuk diperiksa pengawas dan sedang tidak diubah.

**Terkunci**:
**RAB** yang sudah diperiksa, sehingga isi dan harganya tetap.
_Avoid_: Disahkan

**Pekerjaan lapangan mulai**:
Saat proyek pertama kali punya laporan harian, total mingguan, MC 0%, atau CCO.

**Total mingguan**:
Volume satu item untuk satu minggu yang diisi di halaman Isi mingguan. Dipakai untuk progres, kurva S, dan cetak mingguan; volume di laporan harian tidak ikut berubah.

**Tunggakan**:
Volume yang menurut jadwal sudah harus selesai sebelum minggu ini tetapi belum dikerjakan.

## Harga

**Harga dasar**:
Harga satu bahan, upah, atau alat di satu daerah pada satu tahun anggaran.
_Avoid_: HSPK

**Analisa**:
Rincian tenaga, bahan, dan alat beserta koefisiennya untuk mengerjakan satu satuan pekerjaan.
_Avoid_: AHSP (kecuali saat menyebut dokumen resminya)

**Harga satuan**:
Harga jadi untuk satu satuan pekerjaan, hasil hitungan **Analisa** dengan **Harga dasar**, termasuk overhead dan keuntungan. Diketik langsung hanya pada **Item** lumpsum.

**Lumpsum (Ls)**:
**Item** tanpa **Analisa** yang harganya diketik di **RAB**. Tidak masuk pustaka Custom.

**Backup volume**:
Perhitungan asal volume tiap **Item**, per bangunan. Satu-satunya tempat mengubah volume **RAB**.

**Deviasi**:
Selisih volume terpasang di lapangan dengan volume **RAB**. Hanya tampil di halaman pengawas.

**TKDN**:
Persen komponen dalam negeri, diisi per **Harga dasar** atau per **Item** lumpsum. Hanya informasi; tidak mengubah harga. Kosong berarti belum diisi, bukan 0.

**Kategori material**:
Kelompok material sejenis di daftar **Harga dasar**, misalnya Semen dan agregat. Ditebak dari nama material dan bisa dipindah.

**Perlu dirapikan**:
Material yang belum punya kategori, belum punya harga, atau namanya sama dengan material lain bersatuan sama.

## Nama yang dipakai di layar

**Data sekolah**:
Halaman identitas sekolah, kontrak, pejabat, dan tim satu proyek.
_Avoid_: Info proyek

**CCO / adendum**:
Perubahan volume atau pekerjaan setelah **RAB** terkunci. Disebut CCO bila nilai kontrak tetap, dan adendum bila nilainya berubah.
_Avoid_: Addendum

**Draf CCO**:
CCO yang disimpan **Pengawas** tetapi belum diajukan. Belum bisa disetujui dan tidak mengubah volume kontrak.

**Pemakaian foto**:
Laporan harian, item Backup volume, atau CCO yang menampilkan satu foto. Satu foto boleh punya banyak pemakaian; melepas satu pemakaian tidak menghapus fotonya.

**Menu bawah**:
Deretan tombol pindah halaman di bagian bawah layar proyek.
_Avoid_: Dock

**Form kerusakan**:
Formulir penilaian kerusakan satu lantai bangunan: 16 komponen berbobot yang menghasilkan kesimpulan rusak ringan, sedang, atau berat. Bangunan dua lantai punya dua form.
_Avoid_: Analisa kerusakan per gedung

**Keuangan Team Leader**:
Catatan uang masuk dan keluar milik **Team Leader**, per proyek atau di **Lainnya**. Hanya Team Leader yang bisa melihat, dan tidak pernah masuk buku resmi sekolah.
_Avoid_: Buku kas, Keuangan proyek

**Lainnya**:
Uang pribadi **Team Leader** yang tidak berhubungan langsung dengan proyek. Hanya pencatatnya yang bisa melihat; Team Leader lain pun tidak.
_Avoid_: Proyek pribadi

**Dompetku**:
Saldo yang seharusnya masih dipegang seorang **Team Leader**: semua uang masuk dikurangi uang keluar yang ia catat sampai hari ini, di proyek maupun **Lainnya**.
_Avoid_: Kas, Saldo proyek

**Usulan dari email**:
Transaksi yang dibaca dari email bank di Gmail **Team Leader**. Belum dihitung ke saldo sampai dicatat ke proyek atau **Lainnya**. Kalau tidak perlu, diabaikan.

**Cashflow**:
Perkiraan sisa uang **Team Leader** per bulan, dari catatan yang sudah terjadi dan **Rencana uang**.

**Rencana uang**:
Uang Team Leader yang bakal masuk atau keluar beserta perkiraan tanggalnya. Selesai begitu dicatat sebagai uang yang sudah terjadi.

**Peran utama**:
Peran yang diberikan **Team Leader** ke anggota tanpa menunggu ada proyek. Hanya patokan: hak di tiap sekolah tetap dari penugasannya.

**Username**:
Nama untuk masuk yang dibuat **Team Leader** saat membuat akun anggota. Huruf kecil dan angka, tidak boleh sama dengan orang lain. Akun lama masuk dengan emailnya.
_Avoid_: Email login

**Tim bawaan**:
Pengawas dan admin yang ditentukan **Team Leader** dan otomatis bertugas di setiap proyek baru.

**Perlu keputusan**:
Daftar **RAB**, **CCO**, dan revisi jadwal yang menunggu persetujuan **Team Leader**.

**Petugas**:
Anggota kantor yang ditugaskan di satu sekolah sebagai perencana, pengawas, atau admin.

**Proyek arsip**:
Proyek yang disembunyikan dari daftar. Isinya hanya bisa dibaca sampai Team Leader mengembalikannya.
