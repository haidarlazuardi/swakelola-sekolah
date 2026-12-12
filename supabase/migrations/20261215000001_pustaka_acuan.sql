-- Pustaka acuan per sumber/daerah (mis. "SE 30/2025 Jawa Barat", "HSPK DKI 2025") + pustaka Custom
-- untuk pekerjaan yang tidak ada di acuan. Semua tetap milik kantor dan dipakai bersama semua proyek.
-- Kode AHSP/sumber daya unik per pustaka (dua acuan boleh memakai kode yang sama).

create table public.pustaka (
  id uuid primary key default gen_random_uuid(),
  kantor_id uuid not null references public.kantor (id),
  nama text not null check (nama = btrim(nama) and nama <> ''),
  jenis text not null check (jenis in ('acuan', 'custom')),
  dibuat_pada timestamptz not null default now(),
  unique (kantor_id, nama),
  unique (id, kantor_id)
);
create unique index pustaka_satu_custom on public.pustaka (kantor_id) where jenis = 'custom';
alter table public.pustaka enable row level security;
grant select, insert, update, delete on public.pustaka to authenticated;

create policy pustaka_lihat on public.pustaka for select to authenticated using (kantor_id = (select app.kantor_saya()));
create policy pustaka_tambah on public.pustaka for insert to authenticated
  with check (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()) and jenis = 'acuan');
create policy pustaka_ubah on public.pustaka for update to authenticated
  using (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()))
  with check (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()));
create policy pustaka_hapus on public.pustaka for delete to authenticated
  using (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()) and jenis = 'acuan');

create trigger riwayat after insert or update or delete on public.pustaka
  for each row execute function app.catat_riwayat('id');

-- Setiap kantor punya satu pustaka Custom.
create function app.buat_pustaka_custom() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into pustaka (kantor_id, nama, jenis) values (new.id, 'Custom', 'custom');
  return new;
end $$;
create trigger buat_pustaka_custom after insert on public.kantor for each row execute function app.buat_pustaka_custom();
insert into public.pustaka (kantor_id, nama, jenis) select id, 'Custom', 'custom' from public.kantor;

-- Data lama masuk pustaka acuan "Pustaka awal".
insert into public.pustaka (kantor_id, nama, jenis)
select distinct kantor_id, 'Pustaka awal', 'acuan' from (
  select kantor_id from public.sumber_daya union select kantor_id from public.ahsp) x;

alter table public.sumber_daya add column pustaka_id uuid;
alter table public.ahsp add column pustaka_id uuid;
update public.sumber_daya s set pustaka_id = p.id from public.pustaka p where p.kantor_id = s.kantor_id and p.nama = 'Pustaka awal';
update public.ahsp a set pustaka_id = p.id from public.pustaka p where p.kantor_id = a.kantor_id and p.nama = 'Pustaka awal';
alter table public.sumber_daya alter column pustaka_id set not null,
  add constraint sumber_daya_pustaka_fk foreign key (pustaka_id, kantor_id) references public.pustaka (id, kantor_id),
  drop constraint sumber_daya_kantor_id_kode_key,
  add constraint sumber_daya_pustaka_kode_key unique (pustaka_id, kode);
alter table public.ahsp alter column pustaka_id set not null,
  add constraint ahsp_pustaka_fk foreign key (pustaka_id, kantor_id) references public.pustaka (id, kantor_id),
  drop constraint ahsp_kantor_id_kode_key,
  add constraint ahsp_pustaka_kode_key unique (pustaka_id, kode);

-- Sisipan tanpa pustaka_id (mis. tambah manual) masuk ke pustaka Custom kantor itu.
create function app.isi_pustaka_bawaan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.pustaka_id is null then
    select id into new.pustaka_id from pustaka where kantor_id = new.kantor_id and jenis = 'custom';
  end if;
  return new;
end $$;
create trigger isi_pustaka_bawaan before insert on public.sumber_daya for each row execute function app.isi_pustaka_bawaan();
create trigger isi_pustaka_bawaan before insert on public.ahsp for each row execute function app.isi_pustaka_bawaan();

create index sumber_daya_pustaka_idx on public.sumber_daya (pustaka_id, kantor_id, kode);
create index ahsp_pustaka_idx on public.ahsp (pustaka_id, kantor_id, kode);
create index sumber_daya_kantor_idx on public.sumber_daya (kantor_id);
create index ahsp_kantor_idx on public.ahsp (kantor_id);

