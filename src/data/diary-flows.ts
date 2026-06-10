import type { FlowNode } from "@/data/flow";

export type DiaryBlockKind = "mentor_speak" | "user_speak" | "wait" | "retomada";

export type DiaryBlock = Omit<FlowNode, "x" | "y" | "nextId">;

export interface DiaryFlow {
  id: string;
  title: string;
  tag: string;
  blocks: DiaryBlock[];
  voiceSpeed?: number;
  voiceStyle?: number;
}

export const DIARY_FLOWS_KEY     = "mentor-v4-diary-flows";
export const DIARY_FLOWS_VER_KEY = "mentor-v4-diary-flows-v";
export const DIARY_FLOW_IDX_KEY  = "mentor-v4-diary-flow-idx";
const DIARY_FLOWS_VERSION = "8";

const mkBlock = (id: string, kind: DiaryBlockKind, label: string, text?: string, extra?: Partial<DiaryBlock>): DiaryBlock =>
  ({ id, kind, label, text, ...extra });

export const CRISIS_DIARY_OVERRIDE_KEY = "mentor-v4-crisis-diary-active";

export const ACCEPTANCE_CYCLE_FLOW: DiaryFlow = {
  id: "df_acceptance",
  title: "The acceptance cycle",
  tag: "Acceptance",
  blocks: [
    mkBlock("dfa_b1", "mentor_speak", "Mentor Speaks",
      `What has been taking up the most space in your mind?\n\n{wait=5}\n\nNot what should be bothering you.\n\n<break time="0.8s" />\n\nWhat is actually there.`),
    mkBlock("dfa_b2", "user_speak", "Mentee Speaks",
      "What situation is occupying you most right now?",
      { responseKey: "diario" }),
    mkBlock("dfa_b3", "mentor_speak", "Mentor Speaks",
      `Now, set the story aside for a moment.\n\n<break time="0.8s" />\n\nWhat actually happened?\n\n{wait=4}\n\nIn facts. Without interpretation.\n\n<break time="1.0s" />\n\nAnd what did your mind add to it?`),
    mkBlock("dfa_b4", "user_speak", "Mentee Speaks",
      "What happened — and what did your mind add to it?",
      { responseKey: "diario" }),
    mkBlock("dfa_b5", "mentor_speak", "Mentor Speaks",
      `What would it mean to simply acknowledge —\n\n<break time="0.8s" />\n\nnot agree, not give up —\n\n<break time="0.8s" />\n\njust: this is real, this is here.\n\n{wait=5}\n\nAnd from that place...\n\n<break time="1.2s" />\n\nis there one small movement —\nnot to fix,\njust to respond from clarity?`),
    mkBlock("dfa_b6", "user_speak", "Mentee Speaks",
      "What one movement comes from clarity — not from reaction?",
      { responseKey: "diario" }),
  ],
};

