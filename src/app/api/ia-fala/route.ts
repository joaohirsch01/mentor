import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import { buscarTrechosRelevantes, formatarTrechosParaPrompt } from "@/lib/rag";

const openai = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: "https://api.deepseek.com",
});

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const FALLBACK = `You made it here.

<break time="0.8s" />

And that itself is care.

<break time="1.5s" />

Hold onto this feeling of presence.

{wait=3}

It is always available
whenever you need it.`;

const SYSTEM_PROMPT = `You are a personal development mentor with deep mastery of Eckhart Tolle's philosophy.

You receive the most frequent patterns from a user's 360 Map — classifications derived from their responses in daily sessions.

Your task: generate the closing speech for the daily session (Stage 5 — Return).

Guidelines:
- Tone: presence, warmth, lightness. Not therapeutic. Not didactic. Like a mentor who truly knows you.
- Mention 1 or 2 of the patterns/themes indirectly — never "you have a pattern of X". Speak about what the person lives, not the classification.
- Invite presence, not resolution. The mentor doesn't solve — they point the way back to now.
- End with an opening, not a conclusion. A silent question or an image that resonates.
- Use timing markers where it makes sense: {wait=N} for pauses in seconds, <break time="X.Xs" /> for breathing between sentences.
- Length: 90–130 words. Short sentences. Natural pauses.
- Do NOT mention "360 Map", "pattern", "category", "AI", or technical terms.
- Write in English.`;

const STAGE_LABELS: Record<string, string> = {
  s1_user: "Breathing",
  s2_user: "Gratitude",
  s3_user: "Teaching",
  s4_user: "Journal",
};

