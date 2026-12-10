-- Perapian skema: indeks FK, RLS berbasis himpunan (fungsi hak dihitung sekali per kueri, bukan per baris),
-- check daerah/tahun, kolom dibuat_pada, dan penjaga kolom pencatat.

-- 1. Indeks untuk setiap foreign key (JOIN, cascade, dan cek FK saat hapus tidak lagi memindai seluruh tabel).
create index pengguna_kantor_idx on public.pengguna (kantor_id);
create index proyek_dibuat_oleh_idx on public.proyek (dibuat_oleh);
create index penugasan_dibuat_oleh_idx on public.penugasan (dibuat_oleh);
create index sumber_daya_dibuat_oleh_idx on public.sumber_daya (dibuat_oleh);
create index ahsp_dibuat_oleh_idx on public.ahsp (dibuat_oleh);
create index ahsp_komponen_sumber_daya_idx on public.ahsp_komponen (sumber_daya_id);
create index harga_dasar_daerah_tahun_idx on public.harga_dasar (daerah, tahun);
create index rab_menu_proyek_urutan_idx on public.rab_menu (proyek_id, urutan);
create index rab_menu_dibuat_oleh_idx on public.rab_menu (dibuat_oleh);
drop index if exists public.rab_item_proyek_id_idx;
create index rab_item_proyek_urutan_idx on public.rab_item (proyek_id, urutan);
create index rab_item_menu_idx on public.rab_item (menu_id, proyek_id);
create index rab_item_ahsp_idx on public.rab_item (ahsp_id);
create index rab_item_dibuat_oleh_idx on public.rab_item (dibuat_oleh);
create index foto_menu_idx on public.foto (menu_id, proyek_id);
create index foto_item_idx on public.foto (rab_item_id, proyek_id);
create index foto_dibuat_oleh_idx on public.foto (dibuat_oleh);

-- 2. Check data.
alter table public.harga_dasar
  add constraint harga_dasar_daerah_rapi check (daerah = btrim(daerah) and daerah <> ''),
  add constraint harga_dasar_tahun_wajar check (tahun between 2000 and 2100);
alter table public.rab_pengaturan
  add constraint rab_pengaturan_daerah_rapi check (daerah = btrim(daerah) and daerah <> ''),
  add constraint rab_pengaturan_tahun_wajar check (tahun between 2000 and 2100);
alter table public.proyek add constraint proyek_tahun_wajar check (tahun_anggaran between 2000 and 2100);

-- 3. Waktu buat untuk tabel isian RAB (spec §6).
alter table public.rab_menu add column dibuat_pada timestamptz not null default now();
alter table public.rab_item add column dibuat_pada timestamptz not null default now();

-- 4. Pencatat (siapa & kapan membuat) tidak bisa diubah lewat update.
create function app.jaga_pencatat() returns trigger
language plpgsql set search_path = public as $$
begin
  new.dibuat_oleh := old.dibuat_oleh;
  new.dibuat_pada := old.dibuat_pada;
  return new;
end $$;
create trigger jaga_pencatat before update on public.proyek for each row execute function app.jaga_pencatat();
create trigger jaga_pencatat before update on public.sumber_daya for each row execute function app.jaga_pencatat();
create trigger jaga_pencatat before update on public.ahsp for each row execute function app.jaga_pencatat();
create trigger jaga_pencatat before update on public.rab_menu for each row execute function app.jaga_pencatat();
create trigger jaga_pencatat before update on public.rab_item for each row execute function app.jaga_pencatat();
create trigger jaga_pencatat before update on public.penugasan for each row execute function app.jaga_pencatat();

-- 5. Himpunan proyek untuk RLS. Dipanggil sebagai `proyek_id in (select app.x())` sehingga dihitung sekali per kueri.
create function app.proyek_terlihat() returns setof uuid
language sql stable security definer set search_path = public as $$
  select pr.id from public.proyek pr
  where app.is_team_leader() and pr.kantor_id = app.kantor_saya()
  union
  select t.proyek_id from public.penugasan t
  join public.pengguna u on u.id = t.pengguna_id
  where t.pengguna_id = auth.uid() and u.aktif
$$;

create function app.proyek_tl() returns setof uuid
language sql stable security definer set search_path = public as $$
  select pr.id from public.proyek pr where app.is_team_leader() and pr.kantor_id = app.kantor_saya()
$$;

create function app.proyek_berjabatan(j text) returns setof uuid
language sql stable security definer set search_path = public as $$
  select t.proyek_id from public.penugasan t
  join public.pengguna u on u.id = t.pengguna_id
  where t.pengguna_id = auth.uid() and t.jabatan = j and u.aktif
$$;

-- Proyek tempat pengguna punya jabatan apa pun.
create function app.proyek_anggota() returns setof uuid
language sql stable security definer set search_path = public as $$
  select t.proyek_id from public.penugasan t
  join public.pengguna u on u.id = t.pengguna_id
  where t.pengguna_id = auth.uid() and u.aktif
$$;

