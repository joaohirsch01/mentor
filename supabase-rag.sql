-- Habilitar pgvector (rodar uma vez no Supabase SQL Editor)
create extension if not exists vector;

-- Tabela de chunks do livro
create table if not exists livro_chunks (
  id uuid default gen_random_uuid() primary key,
  livro text not null default 'o_poder_do_agora',
  chunk_index integer not null,
  texto text not null,
  embedding vector(1536),
  created_at timestamptz default now()
);

-- Índice de busca por similaridade (ivfflat, bom para poucos milhares de linhas)
create index if not exists livro_chunks_embedding_idx
  on livro_chunks using ivfflat (embedding vector_cosine_ops)
  with (lists = 50);

-- Função RPC para busca semântica (chamada via supabase.rpc)
create or replace function match_livro_chunks(
  query_embedding vector(1536),
  match_count int default 3
)
returns table (
  id uuid,
  texto text,
  similarity float
)
language sql stable
as $$
  select
    id,
    texto,
    1 - (embedding <=> query_embedding) as similarity
  from livro_chunks
  order by embedding <=> query_embedding
  limit match_count;
$$;
