-- Total volume mingguan disimpan terpisah dari laporan harian. Hanya menambah: laporan harian yang ada tidak berubah,
-- dan aplikasi versi lama tetap berjalan (ia tidak membaca tabel ini).
create table public.volume_minggu (
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  rab_item_id uuid not null,
  mulai date not null,
  tanggal date not null,
  volume numeric(14, 4) not null check (volume >= 0),
  -- true = total dibagi ke laporan harian (item belum punya volume harian), jadi yang dihitung tetap hariannya
  dibagi boolean not null default false,
  diubah_pada timestamptz not null default now(),
  primary key (rab_item_id, mulai),
  constraint volume_minggu_tanggal check (tanggal between mulai and mulai + 6),
  -- Sama dengan harian_kegiatan: item yang punya realisasi tidak boleh terhapus diam-diam (NO ACTION supaya hapus proyek tetap jalan)
  foreign key (rab_item_id, proyek_id) references public.rab_item (id, proyek_id)
);
create index volume_minggu_fk_idx on public.volume_minggu (rab_item_id, proyek_id);
create index volume_minggu_proyek_idx on public.volume_minggu (proyek_id);
comment on table public.volume_minggu is 'Total volume per item per minggu dari halaman Isi mingguan; mengalahkan jumlah harian untuk progres dan cetak mingguan.';

alter table public.volume_minggu enable row level security;
grant select, insert, update, delete on public.volume_minggu to authenticated;
create policy volume_minggu_lihat on public.volume_minggu for select to authenticated using (proyek_id in (select app.proyek_terlihat()));
create policy volume_minggu_tambah on public.volume_minggu for insert to authenticated with check (proyek_id in (select app.proyek_unggah_foto()));
create policy volume_minggu_ubah on public.volume_minggu for update to authenticated
  using (proyek_id in (select app.proyek_unggah_foto())) with check (proyek_id in (select app.proyek_unggah_foto()));
create policy volume_minggu_hapus on public.volume_minggu for delete to authenticated using (proyek_id in (select app.proyek_unggah_foto()));
create trigger riwayat after insert or update or delete on public.volume_minggu
  for each row execute function app.catat_riwayat('rab_item_id,mulai');

-- Pekerjaan lapangan mulai = sudah ada laporan harian, total mingguan, MC 0%, atau CCO
create or replace function app.lapangan_mulai(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from laporan_harian where proyek_id = p)
    or exists (select 1 from volume_minggu where proyek_id = p)
    or exists (select 1 from mc0 where proyek_id = p)
    or exists (select 1 from cco where proyek_id = p)
$$;

-- Penjagaan sama dengan laporan harian (jaga_tanggal_harian)
create function app.jaga_volume_minggu() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_mulai date;
  v_status text;
begin
  new.diubah_pada := now();
  if auth.uid() is null then return new; end if;
  select tanggal_mulai, status_rab into v_mulai, v_status from proyek where id = new.proyek_id;
  if new.tanggal > (now() at time zone 'Asia/Jayapura')::date then
    raise exception 'Tanggal volume mingguan belum tiba' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' and v_mulai is not null and new.tanggal < v_mulai then
    raise exception 'Tanggal volume mingguan sebelum tanggal mulai proyek (%)', to_char(v_mulai, 'DD-MM-YYYY') using errcode = '22023';
  end if;
  if tg_op = 'INSERT' and v_status = 'draf' and not app.lapangan_mulai(new.proyek_id) then
    raise exception 'RAB belum dikunci, jadi volume mingguan belum bisa diisi' using errcode = '55000';
  end if;
  return new;
end $$;
revoke all on function app.jaga_volume_minggu() from public, anon, authenticated;
create trigger jaga_volume_minggu before insert or update on public.volume_minggu
  for each row execute function app.jaga_volume_minggu();

-- Simpan beberapa item sekaligus. volume null = hapus total (kembali ikut jumlah harian). Aman dikirim ulang dari antrean HP.
create function public.simpan_volume_minggu(p jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare
  v_proyek uuid := (p ->> 'proyek_id')::uuid;
  v_mulai date := (p ->> 'mulai')::date;
begin
  if not exists (select 1 from app.proyek_unggah_foto() x where x = v_proyek) then
    raise exception 'Hanya Pengawas atau Team Leader proyek ini yang bisa mengisi volume mingguan' using errcode = '42501';
  end if;
  -- Rentang yang bertumpuk (tanggal mulai proyek pernah diganti) ikut diganti supaya satu item tidak dihitung dua kali
  delete from volume_minggu v using jsonb_array_elements(coalesce(p -> 'isi', '[]')) e
  where v.proyek_id = v_proyek and v.rab_item_id = (e ->> 'rab_item_id')::uuid and v.mulai <> v_mulai
    and v.tanggal between v_mulai and v_mulai + 6;
  delete from volume_minggu v using jsonb_array_elements(coalesce(p -> 'isi', '[]')) e
  where v.proyek_id = v_proyek and v.rab_item_id = (e ->> 'rab_item_id')::uuid and v.mulai = v_mulai and e ->> 'volume' is null;
  insert into volume_minggu (proyek_id, rab_item_id, mulai, tanggal, volume, dibagi)
  select v_proyek, (e ->> 'rab_item_id')::uuid, v_mulai, (e ->> 'tanggal')::date, (e ->> 'volume')::numeric, coalesce((e ->> 'dibagi')::boolean, false)
  from jsonb_array_elements(coalesce(p -> 'isi', '[]')) e where e ->> 'volume' is not null
  on conflict (rab_item_id, mulai) do update set tanggal = excluded.tanggal, volume = excluded.volume, dibagi = excluded.dibagi;
end $$;
revoke all on function public.simpan_volume_minggu(jsonb) from public, anon;
grant execute on function public.simpan_volume_minggu(jsonb) to authenticated;