-- Proyek memilih satu pustaka acuan; AHSP Custom selalu tersedia.
alter table public.rab_pengaturan add column pustaka_id uuid references public.pustaka (id);
create index rab_pengaturan_pustaka_idx on public.rab_pengaturan (pustaka_id);

-- Pustaka milik kantor pemanggil dan boleh dikelola (untuk fungsi impor).
create function app.pustaka_saya(p uuid) returns uuid
language plpgsql stable security invoker set search_path = public as $$
declare v uuid;
begin
  select id into v from pustaka where id = p and kantor_id = app.kantor_saya();
  if v is null then
    raise exception 'Pustaka tidak ditemukan' using errcode = '42501';
  end if;
  return v;
end $$;

drop function public.impor_sumber_daya(jsonb, text, int);
create function public.impor_sumber_daya(p jsonb, p_daerah text, p_tahun int, p_pustaka uuid) returns int
language plpgsql security invoker set search_path = public as $$
declare
  v_kantor uuid := app.kantor_saya();
  v_pustaka uuid := app.pustaka_saya(p_pustaka);
  n int;
begin
  insert into sumber_daya (kantor_id, pustaka_id, kode, nama, jenis, satuan)
  select v_kantor, v_pustaka, e ->> 'kode', e ->> 'nama', e ->> 'jenis', e ->> 'satuan'
  from jsonb_array_elements(p) e
  on conflict (pustaka_id, kode) do update set nama = excluded.nama, jenis = excluded.jenis, satuan = excluded.satuan
  where sumber_daya.nama is distinct from excluded.nama
     or sumber_daya.jenis is distinct from excluded.jenis
     or sumber_daya.satuan is distinct from excluded.satuan;

  insert into harga_dasar (sumber_daya_id, daerah, tahun, harga)
  select s.id, p_daerah, p_tahun, (e ->> 'harga')::bigint
  from jsonb_array_elements(p) e
  join sumber_daya s on s.pustaka_id = v_pustaka and s.kode = e ->> 'kode'
  on conflict (sumber_daya_id, daerah, tahun) do update set harga = excluded.harga
  where harga_dasar.harga is distinct from excluded.harga;

  select count(*) into n from jsonb_array_elements(p);
  return n;
end $$;

-- Komponen dirujuk dengan sumber_daya_id (sumber daya pustaka mana pun di kantor ini, untuk AHSP Custom)
-- atau dengan kode_sumber_daya (dicari di pustaka yang sama, untuk impor Excel).
drop function public.impor_ahsp(jsonb);
create function public.impor_ahsp(p jsonb, p_pustaka uuid) returns int
language plpgsql security invoker set search_path = public as $$
declare
  v_kantor uuid := app.kantor_saya();
  v_pustaka uuid := app.pustaka_saya(p_pustaka);
  v_kode text;
  v_sd text;
  n int;
begin
  select a ->> 'kode' into v_kode
  from jsonb_array_elements(p) a
  where jsonb_array_length(coalesce(a -> 'komponen', '[]'::jsonb)) = 0
  limit 1;
  if found then
    raise exception 'AHSP % tidak punya komponen', v_kode;
  end if;

  create temp table if not exists _komponen (kode text, sumber_daya_id uuid, koefisien numeric) on commit drop;
  truncate _komponen;
  insert into _komponen
  select a ->> 'kode',
    case when k ? 'sumber_daya_id'
      then (select s.id from sumber_daya s where s.kantor_id = v_kantor and s.id = (k ->> 'sumber_daya_id')::uuid)
      else (select s.id from sumber_daya s where s.pustaka_id = v_pustaka and s.kode = k ->> 'kode_sumber_daya') end,
    (k ->> 'koefisien')::numeric
  from jsonb_array_elements(p) a, jsonb_array_elements(a -> 'komponen') k;
  analyze _komponen; -- tanpa statistik, perencana memilih nested loop yang lambat untuk ribuan baris

  select k.kode into v_kode from _komponen k where k.sumber_daya_id is null limit 1;
  if found then
    select coalesce(k ->> 'kode_sumber_daya', k ->> 'sumber_daya_id') into v_sd
    from jsonb_array_elements(p) a, jsonb_array_elements(a -> 'komponen') k
    where a ->> 'kode' = v_kode
      and not exists (select 1 from sumber_daya s where
        (k ? 'sumber_daya_id' and s.kantor_id = v_kantor and s.id::text = k ->> 'sumber_daya_id')
        or (not k ? 'sumber_daya_id' and s.pustaka_id = v_pustaka and s.kode = k ->> 'kode_sumber_daya'))
    limit 1;
    raise exception 'Kode sumber daya % tidak ada di pustaka (AHSP %)', v_sd, v_kode;
  end if;

  insert into ahsp (kantor_id, pustaka_id, kode, uraian, satuan)
  select v_kantor, v_pustaka, a ->> 'kode', a ->> 'uraian', a ->> 'satuan'
  from jsonb_array_elements(p) a
  on conflict (pustaka_id, kode) do update set uraian = excluded.uraian, satuan = excluded.satuan
  where ahsp.uraian is distinct from excluded.uraian or ahsp.satuan is distinct from excluded.satuan;

  insert into ahsp_komponen (ahsp_id, sumber_daya_id, koefisien)
  select h.id, k.sumber_daya_id, k.koefisien
  from _komponen k join ahsp h on h.pustaka_id = v_pustaka and h.kode = k.kode
  on conflict (ahsp_id, sumber_daya_id) do update set koefisien = excluded.koefisien
  where ahsp_komponen.koefisien is distinct from excluded.koefisien;

  delete from ahsp_komponen ak
  using ahsp h
  where h.pustaka_id = v_pustaka and ak.ahsp_id = h.id
    and h.kode in (select k.kode from _komponen k)
    and not exists (select 1 from _komponen k where k.kode = h.kode and k.sumber_daya_id = ak.sumber_daya_id);

  select count(*) into n from jsonb_array_elements(p);
  return n;
