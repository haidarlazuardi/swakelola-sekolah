-- Storage: grant eksplisit dan penyapu berkas yatim (berkas tanpa baris foto memakan kuota 1 GB tanpa terlihat).

grant execute on function app.boleh_unggah_foto(uuid) to authenticated;
revoke all on function public.pemakaian_storage() from public, anon;
grant execute on function public.pemakaian_storage() to authenticated;

-- Proyek masih ada? (definer: tidak terpengaruh RLS, supaya TL kantor lain tidak mengira proyek orang tidak ada)
create function app.proyek_ada(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from proyek where id = p)
$$;
revoke all on function app.proyek_ada(uuid) from public, anon;
grant execute on function app.proyek_ada(uuid) to authenticated;

-- TL juga boleh melihat dan menghapus berkas yang proyeknya sudah dihapus (hapus proyek tidak menghapus berkas Storage).
drop policy foto_obj_lihat on storage.objects;
create policy foto_obj_lihat on storage.objects for select to authenticated
  using (bucket_id = 'foto' and (
    app.proyek_dari_path(name) in (select app.proyek_terlihat())
    or ((select app.is_team_leader()) and not app.proyek_ada(app.proyek_dari_path(name)))
  ));
drop policy foto_obj_hapus on storage.objects;
create policy foto_obj_hapus on storage.objects for delete to authenticated
  using (bucket_id = 'foto' and (
    app.proyek_dari_path(name) in (select app.proyek_tl())
    or (owner_id = (select auth.uid())::text and app.proyek_dari_path(name) in (select app.proyek_unggah_foto()))
    or ((select app.is_team_leader()) and not app.proyek_ada(app.proyek_dari_path(name)))
  ));

-- Berkas di bucket foto yang tidak dirujuk baris foto mana pun dan berumur > 1 hari
-- (batas umur melindungi antrean yang berkasnya sudah terunggah tetapi barisnya belum tersimpan).
create function public.berkas_yatim(batas int default 200) returns table (name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not app.is_team_leader() then
    raise exception 'Hanya Team Leader yang bisa membersihkan berkas' using errcode = '42501';
  end if;
  return query
    select o.name from storage.objects o
    where o.bucket_id = 'foto'
      and o.created_at < now() - interval '1 day'
      and not exists (select 1 from foto f where f.path = o.name or f.path_thumb = o.name)
      and (
        not app.proyek_ada(app.proyek_dari_path(o.name))
        or app.proyek_dari_path(o.name) in (select app.proyek_tl())
      )
    order by o.created_at
    limit greatest(1, least(batas, 1000));
end $$;
revoke all on function public.berkas_yatim(int) from public, anon;
grant execute on function public.berkas_yatim(int) to authenticated;
