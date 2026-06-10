/* single source of truth for the session flow — read by the app and the dashboard */

export type NodeKind =
  | "stage_start"
  | "screen_intro"
  | "mentor_speak"
  | "meditation"           // ── dynamic block: cycles through meditations from storage
  | "teaching"             // ── dynamic block: next incomplete lesson
  | "teaching_response"    // ── takes the current lesson question and opens the microphone
  | "diary"                // ── dynamic block: cycles through diary flows
  | "diary_response"       // ── takes the question from the current diary flow
  | "gratidao"             // ── dynamic block: cycles through gratitude flows
  | "gratidao_response"    // ── takes the question from the current gratitude flow
  | "retomada_flow"        // ── dynamic block: cycles through takeaway flows
  | "retomada_response"    // ── takes the question from the current takeaway flow
  | "retomada"             // ── AI block: speech generated via Mapa 360 (Stage 5)
  | "wait"
  | "user_speak"
  | "screen_complete"
  | "music"                // ── starts or pauses background music
  | "end";

export type TtsMode = "multi" | "single";

export interface FlowNode {
  id: string;
  kind: NodeKind;
  label: string;
  text?: string;
  displayText?: string;   // text displayed on screen (without SSML); if omitted, uses text without tags
  seconds?: number;
  stageNum?: number;
  stageName?: string;
  ttsMode?: TtsMode;
  responseKey?: string;  // user_speak: stable key in the database (e.g. "meditacao")
  musicAction?: "start" | "pause"; // music: action on the background track
  voiceSpeed?: number;             // mentor_speak: speed 0.5–2.0 (default 1.0)
  voiceStyle?: number;             // mentor_speak: expressiveness 0–1 (default 0)
  iaSource?: "mapa360" | "entradas_dia" | "resposta_especifica"; // legacy — use iaSources
  iaSources?: string[];            // retomada: active sources (multi-select): mapa360, entradas_dia, resposta_especifica, book
  iaSourceKey?: string;            // retomada: specific stage_key when resposta_especifica is active
  useBook?: boolean;               // legacy — use iaSources.includes("book")
  iaModel?: string;                // retomada: DeepSeek model override (e.g. "deepseek-chat", "deepseek-reasoner")
  iaSystemPrompt?: string;         // retomada: system prompt (how to analyze the chosen source)
  iaSpeechPrompt?: string;         // retomada: generation prompt (how to write the speech)
  questionForNext?: string;        // mentor_speak: question to suggest/link to the next user_speak (not spoken, routing only)
  useQuestionFromPrev?: boolean;   // user_speak: if true, uses questionForNext from the previous mentor_speak instead of static text
  x: number;
  y: number;
  nextId?: string;
}

/* canonical keys and their labels */
export const RESPONSE_KEYS: { key: string; label: string; description: string }[] = [
  { key: "meditacao",      label: "Meditation",        description: "Insights after the breathing practice" },
  { key: "gratidao",       label: "Gratitude",         description: "Gratitude items of the day" },
  { key: "reflexao_licao", label: "Lesson reflection", description: "What the person absorbed from the teaching" },
  { key: "diario",         label: "Journal",           description: "Free account of the day (broadest category)" },
  { key: "minha_vida",     label: "My Life",           description: "Specific area of life being worked on" },
];

export interface SpeakSegment {
  marker: "t" | "wait" | "implicit";
  seconds: number;
  absSeconds?: number;
  text: string;
}

export function parseSegments(raw: string): SpeakSegment[] {
  if (!raw.trim()) return [];
  const parts = raw.split(/(\{(?:t|wait)=\d+\})/g);
  const segs: SpeakSegment[] = [];
  let pending: { kind: "t" | "wait"; val: number } | null = null;

  for (const part of parts) {
    const m = part.match(/^\{(t|wait)=(\d+)\}$/);
    if (m) {
      pending = { kind: m[1] as "t" | "wait", val: Number(m[2]) };
    } else {
      const text = part.trim();
      if (!text) continue;
      if (pending) {
        segs.push({ marker: pending.kind, seconds: pending.val, text });
        pending = null;
      } else {
        segs.push({ marker: "implicit", seconds: 0, text });
      }
    }
  }

  let cursor = 0;
  for (const seg of segs) {
    if (seg.marker === "t") cursor = seg.seconds;
    else if (seg.marker === "wait") cursor += seg.seconds;
    seg.absSeconds = cursor;
  }
  return segs;
}

/* ── stage data ── */
type StageKind = "mentor_speak" | "meditation" | "teaching" | "diary" | "gratidao" | "retomada_flow" | "retomada";
type UserKind  = "user_speak" | "teaching_response" | "diary_response" | "gratidao_response" | "retomada_response";