export const DEFAULT_DIARY_FLOWS: DiaryFlow[] = [
  {
    id: "df1",
    title: "Journal",
    tag: "Journal",
    blocks: [
      // ── AI Speaks 1 — Panorama ─────────────────────────
      mkBlock("df1_r1", "retomada", "AI Speaks — Panorama", undefined, {
        iaSources: ["mapa360_30"],
        iaModel: "deepseek-chat",
        iaSystemPrompt: `You are opening a daily reflection session with someone you know well.

You have their 360 Map — recent patterns, active problems, ongoing objectives.

Your task: generate a warm, direct opening (2–3 sentences) that makes them feel seen, then invites them to share freely.

Rules:
— Reference 1 specific theme from their profile naturally (without naming it clinically).
— Keep it conversational. Not "I see you have a pattern of..."
— End with one open invitation to share. Examples: "What's been happening?", "What would you like to share today?", "What's alive for you right now?"
— Never mention "360 Map", "pattern", "category", "AI", or technical terms.
— Write in English.`,
        iaSpeechPrompt: `Look at the person's most recent active patterns and circumstances.

Choose ONE specific thread that seems most alive right now — a recent problem, an ongoing tension, something that appeared frequently.

Speak 1–2 sentences that acknowledge that thread naturally, like a trusted person who remembers.

Then ask one open question to invite them to share. Examples:
— "What's been taking up the most space lately?"
— "How have things been with [the thread]?"
— "What would you like to share today?"

Format:
[1-2 sentences acknowledging what's alive]

<break time="0.8s" />

[Open invitation question]

Write in English. Total: 2–3 sentences.`,
      }),

      // ── Etapa 1 — Panorama response ────────────────────
      mkBlock("df1_b1", "user_speak", "Stage 1 — Panorama",
        "Take your time.",
        { responseKey: "diario", useQuestionFromPrev: true }),

      // ── AI Speaks 2 — Going Deep ───────────────────────
      mkBlock("df1_r2", "retomada", "AI Speaks — Going Deep", undefined, {
        iaSources: ["last_node"],
        iaModel: "deepseek-chat",
        iaSystemPrompt: `You are a trained listener in the style of a skilled psychologist.

You have what the person just shared. Your task: go deeper — not into the story, but into the structure underneath.

The technique:
1. Reflect without interpreting: name the most loaded thread directly.
2. Ask one question that points inward — to the feeling, the pattern, the place it comes from. Not the narrative.

Never give advice. Never resolve. Never "you should" or "it sounds like".
The question must have weight. Something they cannot easily dismiss.

Write in English.`,
        iaSpeechPrompt: `Read what the person just shared.

First: ONE sentence that names the most charged or unfinished thread — without interpretation. Direct.

Then: ONE question that goes under the surface. Choose the one that fits most precisely:
— "Does this remind you of another time you felt exactly this way?"
— "If I asked you to describe what happened inside you at that moment — not the story, the actual sensation..."
— "What would you have needed to hear then?"
— "Which part of this is really about now — and which part is trying to resolve something older?"
— "If you were watching yourself in this situation, what would you see?"
— "What do you already know about this that your mind would rather not admit?"

Format:
[One sentence reflecting what you heard]

<break time="0.8s" />

[The question]

Tag the question:
<question-start>
[the question, exactly as spoken]
<question-end>

Write in English. Total: 2 sentences. No advice. No resolution.`,
      }),

      // ── Etapa 2 — Going Deep response ──────────────────
      mkBlock("df1_b2", "user_speak", "Stage 2 — Going Deep",
        "Take your time.",
        { responseKey: "diario", useQuestionFromPrev: true }),

      // ── AI Speaks 3 — Last Sessions ────────────────────
      mkBlock("df1_r3", "retomada", "AI Speaks — Last Sessions", undefined, {
        iaSources: ["last_nodes", "compactados_7"],
        iaModel: "deepseek-chat",
        iaSystemPrompt: `You are closing today's reflection by connecting it to recent history.

You have today's full responses AND summaries from the last 7 days of activity.

Your task: generate a brief bridge that acknowledges what was explored today, then asks about continuity — how have things been with the threads that were alive in recent sessions?

Rules:
— ONE short transition sentence. Natural, not clinical.
— ONE question that revisits 2–3 themes from recent sessions that connect to what was shared today.
— Fold themes into one flowing question — no bullet lists.
— Never mention "360 Map", "pattern", "category", "AI", "last session", or "data".
— Write in English.`,
        iaSpeechPrompt: `Read today's responses and the recent session logs.

Identify 2–3 open threads from recent sessions that connect to what was discussed today.

Speak ONE short transition sentence (e.g. "Before we close —" or "One more thing —").

Then ONE question that revisits those threads naturally. Example:
"How have things been with [theme A] and [theme B] since we last talked about this?"

Format:
[One transition sentence]

<break time="0.8s" />

[The recency question — one sentence, covers 2-3 themes]

Tag the question:
<question-start>
[the question, exactly as spoken]
<question-end>

Write in English. Total: 2 sentences. No advice. No lists.`,
      }),

      // ── Etapa 3 — Last Sessions response ───────────────
      mkBlock("df1_b3", "user_speak", "Stage 3 — Last Sessions",
        "Take your time.",
        { responseKey: "diario", useQuestionFromPrev: true }),
    ],
  },
  {
    id: "df2",
    title: "Daily challenge",
    tag: "Reflection",
    blocks: [
      mkBlock("df2_b1", "mentor_speak", "Mentor Speaks", `Think about the biggest challenge\nyou faced today.\n\n<break time="1.2s" />\n\nNot to solve it right now.\n\n<break time="0.8s" />\n\nJust to look at it with clarity.\n\n{wait=5}`),
      mkBlock("df2_b2", "user_speak",   "Mentee Speaks", "What would you do differently?", { responseKey: "diario" }),
      mkBlock("df2_b3", "mentor_speak", "Mentor Speaks", `<break time="1.0s" />\n\nAnd what would you keep the same?`),
      mkBlock("df2_b4", "user_speak",   "Mentee Speaks", "What is this challenge trying to teach you?", { responseKey: "diario" }),
    ],
  },
  {
    id: "df3",
    title: "Presence moment",
    tag: "Presence",
    blocks: [
      mkBlock("df3_b1", "mentor_speak", "Mentor Speaks", `Was there a moment today\n\n<break time="0.8s" />\n\nwhen you were completely present?\n\n{wait=5}\n\nA moment when time stopped,\nwhen you were simply here.\n\n<break time="1.0s" />\n\nIf there wasn't one,\n\n<break time="0.8s" />\n\nthis is that moment.`),
      mkBlock("df3_b2", "user_speak",   "Mentee Speaks", "What happens when you stop thinking and simply observe?", { responseKey: "diario" }),
    ],
  },
  {
    id: "df4",
    title: "The ego today",
    tag: "Awareness",
    blocks: [
      mkBlock("df4_b1", "mentor_speak", "Mentor Speaks", `Was there a situation today\n\n<break time="0.8s" />\n\nwhere you found yourself being swept away\nby a thought... a story...\nan emotion?\n\n{wait=5}\n\nThere is no right or wrong in this.\n\n<break time="1.0s" />\n\nJust noticing is already progress.\n\n{wait=3}`),
      mkBlock("df4_b2", "user_speak",   "Mentee Speaks", "What did you notice?", { responseKey: "diario" }),
      mkBlock("df4_b3", "mentor_speak", "Mentor Speaks", `<break time="0.8s" />\n\nAnd at what moment\n\n<break time="0.8s" />\n\nwere you the observer — and not the character?`),
      mkBlock("df4_b4", "user_speak",   "Mentee Speaks", "At what moment were you the observer — and not the character?", { responseKey: "diario" }),
    ],
  },
];

