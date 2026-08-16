-- ============================================================
-- S-nag List — database schema
-- Paste this whole file into Supabase → SQL Editor → Run
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- Tables ----------

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  color text not null default '#46565F',
  created_at timestamptz default now()
);

create table projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  join_code text unique not null,
  owner_id uuid references profiles(id),
  created_at timestamptz default now()
);

create table project_members (
  project_id uuid references projects(id) on delete cascade,
  user_id uuid references profiles(id) on delete cascade,
  joined_at timestamptz default now(),
  primary key (project_id, user_id)
);

create table locations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  name text not null
);

create table snags (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  number int not null,
  title text not null,
  description text default '',
  location text,
  priority text default 'medium',
  status text default 'open',
  assignee uuid references profiles(id),
  creator uuid references profiles(id) not null,
  requires_approval boolean default false,
  materials text default '',
  photos jsonb default '[]',
  after_photo text,
  target_date date,
  pending_target_date date,
  pending_target_date_by uuid references profiles(id),
  created_at timestamptz default now(),
  deleted_at timestamptz
);

-- Auto-number snags per project
create or replace function set_snag_number()
returns trigger as $$
begin
  select coalesce(max(number), 0) + 1 into new.number
  from snags where project_id = new.project_id;
  return new;
end;
$$ language plpgsql;

create trigger trg_set_snag_number
before insert on snags
for each row execute function set_snag_number();

-- ---------- Helper functions ----------

-- Create a project and add the caller as owner + member, in one step
create or replace function create_project(p_name text)
returns projects as $$
declare
  new_project projects;
  code text;
begin
  code := upper(substr(md5(random()::text), 1, 6));
  insert into projects (name, join_code, owner_id)
  values (p_name, code, auth.uid())
  returning * into new_project;

  insert into project_members (project_id, user_id)
  values (new_project.id, auth.uid());

  return new_project;
end;
$$ language plpgsql security definer;

-- Join a project using its 6-character code
create or replace function join_project(p_code text)
returns projects as $$
declare
  target projects;
begin
  select * into target from projects where join_code = upper(p_code);
  if target.id is null then
    raise exception 'No project found with that code';
  end if;

  insert into project_members (project_id, user_id)
  values (target.id, auth.uid())
  on conflict do nothing;

  return target;
end;
$$ language plpgsql security definer;

-- ---------- Row Level Security ----------

alter table profiles enable row level security;
alter table projects enable row level security;
alter table project_members enable row level security;
alter table locations enable row level security;
alter table snags enable row level security;

-- Profiles: anyone signed in can view names (needed to show who's who); only edit your own
create policy "profiles are viewable by signed-in users" on profiles
  for select using (auth.uid() is not null);
create policy "users manage their own profile" on profiles
  for insert with check (auth.uid() = id);
create policy "users update their own profile" on profiles
  for update using (auth.uid() = id);

-- Projects: visible to members only
create policy "members can view their projects" on projects
  for select using (
    id in (select project_id from project_members where user_id = auth.uid())
  );

-- Project members: visible to fellow members
create policy "members can view project membership" on project_members
  for select using (
    project_id in (select project_id from project_members where user_id = auth.uid())
  );

-- Locations: members only
create policy "members can view locations" on locations
  for select using (
    project_id in (select project_id from project_members where user_id = auth.uid())
  );
create policy "members can add locations" on locations
  for insert with check (
    project_id in (select project_id from project_members where user_id = auth.uid())
  );

-- Snags: members only, full CRUD (app logic enforces creator/assignee rules)
create policy "members can view snags" on snags
  for select using (
    project_id in (select project_id from project_members where user_id = auth.uid())
  );
create policy "members can add snags" on snags
  for insert with check (
    project_id in (select project_id from project_members where user_id = auth.uid())
  );
create policy "members can update snags" on snags
  for update using (
    project_id in (select project_id from project_members where user_id = auth.uid())
  );

-- ---------- Storage ----------
-- After running this file, go to Storage → create a bucket named "snag-photos" (public).
-- Then run the two policy statements below.

insert into storage.buckets (id, name, public)
values ('snag-photos', 'snag-photos', true)
on conflict (id) do nothing;

create policy "anyone can view snag photos" on storage.objects
  for select using (bucket_id = 'snag-photos');
create policy "signed-in users can upload snag photos" on storage.objects
  for insert with check (bucket_id = 'snag-photos' and auth.uid() is not null);
