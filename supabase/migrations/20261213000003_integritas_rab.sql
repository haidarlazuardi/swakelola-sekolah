-- Integritas RAB: tulis setelah disahkan ditolak di level tabel, pengesahan mengunci proyek,
-- AHSP tanpa komponen ditolak, tukar urutan atomik.

-- 1. Penjaga status: berlaku untuk semua peran (juga fungsi security definer dan service role).
--    FOR SHARE menunggu pengesahan yang sedang berjalan (FOR UPDATE) selesai, lalu membaca status terbaru.
--    Baris proyek tidak ada = proyek sedang dihapus berantai → diizinkan.
create function app.jaga_rab_draf() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_proyek uuid := case when tg_op = 'DELETE' then old.proyek_id else new.proyek_id end;
  v_status text;
begin
  select status_rab into v_status from proyek where id = v_proyek for share;
  if found and v_status <> 'draf' then
    raise exception 'RAB sudah disahkan; buka kembali dulu untuk mengubah' using errcode = '55000';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function app.jaga_rab_draf() from public, anon, authenticated;

create trigger jaga_rab_draf before insert or update or delete on public.rab_item
  for each row execute function app.jaga_rab_draf();
create trigger jaga_rab_draf before insert or update or delete on public.rab_menu
  for each row execute function app.jaga_rab_draf();
create trigger jaga_rab_draf before insert or update or delete on public.rab_pengaturan
  for each row execute function app.jaga_rab_draf();

-- 2. Pengesahan: kunci proyek dulu, tolak AHSP tanpa komponen.
create or replace function public.sahkan_rab(p uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_kurang text;
begin
  if not (app.punya_jabatan(p, 'perencana') or app.tl_proyek(p)) then
    raise exception 'Hanya perencana proyek atau Team Leader yang bisa mengesahkan RAB' using errcode = '42501';
  end if;
  perform 1 from proyek where id = p for update;
  if not app.rab_terbuka(p) then
    raise exception 'RAB sudah disahkan';
  end if;
  if not exists (select 1 from rab_pengaturan where proyek_id = p) then
    raise exception 'Pilih daerah dan tahun harga dulu';
  end if;
  if not exists (select 1 from rab_item where proyek_id = p) then
    raise exception 'RAB masih kosong';
  end if;
  select string_agg(distinct a.kode, ', ' order by a.kode) into v_kurang
  from rab_item r join ahsp a on a.id = r.ahsp_id
  where r.proyek_id = p and not exists (select 1 from ahsp_komponen k where k.ahsp_id = a.id);
  if v_kurang is not null then
    raise exception 'AHSP tanpa komponen: %', v_kurang;
  end if;
  select string_agg(distinct kode, ', ' order by kode) into v_kurang
  from v_rab_komponen where proyek_id = p and harga is null;
  if v_kurang is not null then
    raise exception 'Ada sumber daya tanpa harga dasar: %', v_kurang;
  end if;
  insert into rab_item_komponen (rab_item_id, sumber_daya_id, kode, nama, jenis, satuan, koefisien, harga)
  select rab_item_id, sumber_daya_id, kode, nama, jenis, satuan, koefisien, harga
  from v_rab_komponen where proyek_id = p;
  update proyek set status_rab = 'disahkan' where id = p;
end $$;

create or replace function public.buka_kembali_rab(p uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.tl_proyek(p) then
    raise exception 'Hanya Team Leader yang bisa membuka kembali RAB' using errcode = '42501';
  end if;
  perform 1 from proyek where id = p for update;
  delete from rab_item_komponen b using rab_item r where r.id = b.rab_item_id and r.proyek_id = p;
  update proyek set status_rab = 'draf' where id = p;
end $$;

-- 3. Impor AHSP: setiap AHSP wajib punya komponen.
create or replace function public.impor_ahsp(p jsonb) returns int
language plpgsql security invoker set search_path = public as $$
declare
  a jsonb;
  k jsonb;
  v_id uuid;
  v_sd uuid;
  n int := 0;
begin
  for a in select * from jsonb_array_elements(p) loop
    if jsonb_array_length(coalesce(a -> 'komponen', '[]'::jsonb)) = 0 then
      raise exception 'AHSP % tidak punya komponen', a ->> 'kode';
    end if;
    insert into ahsp (kantor_id, kode, uraian, satuan)
    values (app.kantor_saya(), a ->> 'kode', a ->> 'uraian', a ->> 'satuan')
    on conflict (kantor_id, kode) do update set uraian = excluded.uraian, satuan = excluded.satuan
    returning id into v_id;
    delete from ahsp_komponen where ahsp_id = v_id;
    for k in select * from jsonb_array_elements(a -> 'komponen') loop
      select id into v_sd from sumber_daya where kantor_id = app.kantor_saya() and kode = k ->> 'kode_sumber_daya';
      if v_sd is null then
        raise exception 'Kode sumber daya % tidak ada di pustaka (AHSP %)', k ->> 'kode_sumber_daya', a ->> 'kode';
      end if;
      insert into ahsp_komponen (ahsp_id, sumber_daya_id, koefisien) values (v_id, v_sd, (k ->> 'koefisien')::numeric);
    end loop;
    n := n + 1;
  end loop;
  return n;
end $$;

-- 4. Tukar urutan dua menu (satu proyek) atau dua baris (satu menu) dalam satu transaksi. RLS tetap berlaku (invoker).
create function public.tukar_urutan(tabel text, a uuid, b uuid) returns void
language plpgsql security invoker set search_path = public as $$
declare
  ua int; ub int; ka uuid; kb uuid; n int;
begin
  if tabel = 'rab_menu' then
    select urutan, proyek_id into ua, ka from rab_menu where id = a;
    select urutan, proyek_id into ub, kb from rab_menu where id = b;
  elsif tabel = 'rab_item' then
    select urutan, menu_id into ua, ka from rab_item where id = a;
    select urutan, menu_id into ub, kb from rab_item where id = b;
  else
    raise exception 'Tabel tidak dikenal: %', tabel;
  end if;
  if ka is null or kb is null then
    raise exception 'Baris tidak ditemukan atau Anda tidak berhak' using errcode = '42501';
  end if;
  if ka <> kb then
    raise exception 'Kedua baris tidak dalam kelompok yang sama';
  end if;
  if tabel = 'rab_menu' then
    update rab_menu set urutan = case when id = a then ub else ua end where id in (a, b);
  else
    update rab_item set urutan = case when id = a then ub else ua end where id in (a, b);
  end if;
  get diagnostics n = row_count;
  if n <> 2 then
    raise exception 'Baris tidak ditemukan atau Anda tidak berhak' using errcode = '42501';
  end if;
end $$;
revoke all on function public.tukar_urutan(text, uuid, uuid) from public, anon;
grant execute on function public.tukar_urutan(text, uuid, uuid) to authenticated;
