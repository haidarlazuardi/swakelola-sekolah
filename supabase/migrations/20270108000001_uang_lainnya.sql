-- Uang Team Leader di luar proyek ("Lainnya"): baris uang_tl tanpa proyek, milik pencatatnya sendiri.
-- Hanya melonggarkan: tidak ada baris lama yang diubah atau dihapus.
alter table public.uang_tl alter column proyek_id drop not null;
comment on table public.uang_tl is 'Uang masuk dan keluar Team Leader. Dengan proyek_id: terbaca semua Team Leader sekantor. Tanpa proyek_id: uang pribadi, hanya terbaca pencatatnya. Tidak pernah masuk buku resmi sekolah.';

-- dibuat_oleh selalu diisi trigger jaga_pencatat, jadi catatan pribadi tidak bisa dibuat atas nama orang lain.
do $$
declare
  t text;
  syarat text := '(proyek_id in (select app.proyek_tl()) or (proyek_id is null and dibuat_oleh = (select auth.uid()) and (select app.is_team_leader())))';
begin
  foreach t in array array['lihat', 'tambah', 'ubah', 'hapus'] loop
    execute format('drop policy %I on public.uang_tl', 'uang_tl_' || t);
  end loop;
  execute 'create policy uang_tl_lihat on public.uang_tl for select to authenticated using ' || syarat;
  execute 'create policy uang_tl_tambah on public.uang_tl for insert to authenticated with check ' || syarat;
  execute 'create policy uang_tl_ubah on public.uang_tl for update to authenticated using ' || syarat || ' with check ' || syarat;
  execute 'create policy uang_tl_hapus on public.uang_tl for delete to authenticated using ' || syarat;
end $$;
create index uang_tl_pribadi_idx on public.uang_tl (dibuat_oleh, tanggal) where proyek_id is null;

-- Riwayat uang pribadi juga hanya untuk pencatatnya; tabel lain tetap seperti semula.
drop policy riwayat_lihat on public.riwayat;
create policy riwayat_lihat on public.riwayat for select to authenticated
  using (
    case when tabel in ('uang_tl', 'uang_tl_rencana')
      then (select app.is_team_leader()) and kantor_id = (select app.kantor_saya()) and (proyek_id is not null or oleh = (select auth.uid()))
      when tabel in ('pelaksana', 'pengeluaran_aktual')
      then proyek_id in (select app.proyek_admin())
        or (proyek_id is null and (select app.is_team_leader()) and kantor_id = (select app.kantor_saya()))
      else proyek_id in (select app.proyek_terlihat())
        or ((select app.is_team_leader()) and kantor_id = (select app.kantor_saya()))
        or (proyek_id is null and kantor_id = (select app.kantor_saya()))
    end
  );

-- Bukti uang pribadi: <id pengguna>/<acak>/<nama>. Aturan untuk <proyek_id>/... tidak berubah.
create policy uang_tl_pribadi_obj_lihat on storage.objects for select to authenticated
  using (bucket_id = 'uang-tl' and split_part(name, '/', 1) = (select auth.uid())::text and (select app.is_team_leader()));
create policy uang_tl_pribadi_obj_tambah on storage.objects for insert to authenticated
  with check (bucket_id = 'uang-tl' and split_part(name, '/', 1) = (select auth.uid())::text and (select app.is_team_leader()));
create policy uang_tl_pribadi_obj_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'uang-tl' and split_part(name, '/', 1) = (select auth.uid())::text and (select app.is_team_leader()));
