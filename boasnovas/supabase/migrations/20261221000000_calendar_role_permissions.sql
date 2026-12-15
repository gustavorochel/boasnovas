create table public.guardian_students (
  guardian_profile_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guardian_profile_id, student_id)
);

create table public.teacher_students (
  teacher_profile_id uuid not null references public.profiles (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (teacher_profile_id, student_id)
);

create index guardian_students_student_id_idx on public.guardian_students (student_id);
create index teacher_students_student_id_idx on public.teacher_students (student_id);

alter table public.guardian_students enable row level security;
alter table public.teacher_students enable row level security;

grant select on public.guardian_students to authenticated;
grant all on public.guardian_students to service_role;
grant select on public.teacher_students to authenticated;
grant all on public.teacher_students to service_role;

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'teacher'
      and is_active
  );
$$;

create or replace function public.can_access_student(target_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.students
    where id = target_student_id
      and is_active
      and (
        (select public.is_admin())
        or profile_id = (select auth.uid())
        or exists (
          select 1
          from public.guardian_students
          where guardian_profile_id = (select auth.uid())
            and student_id = target_student_id
        )
        or exists (
          select 1
          from public.teacher_students
          where teacher_profile_id = (select auth.uid())
            and student_id = target_student_id
        )
      )
  );
$$;

create or replace function public.can_manage_event(target_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.events
    where id = target_event_id
      and (select public.is_active_user())
      and (
        (select public.is_admin())
        or (
          (select public.is_teacher())
          and created_by = (select auth.uid())
        )
      )
  );
$$;

revoke all on function public.is_teacher() from public;
revoke all on function public.can_access_student(uuid) from public;
revoke all on function public.can_manage_event(uuid) from public;
grant execute on function public.is_teacher() to authenticated;
grant execute on function public.can_access_student(uuid) to authenticated;
grant execute on function public.can_manage_event(uuid) to authenticated;

drop policy "Students and admins can read student records" on public.students;
create policy "Users can read student records they are linked to"
on public.students
for select
to authenticated
using (
  (select public.is_active_user())
  and (select public.can_access_student(id))
);

create policy "Guardians can read their own student links"
on public.guardian_students
for select
to authenticated
using (
  (select public.is_active_user())
  and (
    (select public.is_admin())
    or guardian_profile_id = (select auth.uid())
  )
);

create policy "Teachers can read their own student links"
on public.teacher_students
for select
to authenticated
using (
  (select public.is_active_user())
  and (
    (select public.is_admin())
    or teacher_profile_id = (select auth.uid())
  )
);

drop policy "Active users can read school-wide or their own events" on public.events;
create policy "Active users can read school-wide or linked-student events"
on public.events
for select
to authenticated
using (
  (select public.is_active_user())
  and (
    (select public.is_admin())
    or audience = 'school'
    or (
      (select public.is_teacher())
      and created_by = (select auth.uid())
    )
    or exists (
      select 1
      from public.event_students
      where event_students.event_id = events.id
        and (select public.can_access_student(event_students.student_id))
    )
  )
);

create policy "Admins and teachers can create events"
on public.events
for insert
to authenticated
with check (
  (select public.is_active_user())
  and created_by = (select auth.uid())
  and (
    (select public.is_admin())
    or (select public.is_teacher())
  )
);

create policy "Admins and owners can update events"
on public.events
for update
to authenticated
using ((select public.can_manage_event(id)))
with check (
  (select public.is_active_user())
  and (
    (select public.is_admin())
    or (
      (select public.is_teacher())
      and created_by = (select auth.uid())
    )
  )
);

create policy "Admins and owners can delete events"
on public.events
for delete
to authenticated
using ((select public.can_manage_event(id)));

drop policy "Active users can read event links for their own student record" on public.event_students;
create policy "Active users can read links for associated students"
on public.event_students
for select
to authenticated
using (
  (select public.is_active_user())
  and (select public.can_access_student(student_id))
);

create policy "Admins and event owners can add student links"
on public.event_students
for insert
to authenticated
with check (
  (select public.can_manage_event(event_id))
  and (select public.can_access_student(student_id))
);

create policy "Admins and event owners can update student links"
on public.event_students
for update
to authenticated
using ((select public.can_manage_event(event_id)))
with check (
  (select public.can_manage_event(event_id))
  and (select public.can_access_student(student_id))
);

create policy "Admins and event owners can remove student links"
on public.event_students
for delete
to authenticated
using ((select public.can_manage_event(event_id)));

grant insert, update, delete on public.events to authenticated;
grant insert, update, delete on public.event_students to authenticated;
