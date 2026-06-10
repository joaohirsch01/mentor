create table user_progress (
  user_id text primary key,
  meditation_idx integer not null default 0,
  lesson_idx integer not null default 0,
  updated_at timestamptz default now()
);

alter table user_progress enable row level security;
create policy "allow all" on user_progress for all using (true) with check (true);

insert into user_progress (user_id) values ('joao') on conflict do nothing;
