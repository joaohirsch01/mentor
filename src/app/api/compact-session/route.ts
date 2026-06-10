import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";

const openai = new OpenAI({ apiKey: process.env.DEEPSEEK_API_KEY, baseURL: "https://api.deepseek.com" });
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const COMPACT_PROMPT = `You are a session analyst for a personal development app.
Below is a transcript from a session between an AI mentor and a user.

Create a dense, specific summary of what the USER revealed in this session.

Rules:
- 3 to 6 sentences maximum
- Third person, past tense ("The user revealed...", "They mentioned...")
- Focus exclusively on the USER's content — ignore the AI's responses unless essential context
- Be specific: emotions, topics, contradictions, patterns, concrete situations
- Never write vague phrases like "discussed their feelings" or "talked about their week"
- If the user said something significant, quote it briefly in quotes
- Note the emotional tone (defensive, open, avoidant, direct, reflective, etc.)
- If this is a guided Q&A session (not free conversation), note what question brought out what insight

Output: plain text only, no headers, no bullet points, no markdown.`;

type TranscriptMsg = { source: "ai" | "user" | "assistant"; text?: string; content?: string };

function buildTranscriptText(transcript: TranscriptMsg[], source: string): string {
  if (source === "daily_session") {
    // Session responses: already structured Q&A
    return transcript
      .map(m => {
        const role = m.source === "user" ? "User" : "Mentor";
        return `${role}: ${m.text ?? m.content ?? ""}`;
      })
      .filter(line => line.length > 10)
      .join("\n");
  }
  // Free conversation (Chat 1 / Chat 2)
  return transcript
    .map(m => {
      const role = m.source === "user" ? "User" : "Mentor";
      return `${role}: ${m.text ?? m.content ?? ""}`;
    })
    .join("\n");
}

export async function POST(req: NextRequest) {
  if (!process.env.DEEPSEEK_API_KEY) {
    return NextResponse.json({ error: "DEEPSEEK_API_KEY not configured" }, { status: 500 });
  }

  const { user_id = "joao", source = "chat2", session_ref, transcript } = await req.json() as {
    user_id?: string;
    source?: "chat1" | "chat2" | "daily_session";
    session_ref?: string;
    transcript: TranscriptMsg[];
  };

  if (!transcript?.length) {
    return NextResponse.json({ error: "No transcript provided" }, { status: 400 });
  }

  const userMsgs = transcript.filter(m => m.source === "user");
  if (!userMsgs.length) {
    return NextResponse.json({ skipped: true, reason: "No user messages in transcript" });
  }

  const transcriptText = buildTranscriptText(transcript, source);

  const completion = await openai.chat.completions.create({
    model: "deepseek-chat",
    messages: [
      { role: "system", content: COMPACT_PROMPT },
      { role: "user", content: `Source: ${source}\nDate: ${new Date().toISOString().split("T")[0]}\n\n${transcriptText}` },
    ],
    max_tokens: 400,
    temperature: 0.3,
  });

  const compact = completion.choices[0].message.content?.trim() ?? "";
  if (!compact) {
    return NextResponse.json({ error: "Empty compaction result" }, { status: 500 });
  }

  const { data, error } = await supabase
    .from("conversas_compactadas")
    .insert({
      user_id,
      source,
      session_date: new Date().toISOString().split("T")[0],
      session_ref: session_ref ?? null,
      compact,
    })
    .select("id, created_at")
    .single();

  if (error) {
    // Table may not exist yet — return result without saving
    console.error("[compact-session] insert error:", error.message);
    return NextResponse.json({ compact, saved: false });
  }

  return NextResponse.json({ compact, saved: true, id: data.id, created_at: data.created_at });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const user_id = searchParams.get("user_id") ?? "joao";
  const limit = parseInt(searchParams.get("limit") ?? "10");

  const { data, error } = await supabase
    .from("conversas_compactadas")
    .select("id, source, session_date, compact, created_at")
    .eq("user_id", user_id)
    .order("session_date", { ascending: false })
    .limit(limit);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ sessions: data ?? [] });
}
