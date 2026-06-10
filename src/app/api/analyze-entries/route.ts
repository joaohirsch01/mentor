import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";

const openai = new OpenAI({ apiKey: process.env.DEEPSEEK_API_KEY, baseURL: "https://api.deepseek.com" });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const SYSTEM_PROMPT = `You are a clinical psychologist specializing in Eckhart Tolle and personal development.
Analyze the user's transcripts/responses and extract insights for their 360 Map.

═══ THE 7 CATEGORIES — PRECISE DEFINITIONS ═══

**1. quem_voce_e** — DEEP IDENTITY (the permanent Being)
STABLE truths about who this person IS at their core — what does not change with circumstances.
These are fundamental values, beliefs about the world, what defines character.
✅ Correct: "Views life as a game of learning, not a final tribunal", "Has genuine religious values — church is a real place of belonging for them", "For them, discipline is the real form of freedom", "Wants to marry and have a family — that is the real horizon, part of who they are"
❌ Wrong: "Is changing", "Wants to improve", "Is afraid of attachment" (that is a pattern or moment)
Subcategory: keyword from the identity domain. Ex: "visao_de_mundo", "espiritualidade", "identidade_amorosa", "valores_fundamentais", "proposito_existencial"

**2. momento_vida** — CURRENT LIFE CIRCUMSTANCES (objective, temporal facts)
Concrete facts about WHAT IS HAPPENING in the person's life NOW — not what they are feeling.
Answers: "What is happening in this person's life? What are the factual circumstances of this moment?"
✅ Correct: "Leaving an 8-year relationship", "Returned to hometown, rented their own apartment near their mother", "Actively detoxing from cannabis after 10 years of daily use", "R$7k credit card debt; spent ~R$10k from investment returns over the year", "Has worked remotely for a New York company for 1.5 years"
❌ Wrong: "Seeking change", "Feels low energy", "Has difficulty with presence", "Wants to be more conscious" (that is a pattern or goal, NOT a life circumstance)
Subcategory: describes the factual theme of the circumstance. Ex: "termino_relacionamento_jade", "desintoxicacao_maconha", "situacao_financeira", "retorno_cidade_apartamento", "situacao_profissional"

**3. problema** — NAMED PROBLEM WITH REAL IMPACT
Specific behaviors or situations that cause active, concrete suffering.
The SUBCATEGORY must be the NAME OF THE PROBLEM ITSELF — not the life area (do not use "money", "health", "mental").
The summary must include specifics: frequency, monetary values, duration, impact across areas.
✅ Correct:
  {subcategoria: "fumar_maconha", resumo: "10 years of daily use, multiple joints/day at peak. Impact: dreamless sleep, social lethargy, drop in focus, R$3-4k/month spent. Triggers: boredom, situations with mother, social environments with use"}
  {subcategoria: "gastos_excessivos", resumo: "R$7k credit card debt; spent ~R$10k from investment returns. Pattern: spends on a few big things (R$2k in a weekend). Uses buying as an anesthetic — food delivery 3-4x/week"}
  {subcategoria: "beber_em_excesso", resumo: "Drinks impulsively without control, forgets half of parties. Hangover contaminates the week — still tired on Tuesday"}
  {subcategoria: "pornografia", resumo: "Used as anesthetic, not for pleasure — perceives it was a loss after doing it. Drains energy for the day and next. Triggers: anxious insomnia, loneliness, frustration"}
  {subcategoria: "asma_e_habitos_corpo", resumo: "Active asthma worsened by years of smoking. Oral hygiene in a near-irreversible state — habit never properly developed"}
❌ Wrong: subcategoria="money", subcategoria="mental", subcategoria="health" (too generic)
Other valid subcategory examples: "isolamento_social_pos_termino", "ruminacao_passado", "procrastinacao_profissional"

**4. padrao** — STRUCTURAL MIND/BEHAVIOR PATTERN (cross-cutting across multiple problems)
RECURRENT patterns that appear in multiple contexts — these are underlying mechanisms that generate the problems.
The subcategory is the NAME OF THE PATTERN.
✅ Correct:
  "impulsividade" — appears in spending, drinking, smoking, sex: zero space between stimulus and action
  "estado_interno_negativo" — the pain body seeking anesthesia: cannabis→ alcohol→ spending→ porn are symptoms of the same pattern
  "pensamentos_automaticos" — no choice in thinking; the mind takes over without observation
  "autoimagem_instavel" — oscillates between "lost, no reference" and "happy in my world" depending on external validation
  "perda_motivacao_conforme_melhora" — uses pain as fuel; when pain diminishes, motivation goes with it
  "fuga_sistematica" — travel, city changes, remote work as ways to avoid the present
  "sentir_vs_pensar" — feeling was pruned in childhood; lives in the mental world, without the anchor of feeling
❌ Wrong: "has cannabis" (that is a problem), "wants to change" (that is a goal), "is sad" (that is a life moment)

**5. objetivo_horizonte** — EXISTENTIAL DIRECTION (genuine desire anchored in Being, stable over months/years)
DISTINGUISH from intencao_pratica: this is about who they want to become or what kind of life they want to live — not a short-term action.
Criterion: does this desire anchor in being or flee the present? Is it stable across time, not dependent on current mood?
✅ Correct:
  {subcategoria: "familia", resumo: "To marry someone with good values and have children — that is the real horizon, not just adventures. Part of how they were raised and where they want to go"}
  {subcategoria: "missao_trabalho", resumo: "Work with meaning — a mission that generates income and makes sense at the level of being. Not to work just for money; wants something that doesn't make them sick"}
  {subcategoria: "sobriedade_permanente", resumo: "Never returning to cannabis — knows it is the victory that leads to all the others"}
  {subcategoria: "presenca_equilibrio", resumo: "Balanced life of sports, authentic friendships, discipline, presence — away from the party/drinking/drugs cycle"}
❌ Wrong: "wants to go to Argentina" when in crisis (ego escape), "wants to restrict spending this weekend" (that is intencao_pratica)

**6. intencao_pratica** — SPECIFIC SHORT-TERM ACTION DECIDED (concrete, operational, has implicit deadline)
A behavior change the person explicitly decided to implement — specific, actionable, bounded in time.
DISTINGUISH from objetivo_horizonte (existential direction) — this is a concrete decision, not a life direction.
✅ Correct:
  {subcategoria: "restricao_acesso_dinheiro", resumo: "Decided to move money to an account without easy access to avoid depending on willpower for spending control"}
  {subcategoria: "planejar_fds_antecipado", resumo: "Plan the weekend before it happens: define spending limit, which day to go out, Sunday reserved for recovery and Monday prep"}
  {subcategoria: "ja_te_respondo_tecnica", resumo: "Before accepting any invitation or impulse decision: 'I'll get back to you' — buys time to think consciously before committing"}
❌ Wrong: "wants to be more disciplined" (existential), "wants to find love" (objetivo_horizonte)

**7. recurso_ativo** — TOOL OR PRACTICE ACTIVELY BEING USED WITH RESULTS
Something the person IS DOING NOW that is working — a technique, habit, or practice with observed positive impact.
DISTINGUISH from objetivo_horizonte (desired) — this is already happening, with concrete results the person mentions.
✅ Correct:
  {subcategoria: "rotina_matinal_15_topicos", resumo: "Rereads 15 life topics every morning including triggers, problems, motivations. Identified as the main guard against forgetting the scale of problems — the key reason past relapses happened"}
  {subcategoria: "respiracao_autorregulacao", resumo: "5 deep breaths as immediate response to compulsion urges. Used in moments of cannabis craving and impulsivity. Brain interprets as already regulated — reduces urge to act automatically"}
  {subcategoria: "diario_reflexao", resumo: "Daily written reflection surfacing patterns and insights — brought concrete awareness of cannabis-induced unconsciousness and relationship trauma echoes"}
❌ Wrong: "wants to meditate" (goal, not active), "thinking about starting a routine" (not yet active)

═══ CRITICAL RULES ═══
1. Do NOT place psychological states in momento_vida ("seeking change", "feels fear", "feels anxiety" → pattern or problem)
2. Do NOT use generic subcategories: "general", "various", "mental", "emotional", "money", "health"
3. BE SPECIFIC: proper names, monetary values, frequencies, durations, concrete impacts
4. One entry can generate multiple insights in DIFFERENT categories
5. momento_vida and quem_voce_e are rare and precious — extract only when CLEARLY of that nature
6. If in doubt between momento_vida and pattern: prefer pattern
7. Do NOT duplicate: if something was already said in another form, do not repeat it with different words
8. For problema and padrao: the summary must be DENSE — not "has a problem with X" but "X happens in this specific way with this concrete impact"
9. intencao_pratica: only extract when the person explicitly DECIDED something concrete — not a wish or vague intention
10. recurso_ativo: only extract when the person describes something they ARE DOING with observed results — not a plan

Return ONLY valid JSON, no markdown, no explanation:
{
  "classificacoes": [
    {
      "categoria": "string",
      "subcategoria": "string",
      "resumo": "string (max 250 chars, third person, with specific details)",
      "trecho_original": "string (exact excerpt of what the user said, max 300 chars)",
      "fonte_response_id": "string (id of the source response)"
    }
  ]
}

Ignore entries without relevant content ("done", "ok", single-word responses).
Focus on deep patterns, concrete life circumstances, nameable problems, real identity.`;

