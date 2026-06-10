import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";

const openai = new OpenAI({ apiKey: process.env.DEEPSEEK_API_KEY, baseURL: "https://api.deepseek.com" });
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function POST(req: NextRequest) {
  if (!process.env.DEEPSEEK_API_KEY) {
    return NextResponse.json({ error: "DEEPSEEK_API_KEY not configured" }, { status: 500 });
  }

  const { user_id = "joao", prompt: customPrompt } = await req.json() as {
    user_id?: string;
    prompt?: string;
  };

  const now = new Date();
  const ago90 = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();

  // Primary: active window (last 90 days) — what's alive now
  const { data: recent, error: recentErr } = await supabase
    .from("mapa_360")
    .select("categoria, subcategoria, resumo, created_at")
    .eq("user_id", user_id)
    .gte("created_at", ago90)
    .order("created_at", { ascending: false })
    .limit(80);

  if (recentErr) return NextResponse.json({ error: recentErr.message }, { status: 500 });

  // Historical: older entries for context (what was resolved, what came before)
  const { data: historical } = await supabase
    .from("mapa_360")
    .select("categoria, subcategoria, resumo, created_at")
    .eq("user_id", user_id)
    .lt("created_at", ago90)
    .order("created_at", { ascending: false })
    .limit(40);

  const entradas = recent ?? [];
  if (!entradas.length && !historical?.length) {
    return NextResponse.json({ error: "No entries to digest" }, { status: 400 });
  }

  const fmt = (e: { categoria: string; subcategoria: string | null; resumo: string; created_at: string }) =>
    `[${e.categoria}${e.subcategoria ? `/${e.subcategoria}` : ""}] ${e.resumo} (${e.created_at.split("T")[0]})`;

  const recentText = entradas.map(fmt).join("\n");
  const historicalText = (historical ?? []).map(fmt).join("\n");

  const entradasText = [
    recentText ? `=== ACTIVE WINDOW (last 90 days) ===\n${recentText}` : "",
    historicalText ? `=== HISTORICAL CONTEXT (older) ===\n${historicalText}` : "",
  ].filter(Boolean).join("\n\n");

  const defaultPrompt = `Given the following classified insights from a personal development app user — split into an active window (last 90 days) and historical context (older):

{entradas}

Generate a consolidated living profile. Be specific — use the user's own patterns, not generalizations.
Distinguish what is currently active from what has diminished or been resolved.

Output format (use exactly these headings):

## Who are you?
[2-3 sentences: core identity, stable values, what defines this person regardless of circumstances]

## Life Moment
[2-3 sentences: what is objectively happening in their life right now — circumstances, not feelings]

## What's Active Now
[the problems, patterns, and challenges that appear in the recent window — specific, dense]

## What's Working
[recurso_ativo and intencao_pratica entries: tools, practices, decisions that are producing results]

## What Has Shifted
[things that appear in historical context but not in the active window — resolved, diminished, or transformed. Mark clearly: "resolved:", "diminished:", "transformed:"]

## Horizon
[objetivo_horizonte entries: where the person's deeper self is pointing — stable desires anchored in being]`;

  const prompt = (customPrompt || defaultPrompt).replace("{entradas}", entradasText);

  const completion = await openai.chat.completions.create({
    model: "deepseek-chat",
    messages: [{ role: "user", content: prompt }],
    max_tokens: 1800,
    temperature: 0.4,
  });

  const resultado = completion.choices[0].message.content?.trim() ?? "";

  // salva o digest
  const { data: digest, error: saveErr } = await supabase
    .from("mapa_360_digest")
    .insert({
      user_id,
      prompt_usado: customPrompt || null,
      resultado,
      entradas_analisadas: entradas.length + (historical?.length ?? 0),
    })
    .select("id, created_at")
    .single();

  if (saveErr) {
    // tabela pode não existir ainda — retorna resultado sem salvar
    return NextResponse.json({ resultado, saved: false });
  }

  return NextResponse.json({ resultado, saved: true, id: digest.id, created_at: digest.created_at });
}

export async function GET() {
  // retorna o último digest
  const { data } = await supabase
    .from("mapa_360_digest")
    .select("id, resultado, prompt_usado, entradas_analisadas, created_at")
    .eq("user_id", "joao")
    .order("created_at", { ascending: false })
    .limit(5);

  return NextResponse.json({ digests: data ?? [] });
}
