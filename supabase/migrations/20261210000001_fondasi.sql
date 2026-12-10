-- Fondasi: kantor, pengguna, proyek, pejabat sekolah, penugasan jabatan per proyek + RLS.
-- Spec: docs/superpowers/specs/2026-12-10-revit-sekolah-design.md §6–7

create extension if not exists pgcrypto;
create schema if not exists app;

-- ---------- Tabel ----------
create table public.kantor (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  dibuat_pada timestamptz not null default now()
);

create table public.pengguna (
  id uuid primary key references auth.users (id) on delete cascade,
  kantor_id uuid not null references public.kantor (id),
  nama text not null,
  email text not null,
  team_leader boolean not null default false,
  aktif boolean not null default true,
  dibuat_pada timestamptz not null default now()
);

create table public.proyek (
  id uuid primary key default gen_random_uuid(),
  kantor_id uuid not null references public.kantor (id),
  nama_sekolah text not null,
  npsn text not null check (npsn ~ '^[0-9]{8}$'),
  jenjang text not null check (jenjang in ('SD', 'SLB', 'TK-PAUD')),
  alamat text,
  desa text,
  kecamatan text,
  kabupaten text,
  provinsi text,
  tahun_anggaran int not null,
  nilai_bantuan bigint not null check (nilai_bantuan >= 0),
  nomor_sk text,
  nomor_pks text,
  tanggal_pks date,
  tanggal_mulai date,
  durasi_hari int check (durasi_hari > 0),
  status_rab text not null default 'draf' check (status_rab in ('draf', 'disahkan')),
  dibuat_oleh uuid references public.pengguna (id),
  dibuat_pada timestamptz not null default now(),
  diubah_pada timestamptz not null default now()
);

create table public.pejabat_proyek (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  peran text not null check (peran in ('kepala_sekolah', 'bendahara', 'ketua_p2sp', 'pelaksana', 'sekretaris')),
  nama text not null,
  nip text,
  unique (proyek_id, peran)
);

create table public.penugasan (
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  pengguna_id uuid not null references public.pengguna (id) on delete cascade,
  jabatan text not null check (jabatan in ('perencana', 'pengawas', 'admin')),
  dibuat_oleh uuid references public.pengguna (id),
  dibuat_pada timestamptz not null default now(),
  primary key (proyek_id, pengguna_id, jabatan)
);

create index on public.penugasan (pengguna_id);
create index on public.proyek (kantor_id);

-- ---------- Trigger ----------
create function app.set_diubah_pada() returns trigger
language plpgsql set search_path = public as $$
begin
  new.diubah_pada := now();
  return new;
end $$;

create trigger proyek_diubah_pada before update on public.proyek
  for each row execute function app.set_diubah_pada();

-- ---------- Fungsi akses (security definer: tidak terkena RLS, jadi tidak rekursif) ----------
create function app.kantor_saya() returns uuid
language sql stable security definer set search_path = public as $$
  select kantor_id from public.pengguna where id = auth.uid() and aktif
$$;

create function app.is_team_leader() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select team_leader from public.pengguna where id = auth.uid() and aktif), false)
$$;

create function app.anggota_proyek(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.penugasan t
    join public.pengguna u on u.id = t.pengguna_id
    where t.proyek_id = p and t.pengguna_id = auth.uid() and u.aktif
  )
$$;

create function app.punya_jabatan(p uuid, j text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.penugasan t
    join public.pengguna u on u.id = t.pengguna_id
    where t.proyek_id = p and t.pengguna_id = auth.uid() and t.jabatan = j and u.aktif
  )
$$;

-- Proyek terlihat oleh: Team Leader sekantor, atau anggota yang ditugaskan
create function app.boleh_lihat_proyek(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.proyek pr
    where pr.id = p
      and ((app.is_team_leader() and pr.kantor_id = app.kantor_saya()) or app.anggota_proyek(pr.id))
  )
$$;

create function app.tl_proyek(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.is_team_leader() and exists (
    select 1 from public.proyek pr where pr.id = p and pr.kantor_id = app.kantor_saya()
  )
$$;

grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;

-- ---------- RLS ----------
alter table public.kantor enable row level security;
alter table public.pengguna enable row level security;
alter table public.proyek enable row level security;
alter table public.pejabat_proyek enable row level security;
alter table public.penugasan enable row level security;

create policy kantor_lihat on public.kantor for select to authenticated
  using (id = app.kantor_saya());

create policy pengguna_lihat on public.pengguna for select to authenticated
  using (kantor_id = app.kantor_saya() or id = auth.uid());
create policy pengguna_ubah_tl on public.pengguna for update to authenticated
  using (app.is_team_leader() and kantor_id = app.kantor_saya())
  with check (kantor_id = app.kantor_saya());
-- Kolom yang boleh diubah lewat API dibatasi dengan grant kolom
revoke update on public.pengguna from authenticated;
grant update (nama, team_leader, aktif) on public.pengguna to authenticated;

create policy proyek_lihat on public.proyek for select to authenticated
  using ((app.is_team_leader() and kantor_id = app.kantor_saya()) or app.anggota_proyek(id));
create policy proyek_tambah on public.proyek for insert to authenticated
  with check (app.is_team_leader() and kantor_id = app.kantor_saya());
create policy proyek_ubah on public.proyek for update to authenticated
  using (app.is_team_leader() and kantor_id = app.kantor_saya())
  with check (kantor_id = app.kantor_saya());
create policy proyek_hapus on public.proyek for delete to authenticated
  using (app.is_team_leader() and kantor_id = app.kantor_saya());

create policy pejabat_lihat on public.pejabat_proyek for select to authenticated
  using (app.boleh_lihat_proyek(proyek_id));
create policy pejabat_tambah on public.pejabat_proyek for insert to authenticated
  with check (app.tl_proyek(proyek_id));
create policy pejabat_ubah on public.pejabat_proyek for update to authenticated
  using (app.tl_proyek(proyek_id)) with check (app.tl_proyek(proyek_id));
create policy pejabat_hapus on public.pejabat_proyek for delete to authenticated
  using (app.tl_proyek(proyek_id));

create policy penugasan_lihat on public.penugasan for select to authenticated
  using (app.tl_proyek(proyek_id) or app.anggota_proyek(proyek_id));
create policy penugasan_tambah on public.penugasan for insert to authenticated
  with check (
    app.tl_proyek(proyek_id)
    and exists (select 1 from public.pengguna u where u.id = pengguna_id and u.kantor_id = app.kantor_saya())
  );
create policy penugasan_hapus on public.penugasan for delete to authenticated
  using (app.tl_proyek(proyek_id));

grant select on public.kantor to authenticated;
grant select on public.pengguna to authenticated;
grant select, insert, update, delete on public.proyek, public.pejabat_proyek to authenticated;
grant select, insert, delete on public.penugasan to authenticated;
