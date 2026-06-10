import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export interface Trecho {
  texto: string;
  tema?: string;
  livro: string;
}

const LIVRO_LABELS: Record<string, string> = {
  o_poder_do_agora: "The Power of Now — Eckhart Tolle",
  a_new_earth:      "A New Earth — Eckhart Tolle",
  habitos_atomicos: "Atomic Habits — James Clear",
};

function livroLabel(key: string): string {
  return LIVRO_LABELS[key] ?? key.replace(/_/g, " ");
}

export async function buscarTrechosRelevantes(query: string, topK = 3): Promise<Trecho[]> {
  if (!process.env.OPENAI_API_KEY) return [];

  const embeddingRes = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: query,
  });

  const { data, error } = await supabase.rpc("match_livro_chunks", {
    query_embedding: embeddingRes.data[0].embedding,
    match_count: topK,
  });

  if (error || !data?.length) return [];
  return (data as { texto: string; tema?: string; livro: string }[]).map((d) => ({
    texto: d.texto,
    tema: d.tema ?? undefined,
    livro: d.livro,
  }));
}

export function formatarTrechosParaPrompt(trechos: Trecho[]): string {
  if (!trechos.length) return "";
  const linhas = trechos.map((t, i) => {
    const origem = livroLabel(t.livro);
    const tag = t.tema ? `[${t.tema}] ` : "";
    return `[${i + 1}] ${tag}${origem}\n"${t.texto}"`;
  });
  return `\n\nINSTRUCTION: If the user asks about any of these books or concepts contained in them, respond drawing directly from these excerpts and cite the source (e.g., "According to The Power of Now..." or "James Clear writes in Atomic Habits..."). In that case, you may use more than 3 sentences to give a complete answer.\n\nLIBRARY EXCERPTS:\n${linhas.join("\n\n")}`;
}
