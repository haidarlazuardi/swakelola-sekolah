# Harga mebeler boleh diketik, biaya manajemen berupa persen

Status: diputuskan 27 Desember 2026. Ditegakkan di migrasi `20270110000001_mebeler_dan_persen_manajemen.sql`. Memperluas ADR 0002.

Di bangunan Mebeler, harga satuan boleh diketik dengan satuan apa pun (biasanya bh), karena begitulah RAB contoh disusun dan barangnya tidak punya analisa. Di bangunan lain aturannya tetap: harga dari analisa, kecuali lumpsum.

Biaya manajemen (perencanaan, pengawasan, pengelolaan) disimpan sebagai persen pada itemnya dan dikalikan biaya fisik, yaitu jumlah semua bangunan selain Management dan Mebeler, tanpa PPN. Rumus ini cocok dengan kedua file contoh. Persennya bisa diubah selama RAB draf. Rupiahnya dihitung ulang setiap RAB dibaca, lalu dituliskan ke database saat diminta dicek dan saat dikunci. Rumus di `persen-fisik-core.ts` dan `app.hitung_persen_fisik` harus selalu sama; ini dites di `tests/db/persen-fisik.test.ts`.

## Considered Options

- Satu analisa Custom per mebeler: ditolak karena menambah pekerjaan tanpa menambah isi.
- Menyimpan rupiah hasil persen di setiap perubahan: ditolak karena harga dasar bisa berubah di luar halaman RAB, sehingga angkanya basi.
