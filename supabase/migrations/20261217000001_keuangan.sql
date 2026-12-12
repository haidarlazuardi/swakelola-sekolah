-- Tahap 5: keuangan. Semua buku resmi (BKU, kas tunai, bank, pajak) DIHITUNG dari transaksi + pajak,
-- tidak disimpan terpisah, sehingga tidak bisa berbeda dari sumbernya. Penulis: Admin proyek atau TL.
-- Pengeluaran aktual & plafon pelaksana hanya terlihat oleh Admin dan TL (spec §7).

create function app.proyek_admin() returns setof uuid
language sql stable security definer set search_path = public as $$
  select app.proyek_tl() union select app.proyek_berjabatan('admin')
$$;
revoke all on function app.proyek_admin() from public, anon;
grant execute on function app.proyek_admin() to authenticated;

-- ---------- Transaksi (sumber semua buku resmi) ----------
create table public.transaksi (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  tanggal date not null,
  uraian text not null check (btrim(uraian) <> ''),
  -- masuk = dana diterima; keluar = belanja; pindah = pindah buku antar kas (mis. tarik tunai dari bank)
  jenis text not null check (jenis in ('masuk', 'keluar', 'pindah')),
  kas text not null check (kas in ('tunai', 'bank')),
  ke_kas text check (ke_kas in ('tunai', 'bank')),
  kategori text not null check (kategori in ('dana_masuk', 'bahan', 'upah', 'alat', 'transport', 'operasional', 'pindah_buku', 'lainnya')),
  nominal bigint not null check (nominal > 0),
  penerima text not null default '',
  nomor_bukti text not null default '',
  dibuat_oleh uuid references public.pengguna (id) default auth.uid(),
  dibuat_pada timestamptz not null default now(),
  unique (id, proyek_id),
  constraint transaksi_pindah check ((jenis = 'pindah') = (ke_kas is not null) and (ke_kas is null or ke_kas <> kas))
);
create index transaksi_proyek_idx on public.transaksi (proyek_id, tanggal);
create index transaksi_dibuat_oleh_idx on public.transaksi (dibuat_oleh);

create table public.transaksi_pajak (
  id uuid primary key default gen_random_uuid(),
  transaksi_id uuid not null,
  proyek_id uuid not null,
  jenis text not null check (jenis in ('ppn', 'pph21', 'pph22', 'pph23', 'pph4_2')),
  nominal bigint not null check (nominal > 0),
  -- tanggal setor ke kas negara; kosong = masih dipungut/belum disetor
  disetor_pada date,
  foreign key (transaksi_id, proyek_id) references public.transaksi (id, proyek_id) on delete cascade,
  unique (transaksi_id, jenis)
);
create index transaksi_pajak_fk_idx on public.transaksi_pajak (transaksi_id, proyek_id);
create index transaksi_pajak_proyek_idx on public.transaksi_pajak (proyek_id);

-- ---------- Upah & HOK ----------
create table public.pekerja (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  nama text not null check (btrim(nama) <> ''),
  jenis text not null check (jenis in ('pekerja', 'tukang', 'kepala_tukang', 'mandor')),
  upah_harian bigint not null check (upah_harian >= 0),
  unique (id, proyek_id)
);
create index pekerja_proyek_idx on public.pekerja (proyek_id);

create table public.hari_kerja (
  pekerja_id uuid not null,
  proyek_id uuid not null,
  tanggal date not null,
  hari numeric(3, 1) not null check (hari > 0 and hari <= 1.5),
  primary key (pekerja_id, tanggal),
  foreign key (pekerja_id, proyek_id) references public.pekerja (id, proyek_id) on delete cascade
);
create index hari_kerja_fk_idx on public.hari_kerja (pekerja_id, proyek_id);
create index hari_kerja_proyek_idx on public.hari_kerja (proyek_id, tanggal);

-- ---------- Buku material ----------
create table public.material_mutasi (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  tanggal date not null,
  nama text not null check (btrim(nama) <> ''),
  satuan text not null,
  jenis text not null check (jenis in ('masuk', 'keluar')),
  volume numeric(14, 4) not null check (volume > 0),
  keterangan text not null default ''
);
create index material_mutasi_proyek_idx on public.material_mutasi (proyek_id, tanggal);

-- ---------- Transport P2SP ----------
create table public.transport (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  tanggal date not null,
  kegiatan text not null check (btrim(kegiatan) <> ''),
  nominal_per_orang bigint not null check (nominal_per_orang > 0),
  unique (id, proyek_id)
);
create index transport_proyek_idx on public.transport (proyek_id);