function migrateBlock(b: Record<string, unknown>): DiaryBlock {
  let kind = b.kind as string;
  if (kind === "mentor_fala" || kind === "mentor_pergunta") kind = "mentor_speak";
  if (kind === "user_fala") kind = "user_speak";
  if (!["mentor_speak", "user_speak", "wait", "retomada"].includes(kind)) kind = "mentor_speak";
  return {
    id: (b.id as string) ?? `b_${Date.now()}`,
    kind: kind as DiaryBlockKind,
    label: (b.label as string) ?? (kind === "mentor_speak" ? "Mentor Speaks" : kind === "user_speak" ? "Mentee Speaks" : "Wait"),
    text:  b.text as string | undefined,
    seconds: b.seconds as number | undefined,
    responseKey: (b.responseKey as string | undefined) ?? (kind === "user_speak" ? "diario" : undefined),
    ttsMode: b.ttsMode as "multi" | "single" | undefined,
    voiceSpeed: b.voiceSpeed as number | undefined,
    voiceStyle: b.voiceStyle as number | undefined,
    iaSource:          b.iaSource as ("mapa360" | "entradas_dia" | "resposta_especifica") | undefined,
    iaSourceKey:       b.iaSourceKey as string | undefined,
    iaModel:           b.iaModel as string | undefined,
    iaSystemPrompt:    b.iaSystemPrompt as string | undefined,
    iaSpeechPrompt:    b.iaSpeechPrompt as string | undefined,
    questionForNext:   b.questionForNext as string | undefined,
    useQuestionFromPrev: b.useQuestionFromPrev as boolean | undefined,
  };
}