end $$;

-- Impor RAB: kode AHSP dicari di pustaka acuan proyek, lalu di pustaka Custom.
create or replace function public.impor_rab(p uuid, data jsonb) returns int
language plpgsql security invoker set search_path = public as $$
declare
  m jsonb;
  i jsonb;
  v_menu uuid[] := '{}';
  v_id uuid;
  v_ahsp uuid;
  v_kantor uuid;
  v_acuan uuid;
  v_urutan int;
  v_jumlah int;
  n int := 0;
begin
  if exists (select 1 from rab_menu where proyek_id = p) then
    raise exception 'Kosongkan RAB dulu sebelum impor';
  end if;
  select kantor_id into v_kantor from proyek where id = p;
  if v_kantor is null then
    raise exception 'Proyek tidak ditemukan' using errcode = '42501';
  end if;
  select pustaka_id into v_acuan from rab_pengaturan where proyek_id = p;
  for m in select * from jsonb_array_elements(data -> 'menu') loop
    insert into rab_menu (proyek_id, urutan, kategori, nama, jumlah, satuan)
    values (p, coalesce(array_length(v_menu, 1), 0) + 1, m ->> 'kategori', m ->> 'nama', (m ->> 'jumlah')::int, m ->> 'satuan')
    returning id into v_id;
    v_menu := v_menu || v_id;
  end loop;
  for i in select * from jsonb_array_elements(data -> 'item') loop
    v_ahsp := null;
    if i ->> 'kode_ahsp' is not null then
      select a.id into v_ahsp from ahsp a join pustaka k on k.id = a.pustaka_id
      where a.kantor_id = v_kantor and a.kode = i ->> 'kode_ahsp'
        and (a.pustaka_id = v_acuan or k.jenis = 'custom')
      order by (a.pustaka_id = v_acuan) desc nulls last
      limit 1;
      if v_ahsp is null and v_acuan is null then
        select count(*) into v_jumlah from ahsp where kantor_id = v_kantor and kode = i ->> 'kode_ahsp';
        if v_jumlah > 1 then
          raise exception 'Kode AHSP % ada di beberapa pustaka. Pilih pustaka acuan RAB dulu', i ->> 'kode_ahsp';
        end if;
        select id into v_ahsp from ahsp where kantor_id = v_kantor and kode = i ->> 'kode_ahsp';
      end if;
      if v_ahsp is null then
        raise exception 'Kode AHSP % tidak ada di pustaka', i ->> 'kode_ahsp';
      end if;
    end if;
    v_id := v_menu[(i ->> 'menuIndex')::int + 1];
    select coalesce(max(urutan), 0) + 1 into v_urutan from rab_item where menu_id = v_id;
    insert into rab_item (proyek_id, menu_id, urutan, ahsp_id, uraian, satuan, volume, harga_manual)
    values (p, v_id, v_urutan, v_ahsp, i ->> 'uraian', i ->> 'satuan', (i ->> 'volume')::numeric, (i ->> 'harga_manual')::bigint);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.impor_sumber_daya(jsonb, text, int, uuid), public.impor_ahsp(jsonb, uuid) from public, anon;
grant execute on function public.impor_sumber_daya(jsonb, text, int, uuid), public.impor_ahsp(jsonb, uuid) to authenticated;
