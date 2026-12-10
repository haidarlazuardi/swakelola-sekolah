-- Impor RAB dari Excel dalam satu transaksi (gagal satu = tidak ada yang tersimpan). RLS pemanggil berlaku.
create function public.impor_rab(p uuid, data jsonb) returns int
language plpgsql security invoker set search_path = public as $$
declare
  m jsonb;
  i jsonb;
  v_menu uuid[] := '{}';
  v_id uuid;
  v_ahsp uuid;
  v_kantor uuid;
  v_urutan int;
  n int := 0;
begin
  if exists (select 1 from rab_menu where proyek_id = p) then
    raise exception 'Kosongkan RAB dulu sebelum impor';
  end if;
  select kantor_id into v_kantor from proyek where id = p;
  if v_kantor is null then
    raise exception 'Proyek tidak ditemukan' using errcode = '42501';
  end if;
  for m in select * from jsonb_array_elements(data -> 'menu') loop
    insert into rab_menu (proyek_id, urutan, kategori, nama, jumlah, satuan)
    values (p, coalesce(array_length(v_menu, 1), 0) + 1, m ->> 'kategori', m ->> 'nama', (m ->> 'jumlah')::int, m ->> 'satuan')
    returning id into v_id;
    v_menu := v_menu || v_id;
  end loop;
  for i in select * from jsonb_array_elements(data -> 'item') loop
    v_ahsp := null;
    if i ->> 'kode_ahsp' is not null then
      select id into v_ahsp from ahsp where kantor_id = v_kantor and kode = i ->> 'kode_ahsp';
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

revoke all on function public.impor_rab(uuid, jsonb) from public, anon;
grant execute on function public.impor_rab(uuid, jsonb) to authenticated;