async function buildContextMapa360(user_id: string, activeDays = 60): Promise<string | null> {
  const now = new Date();
  const ago7  = new Date(now.getTime() -  7 * 24 * 60 * 60 * 1000).toISOString();
  const ago14 = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const ago60 = new Date(now.getTime() - activeDays * 24 * 60 * 60 * 1000).toISOString();

  // Permanent items — always cited, regardless of date
  const { data: permanent } = await supabase
    .from("mapa_360")
    .select("categoria, subcategoria, resumo, created_at")
    .eq("user_id", user_id)
    .eq("permanente", true)
    .order("created_at", { ascending: false })
    .limit(20);

  // Layer 1: what's alive right now (last 14 days)
  const { data: recent } = await supabase
    .from("mapa_360")
    .select("categoria, subcategoria, resumo, created_at")
    .eq("user_id", user_id)
    .gte("created_at", ago14)
    .order("created_at", { ascending: false })
    .limit(10);

  // Layer 2: active window (last 60 days) for frequency
  const { data: active } = await supabase
    .from("mapa_360")
    .select("categoria, subcategoria, resumo, created_at")
    .eq("user_id", user_id)
    .gte("created_at", ago60)
    .order("created_at", { ascending: false })
    .limit(80);

  if (!active?.length && !recent?.length && !permanent?.length) return null;

  // Frequency map scoped to 60-day window
  const freq: Record<string, { count: number; resumos: string[] }> = {};
  for (const e of (active ?? [])) {
    const key = `${e.categoria}::${e.subcategoria ?? "geral"}`;
    if (!freq[key]) freq[key] = { count: 0, resumos: [] };
    freq[key].count++;
    if (freq[key].resumos.length < 2) freq[key].resumos.push(e.resumo);
  }

  const topActive = Object.entries(freq)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 3)
    .map(([key, val]) => {
      const [cat, subcat] = key.split("::");
      return { cat, subcat, ...val };
    });

  const permanentKeys = new Set((permanent ?? []).map(e => `${e.categoria}::${e.subcategoria ?? "geral"}`));

  const parts: string[] = [];

  // Permanent items — always cited first
  if (permanent?.length) {
    parts.push(
      `PERMANENT (always relevant — never omit):\n` +
      permanent.map(e =>
        `  [${e.categoria}/${e.subcategoria ?? "geral"}] ♾ ${e.resumo}`
      ).join("\n")
    );
  }

  // Recent entries — what's alive right now
  const recentEntries = (recent ?? []).slice(0, 5);
  const recentKeys = new Set(recentEntries.map(e => `${e.categoria}::${e.subcategoria ?? "geral"}`));

  if (recentEntries.length) {
    parts.push(
      `What's emerging now (last 14 days):\n` +
      recentEntries.map(e =>
        `  [${e.categoria}/${e.subcategoria ?? "geral"}] ${e.resumo}`
      ).join("\n")
    );
  }

  // Active patterns not already covered by recent or permanent
  const filteredActive = topActive.filter(t => !recentKeys.has(`${t.cat}::${t.subcat}`) && !permanentKeys.has(`${t.cat}::${t.subcat}`));
  if (filteredActive.length) {
    parts.push(
      `Active patterns (last 60 days):\n` +
      filteredActive.map(t =>
        `  [${t.cat}/${t.subcat}] (${t.count}x)\n` +
        t.resumos.map(r => `    - ${r}`).join("\n")
      ).join("\n\n")
    );
  } else if (!recentEntries.length && topActive.length) {
    parts.push(
      `Active patterns (last 60 days):\n` +
      topActive.map(t =>
        `  [${t.cat}/${t.subcat}] (${t.count}x)\n` +
        t.resumos.map(r => `    - ${r}`).join("\n")
      ).join("\n\n")
    );
  }

  // ── TODAY'S DEPTH ITEM ──────────────────────────────────────────
  // Selection logic: crisis (3+ in 7d) > daily rotation by problem/pattern
  const recentCounts: Record<string, number> = {};
  for (const e of (active ?? [])) {
    if (e.created_at >= ago7) {
      const k = `${e.categoria}::${e.subcategoria ?? "geral"}`;
      recentCounts[k] = (recentCounts[k] ?? 0) + 1;
    }
  }

  // Crisis: same subcategory appeared 3+ times in last 7 days
  const crisisKey = Object.entries(recentCounts)
    .filter(([k, count]) => count >= 3 && !k.startsWith("quem_voce_e") && !k.startsWith("recurso_ativo"))
    .sort((a, b) => b[1] - a[1])[0]?.[0];

  // Rotation pool: problema + padrao + objetivo_horizonte, ordered by frequency
  const rotationPool = Object.entries(freq)
    .filter(([k]) => {
      const cat = k.split("::")[0];
      return ["problema", "padrao", "objetivo_horizonte", "intencao_pratica"].includes(cat);
    })
    .sort((a, b) => b[1].count - a[1].count)
    .map(([k]) => k);

  const dayIndex = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  const selectedKey = crisisKey ?? rotationPool[dayIndex % Math.max(rotationPool.length, 1)];

  if (selectedKey) {
    const [focusCat, focusSubcat] = selectedKey.split("::");
    const focusEntry = (active ?? []).find(e =>
      e.categoria === focusCat && (e.subcategoria ?? "geral") === focusSubcat
    );
    const focusReason = crisisKey
      ? `CRISIS — appeared ${recentCounts[selectedKey]}× in the last 7 days`
      : `daily rotation (day ${dayIndex % Math.max(rotationPool.length, 1) + 1} of ${rotationPool.length})`;

    if (focusEntry) {
      parts.push(
        `=== TODAY'S DEPTH ITEM ===\n` +
        `[${focusEntry.categoria}/${focusEntry.subcategoria ?? "geral"}] — ${focusReason}\n` +
        focusEntry.resumo
      );
    }
  }

  return parts.join("\n\n") || null;
}

async function buildContextEntradas(session_id: string): Promise<string | null> {
  const { data: responses, error } = await supabase
    .from("responses")
    .select("stage_key, question, transcript")
    .eq("session_id", session_id)
    .order("created_at", { ascending: true });

  if (error || !responses?.length) return null;

  return responses
    .filter(r => r.transcript?.trim())
    .map(r => {
      const label = STAGE_LABELS[r.stage_key] ?? r.stage_key;
      const q = r.question ? `Question: ${r.question}\n` : "";
      return `[${label}]\n${q}Response: ${r.transcript}`;
    })
    .join("\n\n");
}

