-- Tahap 4b: pengawasan. Jadwal rencana per item RAB (perencana), laporan harian (pengawas), MC 0% (pengawas).
-- Mingguan, bulanan, kurva S, dan progres dihitung dari tabel ini (tidak disimpan terpisah).

-- Himpunan proyek tempat pemanggil berjabatan perencana, atau TL.
create function app.proyek_perencana() returns setof uuid
language sql stable security definer set search_path = public as $$
  select app.proyek_tl() union select app.proyek_berjabatan('perencana')
$$;
revoke all on function app.proyek_perencana() from public, anon;
grant execute on function app.proyek_perencana() to authenticated;

-- ---------- Jadwal rencana (kurva S rencana) ----------
create table public.jadwal_item (
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  rab_item_id uuid not null,
  minggu_mulai int not null check (minggu_mulai between 1 and 60),
  minggu_selesai int not null check (minggu_selesai between 1 and 60),
  primary key (rab_item_id),
  constraint jadwal_urut check (minggu_selesai >= minggu_mulai),
  constraint jadwal_item_fk foreign key (rab_item_id, proyek_id) references public.rab_item (id, proyek_id) on delete cascade
);
create index jadwal_item_proyek_idx on public.jadwal_item (proyek_id);
create index jadwal_item_fk_idx on public.jadwal_item (rab_item_id, proyek_id);

-- ---------- Laporan harian ----------
create table public.laporan_harian (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  tanggal date not null,
  cuaca_pagi text check (cuaca_pagi in ('cerah', 'berawan', 'hujan', 'hujan_lebat')),
  cuaca_siang text check (cuaca_siang in ('cerah', 'berawan', 'hujan', 'hujan_lebat')),
  cuaca_sore text check (cuaca_sore in ('cerah', 'berawan', 'hujan', 'hujan_lebat')),
  catatan text not null default '',
  kendala text not null default '',
  dibuat_oleh uuid references public.pengguna (id) default auth.uid(),
  dibuat_pada timestamptz not null default now(),
  unique (proyek_id, tanggal),
  unique (id, proyek_id)
);
create index laporan_harian_dibuat_oleh_idx on public.laporan_harian (dibuat_oleh);

create table public.harian_tenaga (
  laporan_id uuid not null,
  proyek_id uuid not null,
  jenis text not null check (jenis in ('pekerja', 'tukang', 'kepala_tukang', 'mandor')),
  jumlah int not null check (jumlah >= 0),
  primary key (laporan_id, jenis),
  foreign key (laporan_id, proyek_id) references public.laporan_harian (id, proyek_id) on delete cascade
);
create index harian_tenaga_fk_idx on public.harian_tenaga (laporan_id, proyek_id);
create index harian_tenaga_proyek_idx on public.harian_tenaga (proyek_id);

create table public.harian_alat (
  id uuid primary key default gen_random_uuid(),
  laporan_id uuid not null,
  proyek_id uuid not null,
  nama text not null check (btrim(nama) <> ''),
  jumlah int not null check (jumlah > 0),
  foreign key (laporan_id, proyek_id) references public.laporan_harian (id, proyek_id) on delete cascade
);
create index harian_alat_fk_idx on public.harian_alat (laporan_id, proyek_id);
create index harian_alat_proyek_idx on public.harian_alat (proyek_id);

create table public.harian_material (
  id uuid primary key default gen_random_uuid(),
  laporan_id uuid not null,
  proyek_id uuid not null,
  nama text not null check (btrim(nama) <> ''),
  satuan text not null,
  volume numeric(14, 4) not null check (volume > 0),
  keterangan text not null default '',
  foreign key (laporan_id, proyek_id) references public.laporan_harian (id, proyek_id) on delete cascade
);
create index harian_material_fk_idx on public.harian_material (laporan_id, proyek_id);
create index harian_material_proyek_idx on public.harian_material (proyek_id);

create table public.harian_kegiatan (
  laporan_id uuid not null,
  proyek_id uuid not null,
  rab_item_id uuid not null,
  volume numeric(14, 4) not null check (volume > 0),
  primary key (laporan_id, rab_item_id),
  foreign key (laporan_id, proyek_id) references public.laporan_harian (id, proyek_id) on delete cascade,
  foreign key (rab_item_id, proyek_id) references public.rab_item (id, proyek_id) on delete cascade
);
create index harian_kegiatan_fk_idx on public.harian_kegiatan (laporan_id, proyek_id);
create index harian_kegiatan_item_idx on public.harian_kegiatan (rab_item_id, proyek_id);
create index harian_kegiatan_proyek_idx on public.harian_kegiatan (proyek_id);

-- ---------- MC 0% ----------
create table public.mc0 (
  proyek_id uuid primary key references public.proyek (id) on delete cascade,
  tanggal date not null,
  nomor text not null default '',
  notulen text not null default '',
  dibuat_oleh uuid references public.pengguna (id) default auth.uid(),
  dibuat_pada timestamptz not null default now()
);
create index mc0_dibuat_oleh_idx on public.mc0 (dibuat_oleh);

