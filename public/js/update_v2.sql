-- =====================================================================
-- UPDATE v2 — Foto soal • Mode ketat (kunci ujian saat pelanggaran) • Persetujuan guru
-- Jalankan SEKALI di Supabase > SQL Editor > New query > Run  (aman diulang)
-- =====================================================================

-- ---------- Kolom baru ----------
alter table public.questions add column if not exists image_path text;
alter table public.exams     add column if not exists lock_on_violation boolean not null default true;
alter table public.exam_attempts
  add column if not exists session_id  text,
  add column if not exists paused_secs int not null default 0,
  add column if not exists locked_at   timestamptz,
  add column if not exists lock_reason text;
alter table public.exam_attempts drop constraint if exists exam_attempts_status_check;
alter table public.exam_attempts add constraint exam_attempts_status_check
  check (status in ('mengerjakan','terkunci','selesai'));

-- ---------- Token lanjut dari guru (tidak terbaca siswa) ----------
create table if not exists public.attempt_tokens (
  attempt_id uuid primary key references public.exam_attempts(id) on delete cascade,
  token      text not null,
  created_at timestamptz not null default now()
);
alter table public.attempt_tokens enable row level security;

create or replace function public.attempt_kelas(p_att uuid) returns smallint
language sql stable security definer set search_path = public as
$$ select e.kelas from public.exam_attempts a join public.exams e on e.id = a.exam_id where a.id = p_att $$;

drop policy if exists attempt_tokens_select on public.attempt_tokens;
create policy attempt_tokens_select on public.attempt_tokens for select to authenticated using (
  public.auth_role() = 'admin'
  or (public.auth_role() = 'guru' and public.attempt_kelas(attempt_id) = public.auth_kelas()));

-- ---------- Penyimpanan foto soal ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-images', 'question-images', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists qimg_insert on storage.objects;
create policy qimg_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'question-images' and public.auth_role() in ('admin','guru'));
drop policy if exists qimg_delete on storage.objects;
create policy qimg_delete on storage.objects for delete to authenticated
  using (bucket_id = 'question-images' and public.auth_role() in ('admin','guru'));

-- ---------- Sisa waktu: waktu berhenti selama ujian terkunci ----------
create or replace function public.attempt_remaining(a public.exam_attempts, e public.exams) returns int
language sql stable as $$
  select greatest(0, floor(least(
    e.duration * 60 - (
      extract(epoch from (now() - a.started_at)) - a.paused_secs
      - case when a.locked_at is not null then extract(epoch from (now() - a.locked_at)) else 0 end),
    coalesce(extract(epoch from (e.end_at - now())), 1e9)
  )))::int
$$;

-- ---------- Fungsi ujian versi 2 ----------
drop function if exists public.start_attempt(uuid, text);
drop function if exists public.save_answers(uuid, jsonb, jsonb, int);
drop function if exists public.submit_attempt(uuid, jsonb, jsonb, int);

