import { NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import { buscarTrechosRelevantes, formatarTrechosParaPrompt } from "@/lib/rag";

const openai = new OpenAI({ apiKey: process.env.DEEPSEEK_API_KEY, baseURL: "https://api.deepseek.com" });
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function GET() {
  if (!process.env.DEEPSEEK_API_KEY) {
    return NextResponse.json({ question: null });
  }

  const { data: perfil } = await supabase
    .from("mapa_360")
    .select("categoria, subcategoria, resumo")
    .eq("user_id", "joao")
    .order("created_at", { ascending: false })
    .limit(20);

  if (!perfil?.length) return NextResponse.json({ question: null });

  const perfilText = perfil.map((p: { categoria: string; subcategoria: string | null; resumo: string }) =>
    `[${p.categoria}${p.subcategoria ? `/${p.subcategoria}` : ""}] ${p.resumo}`
  ).join("\n");

  const trechos = await buscarTrechosRelevantes(perfilText, 2).catch(() => []);
  const trechosFormatados = formatarTrechosParaPrompt(trechos);

  const completion = await openai.chat.completions.create({
    model: "deepseek-chat",
    messages: [{
      role: "user",
      content: `Given this profile of a user of a presence/meditation app in the style of Eckhart Tolle:

${perfilText}${trechosFormatados}

Generate ONE journal question for today. Rules:
- Touches on something unresolved or an active pattern
- Invites self-observation, not resolution
- Simple, direct language, in the Tolle spirit
- Maximum 15 words
- No quotes, no explanation, just the question`,
    }],
    max_tokens: 60,
    temperature: 0.7,
  });

  const question = completion.choices[0].message.content?.trim() ?? null;
  return NextResponse.json({ question });
}
