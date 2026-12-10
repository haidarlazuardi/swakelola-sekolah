-- Tahap 3: pustaka AHSP kantor, RAB proyek per menu, salinan beku saat RAB disahkan.
-- Spec §6: selama draf RAB mengikuti pustaka; setelah disahkan koefisien & harga dibekukan.

-- ---------- Pustaka (milik kantor) ----------
create table public.sumber_daya (
  id uuid primary key default gen_random_uuid(),
  kantor_id uuid not null references public.kantor (id),
  kode text not null,
  nama text not null,
  jenis text not null check (jenis in ('bahan', 'upah', 'alat')),
  satuan text not null,
  dibuat_oleh uuid references public.pengguna (id) default auth.uid(),
  dibuat_pada timestamptz not null default now(),
  unique (kantor_id, kode)
);

create table public.harga_dasar (
  sumber_daya_id uuid not null references public.sumber_daya (id) on delete cascade,
  daerah text not null,
  tahun int not null,
  harga bigint not null check (harga >= 0),
  primary key (sumber_daya_id, daerah, tahun)
);

create table public.ahsp (
  id uuid primary key default gen_random_uuid(),
  kantor_id uuid not null references public.kantor (id),
  kode text not null,
  uraian text not null,
  satuan text not null,
  dibuat_oleh uuid references public.pengguna (id) default auth.uid(),
  dibuat_pada timestamptz not null default now(),
  unique (kantor_id, kode)
);

create table public.ahsp_komponen (
  ahsp_id uuid not null references public.ahsp (id) on delete cascade,
  sumber_daya_id uuid not null references public.sumber_daya (id),
  koefisien numeric(14, 6) not null check (koefisien > 0),
  primary key (ahsp_id, sumber_daya_id)
);

-- ---------- RAB (milik proyek) ----------
create table public.rab_pengaturan (
  proyek_id uuid primary key references public.proyek (id) on delete cascade,
  daerah text not null,
  tahun int not null
);

create table public.rab_menu (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  urutan int not null,
  kategori text not null check (kategori in ('persiapan', 'bangun_baru', 'rehabilitasi', 'perabot')),
  nama text not null,
  jumlah int not null default 1 check (jumlah > 0),
  satuan text not null default 'Ruang',
  dibuat_oleh uuid references public.pengguna (id) default auth.uid(),
  unique (id, proyek_id)
);

create table public.rab_item (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null,
  menu_id uuid not null,
  urutan int not null,
  ahsp_id uuid references public.ahsp (id),
  uraian text not null,
  satuan text not null,
  volume numeric(14, 4) not null check (volume >= 0),
  harga_manual bigint check (harga_manual >= 0),
  dibuat_oleh uuid references public.pengguna (id) default auth.uid(),
  -- menu harus milik proyek yang sama
  foreign key (menu_id, proyek_id) references public.rab_menu (id, proyek_id) on delete cascade,
  check ((ahsp_id is null) <> (harga_manual is null))
);
create index on public.rab_item (proyek_id);

create table public.rab_item_komponen (
  rab_item_id uuid not null references public.rab_item (id) on delete cascade,
  sumber_daya_id uuid not null,
  kode text not null,
  nama text not null,
  jenis text not null,
  satuan text not null,
  koefisien numeric(14, 6) not null,
  harga bigint not null,
  primary key (rab_item_id, sumber_daya_id)
);

-- ---------- View komponen per baris RAB ----------
create view public.v_rab_komponen with (security_invoker = true) as
  select r.proyek_id, r.id as rab_item_id, s.id as sumber_daya_id, s.kode, s.nama, s.jenis, s.satuan,
         k.koefisien, h.harga, 'pustaka'::text as sumber
  from public.rab_item r
  join public.proyek p on p.id = r.proyek_id and p.status_rab = 'draf'
  join public.ahsp_komponen k on k.ahsp_id = r.ahsp_id
  join public.sumber_daya s on s.id = k.sumber_daya_id
  left join public.rab_pengaturan g on g.proyek_id = r.proyek_id
  left join public.harga_dasar h on h.sumber_daya_id = s.id and h.daerah = g.daerah and h.tahun = g.tahun
  union all
  select r.proyek_id, r.id, b.sumber_daya_id, b.kode, b.nama, b.jenis, b.satuan, b.koefisien, b.harga, 'beku'
  from public.rab_item_komponen b
  join public.rab_item r on r.id = b.rab_item_id
  join public.proyek p on p.id = r.proyek_id and p.status_rab = 'disahkan';

