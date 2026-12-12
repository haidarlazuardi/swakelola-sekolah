-- Tahap 6: CCO / adendum. Pengawas mengusulkan, Team Leader menyetujui. Baris semula/perubahan per item RAB
-- (atau item baru tanpa rab_item_id). Nilai dihitung di klien dari volume × harga satuan.

create table public.cco (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  nomor text not null default '',
  tanggal date not null,
  alasan text not null default '',
  status text not null default 'usulan' check (status in ('usulan', 'disetujui')),
  dibuat_oleh uuid references public.pengguna (id) default auth.uid(),
  dibuat_pada timestamptz not null default now(),
  unique (id, proyek_id)
);
create index cco_proyek_idx on public.cco (proyek_id);
create index cco_dibuat_oleh_idx on public.cco (dibuat_oleh);

create table public.cco_item (
  id uuid primary key default gen_random_uuid(),
  cco_id uuid not null,
  proyek_id uuid not null,
  rab_item_id uuid,
  uraian text not null check (btrim(uraian) <> ''),
  satuan text not null,
  volume_semula numeric(14, 4) not null default 0 check (volume_semula >= 0),
  volume_menjadi numeric(14, 4) not null check (volume_menjadi >= 0),
  harga_satuan bigint not null check (harga_satuan >= 0),
  foreign key (cco_id, proyek_id) references public.cco (id, proyek_id) on delete cascade,
  foreign key (rab_item_id, proyek_id) references public.rab_item (id, proyek_id) on delete set null (rab_item_id)
);
create index cco_item_fk_idx on public.cco_item (cco_id, proyek_id);
create index cco_item_rab_idx on public.cco_item (rab_item_id, proyek_id);
create index cco_item_proyek_idx on public.cco_item (proyek_id);

do $$
declare t text;
begin
  foreach t in array array['cco', 'cco_item'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (proyek_id in (select app.proyek_terlihat()))', t || '_lihat', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (proyek_id in (select app.proyek_unggah_foto()))', t || '_tambah', t);
    execute format('create policy %I on public.%I for update to authenticated using (proyek_id in (select app.proyek_unggah_foto())) with check (proyek_id in (select app.proyek_unggah_foto()))', t || '_ubah', t);
    execute format('create policy %I on public.%I for delete to authenticated using (proyek_id in (select app.proyek_unggah_foto()))', t || '_hapus', t);
    execute format('create trigger riwayat after insert or update or delete on public.%I for each row execute function app.catat_riwayat(%L)', t, 'id');
  end loop;
end $$;
create trigger jaga_pencatat before insert or update on public.cco for each row execute function app.jaga_pencatat();

-- Persetujuan hanya oleh TL; CCO yang sudah disetujui terkunci (baris & itemnya).
create function app.jaga_cco() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status = 'disetujui' and not app.tl_proyek(new.proyek_id) then
    raise exception 'Hanya Team Leader yang bisa menyetujui CCO' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'disetujui' and auth.uid() is not null then
      raise exception 'CCO sudah disetujui dan terkunci' using errcode = '42501';
    end if;
    if new.status = 'disetujui' and not app.tl_proyek(new.proyek_id) then
      raise exception 'Hanya Team Leader yang bisa menyetujui CCO' using errcode = '42501';
    end if;
  end if;
  -- TL tetap boleh menghapus (mis. menghapus proyek beserta isinya)
  if tg_op = 'DELETE' and old.status = 'disetujui' and auth.uid() is not null and not app.tl_proyek(old.proyek_id)
     and exists (select 1 from proyek where id = old.proyek_id) then -- proyek tidak ada lagi = hapus berantai
    raise exception 'CCO sudah disetujui dan terkunci' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger jaga_cco before insert or update or delete on public.cco for each row execute function app.jaga_cco();

create function app.jaga_cco_item() returns trigger
language plpgsql set search_path = public as $$
begin
  if exists (select 1 from cco where id = coalesce(new.cco_id, old.cco_id) and status = 'disetujui') and auth.uid() is not null
     and not (tg_op = 'DELETE' and (app.tl_proyek(old.proyek_id) or not exists (select 1 from proyek where id = old.proyek_id))) then
    raise exception 'CCO sudah disetujui dan terkunci' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger jaga_cco_item before insert or update or delete on public.cco_item for each row execute function app.jaga_cco_item();