type ConvMsg = { role: string; text: string };

export async function POST(req: NextRequest) {
  if (!process.env.DEEPSEEK_API_KEY) {
    return NextResponse.json({ error: "DEEPSEEK_API_KEY not configured" }, { status: 500 });
  }

  const { user_id = "joao", response_ids } = await req.json() as {
    user_id?: string;
    response_ids?: string[];
  };

  // busca entradas já analisadas para excluir
  const { data: analisadas } = await supabase
    .from("mapa_360")
    .select("fonte_response_id")
    .eq("user_id", user_id)
    .not("fonte_response_id", "is", null);

  const idsAnalisados = new Set(
    (analisadas ?? [])
      .map((r: { fonte_response_id: string }) => r.fonte_response_id)
      .filter(Boolean)
  );

  // separa UUIDs de responses dos IDs de conversa_sessions (prefixo "conv_")
  const responseIdsAnalisados = [...idsAnalisados].filter(id => !id.startsWith("conv_"));

  // ── RESPONSES (rotina, diário, gratidão, etc.) ──
  let baseQuery = supabase
    .from("responses")
    .select("id, stage_key, stage_name, question, transcript, created_at")
    .not("transcript", "is", null)
    .neq("transcript", "")
    .order("created_at", { ascending: false })
    .limit(40);

  if (response_ids?.length) {
    baseQuery = supabase
      .from("responses")
      .select("id, stage_key, stage_name, question, transcript, created_at")
      .in("id", response_ids)
      .not("transcript", "is", null)
      .neq("transcript", "");
  } else if (responseIdsAnalisados.length) {
    baseQuery = supabase
      .from("responses")
      .select("id, stage_key, stage_name, question, transcript, created_at")
      .not("transcript", "is", null)
      .neq("transcript", "")
      .not("id", "in", `(${responseIdsAnalisados.join(",")})`)
      .order("created_at", { ascending: false })
      .limit(40);
  }

  const { data: responses, error: fetchErr } = await baseQuery;
  if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });

  // ── CONVERSAS COMPACTADAS (Stage 1 output — preferred source) ──
  const { data: compactadas } = await supabase
    .from("conversas_compactadas")
    .select("id, source, session_date, compact, created_at")
    .eq("user_id", user_id)
    .order("session_date", { ascending: false })
    .limit(30);

  const compactadasNovas = (compactadas ?? []).filter(
    (s: { id: string }) => !idsAnalisados.has(`cmp_${s.id}`)
  );

  // ── CONVERSA_SESSIONS raw (fallback — only if no compacted version exists) ──
  const { data: conversas } = await supabase
    .from("conversa_sessions")
    .select("id, number, transcript, created_at")
    .eq("user_id", user_id)
    .order("created_at", { ascending: false })
    .limit(10);

  // only include raw sessions that do NOT have a compacted equivalent
  const compactedRefs = new Set(
    (compactadas ?? []).map((c: { id: string; source: string; session_date: string; compact: string; created_at: string; session_ref?: string | null }) => c.session_ref ?? null).filter(Boolean)
  );
  const conversasNovas = (conversas ?? []).filter(
    (s: { id: string }) => !idsAnalisados.has(`conv_${s.id}`) && !compactedRefs.has(s.id)
  );

  // ── monta texto de todas as fontes ──
  const partsResponses = (responses ?? []).map((e: {
    id: string; stage_key: string; question: string | null; transcript: string | null; created_at: string;
  }) => `[ID: ${e.id}] [${e.stage_key}] [${e.created_at.split("T")[0]}]
Question: ${e.question ?? "—"}
Response: ${e.transcript}`);

  // compacted sessions — clean, dense, already processed
  const partsCompactadas = compactadasNovas.map((s: {
    id: string; source: string; session_date: string; compact: string;
  }) => `[ID: cmp_${s.id}] [${s.source}] [${s.session_date}]\n${s.compact}`);

  // raw sessions — fallback for older data without compaction
  const partsConversas = conversasNovas.map((s: {
    id: string; number: number; transcript: ConvMsg[]; created_at: string;
  }) => {
    const msgs = (s.transcript ?? []) as ConvMsg[];
    const lines = msgs
      .filter(m => m.role === "user")
      .map(m => `User: ${m.text}`)
      .join("\n");
    return `[ID: conv_${s.id}] [chat_conversa_raw] [${s.created_at.split("T")[0]}]\n${lines}`;
  });

  const allParts = [...partsCompactadas, ...partsResponses, ...partsConversas];
  if (!allParts.length) return NextResponse.json({ message: "No new entries to analyze", count: 0 });

  const entriesText = allParts.join("\n\n---\n\n");

  const completion = await openai.chat.completions.create({
    model: "deepseek-chat",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `Analyze these user entries and extract genuine insights for the 360 Map:\n\n${entriesText}` },
    ],
    response_format: { type: "json_object" },
    temperature: 0.2,
  });

  const rawText = completion.choices[0].message.content ?? "";

  let classificacoes: Array<{
    categoria: string; subcategoria: string; resumo: string;
    trecho_original: string; fonte_response_id: string;
  }> = [];

  try {
    const parsed = JSON.parse(rawText);
    classificacoes = parsed.classificacoes ?? [];
  } catch {
    console.error("[analyze] JSON parse error:", rawText.slice(0, 200));
    return NextResponse.json({ error: "Invalid response from GPT", raw: rawText.slice(0, 500) }, { status: 500 });
  }

  if (!classificacoes.length) {
    return NextResponse.json({ message: "No classifiable insights found", count: 0 });
  }

  const rows = classificacoes.map(c => ({
    user_id,
    categoria: c.categoria,
    subcategoria: c.subcategoria || null,
    resumo: c.resumo,
    trecho_original: c.trecho_original,
    fonte_response_id: c.fonte_response_id || null,
    revisado: true,
    aprovado: true as boolean | null,
  }));

  const { error: insertErr } = await supabase.from("mapa_360").insert(rows);
  if (insertErr) return NextResponse.json({ error: insertErr.message }, { status: 500 });

  console.log(`[analyze] ${rows.length} insights for ${user_id} (responses: ${responses?.length ?? 0}, compacted: ${compactadasNovas.length}, raw: ${conversasNovas.length})`);
  return NextResponse.json({ count: rows.length, classificacoes });
}
