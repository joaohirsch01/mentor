import type { FlowNode } from "@/data/flow";

export type GratitudeBlockKind = "mentor_speak" | "user_speak" | "wait" | "retomada";

export type GratitudeBlock = Omit<FlowNode, "x" | "y" | "nextId">;

export interface GratitudeFlow {
  id: string;
  title: string;
  tag: string;
  blocks: GratitudeBlock[];
  voiceSpeed?: number;
  voiceStyle?: number;
}

export const GRATITUDE_FLOWS_KEY     = "mentor-v4-gratitude-flows";
export const GRATITUDE_FLOWS_VER_KEY = "mentor-v4-gratitude-flows-v";
export const GRATITUDE_FLOW_IDX_KEY  = "mentor-v4-gratitude-flow-idx";
const GRATITUDE_FLOWS_VERSION = "3";

const mkBlock = (id: string, kind: GratitudeBlockKind, label: string, text?: string, extra?: Partial<GratitudeBlock>): GratitudeBlock =>
  ({ id, kind, label, text, ...extra });

export const DEFAULT_GRATITUDE_FLOWS: GratitudeFlow[] = [
  {
    id: "gf1",
    title: "Specific moment",
    tag: "Gratitude",
    blocks: [
      mkBlock("gf1_b1", "mentor_speak", "Mentor Speaks", `Before moving on —

{wait=3}

Think of something that happened recently.

<break time="0.8s" />

Not a category of things.

{wait=5}

Something specific enough to picture clearly.
A moment. A face. A sensation.

{wait=8}

Feel it before you name it.

{wait=5}`),
      mkBlock("gf1_b2", "user_speak", "Mentee Speaks", "What came to mind — and what does it feel like, right now, when you hold it?", { responseKey: "gratidao" }),
      mkBlock("gf1_b3", "mentor_speak", "Mentor Speaks", `That moment happened.

<break time="0.8s" />

And you just gave it your full attention.

<break time="1.2s" />

That's enough.`),
    ],
  },
  {
    id: "gf2",
    title: "Gratitude in the body",
    tag: "Presence",
    blocks: [
      mkBlock("gf2_b1", "mentor_speak", "Mentor Speaks", `Place your attention inside your chest.

{wait=5}

Not a thought.

<break time="0.8s" />

The physical space there.

{wait=8}

Now let one thing arrive.

<break time="1.0s" />

Something you didn't have to earn.
Something that's simply here.

{wait=8}

Don't analyze it.

<break time="0.8s" />

Just feel where it lands.

{wait=5}`),
      mkBlock("gf2_b2", "user_speak", "Mentee Speaks", "What landed — and where do you feel it in the body right now?", { responseKey: "gratidao" }),
      mkBlock("gf2_b3", "mentor_speak", "Mentor Speaks", `That sensation was always available.

<break time="0.8s" />

You just gave it attention.

<break time="1.2s" />

Carry it.`),
    ],
  },
  {
    id: "gf3",
    title: "What someone did",
    tag: "Connection",
    blocks: [
      mkBlock("gf3_b1", "mentor_speak", "Mentor Speaks", `Think of something someone did.

{wait=5}

Not who they are.

<break time="0.8s" />

What they did.

{wait=8}

A specific action.
Small enough to picture clearly.

{wait=8}

A message at the right time.
A moment of honest attention.
A door held open.

{wait=5}

Let the moment be exact before you name it.

{wait=5}`),
      mkBlock("gf3_b2", "user_speak", "Mentee Speaks", "What's the moment — and what did it give you that you still carry?", { responseKey: "gratidao" }),
      mkBlock("gf3_b3", "mentor_speak", "Mentor Speaks", `Someone showed up.

<break time="0.8s" />

And you noticed.

<break time="1.2s" />

That noticing is everything.`),
    ],
  },
  {
    id: "gf4",
    title: "What didn't happen",
    tag: "Perspective",
    blocks: [
      mkBlock("gf4_b1", "mentor_speak", "Mentor Speaks", `Gratitude isn't only for what arrived.

{wait=5}

Think of something that could have gone wrong today.

<break time="0.8s" />

And didn't.

{wait=8}

A conversation that could have turned bad.
A moment of temptation that passed.
A small disaster that never materialized.

{wait=8}

Feel the space that absence creates.

{wait=5}`),
      mkBlock("gf4_b2", "user_speak", "Mentee Speaks", "What didn't happen today that you're quietly grateful for?", { responseKey: "gratidao" }),
      mkBlock("gf4_b3", "mentor_speak", "Mentor Speaks", `The absence of harm is also a gift.

<break time="1.0s" />

It just asks more attention to see it.`),
    ],
  },
  {
    id: "gf5",
    title: "The body that breathes",
    tag: "Presence",
    blocks: [
      mkBlock("gf5_b1", "mentor_speak", "Mentor Speaks", `Take one breath right now.

{wait=5}

Slowly.

{wait=8}

You are alive.

<break time="1.5s" />

Not as a concept —

<break time="0.8s" />

as a physical fact happening right now.

{wait=8}

The heart that beats without your permission.
The lungs that open.
The body that keeps going.

{wait=8}

Stay here for a moment.

{wait=5}`),
      mkBlock("gf5_b2", "user_speak", "Mentee Speaks", "What do you notice right now — in the body, in this moment of being alive?", { responseKey: "gratidao" }),
      mkBlock("gf5_b3", "mentor_speak", "Mentor Speaks", `This is presence.

<break time="1.0s" />

Not a state to reach.

<break time="0.8s" />

The one you're already in.`),
    ],
  },
];

