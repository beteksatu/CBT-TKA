-- =====================================================================
-- CBT TKA — Skema Database Supabase (PostgreSQL)
-- Jalankan SEKALI di: Supabase Dashboard > SQL Editor > New query > Run
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- TABEL ----------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text not null,
  name        text not null,
  role        text not null check (role in ('admin','guru','siswa')),
  kelas       smallint check (kelas between 1 and 6),
  nip         text,
  nis         text,
  last_seen   timestamptz,
  created_at  timestamptz not null default now()
);
create unique index if not exists profiles_username_uq on public.profiles (lower(username));
create index if not exists profiles_role_kelas_idx on public.profiles (role, kelas);

create table if not exists public.settings (
  id            int primary key default 1 check (id = 1),
  school_name   text not null default 'Nama Sekolah',
  academic_year text not null default '2026/2027',
  kkm           int  not null default 75
);
insert into public.settings (id) values (1) on conflict do nothing;

create table if not exists public.rooms (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  capacity   int  not null default 30 check (capacity > 0),
  status     text not null default 'Tersedia',
  created_at timestamptz not null default now()
);

create table if not exists public.room_students (
  room_id    uuid not null references public.rooms(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  primary key (room_id, student_id)
);
create index if not exists room_students_student_idx on public.room_students (student_id);

create table if not exists public.subjects (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  kelas      smallint not null check (kelas between 1 and 6),
  guru_id    uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id         uuid primary key default gen_random_uuid(),
  kelas      smallint not null check (kelas between 1 and 6),
  guru_id    uuid references public.profiles(id) on delete set null,
  mapel_id   uuid references public.subjects(id) on delete set null,
  type       text not null check (type in ('PG','PGK','BS','MJ','IS','ES')),
  weight     int  not null default 10 check (weight > 0),
  text       text not null,
  options    jsonb not null default '[]'::jsonb,   -- PG/PGK/BS: array teks; MJ: {"left":[],"right":[]}
  created_at timestamptz not null default now()
);
create index if not exists questions_kelas_idx on public.questions (kelas);

-- Kunci jawaban DIPISAH agar tidak bisa dibaca siswa
create table if not exists public.question_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  answer      text not null default ''
);

create table if not exists public.exams (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  kelas        smallint not null check (kelas between 1 and 6),
  guru_id      uuid references public.profiles(id) on delete set null,
  mapel_id     uuid references public.subjects(id) on delete set null,
  room_id      uuid references public.rooms(id) on delete set null,
  duration     int  not null default 30 check (duration > 0),
  start_at     timestamptz,
  end_at       timestamptz,
  status       text not null default 'Aktif' check (status in ('Aktif','Nonaktif')),
  question_ids uuid[] not null default '{}',
  created_at   timestamptz not null default now(),
  check (end_at is null or start_at is null or end_at > start_at)
);
create index if not exists exams_kelas_idx on public.exams (kelas);

-- Token ujian DIPISAH agar tidak bisa dibaca siswa
create table if not exists public.exam_secrets (
  exam_id uuid primary key references public.exams(id) on delete cascade,
  token   text not null
);

create table if not exists public.exam_attempts (
  id           uuid primary key default gen_random_uuid(),
  exam_id      uuid not null references public.exams(id) on delete cascade,
  student_id   uuid not null references public.profiles(id) on delete cascade,
  status       text not null default 'mengerjakan' check (status in ('mengerjakan','selesai')),
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  last_seen    timestamptz,
  answers      jsonb not null default '{}'::jsonb,
  doubts       jsonb not null default '{}'::jsonb,
  answered     int  not null default 0,
  violations   int  not null default 0,
  auto_score   int  not null default 0,
  essay_score  int  not null default 0,
  essay_detail jsonb not null default '{}'::jsonb,
  max_score    int  not null default 0,
  final_score  int  not null default 0,          -- nilai skala 0-100
  essay_graded boolean not null default false,
  unique (exam_id, student_id)
);
create index if not exists attempts_exam_idx on public.exam_attempts (exam_id);

-- ---------- FUNGSI BANTU (SECURITY DEFINER: melewati RLS, mencegah rekursi) ----------
create or replace function public.auth_role() returns text
language sql stable security definer set search_path = public as
$$ select role from public.profiles where id = auth.uid() $$;

create or replace function public.auth_kelas() returns smallint
language sql stable security definer set search_path = public as
$$ select kelas from public.profiles where id = auth.uid() $$;

create or replace function public.exam_kelas(p_exam uuid) returns smallint
language sql stable security definer set search_path = public as
$$ select kelas from public.exams where id = p_exam $$;