create table public.transport_penerima (
  id uuid primary key default gen_random_uuid(),
  transport_id uuid not null,
  proyek_id uuid not null,
  nama text not null check (btrim(nama) <> ''),
  jabatan text not null default '',
  foreign key (transport_id, proyek_id) references public.transport (id, proyek_id) on delete cascade
);
create index transport_penerima_fk_idx on public.transport_penerima (transport_id, proyek_id);
create index transport_penerima_proyek_idx on public.transport_penerima (proyek_id);

-- ---------- Lapis aktual: pelaksana ber-plafon (hanya Admin & TL) ----------
create table public.pelaksana (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null references public.proyek (id) on delete cascade,
  nama text not null check (btrim(nama) <> ''),
  plafon bigint not null check (plafon >= 0),
  unique (id, proyek_id)
);
create index pelaksana_proyek_idx on public.pelaksana (proyek_id);

create table public.pengeluaran_aktual (
  id uuid primary key default gen_random_uuid(),
  proyek_id uuid not null,
  pelaksana_id uuid not null,
  tanggal date not null,
  uraian text not null check (btrim(uraian) <> ''),
  kategori text not null check (kategori in ('bahan', 'upah', 'alat', 'transport', 'operasional', 'lainnya')),
  nominal bigint not null check (nominal > 0),
  foreign key (pelaksana_id, proyek_id) references public.pelaksana (id, proyek_id) on delete cascade
);
create index pengeluaran_aktual_fk_idx on public.pengeluaran_aktual (pelaksana_id, proyek_id);
create index pengeluaran_aktual_proyek_idx on public.pengeluaran_aktual (proyek_id, tanggal);

-- ---------- RLS ----------
do $$
declare
  t text;
  lihat text;
begin
  foreach t in array array['transaksi', 'transaksi_pajak', 'pekerja', 'hari_kerja', 'material_mutasi', 'transport', 'transport_penerima', 'pelaksana', 'pengeluaran_aktual'] loop
    lihat := case when t in ('pelaksana', 'pengeluaran_aktual') then 'app.proyek_admin()' else 'app.proyek_terlihat()' end;
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (proyek_id in (select %s))', t || '_lihat', t, lihat);
    execute format('create policy %I on public.%I for insert to authenticated with check (proyek_id in (select app.proyek_admin()))', t || '_tambah', t);
    execute format('create policy %I on public.%I for update to authenticated using (proyek_id in (select app.proyek_admin())) with check (proyek_id in (select app.proyek_admin()))', t || '_ubah', t);
    execute format('create policy %I on public.%I for delete to authenticated using (proyek_id in (select app.proyek_admin()))', t || '_hapus', t);
    execute format('create trigger riwayat after insert or update or delete on public.%I for each row execute function app.catat_riwayat(%L)', t,
      case t when 'hari_kerja' then 'pekerja_id,tanggal' else 'id' end);
  end loop;
end $$;
create trigger jaga_pencatat before insert or update on public.transaksi for each row execute function app.jaga_pencatat();

-- Simpan transaksi beserta pajaknya dalam satu transaksi database.
create function public.simpan_transaksi(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := coalesce((p ->> 'id')::uuid, gen_random_uuid());
  v_proyek uuid := (p ->> 'proyek_id')::uuid;
begin
  insert into transaksi (id, proyek_id, tanggal, uraian, jenis, kas, ke_kas, kategori, nominal, penerima, nomor_bukti)
  values (v_id, v_proyek, (p ->> 'tanggal')::date, p ->> 'uraian', p ->> 'jenis', p ->> 'kas', p ->> 'ke_kas', p ->> 'kategori',
    (p ->> 'nominal')::bigint, coalesce(p ->> 'penerima', ''), coalesce(p ->> 'nomor_bukti', ''))
  on conflict (id) do update set tanggal = excluded.tanggal, uraian = excluded.uraian, jenis = excluded.jenis, kas = excluded.kas,
    ke_kas = excluded.ke_kas, kategori = excluded.kategori, nominal = excluded.nominal, penerima = excluded.penerima,
    nomor_bukti = excluded.nomor_bukti;
  delete from transaksi_pajak where transaksi_id = v_id
    and jenis not in (select e ->> 'jenis' from jsonb_array_elements(coalesce(p -> 'pajak', '[]')) e);
  insert into transaksi_pajak (transaksi_id, proyek_id, jenis, nominal, disetor_pada)
  select v_id, v_proyek, e ->> 'jenis', (e ->> 'nominal')::bigint, (e ->> 'disetor_pada')::date
  from jsonb_array_elements(coalesce(p -> 'pajak', '[]')) e
  on conflict (transaksi_id, jenis) do update set nominal = excluded.nominal, disetor_pada = excluded.disetor_pada;
  return v_id;
end $$;
revoke all on function public.simpan_transaksi(jsonb) from public, anon;
grant execute on function public.simpan_transaksi(jsonb) to authenticated;