-- ---------- Fungsi akses ----------
create function app.rab_terbuka(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.proyek where id = p and status_rab = 'draf')
$$;

create function app.boleh_kelola_pustaka() returns boolean
language sql stable security definer set search_path = public as $$
  select app.is_team_leader() or exists (
    select 1 from public.penugasan t
    join public.pengguna u on u.id = t.pengguna_id
    where t.pengguna_id = auth.uid() and t.jabatan = 'perencana' and u.aktif
  )
$$;

create function app.boleh_ubah_rab(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (app.punya_jabatan(p, 'perencana') or app.tl_proyek(p)) and app.rab_terbuka(p)
$$;

create function app.ahsp_sekantor_proyek(a uuid, p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select a is null or exists (
    select 1 from public.ahsp x join public.proyek pr on pr.kantor_id = x.kantor_id
    where x.id = a and pr.id = p
  )
$$;

grant execute on all functions in schema app to authenticated;

create function public.boleh_kelola_pustaka() returns boolean
language sql stable security invoker set search_path = public as $$
  select app.boleh_kelola_pustaka()
$$;

-- ---------- Pengesahan ----------
create function public.sahkan_rab(p uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_kurang text;
begin
  if not (app.punya_jabatan(p, 'perencana') or app.tl_proyek(p)) then
    raise exception 'Hanya perencana proyek atau Team Leader yang bisa mengesahkan RAB' using errcode = '42501';
  end if;
  if not app.rab_terbuka(p) then
    raise exception 'RAB sudah disahkan';
  end if;
  if not exists (select 1 from public.rab_pengaturan where proyek_id = p) then
    raise exception 'Pilih daerah dan tahun harga dulu';
  end if;
  if not exists (select 1 from public.rab_item where proyek_id = p) then
    raise exception 'RAB masih kosong';
  end if;
  select string_agg(distinct kode, ', ' order by kode) into v_kurang
  from public.v_rab_komponen where proyek_id = p and harga is null;
  if v_kurang is not null then
    raise exception 'Ada sumber daya tanpa harga dasar: %', v_kurang;
  end if;
  insert into public.rab_item_komponen (rab_item_id, sumber_daya_id, kode, nama, jenis, satuan, koefisien, harga)
  select rab_item_id, sumber_daya_id, kode, nama, jenis, satuan, koefisien, harga
  from public.v_rab_komponen where proyek_id = p;
  update public.proyek set status_rab = 'disahkan' where id = p;
end $$;

create function public.buka_kembali_rab(p uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.tl_proyek(p) then
    raise exception 'Hanya Team Leader yang bisa membuka kembali RAB' using errcode = '42501';
  end if;
  delete from public.rab_item_komponen b using public.rab_item r where r.id = b.rab_item_id and r.proyek_id = p;
  update public.proyek set status_rab = 'draf' where id = p;
end $$;

revoke all on function public.sahkan_rab(uuid), public.buka_kembali_rab(uuid), public.boleh_kelola_pustaka() from public, anon;
grant execute on function public.sahkan_rab(uuid), public.buka_kembali_rab(uuid), public.boleh_kelola_pustaka() to authenticated;

-- status_rab hanya berubah lewat fungsi di atas; kantor_id tidak bisa dipindah
revoke update on public.proyek from authenticated, anon;
grant update (nama_sekolah, npsn, jenjang, alamat, desa, kecamatan, kabupaten, provinsi, tahun_anggaran,
              nilai_bantuan, nomor_sk, nomor_pks, tanggal_pks, tanggal_mulai, durasi_hari)
  on public.proyek to authenticated;

-- ---------- RLS ----------
alter table public.sumber_daya enable row level security;
alter table public.harga_dasar enable row level security;
alter table public.ahsp enable row level security;
alter table public.ahsp_komponen enable row level security;
alter table public.rab_pengaturan enable row level security;
alter table public.rab_menu enable row level security;
alter table public.rab_item enable row level security;
alter table public.rab_item_komponen enable row level security;

create policy sd_lihat on public.sumber_daya for select to authenticated using (kantor_id = app.kantor_saya());
create policy sd_tulis on public.sumber_daya for all to authenticated
  using (kantor_id = app.kantor_saya() and app.boleh_kelola_pustaka())
  with check (kantor_id = app.kantor_saya() and app.boleh_kelola_pustaka());

create policy hd_lihat on public.harga_dasar for select to authenticated
  using (exists (select 1 from public.sumber_daya s where s.id = sumber_daya_id and s.kantor_id = app.kantor_saya()));
create policy hd_tulis on public.harga_dasar for all to authenticated
  using (app.boleh_kelola_pustaka() and exists (select 1 from public.sumber_daya s where s.id = sumber_daya_id and s.kantor_id = app.kantor_saya()))
  with check (app.boleh_kelola_pustaka() and exists (select 1 from public.sumber_daya s where s.id = sumber_daya_id and s.kantor_id = app.kantor_saya()));

create policy ahsp_lihat on public.ahsp for select to authenticated using (kantor_id = app.kantor_saya());
create policy ahsp_tulis on public.ahsp for all to authenticated
  using (kantor_id = app.kantor_saya() and app.boleh_kelola_pustaka())
  with check (kantor_id = app.kantor_saya() and app.boleh_kelola_pustaka());

create policy ak_lihat on public.ahsp_komponen for select to authenticated
  using (exists (select 1 from public.ahsp a where a.id = ahsp_id and a.kantor_id = app.kantor_saya()));
create policy ak_tulis on public.ahsp_komponen for all to authenticated
  using (app.boleh_kelola_pustaka() and exists (select 1 from public.ahsp a where a.id = ahsp_id and a.kantor_id = app.kantor_saya()))
  with check (
    app.boleh_kelola_pustaka()
    and exists (select 1 from public.ahsp a where a.id = ahsp_id and a.kantor_id = app.kantor_saya())
    and exists (select 1 from public.sumber_daya s where s.id = sumber_daya_id and s.kantor_id = app.kantor_saya())
  );

create policy rp_lihat on public.rab_pengaturan for select to authenticated using (app.boleh_lihat_proyek(proyek_id));
create policy rp_tulis on public.rab_pengaturan for all to authenticated
  using (app.boleh_ubah_rab(proyek_id)) with check (app.boleh_ubah_rab(proyek_id));

create policy rm_lihat on public.rab_menu for select to authenticated using (app.boleh_lihat_proyek(proyek_id));
create policy rm_tulis on public.rab_menu for all to authenticated
  using (app.boleh_ubah_rab(proyek_id)) with check (app.boleh_ubah_rab(proyek_id));

create policy ri_lihat on public.rab_item for select to authenticated using (app.boleh_lihat_proyek(proyek_id));
create policy ri_tulis on public.rab_item for all to authenticated
  using (app.boleh_ubah_rab(proyek_id))
  with check (app.boleh_ubah_rab(proyek_id) and app.ahsp_sekantor_proyek(ahsp_id, proyek_id));

create policy rik_lihat on public.rab_item_komponen for select to authenticated
  using (exists (select 1 from public.rab_item r where r.id = rab_item_id and app.boleh_lihat_proyek(r.proyek_id)));

grant select, insert, update, delete on public.sumber_daya, public.harga_dasar, public.ahsp, public.ahsp_komponen,
  public.rab_pengaturan, public.rab_menu, public.rab_item to authenticated;
grant select on public.rab_item_komponen, public.v_rab_komponen to authenticated;
revoke insert, update, delete, truncate on public.rab_item_komponen from authenticated, anon;
