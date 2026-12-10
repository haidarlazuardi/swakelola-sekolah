-- Perbaikan hasil review perapian ERD.

-- 1. Berkas proyek terhapus: hanya TL kantor pemilik proyek (dibuktikan lewat riwayat hapus proyek).
create function app.proyek_terhapus_di_kantor_saya(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p is not null
    and not exists (select 1 from proyek where id = p)
    and exists (
      select 1 from riwayat
      where tabel = 'proyek' and aksi = 'hapus' and baris_id = p::text and kantor_id = app.kantor_saya()
    )
$$;
revoke all on function app.proyek_terhapus_di_kantor_saya(uuid) from public, anon;
grant execute on function app.proyek_terhapus_di_kantor_saya(uuid) to authenticated;

alter function app.proyek_dari_path(text) set search_path = '';

drop policy foto_obj_lihat on storage.objects;
create policy foto_obj_lihat on storage.objects for select to authenticated
  using (bucket_id = 'foto' and (
    app.proyek_dari_path(name) in (select app.proyek_terlihat())
    or ((select app.is_team_leader()) and app.proyek_terhapus_di_kantor_saya(app.proyek_dari_path(name)))
    or ((select app.is_team_leader()) and app.proyek_dari_path(name) is null)
  ));
drop policy foto_obj_hapus on storage.objects;
create policy foto_obj_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'foto' and (
    app.proyek_dari_path(name) in (select app.proyek_tl())
    or (owner_id = (select auth.uid())::text and app.proyek_dari_path(name) in (select app.proyek_unggah_foto()))
    or ((select app.is_team_leader()) and app.proyek_terhapus_di_kantor_saya(app.proyek_dari_path(name)))
    or ((select app.is_team_leader()) and app.proyek_dari_path(name) is null)
  ));

