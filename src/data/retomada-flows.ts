import type { FlowNode } from "@/data/flow";

export type RetomadaBlockKind = "mentor_speak" | "user_speak" | "wait" | "retomada";

export type RetomadaBlock = Omit<FlowNode, "x" | "y" | "nextId">;

export interface RetomadaFlow {
  id: string;
  title: string;
  tag: string;
  blocks: RetomadaBlock[];
  voiceSpeed?: number;
  voiceStyle?: number;
}

export const RETOMADA_FLOWS_KEY     = "mentor-v4-retomada-flows";
export const RETOMADA_FLOWS_VER_KEY = "mentor-v4-retomada-flows-v";
export const RETOMADA_FLOW_IDX_KEY  = "mentor-v4-retomada-flow-idx";
const RETOMADA_FLOWS_VERSION = "3";

const mkBlock = (id: string, kind: RetomadaBlockKind, label: string, text?: string, extra?: Partial<RetomadaBlock>): RetomadaBlock =>
  ({ id, kind, label, text, ...extra });

export const DEFAULT_RETOMADA_FLOWS: RetomadaFlow[] = [
  {
    id: "rf1",
    title: "Daily anchor",
    tag: "Alignment",
    blocks: [
      mkBlock("rf1_b1", "retomada", "AI Speaks", "", {
        iaSources: ["mapa360"],
        iaSource: "mapa360",
      }),
      mkBlock("rf1_b2", "user_speak", "Mentee Speaks", "What came up for you — what are you taking into the rest of the day?", { responseKey: "minha_vida" }),
      mkBlock("rf1_b3", "mentor_speak", "Mentor Speaks", `Good.

<break time="1.0s" />

Name it, and it's already yours.`),
    ],
  },
  {
    id: "rf2",
    title: "Intention check",
    tag: "Focus",
    blocks: [
      mkBlock("rf2_b1", "mentor_speak", "Mentor Speaks", `Before the day takes over —

{wait=3}

What was the intention you set this morning?

{wait=10}

Not the task list.

<break time="0.8s" />

The inner direction.

{wait=8}

Is that still where you're pointed?

{wait=5}`),
      mkBlock("rf2_b2", "user_speak", "Mentee Speaks", "Where are you actually pointed right now — and is that where you want to be?", { responseKey: "minha_vida" }),
      mkBlock("rf2_b3", "mentor_speak", "Mentor Speaks", `You can re-orient at any point.

<break time="1.0s" />

That's what today is still for.`),
    ],
  },
  {
    id: "rf3",
    title: "One real thing",
    tag: "Honesty",
    blocks: [
      mkBlock("rf3_b1", "mentor_speak", "Mentor Speaks", `No framing.

{wait=3}

What is actually happening in your life right now?

{wait=8}

Not what should be happening.
Not what you're working toward.

<break time="0.8s" />

What is real today.

{wait=10}

One thing.
True.

{wait=5}`),
      mkBlock("rf3_b2", "user_speak", "Mentee Speaks", "What is the one real thing happening in your life right now?", { responseKey: "minha_vida" }),
      mkBlock("rf3_b3", "mentor_speak", "Mentor Speaks", `Naming it is the first movement.

<break time="1.0s" />

Everything else starts from there.`),
    ],
  },
];