create or replace function public.lock_attempt(p_attempt uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.exam_attempts set status = 'terkunci', locked_at = now(),
    lock_reason = left(coalesce(p_reason, 'Pelanggaran'), 200), violations = violations + 1
  where id = p_attempt and status = 'mengerjakan';
end $$;

create or replace function public.heartbeat(p_exam uuid default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set last_seen = now() where id = auth.uid();
  if p_exam is not null then
    update public.exam_attempts set last_seen = now()
    where exam_id = p_exam and student_id = auth.uid() and status in ('mengerjakan','terkunci');
  end if;
end $$;

create or replace function public.start_attempt(p_exam uuid, p_token text, p_session text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.profiles; e public.exams; a public.exam_attempts; tk text; rem int;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null or me.role <> 'siswa' then raise exception 'Hanya siswa yang dapat mengerjakan ujian'; end if;
  select * into e from public.exams where id = p_exam;
  if e.id is null or e.kelas <> me.kelas or e.status <> 'Aktif' then raise exception 'Ujian tidak tersedia untuk Anda'; end if;

  select * into a from public.exam_attempts where exam_id = p_exam and student_id = me.id for update;
  if a.id is not null and a.status = 'selesai' then raise exception 'Anda sudah menyelesaikan ujian ini'; end if;
  if a.id is not null and a.status = 'terkunci' then
    return jsonb_build_object('locked', true, 'reason', a.lock_reason, 'violations', a.violations);
  end if;

  if a.id is not null then
    -- sudah berjalan: bila dibuka dari halaman/sesi berbeda (tutup / muat ulang) => pelanggaran
    if a.session_id is distinct from p_session then
      if e.lock_on_violation then
        perform public.lock_attempt(a.id, 'Halaman ujian ditutup atau dimuat ulang');
        select * into a from public.exam_attempts where id = a.id;
        return jsonb_build_object('locked', true, 'reason', a.lock_reason, 'violations', a.violations);
      end if;
      update public.exam_attempts set session_id = p_session where id = a.id;
    end if;
  else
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
    insert into public.exam_attempts (exam_id, student_id, status, started_at, last_seen, session_id)
      values (p_exam, me.id, 'mengerjakan', now(), now(), p_session) returning * into a;
  end if;

  rem := public.attempt_remaining(a, e);
  if rem <= 0 then
    perform public.grade_attempt(a.id);
    return jsonb_build_object('locked', false, 'expired', true);
  end if;
  return jsonb_build_object('locked', false, 'expired', false, 'remaining', rem, 'answers', a.answers,
                            'doubts', a.doubts, 'question_ids', to_jsonb(e.question_ids));
end $$;

-- Siswa melaporkan pelanggaran (pindah tab/aplikasi, keluar layar penuh, dll)
create or replace function public.report_violation(p_exam uuid, p_session text, p_reason text,
  p_answers jsonb, p_doubts jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts; e public.exams; cnt int; v int;
begin
  select * into a from public.exam_attempts where exam_id = p_exam and student_id = auth.uid() for update;
  if a.id is null then return jsonb_build_object('locked', false); end if;
  if a.status = 'terkunci' then return jsonb_build_object('locked', true, 'violations', a.violations); end if;
  if a.status <> 'mengerjakan' then return jsonb_build_object('locked', false); end if;
  if a.session_id is distinct from p_session then return jsonb_build_object('locked', false, 'ignored', true); end if;
  select * into e from public.exams where id = p_exam;

  if p_answers is not null then
    select count(*) into cnt from jsonb_each(p_answers) where value not in ('""'::jsonb, 'null'::jsonb, '{}'::jsonb);
    update public.exam_attempts set answers = p_answers, doubts = coalesce(p_doubts, '{}'::jsonb), answered = cnt where id = a.id;
  end if;
  if e.lock_on_violation then
    perform public.lock_attempt(a.id, p_reason);
    select violations into v from public.exam_attempts where id = a.id;
    return jsonb_build_object('locked', true, 'violations', v);
  end if;
  update public.exam_attempts set violations = violations + 1 where id = a.id returning violations into v;
  return jsonb_build_object('locked', false, 'violations', v);
end $$;

-- Guru/admin menyetujui peserta lanjut: menghasilkan token baru sekali pakai
create or replace function public.approve_resume(p_attempt uuid) returns text
language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts; k smallint; t text;
begin
  select * into a from public.exam_attempts where id = p_attempt;
  if a.id is null then raise exception 'Data tidak ditemukan'; end if;
  select kelas into k from public.exams where id = a.exam_id;
  if not (public.auth_role() = 'admin' or (public.auth_role() = 'guru' and public.auth_kelas() = k)) then
    raise exception 'Anda tidak berhak menyetujui peserta ini'; end if;
  if a.status <> 'terkunci' then raise exception 'Peserta tidak sedang terkunci'; end if;
  t := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  insert into public.attempt_tokens (attempt_id, token) values (p_attempt, t)
    on conflict (attempt_id) do update set token = excluded.token, created_at = now();
  return t;
end $$;

-- Siswa melanjutkan ujian dengan token baru dari guru
create or replace function public.resume_attempt(p_exam uuid, p_token text, p_session text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts; e public.exams; tk text; rem int;
begin
  select * into a from public.exam_attempts where exam_id = p_exam and student_id = auth.uid() for update;
  if a.id is null then raise exception 'Sesi ujian tidak ditemukan'; end if;
  if a.status <> 'terkunci' then raise exception 'Ujian tidak sedang terkunci'; end if;
  select * into e from public.exams where id = p_exam;
  if e.status <> 'Aktif' then raise exception 'Ujian sudah tidak aktif'; end if;
  select token into tk from public.attempt_tokens where attempt_id = a.id;
  if tk is null then raise exception 'Guru belum menyetujui. Mintalah token lanjut kepada guru/pengawas.'; end if;
  if upper(trim(coalesce(p_token,''))) <> upper(tk) then raise exception 'Token lanjut salah'; end if;

  update public.exam_attempts set status = 'mengerjakan',
    paused_secs = paused_secs + floor(extract(epoch from (now() - locked_at)))::int,
    locked_at = null, lock_reason = null, session_id = p_session, last_seen = now()
  where id = a.id returning * into a;
  delete from public.attempt_tokens where attempt_id = a.id;

  rem := public.attempt_remaining(a, e);
  if rem <= 0 then
    perform public.grade_attempt(a.id);
    return jsonb_build_object('locked', false, 'expired', true);
  end if;
  return jsonb_build_object('locked', false, 'expired', false, 'remaining', rem, 'answers', a.answers,
                            'doubts', a.doubts, 'question_ids', to_jsonb(e.question_ids));
end $$;

create or replace function public.save_answers(p_exam uuid, p_answers jsonb, p_doubts jsonb, p_session text)
returns int language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts; e public.exams; rem int; cnt int;
begin
  select * into a from public.exam_attempts where exam_id = p_exam and student_id = auth.uid();
  if a.id is null then raise exception 'Sesi ujian tidak ditemukan'; end if;
  if a.status = 'selesai' then return -1; end if;
  if a.status = 'terkunci' then return -2; end if;
  if a.session_id is distinct from p_session then raise exception 'Ujian sedang dibuka di tab/perangkat lain'; end if;
  select * into e from public.exams where id = p_exam;

  select count(*) into cnt from jsonb_each(coalesce(p_answers, '{}'::jsonb))
   where value not in ('""'::jsonb, 'null'::jsonb, '{}'::jsonb);
  update public.exam_attempts set answers = coalesce(p_answers, '{}'::jsonb),
    doubts = coalesce(p_doubts, '{}'::jsonb), answered = cnt, last_seen = now() where id = a.id;

  rem := public.attempt_remaining(a, e);
  if rem <= 0 then perform public.grade_attempt(a.id); return -1; end if;
  return rem;
end $$;

create or replace function public.submit_attempt(p_exam uuid, p_answers jsonb default null,
  p_doubts jsonb default null, p_session text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts; cnt int;
begin
  select * into a from public.exam_attempts where exam_id = p_exam and student_id = auth.uid();
  if a.id is null then raise exception 'Sesi ujian tidak ditemukan'; end if;
  if a.status = 'selesai' then return; end if;
  if a.status = 'terkunci' then raise exception 'Ujian terkunci. Minta persetujuan guru terlebih dahulu'; end if;
  if a.session_id is distinct from p_session then raise exception 'Ujian sedang dibuka di tab/perangkat lain'; end if;
  if p_answers is not null then
    select count(*) into cnt from jsonb_each(p_answers) where value not in ('""'::jsonb, 'null'::jsonb, '{}'::jsonb);
    update public.exam_attempts set answers = p_answers, doubts = coalesce(p_doubts, '{}'::jsonb), answered = cnt where id = a.id;
  end if;
  perform public.grade_attempt(a.id);
end $$;

-- ---------- Hak akses ----------
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
revoke all on function public.grade_attempt(uuid) from public, anon, authenticated;
revoke all on function public.lock_attempt(uuid, text) from public, anon, authenticated;
revoke all on all tables in schema public from anon;