-- Perencana proyek atau TL, dan RAB masih draf.
create function app.proyek_ubah_rab() returns setof uuid
language sql stable security definer set search_path = public as $$
  select pr.id from public.proyek pr
  where pr.status_rab = 'draf'
    and (pr.id in (select app.proyek_tl()) or pr.id in (select app.proyek_berjabatan('perencana')))
$$;

-- Pengawas proyek atau TL.
create function app.proyek_unggah_foto() returns setof uuid
language sql stable security definer set search_path = public as $$
  select app.proyek_tl() union select app.proyek_berjabatan('pengawas')
$$;

revoke all on function app.proyek_anggota(), app.proyek_terlihat(), app.proyek_tl(), app.proyek_berjabatan(text), app.proyek_ubah_rab(),
  app.proyek_unggah_foto(), app.jaga_pencatat() from public, anon;
grant execute on function app.proyek_anggota(), app.proyek_terlihat(), app.proyek_tl(), app.proyek_berjabatan(text), app.proyek_ubah_rab(),
  app.proyek_unggah_foto() to authenticated;

-- 6. Tulis ulang kebijakan RLS ke bentuk himpunan. Perilaku hak tidak berubah (dijaga tes RLS yang ada).
drop policy kantor_lihat on public.kantor;
create policy kantor_lihat on public.kantor for select to authenticated using (id = (select app.kantor_saya()));

drop policy pengguna_lihat on public.pengguna;
create policy pengguna_lihat on public.pengguna for select to authenticated
  using (kantor_id = (select app.kantor_saya()) or id = (select auth.uid()));
drop policy pengguna_ubah_tl on public.pengguna;
create policy pengguna_ubah_tl on public.pengguna for update to authenticated
  using ((select app.is_team_leader()) and kantor_id = (select app.kantor_saya()))
  with check (kantor_id = (select app.kantor_saya()));

drop policy proyek_lihat on public.proyek;
drop policy proyek_tambah on public.proyek;
drop policy proyek_ubah on public.proyek;
drop policy proyek_hapus on public.proyek;
-- Untuk tabel proyek sendiri syarat TL ditulis per kolom: baris yang baru disisipkan (insert … returning)
-- belum ada di himpunan yang dihitung di awal perintah.
create policy proyek_lihat on public.proyek for select to authenticated
  using (((select app.is_team_leader()) and kantor_id = (select app.kantor_saya())) or id in (select app.proyek_anggota()));
create policy proyek_tambah on public.proyek for insert to authenticated
  with check ((select app.is_team_leader()) and kantor_id = (select app.kantor_saya()));
create policy proyek_ubah on public.proyek for update to authenticated
  using (id in (select app.proyek_tl())) with check (kantor_id = (select app.kantor_saya()));
create policy proyek_hapus on public.proyek for delete to authenticated using (id in (select app.proyek_tl()));

drop policy pejabat_lihat on public.pejabat_proyek;
drop policy pejabat_tambah on public.pejabat_proyek;
drop policy pejabat_ubah on public.pejabat_proyek;
drop policy pejabat_hapus on public.pejabat_proyek;
create policy pejabat_lihat on public.pejabat_proyek for select to authenticated using (proyek_id in (select app.proyek_terlihat()));
create policy pejabat_tambah on public.pejabat_proyek for insert to authenticated with check (proyek_id in (select app.proyek_tl()));
create policy pejabat_ubah on public.pejabat_proyek for update to authenticated
  using (proyek_id in (select app.proyek_tl())) with check (proyek_id in (select app.proyek_tl()));
create policy pejabat_hapus on public.pejabat_proyek for delete to authenticated using (proyek_id in (select app.proyek_tl()));

drop policy penugasan_lihat on public.penugasan;
drop policy penugasan_tambah on public.penugasan;
drop policy penugasan_hapus on public.penugasan;
create policy penugasan_lihat on public.penugasan for select to authenticated using (proyek_id in (select app.proyek_terlihat()));
create policy penugasan_tambah on public.penugasan for insert to authenticated
  with check (
    proyek_id in (select app.proyek_tl())
    and pengguna_id in (select u.id from public.pengguna u where u.kantor_id = (select app.kantor_saya()))
  );
create policy penugasan_hapus on public.penugasan for delete to authenticated using (proyek_id in (select app.proyek_tl()));

drop policy sd_lihat on public.sumber_daya;
drop policy sd_tulis on public.sumber_daya;
create policy sd_lihat on public.sumber_daya for select to authenticated using (kantor_id = (select app.kantor_saya()));
create policy sd_tulis on public.sumber_daya for all to authenticated
  using (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()))
  with check (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()));

drop policy hd_lihat on public.harga_dasar;
drop policy hd_tulis on public.harga_dasar;
create policy hd_lihat on public.harga_dasar for select to authenticated
  using (sumber_daya_id in (select s.id from public.sumber_daya s where s.kantor_id = (select app.kantor_saya())));
create policy hd_tulis on public.harga_dasar for all to authenticated
  using ((select app.boleh_kelola_pustaka())
    and sumber_daya_id in (select s.id from public.sumber_daya s where s.kantor_id = (select app.kantor_saya())))
  with check ((select app.boleh_kelola_pustaka())
    and sumber_daya_id in (select s.id from public.sumber_daya s where s.kantor_id = (select app.kantor_saya())));