-- 2. Penyapu: umur dihitung dari unggahan terakhir (kirim ulang antrean memperbarui updated_at, bukan created_at).
create or replace function public.berkas_yatim(batas int default 200) returns table (name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not app.is_team_leader() then
    raise exception 'Hanya Team Leader yang bisa membersihkan berkas' using errcode = '42501';
  end if;
  return query
    select o.name from storage.objects o
    where o.bucket_id = 'foto'
      and greatest(o.created_at, coalesce(o.updated_at, o.created_at)) < now() - interval '1 day'
      and not exists (select 1 from foto f where f.path = o.name or f.path_thumb = o.name)
      and (
        app.proyek_dari_path(o.name) in (select app.proyek_tl())
        or app.proyek_terhapus_di_kantor_saya(app.proyek_dari_path(o.name))
        or app.proyek_dari_path(o.name) is null
      )
    order by o.created_at
    limit greatest(1, least(batas, 1000));
end $$;

-- 3. Impor AHSP hanya menulis komponen yang berubah (impor ulang pustaka yang sama tidak menambah riwayat).
create or replace function public.impor_ahsp(p jsonb) returns int
language plpgsql security invoker set search_path = public as $$
declare
  a jsonb;
  k jsonb;
  v_id uuid;
  v_sd uuid;
  v_dipakai uuid[];
  n int := 0;
begin
  for a in select * from jsonb_array_elements(p) loop
    if jsonb_array_length(coalesce(a -> 'komponen', '[]'::jsonb)) = 0 then
      raise exception 'AHSP % tidak punya komponen', a ->> 'kode';
    end if;
    insert into ahsp (kantor_id, kode, uraian, satuan)
    values (app.kantor_saya(), a ->> 'kode', a ->> 'uraian', a ->> 'satuan')
    on conflict (kantor_id, kode) do update set uraian = excluded.uraian, satuan = excluded.satuan
    where ahsp.uraian is distinct from excluded.uraian or ahsp.satuan is distinct from excluded.satuan;
    select id into v_id from ahsp where kantor_id = app.kantor_saya() and kode = a ->> 'kode';
    v_dipakai := '{}';
    for k in select * from jsonb_array_elements(a -> 'komponen') loop
      select id into v_sd from sumber_daya where kantor_id = app.kantor_saya() and kode = k ->> 'kode_sumber_daya';
      if v_sd is null then
        raise exception 'Kode sumber daya % tidak ada di pustaka (AHSP %)', k ->> 'kode_sumber_daya', a ->> 'kode';
      end if;
      insert into ahsp_komponen (ahsp_id, sumber_daya_id, koefisien) values (v_id, v_sd, (k ->> 'koefisien')::numeric)
      on conflict (ahsp_id, sumber_daya_id) do update set koefisien = excluded.koefisien
      where ahsp_komponen.koefisien is distinct from excluded.koefisien;
      v_dipakai := v_dipakai || v_sd;
    end loop;
    delete from ahsp_komponen where ahsp_id = v_id and sumber_daya_id <> all (v_dipakai);
    n := n + 1;
  end loop;
  return n;
end $$;

-- 4. Riwayat: tambah tidak menyalin seluruh baris; jabatan pustaka = perencana/team_leader saja; pengguna ikut dicatat.
create or replace function app.catat_riwayat() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_lama jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_baru jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_baris jsonb := coalesce(v_baru, v_lama);
  v_kunci text[] := string_to_array(coalesce(tg_argv[0], 'id'), ',');
  v_proyek uuid;
  v_kantor uuid;
  v_jabatan text[] := '{}';
  v_uid uuid := auth.uid();
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(x.key, x.value) into v_baru
    from jsonb_each(to_jsonb(new)) x
    where x.key <> 'diubah_pada' and x.value is distinct from v_lama -> x.key;
    if v_baru is null then
      return null;
    end if;
    select jsonb_object_agg(k, v_lama -> k) into v_lama from jsonb_object_keys(v_baru) k;
  end if;

  v_proyek := case
    when tg_table_name = 'proyek' then (v_baris ->> 'id')::uuid
    when v_baris ? 'proyek_id' then (v_baris ->> 'proyek_id')::uuid
  end;
  v_kantor := case
    when v_baris ? 'kantor_id' then (v_baris ->> 'kantor_id')::uuid
    when v_proyek is not null then (select kantor_id from proyek where id = v_proyek)
    when tg_table_name = 'harga_dasar' then (select kantor_id from sumber_daya where id = (v_baris ->> 'sumber_daya_id')::uuid)
    when tg_table_name = 'ahsp_komponen' then (select kantor_id from ahsp where id = (v_baris ->> 'ahsp_id')::uuid)
  end;
  v_kantor := coalesce(v_kantor, app.kantor_saya());

  if v_uid is not null then
    if v_proyek is not null then
      select coalesce(array_agg(distinct t.jabatan order by t.jabatan), '{}') into v_jabatan
      from penugasan t where t.pengguna_id = v_uid and t.proyek_id = v_proyek;
    elsif exists (select 1 from penugasan t where t.pengguna_id = v_uid and t.jabatan = 'perencana') then
      v_jabatan := '{perencana}';
    end if;
    if app.is_team_leader() then
      v_jabatan := array_append(v_jabatan, 'team_leader');
    end if;
  end if;

  insert into riwayat (kantor_id, proyek_id, tabel, baris_id, aksi, oleh, jabatan_saat_input, data_lama, data_baru)
  values (
    v_kantor, v_proyek, tg_table_name,
    (select string_agg(v_baris ->> k, '|' order by i) from unnest(v_kunci) with ordinality u(k, i)),
    case tg_op when 'INSERT' then 'tambah' when 'UPDATE' then 'ubah' else 'hapus' end,
    v_uid, v_jabatan,
    case when tg_op = 'INSERT' then null else v_lama end,
    case when tg_op = 'UPDATE' then v_baru end
  );
  return null;
end $$;

create trigger riwayat after insert or update or delete on public.pengguna
  for each row execute function app.catat_riwayat('id');

-- 5. Penjaga status RAB: FOR KEY SHARE cukup (pengesahan memakai FOR UPDATE) dan tidak bentrok dengan ubah data proyek.
create or replace function app.jaga_rab_draf() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_proyek uuid := case when tg_op = 'DELETE' then old.proyek_id else new.proyek_id end;
  v_status text;
begin
  select status_rab into v_status from proyek where id = v_proyek for key share;
  if found and v_status <> 'draf' then
    raise exception 'RAB sudah disahkan; buka kembali dulu untuk mengubah' using errcode = '55000';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

-- 6. Pencatat juga dijaga saat insert: dibuat_oleh = pengguna yang masuk, dibuat_pada = sekarang.
create or replace function app.jaga_pencatat() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.dibuat_oleh := coalesce(auth.uid(), new.dibuat_oleh);
    new.dibuat_pada := now();
  else
    new.dibuat_oleh := old.dibuat_oleh;
    new.dibuat_pada := old.dibuat_pada;
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['proyek', 'sumber_daya', 'ahsp', 'rab_menu', 'rab_item', 'penugasan'] loop
    execute format('drop trigger jaga_pencatat on public.%I', t);
    execute format('create trigger jaga_pencatat before insert or update on public.%I for each row execute function app.jaga_pencatat()', t);
  end loop;
end $$;

-- 7. Pisahkan kebijakan FOR ALL: baca tidak lagi ikut mengevaluasi syarat tulis.
drop policy sd_tulis on public.sumber_daya;
create policy sd_tambah on public.sumber_daya for insert to authenticated
  with check (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()));