create or replace function public.question_kelas(p_q uuid) returns smallint
language sql stable security definer set search_path = public as
$$ select kelas from public.questions where id = p_q $$;

create or replace function public.has_attempt(p_exam uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.exam_attempts where exam_id = p_exam and student_id = auth.uid()) $$;

-- Siswa hanya boleh membaca soal setelah memulai ujian (token benar)
create or replace function public.question_visible_to_student(p_q uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from public.exams e
     join public.exam_attempts a on a.exam_id = e.id and a.student_id = auth.uid()
     where p_q = any (e.question_ids)
   ) $$;

create or replace function public.attempt_remaining(a public.exam_attempts, e public.exams) returns int
language sql stable as $$
  select greatest(0, floor(least(
    e.duration * 60 - extract(epoch from (now() - a.started_at)),
    coalesce(extract(epoch from (e.end_at - now())), 1e9)
  )))::int
$$;

-- ---------- ROW LEVEL SECURITY ----------
alter table public.profiles       enable row level security;
alter table public.settings       enable row level security;
alter table public.rooms          enable row level security;
alter table public.room_students  enable row level security;
alter table public.subjects       enable row level security;
alter table public.questions      enable row level security;
alter table public.question_keys  enable row level security;
alter table public.exams          enable row level security;
alter table public.exam_secrets   enable row level security;
alter table public.exam_attempts  enable row level security;

-- profiles
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid() or public.auth_role() = 'admin'
  or (public.auth_role() = 'guru' and role = 'siswa' and kelas = public.auth_kelas()));
drop policy if exists profiles_admin_write on public.profiles;
create policy profiles_admin_write on public.profiles for all to authenticated
  using (public.auth_role() = 'admin') with check (public.auth_role() = 'admin');

-- settings
drop policy if exists settings_select on public.settings;
create policy settings_select on public.settings for select to authenticated using (true);
drop policy if exists settings_admin on public.settings;
create policy settings_admin on public.settings for update to authenticated
  using (public.auth_role() = 'admin') with check (public.auth_role() = 'admin');

-- rooms
drop policy if exists rooms_select on public.rooms;
create policy rooms_select on public.rooms for select to authenticated using (true);
drop policy if exists rooms_admin on public.rooms;
create policy rooms_admin on public.rooms for all to authenticated
  using (public.auth_role() = 'admin') with check (public.auth_role() = 'admin');

-- room_students (peserta ruang)
drop policy if exists room_students_select on public.room_students;
create policy room_students_select on public.room_students for select to authenticated using (
  public.auth_role() in ('admin','guru') or student_id = auth.uid());
drop policy if exists room_students_admin on public.room_students;
create policy room_students_admin on public.room_students for all to authenticated
  using (public.auth_role() = 'admin') with check (public.auth_role() = 'admin');

-- subjects
drop policy if exists subjects_select on public.subjects;
create policy subjects_select on public.subjects for select to authenticated using (true);
drop policy if exists subjects_write on public.subjects;
create policy subjects_write on public.subjects for all to authenticated
  using (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and kelas = public.auth_kelas()))
  with check (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and kelas = public.auth_kelas()));

-- questions
drop policy if exists questions_select on public.questions;
create policy questions_select on public.questions for select to authenticated using (
  public.auth_role() = 'admin'
  or (public.auth_role() = 'guru' and kelas = public.auth_kelas())
  or (public.auth_role() = 'siswa' and public.question_visible_to_student(id)));
drop policy if exists questions_write on public.questions;
create policy questions_write on public.questions for all to authenticated
  using (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and kelas = public.auth_kelas()))
  with check (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and kelas = public.auth_kelas()));

-- question_keys (hanya admin/guru)
drop policy if exists question_keys_all on public.question_keys;
create policy question_keys_all on public.question_keys for all to authenticated
  using (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and public.question_kelas(question_id) = public.auth_kelas()))
  with check (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and public.question_kelas(question_id) = public.auth_kelas()));

-- exams
drop policy if exists exams_select on public.exams;
create policy exams_select on public.exams for select to authenticated using (
  public.auth_role() = 'admin'
  or (public.auth_role() = 'guru' and kelas = public.auth_kelas())
  or (public.auth_role() = 'siswa' and kelas = public.auth_kelas() and (status = 'Aktif' or public.has_attempt(id))));
drop policy if exists exams_write on public.exams;
create policy exams_write on public.exams for all to authenticated
  using (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and kelas = public.auth_kelas()))
  with check (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and kelas = public.auth_kelas()));

