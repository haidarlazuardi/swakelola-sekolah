-- Impor pustaka berbasis himpunan (satu pernyataan per tabel, bukan satu per baris).
-- Versi per baris memeriksa ulang kebijakan RLS (subkueri seluruh pustaka kantor) di setiap INSERT,
-- sehingga pustaka sebesar SE Bina Konstruksi 30/2025 (±2.300 AHSP, ±13.500 komponen) melewati
-- batas 8 detik per permintaan di Supabase. Perilaku sama: semua-atau-tidak-sama-sekali,
-- galat yang sama, AHSP/komponen yang tidak berubah tidak ditulis ulang (riwayat bersih).
-- Catatan: sumber_daya → harga_dasar dan ahsp → ahsp_komponen sengaja dua pernyataan terpisah,
-- karena cek RLS tabel anak tidak melihat baris induk yang disisipkan di pernyataan yang sama.

create or replace function public.impor_sumber_daya(p jsonb, p_daerah text, p_tahun int) returns int
language plpgsql security invoker set search_path = public as $$
declare
  v_kantor uuid := app.kantor_saya();
  n int;
begin
  insert into sumber_daya (kantor_id, kode, nama, jenis, satuan)
  select v_kantor, e ->> 'kode', e ->> 'nama', e ->> 'jenis', e ->> 'satuan'
  from jsonb_array_elements(p) e
  on conflict (kantor_id, kode) do update set nama = excluded.nama, jenis = excluded.jenis, satuan = excluded.satuan
  where sumber_daya.nama is distinct from excluded.nama
     or sumber_daya.jenis is distinct from excluded.jenis
     or sumber_daya.satuan is distinct from excluded.satuan;

  insert into harga_dasar (sumber_daya_id, daerah, tahun, harga)
  select s.id, p_daerah, p_tahun, (e ->> 'harga')::bigint
  from jsonb_array_elements(p) e
  join sumber_daya s on s.kantor_id = v_kantor and s.kode = e ->> 'kode'
  on conflict (sumber_daya_id, daerah, tahun) do update set harga = excluded.harga
  where harga_dasar.harga is distinct from excluded.harga;

  select count(*) into n from jsonb_array_elements(p);
  return n;
end $$;

create or replace function public.impor_ahsp(p jsonb) returns int
language plpgsql security invoker set search_path = public as $$
declare
  v_kantor uuid := app.kantor_saya();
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

  select k ->> 'kode_sumber_daya', a ->> 'kode' into v_sd, v_kode
  from jsonb_array_elements(p) a, jsonb_array_elements(a -> 'komponen') k
  where not exists (select 1 from sumber_daya s where s.kantor_id = v_kantor and s.kode = k ->> 'kode_sumber_daya')
  limit 1;
  if found then
    raise exception 'Kode sumber daya % tidak ada di pustaka (AHSP %)', v_sd, v_kode;
  end if;

  insert into ahsp (kantor_id, kode, uraian, satuan)
  select v_kantor, a ->> 'kode', a ->> 'uraian', a ->> 'satuan'
  from jsonb_array_elements(p) a
  on conflict (kantor_id, kode) do update set uraian = excluded.uraian, satuan = excluded.satuan
  where ahsp.uraian is distinct from excluded.uraian or ahsp.satuan is distinct from excluded.satuan;

  insert into ahsp_komponen (ahsp_id, sumber_daya_id, koefisien)
  select h.id, s.id, (k ->> 'koefisien')::numeric
  from jsonb_array_elements(p) a
  join ahsp h on h.kantor_id = v_kantor and h.kode = a ->> 'kode'
  cross join lateral jsonb_array_elements(a -> 'komponen') k
  join sumber_daya s on s.kantor_id = v_kantor and s.kode = k ->> 'kode_sumber_daya'
  on conflict (ahsp_id, sumber_daya_id) do update set koefisien = excluded.koefisien
  where ahsp_komponen.koefisien is distinct from excluded.koefisien;

  delete from ahsp_komponen ak
  using jsonb_array_elements(p) a, ahsp h
  where h.kantor_id = v_kantor and h.kode = a ->> 'kode' and ak.ahsp_id = h.id
    and not exists (
      select 1 from jsonb_array_elements(a -> 'komponen') k
      join sumber_daya s on s.kantor_id = v_kantor and s.kode = k ->> 'kode_sumber_daya'
      where s.id = ak.sumber_daya_id);

  select count(*) into n from jsonb_array_elements(p);
  return n;
end $$;