drop policy ahsp_lihat on public.ahsp;
drop policy ahsp_tulis on public.ahsp;
create policy ahsp_lihat on public.ahsp for select to authenticated using (kantor_id = (select app.kantor_saya()));
create policy ahsp_tulis on public.ahsp for all to authenticated
  using (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()))
  with check (kantor_id = (select app.kantor_saya()) and (select app.boleh_kelola_pustaka()));

drop policy ak_lihat on public.ahsp_komponen;
drop policy ak_tulis on public.ahsp_komponen;
create policy ak_lihat on public.ahsp_komponen for select to authenticated
  using (ahsp_id in (select a.id from public.ahsp a where a.kantor_id = (select app.kantor_saya())));
create policy ak_tulis on public.ahsp_komponen for all to authenticated
  using ((select app.boleh_kelola_pustaka())
    and ahsp_id in (select a.id from public.ahsp a where a.kantor_id = (select app.kantor_saya())))
  with check ((select app.boleh_kelola_pustaka())
    and ahsp_id in (select a.id from public.ahsp a where a.kantor_id = (select app.kantor_saya()))
    and sumber_daya_id in (select s.id from public.sumber_daya s where s.kantor_id = (select app.kantor_saya())));

drop policy rp_lihat on public.rab_pengaturan;
drop policy rp_tulis on public.rab_pengaturan;
create policy rp_lihat on public.rab_pengaturan for select to authenticated using (proyek_id in (select app.proyek_terlihat()));
create policy rp_tulis on public.rab_pengaturan for all to authenticated
  using (proyek_id in (select app.proyek_ubah_rab())) with check (proyek_id in (select app.proyek_ubah_rab()));

drop policy rm_lihat on public.rab_menu;
drop policy rm_tulis on public.rab_menu;
create policy rm_lihat on public.rab_menu for select to authenticated using (proyek_id in (select app.proyek_terlihat()));
create policy rm_tulis on public.rab_menu for all to authenticated
  using (proyek_id in (select app.proyek_ubah_rab())) with check (proyek_id in (select app.proyek_ubah_rab()));

drop policy ri_lihat on public.rab_item;
drop policy ri_tulis on public.rab_item;
create policy ri_lihat on public.rab_item for select to authenticated using (proyek_id in (select app.proyek_terlihat()));
create policy ri_tulis on public.rab_item for all to authenticated
  using (proyek_id in (select app.proyek_ubah_rab()))
  with check (proyek_id in (select app.proyek_ubah_rab()) and app.ahsp_sekantor_proyek(ahsp_id, proyek_id));

drop policy rik_lihat on public.rab_item_komponen;
create policy rik_lihat on public.rab_item_komponen for select to authenticated
  using (rab_item_id in (select r.id from public.rab_item r where r.proyek_id in (select app.proyek_terlihat())));

drop policy foto_lihat on public.foto;
drop policy foto_tambah on public.foto;
drop policy foto_ubah on public.foto;
drop policy foto_hapus on public.foto;
create policy foto_lihat on public.foto for select to authenticated using (proyek_id in (select app.proyek_terlihat()));
create policy foto_tambah on public.foto for insert to authenticated
  with check (proyek_id in (select app.proyek_unggah_foto()) and dibuat_oleh = (select auth.uid()));
create policy foto_ubah on public.foto for update to authenticated
  using (proyek_id in (select app.proyek_unggah_foto())) with check (proyek_id in (select app.proyek_unggah_foto()));
create policy foto_hapus on public.foto for delete to authenticated
  using (proyek_id in (select app.proyek_tl())
    or (dibuat_oleh = (select auth.uid()) and proyek_id in (select app.proyek_unggah_foto())));

drop policy foto_obj_lihat on storage.objects;
drop policy foto_obj_tambah on storage.objects;
drop policy foto_obj_ubah on storage.objects;
drop policy foto_obj_hapus on storage.objects;
create policy foto_obj_lihat on storage.objects for select to authenticated
  using (bucket_id = 'foto' and app.proyek_dari_path(name) in (select app.proyek_terlihat()));
create policy foto_obj_tambah on storage.objects for insert to authenticated
  with check (bucket_id = 'foto' and app.proyek_dari_path(name) in (select app.proyek_unggah_foto()));
create policy foto_obj_ubah on storage.objects for update to authenticated
  using (bucket_id = 'foto' and owner_id = (select auth.uid())::text and app.proyek_dari_path(name) in (select app.proyek_unggah_foto()))
  with check (bucket_id = 'foto' and owner_id = (select auth.uid())::text and app.proyek_dari_path(name) in (select app.proyek_unggah_foto()));
create policy foto_obj_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'foto' and (
    app.proyek_dari_path(name) in (select app.proyek_tl())
    or (owner_id = (select auth.uid())::text and app.proyek_dari_path(name) in (select app.proyek_unggah_foto()))
  ));