create policy sd_ubah on public.sumber_daya for update to authenticated
  using (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()))
  with check (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()));
create policy sd_hapus on public.sumber_daya for delete to authenticated
  using (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()));

drop policy ahsp_tulis on public.ahsp;
create policy ahsp_tambah on public.ahsp for insert to authenticated
  with check (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()));
create policy ahsp_ubah on public.ahsp for update to authenticated
  using (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()))
  with check (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()));
create policy ahsp_hapus on public.ahsp for delete to authenticated
  using (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()));

drop policy hd_tulis on public.harga_dasar;
create policy hd_tambah on public.harga_dasar for insert to authenticated
  with check ((select app.boleh_kelola_pustaka())
    and sumber_daya_id in (select s.id from public.sumber_daya s where s.kantor_id = (select app.kantor_saya())));
create policy hd_ubah on public.harga_dasar for update to authenticated
  using ((select app.boleh_kelola_pustaka())
    and sumber_daya_id in (select s.id from public.sumber_daya s where s.kantor_id = (select app.kantor_saya())))
  with check ((select app.boleh_kelola_pustaka())
    and sumber_daya_id in (select s.id from public.sumber_daya s where s.kantor_id = (select app.kantor_saya())));
create policy hd_hapus on public.harga_dasar for delete to authenticated
  using ((select app.boleh_kelola_pustaka())
    and sumber_daya_id in (select s.id from public.sumber_daya s where s.kantor_id = (select app.kantor_saya())));

drop policy ak_tulis on public.ahsp_komponen;
create policy ak_tambah on public.ahsp_komponen for insert to authenticated
  with check ((select app.boleh_kelola_pustaka())
    and ahsp_id in (select a.id from public.ahsp a where a.kantor_id = (select app.kantor_saya()))
    and sumber_daya_id in (select s.id from public.sumber_daya s where s.kantor_id = (select app.kantor_saya())));
create policy ak_ubah on public.ahsp_komponen for update to authenticated
  using ((select app.boleh_kelola_pustaka())
    and ahsp_id in (select a.id from public.ahsp a where a.kantor_id = (select app.kantor_saya())))
  with check ((select app.boleh_kelola_pustaka())
    and ahsp_id in (select a.id from public.ahsp a where a.kantor_id = (select app.kantor_saya()))
    and sumber_daya_id in (select s.id from public.sumber_daya s where s.kantor_id = (select app.kantor_saya())));
create policy ak_hapus on public.ahsp_komponen for delete to authenticated
  using ((select app.boleh_kelola_pustaka())
    and ahsp_id in (select a.id from public.ahsp a where a.kantor_id = (select app.kantor_saya())));

drop policy rp_tulis on public.rab_pengaturan;
create policy rp_tambah on public.rab_pengaturan for insert to authenticated with check (proyek_id in (select app.proyek_ubah_rab()));
create policy rp_ubah on public.rab_pengaturan for update to authenticated
  using (proyek_id in (select app.proyek_ubah_rab())) with check (proyek_id in (select app.proyek_ubah_rab()));
create policy rp_hapus on public.rab_pengaturan for delete to authenticated using (proyek_id in (select app.proyek_ubah_rab()));

drop policy rm_tulis on public.rab_menu;
create policy rm_tambah on public.rab_menu for insert to authenticated with check (proyek_id in (select app.proyek_ubah_rab()));
create policy rm_ubah on public.rab_menu for update to authenticated
  using (proyek_id in (select app.proyek_ubah_rab())) with check (proyek_id in (select app.proyek_ubah_rab()));
create policy rm_hapus on public.rab_menu for delete to authenticated using (proyek_id in (select app.proyek_ubah_rab()));

drop policy ri_tulis on public.rab_item;
create policy ri_tambah on public.rab_item for insert to authenticated
  with check (proyek_id in (select app.proyek_ubah_rab()) and app.ahsp_sekantor_proyek(ahsp_id, proyek_id));
create policy ri_ubah on public.rab_item for update to authenticated
  using (proyek_id in (select app.proyek_ubah_rab()))
  with check (proyek_id in (select app.proyek_ubah_rab()) and app.ahsp_sekantor_proyek(ahsp_id, proyek_id));
create policy ri_hapus on public.rab_item for delete to authenticated using (proyek_id in (select app.proyek_ubah_rab()));
