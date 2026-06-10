-- Adiciona coluna tema (rodar no Supabase SQL Editor)
ALTER TABLE livro_chunks ADD COLUMN IF NOT EXISTS tema text;

-- Atualiza a RPC para retornar livro e tema junto com o texto
CREATE OR REPLACE FUNCTION match_livro_chunks(
  query_embedding vector(1536),
  match_count int default 3
)
RETURNS TABLE (
  id uuid,
  livro text,
  texto text,
  tema text,
  similarity float
)
LANGUAGE sql STABLE
AS $$
  SELECT
    id,
    livro,
    texto,
    tema,
    1 - (embedding <=> query_embedding) AS similarity
  FROM livro_chunks
  ORDER BY embedding <=> query_embedding
  LIMIT match_count;
$$;
