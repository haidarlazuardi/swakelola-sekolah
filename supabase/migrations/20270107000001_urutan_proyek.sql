-- Urutan kartu proyek pilihan tiap pengguna. Hanya menambah; tanpa baris di sini urutannya tetap menurut abjad.
-- `urut` hanya preferensi tampilan: id proyek yang sudah hilang atau tidak bisa dilihat diabaikan aplikasi.
create table public.urutan_proyek (
  pengguna_id uuid primary key references public.pengguna (id) on delete cascade,
  urut uuid[] not null default '{}' check (cardinality(urut) <= 5000)
);
comment on table public.urutan_proyek is 'Urutan kartu di daftar proyek menurut masing-masing pengguna.';

alter table public.urutan_proyek enable row level security;
revoke all on public.urutan_proyek from anon, authenticated;
grant select, insert, update on public.urutan_proyek to authenticated;
create policy urutan_proyek_lihat on public.urutan_proyek for select to authenticated using (pengguna_id = (select auth.uid()));
create policy urutan_proyek_tambah on public.urutan_proyek for insert to authenticated with check (pengguna_id = (select auth.uid()));
create policy urutan_proyek_ubah on public.urutan_proyek for update to authenticated
  using (pengguna_id = (select auth.uid())) with check (pengguna_id = (select auth.uid()));
