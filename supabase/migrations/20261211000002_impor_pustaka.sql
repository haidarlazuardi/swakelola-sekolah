-- Impor pustaka dari Excel dalam satu transaksi: gagal satu = tidak ada yang tersimpan.
-- security invoker: RLS pemanggil berlaku (hanya yang boleh mengelola pustaka).

create function public.impor_sumber_daya(p jsonb, p_daerah text, p_tahun int) returns int
language plpgsql security invoker set search_path = public as $$
declare
  e jsonb;
  v_id uuid;
  n int := 0;
begin
  for e in select * from jsonb_array_elements(p) loop
    insert into sumber_daya (kantor_id, kode, nama, jenis, satuan)
    values (app.kantor_saya(), e ->> 'kode', e ->> 'nama', e ->> 'jenis', e ->> 'satuan')
    on conflict (kantor_id, kode) do update set nama = excluded.nama, jenis = excluded.jenis, satuan = excluded.satuan
    returning id into v_id;
    insert into harga_dasar (sumber_daya_id, daerah, tahun, harga)
    values (v_id, p_daerah, p_tahun, (e ->> 'harga')::bigint)
    on conflict (sumber_daya_id, daerah, tahun) do update set harga = excluded.harga;
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.impor_ahsp(p jsonb) returns int
language plpgsql security invoker set search_path = public as $$
declare
  a jsonb;
  k jsonb;
  v_id uuid;
  v_sd uuid;
  n int := 0;
begin
  for a in select * from jsonb_array_elements(p) loop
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

revoke all on function public.impor_sumber_daya(jsonb, text, int), public.impor_ahsp(jsonb) from public, anon;
grant execute on function public.impor_sumber_daya(jsonb, text, int), public.impor_ahsp(jsonb) to authenticated;
