-- Tahap 4a: galeri foto per proyek.
-- Berkas di bucket Storage privat 'foto': <proyek_id>/<foto_id>.webp (penuh) dan <proyek_id>/<foto_id>-t.webp (thumbnail).
-- id foto dibuat di HP supaya kirim ulang dari antrean offline tidak menggandakan.

alter table public.rab_item add constraint rab_item_id_proyek_key unique (id, proyek_id);

create table public.foto (
  id uuid primary key,
  proyek_id uuid not null references public.proyek(id) on delete cascade,
  menu_id uuid,
  rab_item_id uuid,
  tahap text not null default 'progres' check (tahap in ('nol', 'progres', 'lima_puluh', 'seratus')),
  arah smallint check (arah between 1 and 6),
  keterangan text not null default '',
  diambil_pada timestamptz,
  lat numeric(9, 6) check (lat between -90 and 90),
  lng numeric(9, 6) check (lng between -180 and 180),
  sumber text not null check (sumber in ('kamera', 'galeri')),
  path text not null unique,
  path_thumb text not null unique,
  ukuran_byte integer not null check (ukuran_byte >= 0),
  dibuat_oleh uuid not null default auth.uid() references public.pengguna(id),
  dibuat_pada timestamptz not null default now(),
  constraint foto_path_folder check (path like proyek_id::text || '/%' and path_thumb like proyek_id::text || '/%'),
  constraint foto_menu_fk foreign key (menu_id, proyek_id) references public.rab_menu(id, proyek_id) on delete set null (menu_id),
  constraint foto_item_fk foreign key (rab_item_id, proyek_id) references public.rab_item(id, proyek_id) on delete set null (rab_item_id)
);
create index foto_proyek_waktu on public.foto (proyek_id, dibuat_pada desc);

create function app.boleh_unggah_foto(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.punya_jabatan(p, 'pengawas') or app.tl_proyek(p)
$$;

alter table public.foto enable row level security;
create policy foto_lihat on public.foto for select using (app.boleh_lihat_proyek(proyek_id));
create policy foto_tambah on public.foto for insert
  with check (app.boleh_unggah_foto(proyek_id) and dibuat_oleh = auth.uid());
create policy foto_ubah on public.foto for update
  using (app.boleh_unggah_foto(proyek_id)) with check (app.boleh_unggah_foto(proyek_id));
create policy foto_hapus on public.foto for delete
  using (app.tl_proyek(proyek_id) or (dibuat_oleh = auth.uid() and app.boleh_unggah_foto(proyek_id)));

-- Hanya tag yang boleh diubah; path, pengunggah, waktu tetap.
revoke update on public.foto from authenticated, anon;
grant update (menu_id, rab_item_id, tahap, arah, keterangan) on public.foto to authenticated;

-- Storage
insert into storage.buckets (id, name, public) values ('foto', 'foto', false) on conflict (id) do nothing;

create function app.proyek_dari_path(name text) returns uuid
language plpgsql immutable as $$
declare
  f text := split_part(name, '/', 1);
begin
  if f ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return f::uuid;
  end if;
  return null;
end $$;
grant execute on function app.proyek_dari_path(text) to authenticated;

create policy foto_obj_lihat on storage.objects for select to authenticated
  using (bucket_id = 'foto' and app.boleh_lihat_proyek(app.proyek_dari_path(name)));
create policy foto_obj_tambah on storage.objects for insert to authenticated
  with check (bucket_id = 'foto' and app.boleh_unggah_foto(app.proyek_dari_path(name)));
-- Timpa (kirim ulang antrean) hanya oleh pengunggahnya; hapus oleh pengunggah atau Team Leader, sama dengan baris foto.
create policy foto_obj_ubah on storage.objects for update to authenticated
  using (bucket_id = 'foto' and owner_id = auth.uid()::text and app.boleh_unggah_foto(app.proyek_dari_path(name)))
  with check (bucket_id = 'foto' and owner_id = auth.uid()::text and app.boleh_unggah_foto(app.proyek_dari_path(name)));
create policy foto_obj_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'foto' and (
    app.tl_proyek(app.proyek_dari_path(name))
    or (owner_id = auth.uid()::text and app.boleh_unggah_foto(app.proyek_dari_path(name)))
  ));

-- Pemakaian storage (byte) untuk indikator Team Leader; batas paket Free 1 GB per project Supabase.
create function public.pemakaian_storage() returns bigint
language plpgsql stable security definer set search_path = public as $$
begin
  if not app.is_team_leader() then
    raise exception 'Hanya Team Leader yang bisa melihat pemakaian storage' using errcode = '42501';
  end if;
  return (select coalesce(sum((metadata ->> 'size')::bigint), 0) from storage.objects);
end $$;
revoke execute on function public.pemakaian_storage() from anon;
grant execute on function public.pemakaian_storage() to authenticated;