function migrateBlock(b: Record<string, unknown>): RetomadaBlock {
  let kind = b.kind as string;
  if (kind === "mentor_fala" || kind === "mentor_pergunta") kind = "mentor_speak";
  if (kind === "user_fala") kind = "user_speak";
  if (!["mentor_speak", "user_speak", "wait", "retomada"].includes(kind)) kind = "mentor_speak";
  return {
    id: (b.id as string) ?? `b_${Date.now()}`,
    kind: kind as RetomadaBlockKind,
    label: (b.label as string) ?? (kind === "mentor_speak" ? "Mentor Speaks" : kind === "user_speak" ? "Mentee Speaks" : "Wait"),
    text:  b.text as string | undefined,
    seconds: b.seconds as number | undefined,
    responseKey: (b.responseKey as string | undefined) ?? (kind === "user_speak" ? "minha_vida" : undefined),
    ttsMode: b.ttsMode as "multi" | "single" | undefined,
    voiceSpeed: b.voiceSpeed as number | undefined,
    voiceStyle: b.voiceStyle as number | undefined,
    iaSource:          b.iaSource as ("mapa360" | "entradas_dia" | "resposta_especifica") | undefined,
    iaSourceKey:       b.iaSourceKey as string | undefined,
    iaSystemPrompt:    b.iaSystemPrompt as string | undefined,
    iaSpeechPrompt:    b.iaSpeechPrompt as string | undefined,
    questionForNext:   b.questionForNext as string | undefined,
    useQuestionFromPrev: b.useQuestionFromPrev as boolean | undefined,
  };
}

function migrateLegacy(raw: unknown[]): RetomadaFlow[] {
  return raw.map((f: unknown) => {
    const flow = f as Record<string, unknown>;
    const blocks = ((flow.blocks ?? []) as Record<string, unknown>[]).map(migrateBlock);
    return {
      id:         flow.id as string,
      title:      flow.title as string,
      tag:        flow.tag as string ?? "Takeaway",
      blocks,
      voiceSpeed: flow.voiceSpeed as number | undefined,
      voiceStyle: flow.voiceStyle as number | undefined,
    } satisfies RetomadaFlow;
  });
}

export function loadRetomadaFlows(): RetomadaFlow[] {
  if (typeof window === "undefined") return DEFAULT_RETOMADA_FLOWS;
  try {
    const raw = localStorage.getItem(RETOMADA_FLOWS_KEY);
    if (raw) {
      const ver = localStorage.getItem(RETOMADA_FLOWS_VER_KEY);
      if (ver !== RETOMADA_FLOWS_VERSION) {
        localStorage.setItem(RETOMADA_FLOWS_KEY, JSON.stringify(DEFAULT_RETOMADA_FLOWS));
        localStorage.setItem(RETOMADA_FLOWS_VER_KEY, RETOMADA_FLOWS_VERSION);
        return DEFAULT_RETOMADA_FLOWS;
      }
      return migrateLegacy(JSON.parse(raw));
    }
    localStorage.setItem(RETOMADA_FLOWS_KEY, JSON.stringify(DEFAULT_RETOMADA_FLOWS));
    localStorage.setItem(RETOMADA_FLOWS_VER_KEY, RETOMADA_FLOWS_VERSION);
  } catch {}
  return DEFAULT_RETOMADA_FLOWS;
}

export function saveRetomadaFlows(flows: RetomadaFlow[]) {
  try { localStorage.setItem(RETOMADA_FLOWS_KEY, JSON.stringify(flows)); } catch {}
}

export function getCurrentRetomadaFlowIdx(): number {
  if (typeof window === "undefined") return 0;
  try {
    const v = parseInt(localStorage.getItem(RETOMADA_FLOW_IDX_KEY) ?? "0");
    return isNaN(v) ? 0 : v;
  } catch { return 0; }
}

export function getCurrentRetomadaFlow(flows?: RetomadaFlow[]): RetomadaFlow {
  const list = flows ?? loadRetomadaFlows();
  if (!list.length) return DEFAULT_RETOMADA_FLOWS[0];
  return list[getCurrentRetomadaFlowIdx() % list.length];
}

export function advanceRetomadaFlowIdx() {
  try {
    const flows = loadRetomadaFlows();
    const next = (getCurrentRetomadaFlowIdx() + 1) % Math.max(flows.length, 1);
    localStorage.setItem(RETOMADA_FLOW_IDX_KEY, String(next));
  } catch {}
}

export const newRetomadaBlockId = () => `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
