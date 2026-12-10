-- Sekali jalan: buat kantor pertama dan jadikan akun Auth (sudah dibuat di dashboard) sebagai Team Leader.
-- psql "$DATABASE_URL" -v email='tl@contoh.id' -v nama='Nama TL' -v kantor='Nama Kantor' -f supabase/seed/bootstrap.sql
with k as (
  insert into public.kantor (nama) values (:'kantor') returning id
)
insert into public.pengguna (id, kantor_id, nama, email, team_leader)
select u.id, k.id, :'nama', u.email, true
from auth.users u, k
where u.email = :'email';
