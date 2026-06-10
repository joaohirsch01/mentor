/**
 * Ingestão do livro no Supabase para RAG.
 * Uso: npx tsx scripts/ingest-book.ts <caminho-do-livro.txt|epub>
 */

import fs from "fs";
import path from "path";
import os from "os";
import { execSync } from "child_process";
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
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const CHUNK_WORDS = 300;
const OVERLAP_WORDS = 60;

function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function readEpub(epubPath: string): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "epub-"));
  try {
    execSync(`unzip -q "${epubPath}" -d "${tmpDir}"`);
    const htmlFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(html|xhtml|htm)$/i.test(entry.name)) htmlFiles.push(full);
      }
    };
    walk(tmpDir);
    htmlFiles.sort();
    return htmlFiles.map((f) => stripHtml(fs.readFileSync(f, "utf-8"))).join("\n\n");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function chunkText(text: string): string[] {
  const clean = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let i = 0;
  while (i < words.length) {
    const chunk = words.slice(i, i + CHUNK_WORDS).join(" ");
    if (chunk.trim().length > 50) chunks.push(chunk);
    i += CHUNK_WORDS - OVERLAP_WORDS;
  }
  return chunks;
}

async function embedBatch(texts: string[]): Promise<number[][]> {
  const res = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: texts,
  });
  return res.data.map((d) => d.embedding);
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

async function listBooks(): Promise<void> {
  const { data } = await supabase.from("livro_chunks").select("livro");
  if (!data?.length) { console.log("Nenhum livro ingerido ainda."); return; }
  const counts: Record<string, number> = {};
  for (const r of data) counts[r.livro] = (counts[r.livro] ?? 0) + 1;
  console.log("\nLivros ingeridos:");
  for (const [k, v] of Object.entries(counts)) console.log(`  • ${k} (${v} chunks)`);
}

async function main() {
  // --list: lista livros ingeridos
  if (process.argv[2] === "--list") { await listBooks(); return; }

  const filePath = process.argv[2];
  if (!filePath) {
    console.error("Uso:\n  npx tsx scripts/ingest-book.ts <livro.txt|epub> [nome-chave]\n  npx tsx scripts/ingest-book.ts --list");
    process.exit(1);
  }

  const resolved = path.resolve(filePath);
  // nome-chave: 2º argumento ou derivado do nome do arquivo
  const rawName = process.argv[3] ?? path.basename(resolved, path.extname(resolved));
  const livroKey = slugify(rawName);

  console.log(`\nLivro: ${livroKey}`);
  const isEpub = resolved.toLowerCase().endsWith(".epub");
  console.log(`Lendo ${isEpub ? "EPUB" : "TXT"}...`);
  const text = isEpub ? readEpub(resolved) : fs.readFileSync(resolved, "utf-8");

  const chunks = chunkText(text);
  console.log(`${chunks.length} chunks gerados (${CHUNK_WORDS} palavras cada, overlap ${OVERLAP_WORDS})\n`);

  // remove versão anterior deste livro antes de reinserir
  const { error: delErr } = await supabase.from("livro_chunks").delete().eq("livro", livroKey);
  if (delErr) { console.error("Erro ao limpar tabela:", delErr.message); process.exit(1); }

  const EMBED_BATCH = 100;
  const INSERT_BATCH = 50;
  const rows: { livro: string; chunk_index: number; texto: string; embedding: number[] }[] = [];

  for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
    const batch = chunks.slice(i, i + EMBED_BATCH);
    const embeddings = await embedBatch(batch);
    for (let j = 0; j < batch.length; j++) {
      rows.push({ livro: livroKey, chunk_index: i + j, texto: batch[j], embedding: embeddings[j] });
    }
    process.stdout.write(`\rEmbeddings: ${Math.min(i + EMBED_BATCH, chunks.length)}/${chunks.length}`);
  }
  console.log("\n");

  for (let i = 0; i < rows.length; i += INSERT_BATCH) {
    const { error } = await supabase.from("livro_chunks").insert(rows.slice(i, i + INSERT_BATCH));
    if (error) { console.error("\nErro ao inserir:", error.message); process.exit(1); }
    process.stdout.write(`\rInserindo: ${Math.min(i + INSERT_BATCH, rows.length)}/${rows.length}`);
  }

  console.log("\n\nPronto! Livro ingerido com sucesso.");
}

main().catch((err) => { console.error(err); process.exit(1); });
