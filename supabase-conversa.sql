-- Sessões do chat de Reflexão (mentor + usuário)
create table conversa_sessions (
  id text primary key,
  user_id text not null default 'joao',
  number integer not null,
  created_at timestamptz default now(),
  transcript jsonb not null default '[]'
);

alter table conversa_sessions enable row level security;
create policy "allow all" on conversa_sessions for all using (true) with check (true);
