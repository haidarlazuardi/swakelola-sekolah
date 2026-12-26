-- Mebeler boleh berharga ketik dengan satuan apa pun, dan biaya manajemen bisa berupa persen dari biaya fisik.
-- Hanya menambah satu kolom kosong; data yang sudah ada tidak berubah.
alter table public.rab_item add column persen_fisik numeric(6, 3)
  check (persen_fisik > 0 and persen_fisik <= 100),
  add constraint rab_item_persen_tanpa_ahsp check (persen_fisik is null or ahsp_id is null);
comment on column public.rab_item.persen_fisik is 'Biaya manajemen: harga = persen ini x biaya fisik. Selama draf dihitung aplikasi, dituliskan saat diminta dicek dan dikunci.';

-- Rumus yang sama dengan isiPersenFisik (persen-fisik-core.ts): biaya fisik = semua bangunan selain Management dan Mebeler,
-- tanpa baris persen; harga satuan dan jumlah tiap baris dibulatkan ke rupiah. Dipanggil sebelum koefisien dan harga dibekukan.
create function app.hitung_persen_fisik(p uuid) returns void
language plpgsql set search_path = public as $$
declare
  v_fisik numeric;
begin
  if not exists (select 1 from rab_item where proyek_id = p and persen_fisik is not null) then return; end if;
  select coalesce(sum(round(i.volume * coalesce(i.harga_manual, round(k.d * (1 + coalesce(a.overhead_persen, 0) / 100)), 0))), 0) into v_fisik
  from rab_item i
  join rab_menu m on m.id = i.menu_id
  left join ahsp a on a.id = i.ahsp_id
  left join lateral (select sum(v.koefisien * v.harga) d from v_rab_komponen v where v.proyek_id = p and v.rab_item_id = i.id) k on true
  where i.proyek_id = p and i.cco_item_id is null and i.persen_fisik is null and m.kategori not in ('management', 'perabot');
  update rab_item set harga_manual = round(persen_fisik * v_fisik / 100), volume = 1
  where proyek_id = p and persen_fisik is not null
    and (harga_manual, volume) is distinct from (round(persen_fisik * v_fisik / 100)::bigint, 1::numeric);
end $$;
revoke all on function app.hitung_persen_fisik(uuid) from public, anon, authenticated;

-- ---------- Simpan lembar RAB: persen ikut disimpan ----------
create or replace function public.simpan_lembar_rab(p uuid, data jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare
  x jsonb;
  v_id uuid;
begin
  if not app.boleh_ubah_rab(p) then
    raise exception 'Tidak tersimpan: RAB terkunci, sedang menunggu dicek, atau Anda tidak berhak' using errcode = '42501';
  end if;
  for x in select * from jsonb_array_elements(coalesce(data -> 'menu', '[]')) loop
    v_id := (x ->> 'id')::uuid;
    if coalesce((x ->> 'baru')::boolean, false) then
      insert into rab_menu (id, proyek_id, urutan, kategori, nama, jumlah, satuan, judul_draf)
      values (v_id, p, (x ->> 'urutan')::int, x ->> 'kategori', x ->> 'nama', (x ->> 'jumlah')::int, x ->> 'satuan',
        array(select jsonb_array_elements_text(coalesce(x -> 'judul_draf', '[]'))));
    else
      update rab_menu m set
        urutan = case when x ? 'urutan' then (x ->> 'urutan')::int else m.urutan end,
        kategori = case when x ? 'kategori' then x ->> 'kategori' else m.kategori end,
        nama = case when x ? 'nama' then x ->> 'nama' else m.nama end,
        jumlah = case when x ? 'jumlah' then (x ->> 'jumlah')::int else m.jumlah end,
        satuan = case when x ? 'satuan' then x ->> 'satuan' else m.satuan end,
        judul_draf = case when x ? 'judul_draf' then array(select jsonb_array_elements_text(x -> 'judul_draf')) else m.judul_draf end
      where m.id = v_id and m.proyek_id = p;
      if not found then raise exception 'Bangunan sudah dihapus pengguna lain. Muat ulang halaman.' using errcode = 'P0002'; end if;
    end if;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(data -> 'item', '[]')) loop
    v_id := (x ->> 'id')::uuid;
    if coalesce((x ->> 'baru')::boolean, false) then
      insert into rab_item (id, proyek_id, menu_id, urutan, kelompok, uraian, satuan, volume, ahsp_id, harga_manual, tkdn_persen, persen_fisik)
      values (v_id, p, (x ->> 'menu_id')::uuid, (x ->> 'urutan')::int, coalesce(x ->> 'kelompok', ''), x ->> 'uraian', x ->> 'satuan',
        (x ->> 'volume')::numeric, (x ->> 'ahsp_id')::uuid, (x ->> 'harga_manual')::bigint, (x ->> 'tkdn_persen')::numeric, (x ->> 'persen_fisik')::numeric);
    else
      update rab_item i set
        menu_id = case when x ? 'menu_id' then (x ->> 'menu_id')::uuid else i.menu_id end,
        urutan = case when x ? 'urutan' then (x ->> 'urutan')::int else i.urutan end,
        kelompok = case when x ? 'kelompok' then x ->> 'kelompok' else i.kelompok end,
        uraian = case when x ? 'uraian' then x ->> 'uraian' else i.uraian end,
        satuan = case when x ? 'satuan' then x ->> 'satuan' else i.satuan end,
        volume = case when x ? 'volume' then (x ->> 'volume')::numeric else i.volume end,
        ahsp_id = case when x ? 'ahsp_id' then (x ->> 'ahsp_id')::uuid else i.ahsp_id end,
        harga_manual = case when x ? 'harga_manual' then (x ->> 'harga_manual')::bigint else i.harga_manual end,
        tkdn_persen = case when x ? 'tkdn_persen' then (x ->> 'tkdn_persen')::numeric else i.tkdn_persen end,
        -- Memilih analisa selalu melepas persennya, juga dari aplikasi versi lama yang belum mengenal kolom ini
        persen_fisik = case when x ? 'persen_fisik' then (x ->> 'persen_fisik')::numeric when (x ->> 'ahsp_id') is not null then null else i.persen_fisik end
      where i.id = v_id and i.proyek_id = p;
      if not found then raise exception 'Baris sudah dihapus pengguna lain. Muat ulang halaman.' using errcode = 'P0002'; end if;
    end if;
  end loop;
  delete from rab_item i where i.proyek_id = p and i.id in (select t::uuid from jsonb_array_elements_text(coalesce(data -> 'hapus_item', '[]')) t);
  if exists (select 1 from rab_item i where i.proyek_id = p and i.menu_id in (select t::uuid from jsonb_array_elements_text(coalesce(data -> 'hapus_menu', '[]')) t)) then
    raise exception 'Ada pekerjaan baru dari pengguna lain di bangunan ini. Muat ulang halaman.' using errcode = '40001';
  end if;
  delete from rab_menu m where m.proyek_id = p and m.id in (select t::uuid from jsonb_array_elements_text(coalesce(data -> 'hapus_menu', '[]')) t);
