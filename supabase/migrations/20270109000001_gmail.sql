-- Connector Gmail untuk Keuangan Team Leader: satu akun per pengguna. Hanya menambah; tidak ada baris lama yang diubah.
create table public.gmail_koneksi (
  pengguna_id uuid primary key references public.pengguna (id) on delete cascade,
  email text not null,
  -- Email sebelum waktu ini tidak pernah dibaca
  mulai_dari timestamptz not null,
  terakhir_baca timestamptz,
  galat text not null default '',
  dibuat_pada timestamptz not null default now()
);
comment on table public.gmail_koneksi is 'Akun Gmail yang dihubungkan tiap Team Leader. Hanya ditulis Edge Function gmail.';

create table public.gmail_token (
  pengguna_id uuid primary key references public.pengguna (id) on delete cascade,
  sandi text not null
);
comment on table public.gmail_token is 'Refresh token Google, tersandi AES-GCM. Tidak bisa dibaca dari aplikasi; hanya Edge Function gmail.';

create table public.uang_email (
  id uuid primary key default gen_random_uuid(),
  pengguna_id uuid not null references public.pengguna (id) on delete cascade,
  gmail_id text not null,
  sumber text not null,
  subjek text not null default '',
  -- null bersamaan = email transaksi yang tidak terbaca, dicatat manual
  jenis text check (jenis in ('masuk', 'keluar')),
  nominal bigint check (nominal > 0),
  tanggal date not null,
  jam text not null default '',
  uraian text not null default '' check (length(uraian) <= 300),
  pihak text not null default '' check (length(pihak) <= 120),
  diabaikan boolean not null default false,
  dibuat_pada timestamptz not null default now(),
  check ((jenis is null) = (nominal is null)),
  unique (pengguna_id, gmail_id),
  unique (id, pengguna_id)
);
comment on table public.uang_email is 'Usulan catatan uang dari email bank dan e-wallet. Belum dihitung ke saldo sampai ada baris uang_tl yang menunjuknya. Isi emailnya tidak disimpan.';

-- Satu email paling banyak jadi satu catatan, dan hanya oleh pemiliknya (dibuat_oleh diisi trigger jaga_pencatat).
alter table public.uang_tl add column email_id uuid unique;
alter table public.uang_tl add foreign key (email_id, dibuat_oleh) references public.uang_email (id, pengguna_id) on delete set null (email_id);

alter table public.gmail_koneksi enable row level security;
alter table public.gmail_token enable row level security;
alter table public.uang_email enable row level security;
revoke all on public.gmail_koneksi, public.gmail_token, public.uang_email from anon, authenticated;
grant select on public.gmail_koneksi, public.uang_email to authenticated;
grant update (diabaikan) on public.uang_email to authenticated;
grant all on public.gmail_koneksi, public.gmail_token, public.uang_email to service_role;
create policy gmail_koneksi_lihat on public.gmail_koneksi for select to authenticated using (pengguna_id = (select auth.uid()) and (select app.is_team_leader()));
create policy uang_email_lihat on public.uang_email for select to authenticated using (pengguna_id = (select auth.uid()) and (select app.is_team_leader()));
create policy uang_email_ubah on public.uang_email for update to authenticated
  using (pengguna_id = (select auth.uid()) and (select app.is_team_leader())) with check (pengguna_id = (select auth.uid()));
