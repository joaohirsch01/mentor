-- Sessões do app mentor
create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null default 'joao',
  created_at timestamptz default now(),
  completed_at timestamptz,
  day_label text
);

-- Respostas de cada etapa
create table responses (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete cascade,
  stage_name text not null,
  stage_key text not null,
  transcript text,
  created_at timestamptz default now()
);

-- Acesso público (sem auth por enquanto)
alter table sessions enable row level security;
alter table responses enable row level security;

create policy "allow all" on sessions for all using (true) with check (true);
create policy "allow all" on responses for all using (true) with check (true);