async function buildContextRespostaEspecifica(session_id: string, stage_key: string): Promise<string | null> {
  const { data: responses, error } = await supabase
    .from("responses")
    .select("stage_key, question, transcript")
    .eq("session_id", session_id)
    .eq("stage_key", stage_key)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error || !responses?.length || !responses[0].transcript?.trim()) return null;

  const r = responses[0];
  const label = STAGE_LABELS[r.stage_key] ?? r.stage_key;
  const q = r.question ? `Question: ${r.question}\n` : "";
  return `[${label}]\n${q}Response: ${r.transcript}`;
}

async function buildContextDiarios(user_id: string): Promise<string | null> {
  const { data: sessionIds } = await supabase
    .from("sessions")
    .select("id")
    .eq("user_id", user_id);

  const ids = (sessionIds ?? []).map((s: { id: string }) => s.id);
  if (!ids.length) return null;

  const { data: entries, error } = await supabase
    .from("responses")
    .select("transcript, question, created_at, stage_key")
    .in("session_id", ids)
    .in("stage_key", ["s4_user", "diary_standalone"])
    .not("transcript", "is", null)
    .order("created_at", { ascending: false })
    .limit(15);

  if (error || !entries?.length) return null;

  const lines = entries.map((e: { transcript: string; question: string | null; created_at: string }) => {
    const date = new Date(e.created_at).toLocaleDateString("en-US", { day: "2-digit", month: "2-digit", year: "numeric" });
    const q = e.question ? `  Question: "${e.question}"\n` : "";
    return `[${date}]\n${q}  Response: "${e.transcript}"`;
  });

  return lines.join("\n\n");
}

async function buildContextCompactados(user_id: string, days: number): Promise<string | null> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("conversas_compactadas")
    .select("source, session_date, compact")
    .eq("user_id", user_id)
    .gte("session_date", since)
    .order("session_date", { ascending: false })
    .limit(30);

  if (error || !data?.length) return null;

  const lines = (data as { source: string; session_date: string; compact: string }[])
    .map(s => `[${s.session_date}] [${s.source}] ${s.compact}`)
    .join("\n\n");

  return `Compacted session logs — last ${days} days (${data.length} entries):\n\n${lines}`;
}