create table public.mc0_item (
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  rab_item_id uuid not null primary key,
  volume numeric(14, 4) not null check (volume >= 0),
  keterangan text not null default '',
  foreign key (rab_item_id, proyek_id) references public.rab_item (id, proyek_id) on delete cascade
);
create index mc0_item_fk_idx on public.mc0_item (rab_item_id, proyek_id);
create index mc0_item_proyek_idx on public.mc0_item (proyek_id);

-- ---------- RLS ----------
do $$
declare
  t text;
  tulis text;
begin
  foreach t in array array['jadwal_item', 'laporan_harian', 'harian_tenaga', 'harian_alat', 'harian_material', 'harian_kegiatan', 'mc0', 'mc0_item'] loop
    tulis := case when t = 'jadwal_item' then 'app.proyek_perencana()' else 'app.proyek_unggah_foto()' end;
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (proyek_id in (select app.proyek_terlihat()))', t || '_lihat', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (proyek_id in (select %s))', t || '_tambah', t, tulis);
    execute format('create policy %I on public.%I for update to authenticated using (proyek_id in (select %s)) with check (proyek_id in (select %s))', t || '_ubah', t, tulis, tulis);
    execute format('create policy %I on public.%I for delete to authenticated using (proyek_id in (select %s))', t || '_hapus', t, tulis);
  end loop;
end $$;

create trigger riwayat after insert or update or delete on public.jadwal_item for each row execute function app.catat_riwayat('rab_item_id');
create trigger riwayat after insert or update or delete on public.laporan_harian for each row execute function app.catat_riwayat('id');
create trigger riwayat after insert or update or delete on public.harian_tenaga for each row execute function app.catat_riwayat('laporan_id,jenis');
create trigger riwayat after insert or update or delete on public.harian_alat for each row execute function app.catat_riwayat('id');
create trigger riwayat after insert or update or delete on public.harian_material for each row execute function app.catat_riwayat('id');
create trigger riwayat after insert or update or delete on public.harian_kegiatan for each row execute function app.catat_riwayat('laporan_id,rab_item_id');
create trigger riwayat after insert or update or delete on public.mc0 for each row execute function app.catat_riwayat('proyek_id');
create trigger riwayat after insert or update or delete on public.mc0_item for each row execute function app.catat_riwayat('rab_item_id');
create trigger jaga_pencatat before insert or update on public.laporan_harian for each row execute function app.jaga_pencatat();
create trigger jaga_pencatat before insert or update on public.mc0 for each row execute function app.jaga_pencatat();

-- ---------- Simpan laporan harian dalam satu transaksi ----------
-- id dari klien (dibuat saat diisi, juga saat offline) membuat kirim ulang dari antrean aman (idempoten).
create function public.simpan_harian(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := (p ->> 'id')::uuid;
  v_proyek uuid := (p ->> 'proyek_id')::uuid;
  v_ada uuid;
begin
  select id into v_ada from laporan_harian where proyek_id = v_proyek and tanggal = (p ->> 'tanggal')::date;
  if v_ada is not null and v_ada <> v_id then
    v_id := v_ada; -- satu laporan per tanggal: kiriman kedua memperbarui laporan yang ada
  end if;
  insert into laporan_harian (id, proyek_id, tanggal, cuaca_pagi, cuaca_siang, cuaca_sore, catatan, kendala)
  values (v_id, v_proyek, (p ->> 'tanggal')::date, p ->> 'cuaca_pagi', p ->> 'cuaca_siang', p ->> 'cuaca_sore',
    coalesce(p ->> 'catatan', ''), coalesce(p ->> 'kendala', ''))
  on conflict (id) do update set cuaca_pagi = excluded.cuaca_pagi, cuaca_siang = excluded.cuaca_siang,
    cuaca_sore = excluded.cuaca_sore, catatan = excluded.catatan, kendala = excluded.kendala;

  delete from harian_tenaga where laporan_id = v_id;
  insert into harian_tenaga (laporan_id, proyek_id, jenis, jumlah)
  select v_id, v_proyek, e ->> 'jenis', (e ->> 'jumlah')::int from jsonb_array_elements(coalesce(p -> 'tenaga', '[]')) e
  where (e ->> 'jumlah')::int > 0;

  delete from harian_alat where laporan_id = v_id;
  insert into harian_alat (laporan_id, proyek_id, nama, jumlah)
  select v_id, v_proyek, e ->> 'nama', (e ->> 'jumlah')::int from jsonb_array_elements(coalesce(p -> 'alat', '[]')) e;

  delete from harian_material where laporan_id = v_id;
  insert into harian_material (laporan_id, proyek_id, nama, satuan, volume, keterangan)
  select v_id, v_proyek, e ->> 'nama', e ->> 'satuan', (e ->> 'volume')::numeric, coalesce(e ->> 'keterangan', '')
  from jsonb_array_elements(coalesce(p -> 'material', '[]')) e;

  delete from harian_kegiatan where laporan_id = v_id;
  insert into harian_kegiatan (laporan_id, proyek_id, rab_item_id, volume)
  select v_id, v_proyek, (e ->> 'rab_item_id')::uuid, (e ->> 'volume')::numeric from jsonb_array_elements(coalesce(p -> 'kegiatan', '[]')) e;

  return v_id;
end $$;
revoke all on function public.simpan_harian(jsonb) from public, anon;
grant execute on function public.simpan_harian(jsonb) to authenticated;