end $$;

-- ---------- Minta dicek ----------
create or replace function public.ajukan_rab(p uuid, p_nilai bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_n int;
  v_kurang text;
begin
  if not (app.punya_jabatan(p, 'perencana') or app.tl_proyek(p)) then
    raise exception 'Hanya perencana proyek atau Team Leader yang bisa meminta RAB dicek' using errcode = '42501';
  end if;
  perform 1 from proyek where id = p for update;
  if not app.rab_bisa_diisi(p) then
    raise exception 'RAB sudah menunggu dicek atau terkunci' using errcode = '55000';
  end if;
  if coalesce(p_nilai, -1) < 0 then
    raise exception 'Nilai kontrak tidak boleh negatif';
  end if;
  if not exists (select 1 from rab_pengaturan where proyek_id = p) then
    raise exception 'Pilih daerah dan tahun harga dulu';
  end if;
  if not exists (select 1 from rab_item where proyek_id = p) then
    raise exception 'RAB masih kosong';
  end if;
  -- Harga satuan dari analisa; yang boleh diketik hanya lumpsum dan isi bangunan Mebeler, dan biaya persen dihitung sendiri.
  -- Pasangannya tanpaAnalisa (lembar-core.ts).
  select count(*) into v_n from rab_item i join rab_menu m on m.id = i.menu_id
  where i.proyek_id = p and i.cco_item_id is null and i.ahsp_id is null and i.persen_fisik is null
    and not ((app.satuan_lumpsum(i.satuan) or m.kategori = 'perabot') and i.harga_manual > 0);
  if v_n > 0 then
    raise exception '% pekerjaan belum punya analisa', v_n;
  end if;
  select string_agg(distinct kode, ', ' order by kode) into v_kurang from v_rab_komponen where proyek_id = p and harga is null;
  if v_kurang is not null then
    raise exception 'Ada sumber daya tanpa harga dasar: %', v_kurang;
  end if;
  perform app.hitung_persen_fisik(p);
  update proyek set rab_diajukan_pada = now(), rab_diajukan_oleh = auth.uid(), rab_catatan = null, nilai_bantuan = p_nilai where id = p;
end $$;

-- ---------- Kunci ----------
create or replace function public.sahkan_rab(p uuid, p_nilai bigint default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_kurang text;
begin
  if not (app.punya_jabatan(p, 'pengawas') or app.punya_jabatan(p, 'perencana') or app.tl_proyek(p)) then
    raise exception 'Hanya pengawas, perencana proyek, atau Team Leader yang bisa mengunci RAB' using errcode = '42501';
  end if;
  perform 1 from proyek where id = p for update;
  if not app.rab_terbuka(p) then
    raise exception 'RAB sudah dikunci';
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
  update proyek set rab_diajukan_pada = null, rab_diajukan_oleh = null, rab_catatan = null where id = p;
  -- Sesudah status menunggu dilepas, karena isi RAB tidak bisa diubah selama menunggu dicek
  perform app.hitung_persen_fisik(p);
  insert into rab_item_komponen (rab_item_id, sumber_daya_id, kode, nama, jenis, satuan, koefisien, harga, tkdn_persen)
  select rab_item_id, sumber_daya_id, kode, nama, jenis, satuan, koefisien, harga, tkdn_persen
  from v_rab_komponen where proyek_id = p;
  update rab_item r set overhead_persen = a.overhead_persen
  from ahsp a where a.id = r.ahsp_id and r.proyek_id = p and r.overhead_persen is distinct from a.overhead_persen;
  update proyek set status_rab = 'disahkan',
    nilai_bantuan = case when coalesce(p_nilai, 0) > 0 then p_nilai else nilai_bantuan end
  where id = p;
end $$;