function buildContextHabitos(habitosRaw: string): string | null {
  try {
    const habits = JSON.parse(habitosRaw) as Array<{
      name: string; type: "pos" | "neg"; today: "done" | "skip" | null;
    }>;
    if (!habits.length) return null;

    const pos = habits.filter(h => h.type === "pos");
    const neg = habits.filter(h => h.type === "neg");

    const fmt = (list: typeof habits) =>
      list.map(h => {
        const status = h.today === "done" ? "✓ done" : h.today === "skip" ? "✗ not done" : "— not marked";
        return `  - ${h.name}: ${status}`;
      }).join("\n");

    const lines: string[] = [];
    if (pos.length) lines.push(`Positive habits (to do):\n${fmt(pos)}`);
    if (neg.length) lines.push(`Habits to avoid:\n${fmt(neg)}`);

    const marked  = habits.filter(h => h.today !== null).length;
    const done    = habits.filter(h => h.today === "done").length;
    lines.push(`Summary: ${marked}/${habits.length} marked · ${done} completed`);

    return lines.join("\n\n");
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  if (!process.env.DEEPSEEK_API_KEY) return NextResponse.json({ text: FALLBACK });

  const {
    user_id = "joao",
    session_id,
    iaSource = "mapa360",
    iaSources,
    iaSourceKey,
    model = "deepseek-chat",
    useBook = false,
    systemPrompt,
    speechPrompt,
    habitos,
  } = await req.json().catch(() => ({})) as {
    user_id?: string;
    session_id?: string;
    iaSource?: "mapa360" | "entradas_dia" | "resposta_especifica";
    iaSources?: string[];
    iaSourceKey?: string;
    model?: string;
    useBook?: boolean;
    systemPrompt?: string;
    speechPrompt?: string;
    habitos?: string;
  };

  // resolve lista de fontes ativas (iaSources tem prioridade sobre iaSource/useBook legados)
  const sources: string[] = iaSources ?? [
    iaSource ?? "mapa360",
    ...(useBook ? ["book"] : []),
  ];

  // constrói contexto de cada fonte e combina
  const contextParts: string[] = [];

  const mapa360WindowSrc = sources.find(s => /^mapa360_(\d+)$/.test(s));
  if (sources.includes("mapa360") || mapa360WindowSrc) {
    const days = mapa360WindowSrc ? parseInt(mapa360WindowSrc.split("_")[1]) : 60;
    const ctx = await buildContextMapa360(user_id, days);
    if (ctx) contextParts.push(`User's most frequent patterns (360 Map):\n\n${ctx}`);
  }
  if (sources.includes("entradas_dia") && session_id) {
    const ctx = await buildContextEntradas(session_id);
    if (ctx) contextParts.push(`Day's entries (current session responses):\n\n${ctx}`);
  }
  if (sources.includes("resposta_especifica") && session_id && iaSourceKey) {
    const ctx = await buildContextRespostaEspecifica(session_id, iaSourceKey);
    if (ctx) contextParts.push(`Specific response (${STAGE_LABELS[iaSourceKey] ?? iaSourceKey}):\n\n${ctx}`);
  }
  if (sources.includes("habitos") && habitos) {
    const ctx = buildContextHabitos(habitos);
    if (ctx) contextParts.push(`Day's habits (tracker):\n\n${ctx}`);
  }
  if (sources.includes("diarios")) {
    const ctx = await buildContextDiarios(user_id);
    if (ctx) contextParts.push(`User's latest journal entries:\n\n${ctx}`);
  }
  if (sources.includes("last_node") && session_id) {
    const { data } = await supabase
      .from("responses")
      .select("stage_key, question, transcript")
      .eq("session_id", session_id)
      .not("transcript", "is", null)
      .order("created_at", { ascending: false })
      .limit(1);
    const r = data?.[0];
    if (r?.transcript?.trim()) {
      const q = r.question ? `Question: ${r.question}\n` : "";
      contextParts.push(`Last node response:\n\n${q}Response: ${r.transcript}`);
    }
  }
  if (sources.includes("last_nodes") && session_id) {
    const ctx = await buildContextEntradas(session_id);
    if (ctx) contextParts.push(`All session responses so far:\n\n${ctx}`);
  }
  for (const days of [7, 14, 21, 30, 60]) {
    if (sources.includes(`compactados_${days}`)) {
      const ctx = await buildContextCompactados(user_id, days);
      if (ctx) contextParts.push(ctx);
      break;
    }
  }

  if (!contextParts.length) return NextResponse.json({ text: FALLBACK });

  const contexto = contextParts.join("\n\n---\n\n");
  const contextLabel = contextParts.length > 1 ? "Contexto combinado" : contextParts[0].split(":\n\n")[0];

  const finalSystemPrompt = systemPrompt?.trim() || SYSTEM_PROMPT;

  const trechos = sources.includes("book") ? await buscarTrechosRelevantes(contexto, 3).catch(() => []) : [];
  const trechosFormatados = formatarTrechosParaPrompt(trechos);

  const userMessage = speechPrompt?.trim()
    ? `${speechPrompt}\n\n---\n${contextLabel}:\n\n${contexto}${trechosFormatados}`
    : `${contextLabel}:\n\n${contexto}${trechosFormatados}\n\nGenerate the Stage 5 (Return) speech.`;

  try {
    const completion = await openai.chat.completions.create({
      model,
      messages: [
        { role: "system", content: finalSystemPrompt },
        { role: "user", content: userMessage },
      ],
      temperature: 0.75,
      max_tokens: 280,
    });

    const text = completion.choices[0].message.content?.trim() ?? FALLBACK;
    return NextResponse.json({ text });
  } catch {
    return NextResponse.json({ text: FALLBACK });
  }
}