function migrateBlock(b: Record<string, unknown>): GratitudeBlock {
  let kind = b.kind as string;
  if (kind === "mentor_fala" || kind === "mentor_pergunta") kind = "mentor_speak";
  if (kind === "user_fala") kind = "user_speak";
  if (!["mentor_speak", "user_speak", "wait", "retomada"].includes(kind)) kind = "mentor_speak";
  return {
    id: (b.id as string) ?? `b_${Date.now()}`,
    kind: kind as GratitudeBlockKind,
    label: (b.label as string) ?? (kind === "mentor_speak" ? "Mentor Speaks" : kind === "user_speak" ? "Mentee Speaks" : "Wait"),
    text:  b.text as string | undefined,
    seconds: b.seconds as number | undefined,
    responseKey: (b.responseKey as string | undefined) ?? (kind === "user_speak" ? "gratidao" : undefined),
    ttsMode: b.ttsMode as "multi" | "single" | undefined,
    voiceSpeed: b.voiceSpeed as number | undefined,
    voiceStyle: b.voiceStyle as number | undefined,
  };
}

function migrateLegacy(raw: unknown[]): GratitudeFlow[] {
  return raw.map((f: unknown) => {
    const flow = f as Record<string, unknown>;
    const blocks = ((flow.blocks ?? []) as Record<string, unknown>[]).map(migrateBlock);
    return {
      id:         flow.id as string,
      title:      flow.title as string,
      tag:        flow.tag as string ?? "Gratitude",
      blocks,
      voiceSpeed: flow.voiceSpeed as number | undefined,
      voiceStyle: flow.voiceStyle as number | undefined,
    } satisfies GratitudeFlow;
  });
}

export function loadGratitudeFlows(): GratitudeFlow[] {
  if (typeof window === "undefined") return DEFAULT_GRATITUDE_FLOWS;
  try {
    const raw = localStorage.getItem(GRATITUDE_FLOWS_KEY);
    if (raw) {
      const ver = localStorage.getItem(GRATITUDE_FLOWS_VER_KEY);
      if (ver !== GRATITUDE_FLOWS_VERSION) {
        localStorage.setItem(GRATITUDE_FLOWS_KEY, JSON.stringify(DEFAULT_GRATITUDE_FLOWS));
        localStorage.setItem(GRATITUDE_FLOWS_VER_KEY, GRATITUDE_FLOWS_VERSION);
        return DEFAULT_GRATITUDE_FLOWS;
      }
      return migrateLegacy(JSON.parse(raw));
    }
    localStorage.setItem(GRATITUDE_FLOWS_KEY, JSON.stringify(DEFAULT_GRATITUDE_FLOWS));
    localStorage.setItem(GRATITUDE_FLOWS_VER_KEY, GRATITUDE_FLOWS_VERSION);
  } catch {}
  return DEFAULT_GRATITUDE_FLOWS;
}

export function saveGratitudeFlows(flows: GratitudeFlow[]) {
  try { localStorage.setItem(GRATITUDE_FLOWS_KEY, JSON.stringify(flows)); } catch {}
}

export function getCurrentGratitudeFlowIdx(): number {
  if (typeof window === "undefined") return 0;
  try {
    const v = parseInt(localStorage.getItem(GRATITUDE_FLOW_IDX_KEY) ?? "0");
    return isNaN(v) ? 0 : v;
  } catch { return 0; }
}

export function getCurrentGratitudeFlow(flows?: GratitudeFlow[]): GratitudeFlow {
  const list = flows ?? loadGratitudeFlows();
  if (!list.length) return DEFAULT_GRATITUDE_FLOWS[0];
  return list[getCurrentGratitudeFlowIdx() % list.length];
}

export function advanceGratitudeFlowIdx() {
  try {
    const flows = loadGratitudeFlows();
    const next = (getCurrentGratitudeFlowIdx() + 1) % Math.max(flows.length, 1);
    localStorage.setItem(GRATITUDE_FLOW_IDX_KEY, String(next));
  } catch {}
}

export const newGratitudeBlockId = () => `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
