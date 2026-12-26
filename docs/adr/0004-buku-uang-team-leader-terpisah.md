# Uang Team Leader dicatat di buku sendiri

Status: diputuskan 24 Desember 2026. Migrasi `20270104000001_team_leader.sql`.

Team Leader mencatat uang masuk dan keluarnya per proyek di tabel `uang_tl`, bukan di `transaksi`. Hanya Team Leader yang bisa membaca catatan, riwayat, dan foto buktinya; Admin, pengawas, dan perencana tidak. Buku resmi sekolah tidak pernah membaca tabel ini, karena isinya bukan uang sekolah.

Foto bukti disimpan di bucket `uang-tl`, bukan `dokumen`, karena isi `dokumen` terbaca semua anggota proyek. Kalau satu kantor punya beberapa Team Leader, mereka berbagi buku yang sama dan nama pencatatnya tampil.

Buku ini tetap bisa diisi setelah proyek diarsipkan, sedangkan data proyek lainnya hanya bisa dibaca.

Rencana uang (cashflow) punya tabel sendiri, `uang_tl_rencana`, supaya uang yang belum terjadi tidak pernah tercampur di jumlah catatan. Rencana dianggap terjadi bila ada satu catatan yang menunjuknya; menghapus catatan itu membuka rencananya lagi.

## Tambahan 26 Desember 2026: Lainnya dan Dompetku

Migrasi `20270108000001_uang_lainnya.sql`. Uang pribadi di luar proyek ("Lainnya") disimpan di tabel yang sama dengan `proyek_id` kosong, supaya saldo cukup dihitung dari satu tempat. Karena isinya pribadi, catatan, riwayat, dan buktinya hanya terbaca pencatatnya, bukan semua Team Leader sekantor. Buktinya disimpan di folder `<id pengguna>/`, dan ikut pindah folder bila catatannya dipindah antara proyek dan Lainnya.

Dompetku tidak disimpan. Saldonya selalu dihitung dari catatan yang dibuat Team Leader itu sendiri, karena uang yang dicatat Team Leader lain dipegang orang lain. Selisih dengan uang yang ada diselesaikan dengan membuat catatan biasa, bukan dengan menimpa saldo.
