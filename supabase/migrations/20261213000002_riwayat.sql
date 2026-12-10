-- Riwayat perubahan (spec §6): siapa, dengan jabatan apa, kapan, dan apa yang berubah.
-- jabatan_saat_input dicatat di sini (satu tempat) untuk semua tabel isian.
-- Tanpa FK ke proyek supaya riwayat tetap ada setelah proyek dihapus. Update hanya menyimpan kolom yang berubah (hemat ruang).

create table public.riwayat (
  id bigint generated always as identity primary key,
  kantor_id uuid,
  proyek_id uuid,
  tabel text not null,
  baris_id text not null,
  aksi text not null check (aksi in ('tambah', 'ubah', 'hapus')),
  oleh uuid,
  jabatan_saat_input text[] not null default '{}',
  data_lama jsonb,
  data_baru jsonb,
  pada timestamptz not null default now()
);
create index riwayat_proyek_idx on public.riwayat (proyek_id, pada desc);
create index riwayat_kantor_idx on public.riwayat (kantor_id, pada desc);
create index riwayat_baris_idx on public.riwayat (tabel, baris_id);

-- TG_ARGV[0] = kolom kunci dipisah koma (default 'id').
create function app.catat_riwayat() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_lama jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_baru jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_baris jsonb := coalesce(v_baru, v_lama);
  v_kunci text[] := string_to_array(coalesce(tg_argv[0], 'id'), ',');
  v_proyek uuid;
  v_kantor uuid;
  v_jabatan text[];
  v_uid uuid := auth.uid();
begin
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(n.key, n.value) into v_baru
    from jsonb_each(to_jsonb(new)) n
    where n.key <> 'diubah_pada' and n.value is distinct from v_lama -> n.key;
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
  -- Proyek sudah terhapus (hapus berantai): pakai kantor pengguna.
  v_kantor := coalesce(v_kantor, app.kantor_saya());

  if v_uid is not null then
    select coalesce(array_agg(distinct t.jabatan order by t.jabatan), '{}') into v_jabatan
    from penugasan t
    where t.pengguna_id = v_uid and (v_proyek is null or t.proyek_id = v_proyek);
    if app.is_team_leader() then
      v_jabatan := array_append(v_jabatan, 'team_leader');
    end if;
  end if;

  insert into riwayat (kantor_id, proyek_id, tabel, baris_id, aksi, oleh, jabatan_saat_input, data_lama, data_baru)
  values (
    v_kantor, v_proyek, tg_table_name,
    (select string_agg(v_baris ->> k, '|' order by i) from unnest(v_kunci) with ordinality u(k, i)),
    case tg_op when 'INSERT' then 'tambah' when 'UPDATE' then 'ubah' else 'hapus' end,
    v_uid, coalesce(v_jabatan, '{}'),
    case when tg_op = 'INSERT' then null else v_lama end,
    case when tg_op = 'DELETE' then null else v_baru end
  );
  return null;
end $$;
revoke all on function app.catat_riwayat() from public, anon, authenticated;

create trigger riwayat after insert or update or delete on public.proyek
  for each row execute function app.catat_riwayat('id');
create trigger riwayat after insert or update or delete on public.pejabat_proyek
  for each row execute function app.catat_riwayat('id');
create trigger riwayat after insert or update or delete on public.penugasan
  for each row execute function app.catat_riwayat('proyek_id,pengguna_id,jabatan');
create trigger riwayat after insert or update or delete on public.sumber_daya
  for each row execute function app.catat_riwayat('id');
create trigger riwayat after insert or update or delete on public.harga_dasar
  for each row execute function app.catat_riwayat('sumber_daya_id,daerah,tahun');
create trigger riwayat after insert or update or delete on public.ahsp
  for each row execute function app.catat_riwayat('id');
create trigger riwayat after insert or update or delete on public.ahsp_komponen
  for each row execute function app.catat_riwayat('ahsp_id,sumber_daya_id');
create trigger riwayat after insert or update or delete on public.rab_pengaturan
  for each row execute function app.catat_riwayat('proyek_id');
create trigger riwayat after insert or update or delete on public.rab_menu
  for each row execute function app.catat_riwayat('id');
create trigger riwayat after insert or update or delete on public.rab_item
  for each row execute function app.catat_riwayat('id');
create trigger riwayat after insert or update or delete on public.foto
  for each row execute function app.catat_riwayat('id');

alter table public.riwayat enable row level security;
create policy riwayat_lihat on public.riwayat for select to authenticated
  using (
    proyek_id in (select app.proyek_terlihat())
    or ((select app.is_team_leader()) and kantor_id = (select app.kantor_saya()))
    or (proyek_id is null and kantor_id = (select app.kantor_saya()))
  );
revoke all on public.riwayat from anon, authenticated;
grant select on public.riwayat to authenticated;
