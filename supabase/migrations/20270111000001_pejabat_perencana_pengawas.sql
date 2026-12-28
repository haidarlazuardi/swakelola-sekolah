-- Pejabat sekolah: baris PPK diganti Perencana dan Pengawas (permintaan tim, Des 2026).
-- Nama & NIP keduanya dipakai di blok tanda tangan dokumen; kalau kosong dokumen memakai nama akun yang ditugaskan.
-- 'ppk' tetap diizinkan supaya data lama sah; aplikasi tidak lagi mengirimnya, jadi barisnya terhapus saat pejabat disimpan.
alter table public.pejabat_proyek drop constraint pejabat_proyek_peran_check;
alter table public.pejabat_proyek add constraint pejabat_proyek_peran_check
  check (peran in ('kepala_sekolah', 'bendahara', 'ketua_p2sp', 'pelaksana', 'sekretaris', 'perencana', 'pengawas', 'ppk'));
