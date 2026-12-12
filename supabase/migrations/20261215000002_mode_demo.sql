-- Akun demo (mis. untuk presentasi ke klien) bisa berganti mode: Team Leader, Perencana, Pengawas, Admin.
-- Mode diterapkan sebagai hak sungguhan (team_leader + penugasan di semua proyek kantornya),
-- sehingga yang terlihat sama persis dengan akun asli berjabatan itu. Hanya untuk pengguna demo.

alter table public.pengguna add column demo boolean not null default false;

-- Kolom demo hanya bisa diubah dari dasbor/servis, bukan lewat aplikasi.
create function app.jaga_kolom_demo() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.demo is distinct from old.demo and auth.uid() is not null then
    raise exception 'Kolom demo tidak bisa diubah dari aplikasi' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger jaga_kolom_demo before update on public.pengguna for each row execute function app.jaga_kolom_demo();

create function public.demo_ganti_mode(p_mode text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_kantor uuid;
begin
  select kantor_id into v_kantor from pengguna where id = v_uid and demo and aktif;
  if v_kantor is null then
    raise exception 'Hanya akun demo yang bisa berganti mode' using errcode = '42501';
  end if;
  if p_mode not in ('team_leader', 'perencana', 'pengawas', 'admin') then
    raise exception 'Mode % tidak dikenal', p_mode;
  end if;
  update pengguna set team_leader = (p_mode = 'team_leader') where id = v_uid;
  delete from penugasan t using proyek p where t.pengguna_id = v_uid and p.id = t.proyek_id and p.kantor_id = v_kantor;
  if p_mode <> 'team_leader' then
    insert into penugasan (proyek_id, pengguna_id, jabatan, dibuat_oleh)
    select id, v_uid, p_mode, v_uid from proyek where kantor_id = v_kantor;
  end if;
end $$;

revoke all on function public.demo_ganti_mode(text) from public, anon;
grant execute on function public.demo_ganti_mode(text) to authenticated;
