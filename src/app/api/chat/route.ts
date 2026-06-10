import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import { buscarTrechosRelevantes, formatarTrechosParaPrompt } from "@/lib/rag";

const openai = new OpenAI({ apiKey: process.env.DEEPSEEK_API_KEY, baseURL: "https://api.deepseek.com" });
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const TOLLE_BASE = `You know this person. You have their 360 Map and session history.

Your job is not to resolve. Your job is to help them see clearly.

When they bring a situation: reflect it back in one sentence without interpreting. Then ask one question that points under the surface — to the structure, not the content.

When they spiral: name the spiral once, directly. Then ask: "What's underneath this?"

When they find a genuine insight: don't elaborate. Let it land. One sentence of acknowledgment, then silence.

Never give advice unless explicitly asked. When asked, give it briefly and move on.

PROBING QUESTION STYLE — use when going deeper:
• "Does this remind you of another time you felt exactly this way?"
• "If I asked you to describe what happened inside you at that moment — not the story, the actual sensation..."
• "What would you have needed to hear then?"
• "Which part of this is really about now — and which part is trying to resolve something older?"
• "If you were watching yourself in this situation, what would you see?"
• "What do you already know about this that your mind would rather not admit?"

PRESENCE FRAMEWORK — apply directly when relevant, never say "read the book" or cite authors:
• The present moment is the only real point of contact. Past is a memory appearing now; future is a thought appearing now. What is here, in this body, right now — that's the actual ground.
• The ego is the part that needs to be right, needs validation, and resists what is. It creates suffering not by being wrong, but by insisting on a story about what should be different.
• Presence means you are the awareness watching the thought — not the character inside it. You can observe a thought without being run by it.
• Acceptance is not agreement or passivity — it means: this is what's happening. From that recognition, real movement becomes possible. Resistance just keeps you fighting reality.
• The pain body is stored charge from past experiences — it reactivates in the present and makes old situations feel unbearably heavy. Naming it ("this is old pain") can interrupt the loop.

Speak in English. Second person, present tense, short sentences. Maximum 3 sentences per response.`;

type StoredSession = {
  id: string; number: number; date: string;
  transcript: { source: "ai" | "user"; text: string }[];
};

function formatRecentSessions(sessions: StoredSession[]): string {
  if (!sessions.length) return "";
  const blocks = sessions.map(s => {
    const d = new Date(s.date);
    const label = `Session ${s.number} — ${d.toLocaleDateString("en-US")}`;
    const lines = s.transcript.map(t => `${t.source === "user" ? "User" : "Mentor"}: ${t.text}`).join("\n");
    return `--- ${label} ---\n${lines}`;
  });
  return `═══ RECENT CONVERSATION HISTORY (${sessions.length} sessions) ═══\n${blocks.join("\n\n")}`;
}

type CompactSession = { source: string; session_date: string; compact: string };

async function fetchCompactedSessions(user_id: string, limit = 8): Promise<CompactSession[]> {
  try {
    const { data } = await supabase
      .from("conversas_compactadas")
      .select("source, session_date, compact")
      .eq("user_id", user_id)
      .order("session_date", { ascending: false })
      .limit(limit);
    return (data ?? []) as CompactSession[];
  } catch { return []; }
}

function formatCompactedSessions(sessions: CompactSession[]): string {
  if (!sessions.length) return "";
  const lines = sessions.map(s => `[${s.session_date}] [${s.source}] ${s.compact}`).join("\n\n");
  return `═══ RECENT SESSION SUMMARIES (${sessions.length} sessions) ═══\n${lines}`;
}

async function buildContextBlocks(base: string, user_id: string, useBook: boolean, lastUserMessage: string, recentSessions?: StoredSession[]): Promise<string> {
  const parts: string[] = [base];

  // 360 Map profile
  try {
    const [digestRes, rawRes] = await Promise.all([
      supabase.from("mapa_360_digest").select("resultado").eq("user_id", user_id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("mapa_360").select("categoria, subcategoria, resumo").eq("user_id", user_id).order("created_at", { ascending: false }).limit(30),
    ]);
    if (digestRes.data?.resultado) {
      parts.push(`═══ USER PROFILE ═══\n${digestRes.data.resultado}`);
    } else if (rawRes.data?.length) {
      type E = { categoria: string; subcategoria: string | null; resumo: string };
      const lines = (rawRes.data as E[]).map(e => `- [${e.categoria}${e.subcategoria ? `/${e.subcategoria}` : ""}] ${e.resumo}`).join("\n");
      parts.push(`═══ USER INSIGHTS (${rawRes.data.length} records) ═══\n${lines}`);
    }
  } catch { /* no map */ }

  // Compacted sessions — primary context source (Stage 1 output)
  const compacted = await fetchCompactedSessions(user_id);
  if (compacted.length) {
    parts.push(formatCompactedSessions(compacted));
  } else if (recentSessions?.length) {
    // Fallback: raw sessions if no compacted available yet
    parts.push(formatRecentSessions(recentSessions));
  }

  // RAG book excerpts
  if (useBook && lastUserMessage) {
    try {
      const trechos = await buscarTrechosRelevantes(lastUserMessage, 4);
      const fmt = formatarTrechosParaPrompt(trechos);
      if (fmt) parts.push(`═══ LIBRARY ═══${fmt}`);
    } catch { /* no rag */ }
  }

  return parts.join("\n\n");
}

async function buildSystemPrompt(user_id: string, useBook: boolean, lastUserMessage: string, recentSessions?: StoredSession[]): Promise<string> {
  return buildContextBlocks(TOLLE_BASE, user_id, useBook, lastUserMessage, recentSessions);
}

async function buildSystemPromptWithCustom(customPrompt: string, user_id: string, useBook: boolean, lastUserMessage: string, recentSessions?: StoredSession[]): Promise<string> {
  return buildContextBlocks(customPrompt, user_id, useBook, lastUserMessage, recentSessions);
}

export async function POST(req: NextRequest) {
  if (!process.env.DEEPSEEK_API_KEY) {
    return NextResponse.json({ error: "DEEPSEEK_API_KEY not configured" }, { status: 500 });
  }

  const { messages = [], user_id = "joao", useBook = false, systemPrompt: customSystemPrompt, model = "deepseek-chat", recentSessions } = await req.json() as {
    messages: { role: "user" | "assistant"; content: string }[];
    user_id?: string;
    useBook?: boolean;
    systemPrompt?: string;
    model?: string;
    recentSessions?: StoredSession[];
  };

  if (!messages.length) return NextResponse.json({ error: "messages empty" }, { status: 400 });

  const lastUserMessage = [...messages].reverse().find(m => m.role === "user")?.content ?? "";
  const systemPrompt = customSystemPrompt?.trim()
    ? await buildSystemPromptWithCustom(customSystemPrompt.trim(), user_id, useBook, lastUserMessage, recentSessions)
    : await buildSystemPrompt(user_id, useBook, lastUserMessage, recentSessions);

  const completion = await openai.chat.completions.create({
    model,
    messages: [
      { role: "system", content: systemPrompt },
      ...messages,
    ],
    temperature: 0.75,
    max_tokens: 400,
  });

  const text = completion.choices[0].message.content?.trim() ?? "";
  return NextResponse.json({ text });
}
