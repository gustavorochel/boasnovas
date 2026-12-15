alter table public.profiles
  drop constraint profiles_role_check;

alter table public.profiles
  add constraint profiles_role_check
  check (role in ('admin', 'teacher', 'guardian', 'student'));

create table public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles (id) on delete cascade,
  full_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.students enable row level security;
grant select on public.students to authenticated;
grant all on public.students to service_role;

create policy "Students and admins can read student records"
on public.students
for select
to authenticated
using (
  (select public.is_active_user())
  and (
    (select public.is_admin())
    or profile_id = (select auth.uid())
  )
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  is_all_day boolean not null default false,
  event_type text not null default 'activity'
    check (event_type in ('activity', 'task')),
  audience text not null default 'school'
    check (audience in ('school', 'students')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint events_valid_time_range check (ends_at is null or ends_at >= starts_at)
);

create index events_starts_at_idx on public.events (starts_at);
create index events_audience_idx on public.events (audience);

alter table public.events enable row level security;
grant select on public.events to authenticated;
grant all on public.events to service_role;

create table public.event_students (
  event_id uuid not null references public.events (id) on delete cascade,
  student_id uuid not null references public.students (id) on delete cascade,
  primary key (event_id, student_id)
);

create index event_students_student_id_idx on public.event_students (student_id);

alter table public.event_students enable row level security;
grant select on public.event_students to authenticated;
grant all on public.event_students to service_role;

create policy "Active users can read school-wide or their own events"
on public.events
for select
to authenticated
using (
  (select public.is_active_user())
  and (
    (select public.is_admin())
    or audience = 'school'
    or exists (
      select 1
      from public.event_students
      join public.students on students.id = event_students.student_id
      where event_students.event_id = events.id
        and students.profile_id = (select auth.uid())
        and students.is_active
    )
  )
);

create policy "Active users can read event links for their own student record"
on public.event_students
for select
to authenticated
using (
  (select public.is_active_user())
  and (
    (select public.is_admin())
    or exists (
      select 1
      from public.students
      where students.id = event_students.student_id
        and students.profile_id = (select auth.uid())
        and students.is_active
    )
  )
);