-- exam_secrets (token; hanya admin/guru)
drop policy if exists exam_secrets_all on public.exam_secrets;
create policy exam_secrets_all on public.exam_secrets for all to authenticated
  using (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and public.exam_kelas(exam_id) = public.auth_kelas()))
  with check (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and public.exam_kelas(exam_id) = public.auth_kelas()));

-- exam_attempts (siswa HANYA baca; tulis lewat fungsi RPC di bawah)
drop policy if exists attempts_select on public.exam_attempts;
create policy attempts_select on public.exam_attempts for select to authenticated using (
  public.auth_role() = 'admin'
  or (public.auth_role() = 'guru' and public.exam_kelas(exam_id) = public.auth_kelas())
  or student_id = auth.uid());
drop policy if exists attempts_staff_update on public.exam_attempts;
create policy attempts_staff_update on public.exam_attempts for update to authenticated
  using (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and public.exam_kelas(exam_id) = public.auth_kelas()))
  with check (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and public.exam_kelas(exam_id) = public.auth_kelas()));
drop policy if exists attempts_staff_delete on public.exam_attempts;
create policy attempts_staff_delete on public.exam_attempts for delete to authenticated
  using (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and public.exam_kelas(exam_id) = public.auth_kelas()));

-- ---------- FUNGSI RPC UJIAN ----------
-- Penilaian otomatis di server (siswa tidak bisa memalsukan nilai)
create or replace function public.grade_attempt(p_attempt uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.exam_attempts; e public.exams; q record;
  ans jsonb; atxt text; auto int := 0; mx int := 0; has_es boolean := false;
  ok int; total int; norm_a text; norm_k text;
begin
  select * into a from public.exam_attempts where id = p_attempt for update;
  if a.id is null or a.status = 'selesai' then return; end if;
  select * into e from public.exams where id = a.exam_id;

  for q in
    select qu.id, qu.type, qu.weight, coalesce(k.answer, '') as answer
    from public.questions qu left join public.question_keys k on k.question_id = qu.id
    where qu.id = any (e.question_ids)
  loop
    mx := mx + q.weight;
    ans := a.answers -> (q.id::text);
    atxt := case when ans is not null and jsonb_typeof(ans) = 'string' then ans #>> '{}' else null end;

    if q.type = 'ES' then
      has_es := true;
    elsif q.type in ('PG','BS') then
      if atxt is not null and atxt = q.answer then auto := auto + q.weight; end if;
    elsif q.type = 'PGK' then
      select string_agg(x, ',' order by x) into norm_a
        from unnest(string_to_array(upper(replace(coalesce(atxt,''), ' ', '')), ',')) x where x <> '';
      select string_agg(x, ',' order by x) into norm_k
        from unnest(string_to_array(upper(replace(q.answer, ' ', '')), ',')) x where x <> '';
      if norm_a is not null and norm_a = norm_k then auto := auto + q.weight; end if;
    elsif q.type = 'IS' then
      if atxt is not null and lower(trim(atxt)) = lower(trim(q.answer)) then auto := auto + q.weight; end if;
    elsif q.type = 'MJ' then
      if ans is not null and jsonb_typeof(ans) = 'object' then
        select count(*) filter (where ans ->> split_part(p, ':', 1) = split_part(p, ':', 2)), count(*)
          into ok, total from unnest(string_to_array(q.answer, '|')) p where p <> '';
        if total > 0 then auto := auto + round(ok::numeric / total * q.weight)::int; end if;
      end if;
    end if;
  end loop;

  update public.exam_attempts set
    status = 'selesai', finished_at = now(), auto_score = auto, max_score = mx,
    essay_score = 0, essay_detail = '{}'::jsonb, essay_graded = not has_es,
    final_score = case when mx > 0 then round(auto * 100.0 / mx)::int else 0 end
  where id = p_attempt;
end $$;

-- Heartbeat: menandai siswa "Login" / aktif
create or replace function public.heartbeat(p_exam uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set last_seen = now() where id = auth.uid();
  if p_exam is not null then
    update public.exam_attempts set last_seen = now()
    where exam_id = p_exam and student_id = auth.uid() and status = 'mengerjakan';
  end if;
end $$;

-- Mulai / lanjutkan ujian (verifikasi token, jadwal, peserta ruang)
create or replace function public.start_attempt(p_exam uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.profiles; e public.exams; a public.exam_attempts; tk text; rem int;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or me.role <> 'siswa' then raise exception 'Hanya siswa yang dapat mengerjakan ujian'; end if;
  select * into e from public.exams where id = p_exam;
  if e.id is null or e.kelas <> me.kelas or e.status <> 'Aktif' then raise exception 'Ujian tidak tersedia untuk Anda'; end if;

  select * into a from public.exam_attempts where exam_id = p_exam and student_id = me.id;
  if a.id is not null and a.status = 'selesai' then raise exception 'Anda sudah menyelesaikan ujian ini'; end if;

  if a.id is null then
    if e.start_at is not null and now() < e.start_at then raise exception 'Ujian belum dimulai'; end if;
    if e.end_at is not null and now() > e.end_at then raise exception 'Waktu pelaksanaan ujian sudah berakhir'; end if;
    select token into tk from public.exam_secrets where exam_id = p_exam;
    if tk is null or upper(trim(coalesce(p_token,''))) <> upper(trim(tk)) then raise exception 'Token ujian salah'; end if;
    if e.room_id is not null
       and exists (select 1 from public.room_students where room_id = e.room_id)
       and not exists (select 1 from public.room_students where room_id = e.room_id and student_id = me.id) then
      raise exception 'Anda tidak terdaftar sebagai peserta pada ruang ujian ini';
    end if;
    if coalesce(array_length(e.question_ids, 1), 0) = 0 then raise exception 'Paket ujian belum memiliki soal'; end if;
    insert into public.exam_attempts (exam_id, student_id, status, started_at, last_seen)
      values (p_exam, me.id, 'mengerjakan', now(), now()) returning * into a;
  end if;

  rem := public.attempt_remaining(a, e);
  if rem <= 0 then
    perform public.grade_attempt(a.id);
    return jsonb_build_object('expired', true);
  end if;
  return jsonb_build_object('expired', false, 'remaining', rem, 'answers', a.answers,
                            'doubts', a.doubts, 'question_ids', to_jsonb(e.question_ids));
end $$;

-- Simpan jawaban sementara (autosave). Mengembalikan sisa detik, atau -1 bila waktu habis/selesai
create or replace function public.save_answers(p_exam uuid, p_answers jsonb, p_doubts jsonb, p_violations int default 0)
returns int language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts; e public.exams; rem int; cnt int;
begin
  select * into a from public.exam_attempts where exam_id = p_exam and student_id = auth.uid();
  if a.id is null then raise exception 'Sesi ujian tidak ditemukan'; end if;
  if a.status = 'selesai' then return -1; end if;
  select * into e from public.exams where id = p_exam;

  select count(*) into cnt from jsonb_each(coalesce(p_answers, '{}'::jsonb))
   where value not in ('""'::jsonb, 'null'::jsonb, '{}'::jsonb);
  update public.exam_attempts set
    answers = coalesce(p_answers, '{}'::jsonb), doubts = coalesce(p_doubts, '{}'::jsonb),
    answered = cnt, violations = greatest(violations, coalesce(p_violations, 0)), last_seen = now()
  where id = a.id;

  rem := public.attempt_remaining(a, e);
  if rem <= 0 then perform public.grade_attempt(a.id); return -1; end if;
  return rem;
end $$;

-- Kumpulkan ujian
create or replace function public.submit_attempt(p_exam uuid, p_answers jsonb default null,
  p_doubts jsonb default null, p_violations int default 0) returns void
language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts; cnt int;
begin
  select * into a from public.exam_attempts where exam_id = p_exam and student_id = auth.uid();
  if a.id is null then raise exception 'Sesi ujian tidak ditemukan'; end if;
  if a.status = 'selesai' then return; end if;
  if p_answers is not null then
    select count(*) into cnt from jsonb_each(p_answers) where value not in ('""'::jsonb, 'null'::jsonb, '{}'::jsonb);
    update public.exam_attempts set answers = p_answers, doubts = coalesce(p_doubts, '{}'::jsonb), answered = cnt,
      violations = greatest(violations, coalesce(p_violations, 0)) where id = a.id;
  end if;
  perform public.grade_attempt(a.id);
end $$;

-- Hak eksekusi: hanya pengguna yang sudah login
revoke all on function public.grade_attempt(uuid) from public, anon, authenticated;
revoke all on function public.heartbeat(uuid) from public, anon;
revoke all on function public.start_attempt(uuid, text) from public, anon;
revoke all on function public.save_answers(uuid, jsonb, jsonb, int) from public, anon;
revoke all on function public.submit_attempt(uuid, jsonb, jsonb, int) from public, anon;
grant execute on function public.heartbeat(uuid) to authenticated;
grant execute on function public.start_attempt(uuid, text) to authenticated;
grant execute on function public.save_answers(uuid, jsonb, jsonb, int) to authenticated;
grant execute on function public.submit_attempt(uuid, jsonb, jsonb, int) to authenticated;

-- Pengguna anonim tidak boleh mengakses tabel apa pun
revoke all on all tables in schema public from anon;