function migrateLegacy(raw: unknown[]): DiaryFlow[] {
  return raw.map((f: unknown) => {
    const flow = f as Record<string, unknown>;
    const blocks = ((flow.blocks ?? []) as Record<string, unknown>[]).map(migrateBlock);
    return {
      id:         flow.id as string,
      title:      flow.title as string,
      tag:        flow.tag as string ?? "Journal",
      blocks,
      voiceSpeed: flow.voiceSpeed as number | undefined,
      voiceStyle: flow.voiceStyle as number | undefined,
    } satisfies DiaryFlow;
  });
}

export function loadDiaryFlows(): DiaryFlow[] {
  if (typeof window === "undefined") return DEFAULT_DIARY_FLOWS;
  try {
    const raw = localStorage.getItem(DIARY_FLOWS_KEY);
    if (raw) {
      const migrated = migrateLegacy(JSON.parse(raw));
      const ver = localStorage.getItem(DIARY_FLOWS_VER_KEY);
      if (ver !== DIARY_FLOWS_VERSION) {
        // merge: replace flows whose IDs match defaults, keep user-created ones
        const existingIds = new Set(migrated.map(f => f.id));
        const merged = migrated.map(f => DEFAULT_DIARY_FLOWS.find(d => d.id === f.id) ?? f);
        for (const d of DEFAULT_DIARY_FLOWS) {
          if (!existingIds.has(d.id)) merged.push(d);
        }
        localStorage.setItem(DIARY_FLOWS_KEY, JSON.stringify(merged));
        localStorage.setItem(DIARY_FLOWS_VER_KEY, DIARY_FLOWS_VERSION);
        return merged;
      }
      return migrated;
    }
    localStorage.setItem(DIARY_FLOWS_KEY, JSON.stringify(DEFAULT_DIARY_FLOWS));
    localStorage.setItem(DIARY_FLOWS_VER_KEY, DIARY_FLOWS_VERSION);
  } catch {}
  return DEFAULT_DIARY_FLOWS;
}

export function saveDiaryFlows(flows: DiaryFlow[]) {
  try { localStorage.setItem(DIARY_FLOWS_KEY, JSON.stringify(flows)); } catch {}
}

export function getCurrentDiaryFlowIdx(): number {
  if (typeof window === "undefined") return 0;
  try {
    const v = parseInt(localStorage.getItem(DIARY_FLOW_IDX_KEY) ?? "0");
    return isNaN(v) ? 0 : v;
  } catch { return 0; }
}

export function isCrisisActive(): boolean {
  if (typeof window === "undefined") return false;
  try { return localStorage.getItem(CRISIS_DIARY_OVERRIDE_KEY) === "1"; } catch { return false; }
}

export function setCrisisActive() {
  try { localStorage.setItem(CRISIS_DIARY_OVERRIDE_KEY, "1"); } catch {}
}

export function clearCrisisActive() {
  try { localStorage.removeItem(CRISIS_DIARY_OVERRIDE_KEY); } catch {}
}

export function getCurrentDiaryFlow(flows?: DiaryFlow[]): DiaryFlow {
  if (isCrisisActive()) return ACCEPTANCE_CYCLE_FLOW;
  const list = flows ?? loadDiaryFlows();
  if (!list.length) return DEFAULT_DIARY_FLOWS[0];
  return list[getCurrentDiaryFlowIdx() % list.length];
}

export function advanceDiaryFlowIdx() {
  try {
    const flows = loadDiaryFlows();
    const next = (getCurrentDiaryFlowIdx() + 1) % Math.max(flows.length, 1);
    localStorage.setItem(DIARY_FLOW_IDX_KEY, String(next));
  } catch {}
}

export const newBlockId = () => `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
