-- =====================================================================
-- UPDATE v4 — Peringatan kecurangan 2x, pelanggaran ke-3 mengunci ujian
-- Jalankan SEKALI di Supabase > SQL Editor > New query > Run (aman diulang)
-- Prasyarat: update_v2.sql dan update_v3.sql sudah pernah dijalankan.
-- =====================================================================
alter table public.exam_attempts add column if not exists warn_count int not null default 0;

-- Mengunci tanpa menambah hitungan (hitungan dikelola pemanggil)
create or replace function public.lock_attempt(p_attempt uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.exam_attempts set status = 'terkunci', locked_at = now(),
    lock_reason = left(coalesce(p_reason, 'Pelanggaran'), 200)
  where id = p_attempt and status = 'mengerjakan';
end $$;

create or replace function public.start_attempt(p_exam uuid, p_token text, p_session text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me public.profiles; e public.exams; a public.exam_attempts; tk text; rem int;
        wc int; warn_n int; warn_reason text;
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
    -- dibuka dari halaman/sesi berbeda (ditutup / dimuat ulang) = 1 pelanggaran
    if a.session_id is distinct from p_session then
      if e.lock_on_violation then
        wc := a.warn_count + 1;
        update public.exam_attempts set violations = violations + 1, warn_count = wc, session_id = p_session where id = a.id;
        if wc >= 3 then
          perform public.lock_attempt(a.id, 'Pelanggaran ke-3: halaman ujian ditutup atau dimuat ulang');
          select * into a from public.exam_attempts where id = a.id;
          return jsonb_build_object('locked', true, 'reason', a.lock_reason, 'violations', a.violations);
        end if;
        warn_n := wc; warn_reason := 'Halaman ujian ditutup atau dimuat ulang';
      else
        update public.exam_attempts set session_id = p_session where id = a.id;
      end if;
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
                            'doubts', a.doubts, 'question_ids', to_jsonb(e.question_ids),
                            'warn', warn_n, 'warn_reason', warn_reason);
end $$;

-- Pelanggaran 1 & 2 = peringatan; pelanggaran ke-3 = ujian terkunci
create or replace function public.report_violation(p_exam uuid, p_session text, p_reason text,
  p_answers jsonb, p_doubts jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a public.exam_attempts; e public.exams; cnt int; wc int; v int; why text;
begin
  select * into a from public.exam_attempts where exam_id = p_exam and student_id = auth.uid() for update;
  if a.id is null then return jsonb_build_object('locked', false); end if;
  if a.status = 'terkunci' then return jsonb_build_object('locked', true, 'violations', a.violations, 'reason', a.lock_reason); end if;
  if a.status <> 'mengerjakan' then return jsonb_build_object('locked', false); end if;
  if a.session_id is distinct from p_session then return jsonb_build_object('locked', false, 'ignored', true); end if;
  select * into e from public.exams where id = p_exam;

  if p_answers is not null then
    select count(*) into cnt from jsonb_each(p_answers) where value not in ('""'::jsonb, 'null'::jsonb, '{}'::jsonb);
    update public.exam_attempts set answers = p_answers, doubts = coalesce(p_doubts, '{}'::jsonb), answered = cnt where id = a.id;
  end if;

  if not e.lock_on_violation then
    update public.exam_attempts set violations = violations + 1 where id = a.id returning violations into v;
    return jsonb_build_object('locked', false, 'violations', v);
  end if;

  wc := a.warn_count + 1;
  update public.exam_attempts set violations = violations + 1, warn_count = wc where id = a.id returning violations into v;
  if wc >= 3 then
    why := 'Pelanggaran ke-3: ' || coalesce(nullif(trim(p_reason), ''), 'pelanggaran ujian');
    perform public.lock_attempt(a.id, why);
    return jsonb_build_object('locked', true, 'violations', v, 'reason', left(why, 200));
  end if;
  return jsonb_build_object('locked', false, 'warn', wc, 'violations', v);
end $$;

-- Setelah disetujui guru, hitungan peringatan dimulai dari awal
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

  update public.exam_attempts set status = 'mengerjakan', warn_count = 0,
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

-- ---------- Hak akses ----------
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
revoke all on function public.grade_attempt(uuid) from public, anon, authenticated;
revoke all on function public.lock_attempt(uuid, text) from public, anon, authenticated;
revoke all on all tables in schema public from anon;
