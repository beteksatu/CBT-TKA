-- =====================================================================
-- UPDATE v3 — Logo & nama sekolah • Isian singkat dengan beberapa jawaban benar
-- Jalankan SEKALI di Supabase > SQL Editor > New query > Run (aman diulang)
-- Prasyarat: update_v2.sql sudah pernah dijalankan.
-- =====================================================================

-- ---------- Logo sekolah ----------
alter table public.settings add column if not exists logo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('school-assets', 'school-assets', true, 2097152, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists sassets_insert on storage.objects;
create policy sassets_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'school-assets' and public.auth_role() = 'admin');
drop policy if exists sassets_delete on storage.objects;
create policy sassets_delete on storage.objects for delete to authenticated
  using (bucket_id = 'school-assets' and public.auth_role() = 'admin');

-- Nama & logo sekolah untuk halaman login (sebelum pengguna masuk)
create or replace function public.get_public_settings() returns jsonb
language sql stable security definer set search_path = public as
$$ select jsonb_build_object('school_name', school_name, 'logo_path', logo_path) from public.settings where id = 1 $$;
revoke all on function public.get_public_settings() from public;
grant execute on function public.get_public_settings() to anon, authenticated;

-- ---------- Penilaian: isian singkat boleh memiliki beberapa jawaban benar (pisahkan dengan |) ----------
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
      if atxt is not null and q.answer <> '' and atxt = q.answer then auto := auto + q.weight; end if;
    elsif q.type = 'PGK' then
      select string_agg(x, ',' order by x) into norm_a
        from unnest(string_to_array(upper(replace(coalesce(atxt,''), ' ', '')), ',')) x where x <> '';
      select string_agg(x, ',' order by x) into norm_k
        from unnest(string_to_array(upper(replace(q.answer, ' ', '')), ',')) x where x <> '';
      if norm_a is not null and norm_a = norm_k then auto := auto + q.weight; end if;
    elsif q.type = 'IS' then
      if atxt is not null and btrim(atxt) <> '' and exists (
           select 1 from unnest(string_to_array(q.answer, '|')) alt
           where btrim(alt) <> ''
             and regexp_replace(lower(btrim(alt)), '\s+', ' ', 'g') = regexp_replace(lower(btrim(atxt)), '\s+', ' ', 'g')
         ) then auto := auto + q.weight; end if;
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

-- ---------- Hak akses ----------
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
revoke all on function public.grade_attempt(uuid) from public, anon, authenticated;
revoke all on function public.lock_attempt(uuid, text) from public, anon, authenticated;
revoke all on all tables in schema public from anon;
