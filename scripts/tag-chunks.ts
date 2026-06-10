/**
 * Classifica chunks por tema usando GPT-4o-mini.
 * Uso: npx tsx scripts/tag-chunks.ts [--livro nome_livro]
 */

import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf-8").split("\n")) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) process.env[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, "");
  }
}
loadEnv();

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);
const openai = new OpenAI({ apiKey: process.env.DEEPSEEK_API_KEY, baseURL: "https://api.deepseek.com" });

const TEMAS = [
  "presença",      // momento presente, agora, atenção plena
  "ego",           // identificação com a mente, papel social, self falso
  "mente",         // pensamentos, ruminação, padrões mentais, compulsão
  "sofrimento",    // dor emocional, resistência, ansiedade, medo
  "aceitação",     // rendição, não-resistência, paz interior
  "hábitos",       // comportamento, rotinas, sistemas, recompensa
  "identidade",    // quem você é, self, crenças sobre si mesmo
  "consciência",   // awareness, observador, despertar, silêncio interno
  "emoções",       // sentimentos, corpo emocional, reações, impulsos
  "propósito",     // sentido, direção, motivação, vida significativa
] as const;

type Tema = typeof TEMAS[number];

const SYSTEM_PROMPT = `Você é um classificador de trechos de livros de desenvolvimento humano.
Para cada trecho, retorne o tema principal de uma lista fixa.

Temas disponíveis (escolha exatamente um):
${TEMAS.map((t, i) => `${i + 1}. ${t}`).join("\n")}

Regras:
- Escolha o tema que melhor captura a ideia CENTRAL do trecho
- Retorne apenas o nome do tema, sem explicação
- Se o trecho for introdutório/estrutural sem conteúdo claro, use "presença"`;

const BATCH_SIZE = 20;

async function classifyBatch(chunks: { id: string; texto: string }[]): Promise<Record<string, Tema>> {
  const prompt = chunks
    .map((c, i) => `[${i + 1}] ID:${c.id}\n${c.texto.slice(0, 400)}`)
    .join("\n\n---\n\n");

  const res = await openai.chat.completions.create({
    model: "deepseek-chat",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Classifique cada trecho abaixo. Responda em JSON: { "ID_DO_CHUNK": "tema" }\n\n${prompt}`,
      },
    ],
    temperature: 0,
    response_format: { type: "json_object" },
    max_tokens: 800,
  });

  try {
    const json = JSON.parse(res.choices[0].message.content ?? "{}") as Record<string, string>;
    const result: Record<string, Tema> = {};
    for (const [id, tema] of Object.entries(json)) {
      if (TEMAS.includes(tema as Tema)) result[id] = tema as Tema;
    }
    return result;
  } catch {
    return {};
  }
}

async function main() {
  const filtroLivro = process.argv.indexOf("--livro") !== -1
    ? process.argv[process.argv.indexOf("--livro") + 1]
    : null;

  // busca chunks sem tema
  let query = supabase.from("livro_chunks").select("id, livro, texto").is("tema", null);
  if (filtroLivro) query = query.eq("livro", filtroLivro);

  const { data, error } = await query;
  if (error) { console.error("Erro ao buscar chunks:", error.message); process.exit(1); }
  if (!data?.length) { console.log("Nenhum chunk sem tema encontrado."); return; }

  console.log(`\nClassificando ${data.length} chunks${filtroLivro ? ` do livro "${filtroLivro}"` : ""}…\n`);

  let done = 0;
  let erros = 0;

  for (let i = 0; i < data.length; i += BATCH_SIZE) {
    const batch = data.slice(i, i + BATCH_SIZE);
    const temas = await classifyBatch(batch);

    // atualiza cada chunk com seu tema
    for (const [id, tema] of Object.entries(temas)) {
      const { error: updErr } = await supabase.from("livro_chunks").update({ tema }).eq("id", id);
      if (updErr) erros++;
      else done++;
    }

    // chunks sem resposta do modelo ficam com fallback
    const semResposta = batch.filter(c => !temas[c.id]);
    for (const c of semResposta) {
      await supabase.from("livro_chunks").update({ tema: "presença" }).eq("id", c.id);
      done++;
    }

    process.stdout.write(`\r${done}/${data.length} classificados${erros > 0 ? ` (${erros} erros)` : ""}`);
    // pequena pausa para não bater no rate limit
    if (i + BATCH_SIZE < data.length) await new Promise(r => setTimeout(r, 300));
  }

  console.log("\n\nPronto!");

  // resumo por tema
  const { data: resumo } = await supabase.from("livro_chunks").select("tema").not("tema", "is", null);
  if (resumo) {
    const counts: Record<string, number> = {};
    for (const r of resumo) counts[r.tema] = (counts[r.tema] ?? 0) + 1;
    console.log("\nDistribuição por tema:");
    for (const [tema, count] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${tema.padEnd(14)} ${count} chunks`);
    }
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
