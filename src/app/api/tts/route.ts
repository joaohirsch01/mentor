import { NextRequest, NextResponse } from "next/server";

const VOICES = {
  male:   "x6uRgOliu4lpcrqMH3s1",
  female: "FrCDCQwye0euHmliGxP9",
};

// ── Cache servidor ────────────────────────────────────────────
// Persiste enquanto o processo Next.js estiver vivo.
// Se o servidor reiniciar, o cliente ainda tem o Cache API do browser.
type CachedTts = { audioBase64: string; wordTimings: WTiming[] };
const serverCache = new Map<string, CachedTts>();

function cacheKey(text: string, params: object): string {
  const s = text + "|" + JSON.stringify(params);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// ── Daily limit ─────────────────────────────────────────────
// Muda DAILY_CHAR_LIMIT para o que fizer sentido pro seu plano.
const DAILY_CHAR_LIMIT = 30_000;
const budget = { date: "", chars: 0 };

function checkBudget(charCount: number): { ok: boolean; used: number; limit: number } {
  const today = new Date().toISOString().split("T")[0];
  if (budget.date !== today) { budget.date = today; budget.chars = 0; }
  if (budget.chars + charCount > DAILY_CHAR_LIMIT) {
    return { ok: false, used: budget.chars, limit: DAILY_CHAR_LIMIT };
  }
  budget.chars += charCount;
  return { ok: true, used: budget.chars, limit: DAILY_CHAR_LIMIT };
}

// ─────────────────────────────────────────────────────────────

interface ElevenAlignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}
type WTiming = { word: string; startMs: number; endMs: number };

function alignmentToWordTimings(a: ElevenAlignment): WTiming[] {
  const out: WTiming[] = [];
  let word = "";
  let start = -1;
  for (let i = 0; i < a.characters.length; i++) {
    const ch = a.characters[i];
    if (/[\s,;:!?.…]/.test(ch)) {
      if (word) {
        out.push({ word, startMs: Math.round(start * 1000), endMs: Math.round(a.character_end_times_seconds[i - 1] * 1000) });
        word = ""; start = -1;
      }
    } else {
      if (!word) start = a.character_start_times_seconds[i];
      word += ch;
    }
  }
  if (word && start >= 0) {
    out.push({ word, startMs: Math.round(start * 1000), endMs: Math.round(a.character_end_times_seconds[a.characters.length - 1] * 1000) });
  }
  return out;
}

export async function POST(req: NextRequest) {
  const { text, voice = "male", speed, style, stability, similarity, speakerBoost, previousText } = await req.json() as {
    text: string;
    voice?: "male" | "female";
    speed?: number;
    style?: number;
    stability?: number;
    similarity?: number;
    speakerBoost?: boolean;
    previousText?: string;
  };

  const params = { voice, speed: speed ?? 0.9, style: style ?? 0.0, stability: stability ?? 0.88, similarity: similarity ?? 0.75, speakerBoost: speakerBoost ?? false, previousText: previousText ?? "" };
  const voiceId = VOICES[voice] ?? VOICES.male;
  const key = cacheKey(text, params);

  // ── HIT: servidor já tem esse áudio ──
  if (serverCache.has(key)) {
    console.log(`[TTS] HIT  ${text.length}ch | cache: ${serverCache.size} entradas | orçamento: ${budget.chars}/${DAILY_CHAR_LIMIT}ch`);
    return NextResponse.json(serverCache.get(key));
  }

  // ── Daily limit ──
  const b = checkBudget(text.length);
  if (!b.ok) {
    console.warn(`[TTS] BLOCKED — daily limit reached (${b.used}/${b.limit} chars)`);
    return NextResponse.json(
      { error: `Daily limit of ${b.limit.toLocaleString()} characters reached (used: ${b.used.toLocaleString()}). Resets tomorrow.` },
      { status: 429 }
    );
  }

  // ── MISS: chama ElevenLabs ──
  console.log(`[TTS] MISS ${text.length}ch | orçamento hoje: ${b.used}/${b.limit}ch | cache: ${serverCache.size} entradas`);

  // envolver em <speak> quando há tags SSML — sem isso o ElevenLabs lê as tags literalmente
  const finalText = text.includes("<break") ? `<speak>${text}</speak>` : text;

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`, {
    method: "POST",
    headers: {
      "xi-api-key": process.env.ELEVENLABS_API_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text: finalText,
      model_id: "eleven_multilingual_v2",
      previous_text: params.previousText || undefined,
      voice_settings: {
        stability:         params.stability,
        similarity_boost:  params.similarity,
        style:             params.style,
        speed:             params.speed,
        use_speaker_boost: params.speakerBoost,
      },
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    // devolve os chars ao orçamento pois a chamada falhou
    budget.chars -= text.length;
    console.error(`[TTS] ElevenLabs ${res.status}:`, err);
    return NextResponse.json({ error: err, status: res.status }, { status: 500 });
  }

  const data = await res.json() as {
    audio_base64: string;
    alignment: ElevenAlignment;
    normalized_alignment?: ElevenAlignment;
  };

  const wordTimings = alignmentToWordTimings(data.normalized_alignment ?? data.alignment);
  const result: CachedTts = { audioBase64: data.audio_base64, wordTimings };

  serverCache.set(key, result);
  return NextResponse.json(result);
}