const STAGES: Array<{
  num: number; name: string; y: number; responseKey: string;
  mentorKind: StageKind; mentorText: string; question: string;
  userKind?: UserKind;
}> = [
  {
    num: 1, name: "Breathing", y: 60, responseKey: "meditacao",
    mentorKind: "meditation",   // ← dynamic block
    mentorText: "",             // ignored — runtime uses getCurrentMeditation()
    question: "How were you arriving for this moment? What did you notice during the meditation?",
  },
  {
    num: 2, name: "Gratitude", y: 280, responseKey: "gratidao",
    mentorKind: "mentor_speak",
    mentorText: `Now let's talk about gratitude.

<break time="1.0s" />

Think of three things you are grateful for today.
They can be small or large.

{wait=8}

Take your time.

<break time="1.0s" />

Let each one arise naturally.

{wait=12}

Feel that sensation of gratitude in your chest.`,
    question: "What did you notice in the body while breathing?",
  },
  {
    num: 3, name: "Teaching", y: 500, responseKey: "reflexao_licao",
    mentorKind: "teaching",
    mentorText: "",
    question: "",
    userKind: "teaching_response",
  },
  {
    num: 4, name: "Journal", y: 720, responseKey: "diario",
    mentorKind: "diary",
    mentorText: "",        // ignored — runtime uses getCurrentDiaryFlow()
    question: "",          // ignored — runtime uses getCurrentDiaryFlow().question
    userKind: "diary_response",
  },
  {
    num: 5, name: "Takeaway", y: 940, responseKey: "minha_vida",
    mentorKind: "retomada",
    mentorText: `You made it this far.

<break time="0.8s" />

And that is already care.

<break time="1.5s" />

Carry the feeling of presence with you.

{wait=3}

It is always available
whenever you need it.`,  // fallback if AI is not available
    question: "What intention do you want to carry for the rest of the day?",
  },
];

export const N_STAGES = STAGES.length;

export const FLOW_KEY = "mentor-v4-flow";

/* reads nodes from localStorage (client-side), fallback to DEFAULT_NODES */
export function loadNodesFromStorage(): FlowNode[] {
  if (typeof window === "undefined") return DEFAULT_NODES;
  try {
    const raw = localStorage.getItem(FLOW_KEY);
    if (raw) return JSON.parse(raw) as FlowNode[];
  } catch {}
  return DEFAULT_NODES;
}

/* helpers that read from a node array (app uses these at runtime) */
export function getMentorTextFromNodes(nodes: FlowNode[], etapaIdx: number): string {
  const node = nodes.find(n => n.id === `s${etapaIdx + 1}_mentor`);
  return node?.text ?? STAGES[etapaIdx]?.mentorText ?? "";
}

export function getUserQuestionFromNodes(nodes: FlowNode[], etapaIdx: number): string {
  const node = nodes.find(n => n.id === `s${etapaIdx + 1}_user`);
  return node?.text ?? STAGES[etapaIdx]?.question ?? "";
}

/* static helpers (fallback / SSR) */
export function getMentorText(etapaIdx: number): string {
  return STAGES[etapaIdx]?.mentorText ?? "";
}

export function getUserQuestion(etapaIdx: number): string {
  return STAGES[etapaIdx]?.question ?? "";
}

export function getStageName(etapaIdx: number): string {
  return STAGES[etapaIdx]?.name ?? "";
}

/* flow nodes (read by the dashboard) */
export const DEFAULT_NODES: FlowNode[] = (() => {
  const nodes: FlowNode[] = [];
  const GAP = 260;

  // one content block per stage — no separate user-response node in the main flow
  // (gratidao/teaching/diary/retomada_flow handle user input internally via sub-flows)
  const STAGE_CONFIG: Array<{ kind: NodeKind; label: string }> = [
    { kind: "meditation",    label: "Meditation" },
    { kind: "gratidao",      label: "Gratitude"  },
    { kind: "teaching",      label: "Teaching"   },
    { kind: "diary",         label: "Journal"    },
    { kind: "retomada_flow", label: "Takeaway"   },
  ];

  STAGES.forEach((s, si) => {
    const base = `s${s.num}`;
    const ids  = { stage: `${base}_stage`, mentor: `${base}_mentor` };
    const nextId = STAGES[si + 1] ? `s${s.num + 1}_stage` : "screen_complete";

    nodes.push({ id: ids.stage,  kind: "stage_start",          label: `Stage ${s.num}`,         stageNum: s.num, stageName: s.name, x: 60,        y: s.y, nextId: ids.mentor });
    nodes.push({ id: ids.mentor, kind: STAGE_CONFIG[si].kind,  label: STAGE_CONFIG[si].label,   ttsMode: "multi",                  x: 60 + GAP,  y: s.y, nextId: nextId     });
  });

  const lastX = 60 + 2 * GAP;
  const lastY = STAGES[4].y;
  nodes.push({ id: "screen_complete", kind: "screen_complete", label: "Screen: Completed", x: lastX,             y: lastY, nextId: "music_pause" });
  nodes.push({ id: "music_pause",     kind: "music",           label: "Music: Pause",      musicAction: "pause", x: lastX + GAP,     y: lastY, nextId: "end" });
  nodes.push({ id: "end",             kind: "end",             label: "End",               x: lastX + 2 * GAP,  y: lastY });

  // background music starts before everything
  nodes.unshift({ id: "music_start", kind: "music", label: "Music: Start", musicAction: "start", x: 60, y: -160, nextId: "s1_stage" });

  return nodes;
})();
