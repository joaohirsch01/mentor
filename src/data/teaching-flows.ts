import type { FlowNode } from "@/data/flow";

export type TeachingBlock = Omit<FlowNode, "x" | "y" | "nextId">;

export interface TeachingFlow {
  id: string;
  title: string;
  tag: string;
  blocks: TeachingBlock[];
  voiceSpeed?: number;
  voiceStyle?: number;
}

export const TEACHING_FLOWS_KEY     = "mentor-v4-teaching-flows";
export const TEACHING_FLOWS_VER_KEY = "mentor-v4-teaching-flows-v";
export const TEACHING_FLOW_IDX_KEY  = "mentor-v4-teaching-flow-idx";
const TEACHING_FLOWS_VERSION = "3";

const mkBlock = (id: string, kind: "mentor_speak" | "user_speak" | "wait", label: string, text?: string, extra?: Partial<TeachingBlock>): TeachingBlock =>
  ({ id, kind, label, text, ...extra });

export const DEFAULT_TEACHING_FLOWS: TeachingFlow[] = [
  {
    id: "tf1", title: "Acceptance is not agreement", tag: "Presence",
    blocks: [
      mkBlock("tf1_b1", "mentor_speak", "Mentor Speaks", `Most human suffering

<break time="0.8s" />

comes from resistance to what is.

<break time="1.2s" />

When you fight against present reality —
an uncomfortable feeling,
an unwanted situation —

<break time="0.8s" />

you are not suffering from the situation itself.

<break time="1.0s" />

You are suffering from your refusal to accept it.

<break time="1.8s" />

Acceptance does not mean approval.

<break time="0.8s" />

It does not mean being passive.

<break time="0.8s" />

It simply means acknowledging: this is happening.

<break time="1.5s" />

And from there, you can act with clarity
instead of reacting with resistance.`),
      mkBlock("tf1_b2", "user_speak", "Mentee Speaks", "What are you resisting that you could simply acknowledge today?", { responseKey: "reflexao_licao" }),
    ],
  },
  {
    id: "tf2", title: "You are not your thoughts", tag: "Awareness",
    blocks: [
      mkBlock("tf2_b1", "mentor_speak", "Mentor Speaks", `There is a fundamental difference

<break time="0.8s" />

between you and the stream of thoughts that passes through your mind.

<break time="1.5s" />

Thoughts are mental events.
They appear, exist for a moment, and disappear.

<break time="1.2s" />

You are the space in which they appear.

<break time="1.8s" />

When you believe you are your thoughts,
you get stuck in a loop.

<break time="1.2s" />

When you realize you are observing the thoughts,
a space of freedom opens up.`),
      mkBlock("tf2_b2", "user_speak", "Mentee Speaks", "Which repetitive thought have you been confusing with truth?", { responseKey: "reflexao_licao" }),
    ],
  },
  {
    id: "tf3", title: "The power of the present moment", tag: "Presence",
    blocks: [
      mkBlock("tf3_b1", "mentor_speak", "Mentor Speaks", `The past only exists as memory —
which is a thought right now.

<break time="1.2s" />

The future only exists as anticipation —
which is also a thought right now.

<break time="1.5s" />

The only place where life truly happens
is the present moment.

<break time="1.8s" />

This does not mean ignoring the past
or not planning the future.

<break time="1.0s" />

It means that all genuine action
starts from now.`),
      mkBlock("tf3_b2", "user_speak", "Mentee Speaks", "At what moment of the day do you tend to be most absent?", { responseKey: "reflexao_licao" }),
    ],
  },
  {
    id: "tf4", title: "The pain we create", tag: "Patterns",
    blocks: [
      mkBlock("tf4_b1", "mentor_speak", "Mentor Speaks", `There is inevitable pain.
Loss. Failure.

<break time="1.2s" />

And there is the pain we create with our mind.
Ruminating about the past.
Anticipating the worst.
Judging ourselves endlessly.

<break time="1.8s" />

The pain body is the collection of old emotional pains we carry.

<break time="1.2s" />

It activates when something touches that old wound.

<break time="1.5s" />

Recognizing that you are being activated by the pain body —
not by the current situation —
is the first step to not being controlled by it.`),
      mkBlock("tf4_b2", "user_speak", "Mentee Speaks", "What recent situation activated a pain that is probably older than it seems?", { responseKey: "reflexao_licao" }),
    ],
  },
  {
    id: "tf5", title: "Action without ego", tag: "Identity",
    blocks: [
      mkBlock("tf5_b1", "mentor_speak", "Mentor Speaks", `Most of our actions
come from a place of defending or expanding the ego.

<break time="1.5s" />

Proving something.
Avoiding criticism.
Being approved of.

<break time="1.5s" />

This does not mean the actions are wrong.
But that they carry an unnecessary weight.

<break time="1.8s" />

Action without ego is not acting without intention.

<break time="1.0s" />

It is acting without needing a specific outcome
to feel whole.`),
      mkBlock("tf5_b2", "user_speak", "Mentee Speaks", "Which of your actions is most connected to what others will think rather than what you truly want?", { responseKey: "reflexao_licao" }),
    ],
  },
];

function migrateBlock(b: Record<string, unknown>): TeachingBlock {
  let kind = (b.kind as string) ?? "mentor_speak";
  if (!["mentor_speak", "user_speak", "wait", "retomada"].includes(kind)) kind = "mentor_speak";
  return {
    id:          (b.id as string)          ?? `tb_${Date.now()}`,
    kind:        kind as "mentor_speak" | "user_speak" | "wait" | "retomada",
    label:       (b.label as string)       ?? (kind === "mentor_speak" ? "Mentor Speaks" : kind === "user_speak" ? "Mentee Speaks" : "Wait"),
    text:        b.text as string | undefined,
    seconds:     b.seconds as number | undefined,
    responseKey: (b.responseKey as string | undefined) ?? (kind === "user_speak" ? "reflexao_licao" : undefined),
    ttsMode:     b.ttsMode as "multi" | "single" | undefined,
    voiceSpeed:  b.voiceSpeed as number | undefined,
    voiceStyle:  b.voiceStyle as number | undefined,
    questionForNext: b.questionForNext as string | undefined,
    useQuestionFromPrev: b.useQuestionFromPrev as boolean | undefined,
  };
}

function migrateLegacy(raw: unknown[]): TeachingFlow[] {
  return raw.map((f: unknown) => {
    const flow = f as Record<string, unknown>;
    // Support both flow-format AND legacy Lesson format
    if (flow.blocks) {
      const blocks = ((flow.blocks ?? []) as Record<string, unknown>[]).map(migrateBlock);
      return { id: flow.id as string, title: flow.title as string, tag: (flow.tag as string) ?? "Teaching", blocks, voiceSpeed: flow.voiceSpeed as number | undefined, voiceStyle: flow.voiceStyle as number | undefined } satisfies TeachingFlow;
    }
    // Legacy Lesson: { id, title, tag, content, reflexao }
    const lesson = flow as Record<string, unknown>;
    return {
      id:    lesson.id as string,
      title: lesson.title as string,
      tag:   (lesson.tag as string) ?? "Teaching",
      blocks: [
        migrateBlock({ id: `${lesson.id}_b1`, kind: "mentor_speak", label: "Mentor Speaks", text: lesson.content }),
        migrateBlock({ id: `${lesson.id}_b2`, kind: "user_speak",   label: "Mentee Speaks", text: lesson.reflexao, responseKey: "reflexao_licao" }),
      ],
    } satisfies TeachingFlow;
  });
}

export function loadTeachingFlows(): TeachingFlow[] {
  if (typeof window === "undefined") return DEFAULT_TEACHING_FLOWS;
  try {
    const raw = localStorage.getItem(TEACHING_FLOWS_KEY);
    if (raw) {
      const migrated = migrateLegacy(JSON.parse(raw));
      const ver = localStorage.getItem(TEACHING_FLOWS_VER_KEY);
      if (ver !== TEACHING_FLOWS_VERSION) {
        localStorage.setItem(TEACHING_FLOWS_KEY, JSON.stringify(migrated));
        localStorage.setItem(TEACHING_FLOWS_VER_KEY, TEACHING_FLOWS_VERSION);
      }
      return migrated;
    }
    // Try migrating from old lessons storage
    const oldLessons = localStorage.getItem("mentor-v4-lessons");
    if (oldLessons) {
      const migrated = migrateLegacy(JSON.parse(oldLessons));
      localStorage.setItem(TEACHING_FLOWS_KEY, JSON.stringify(migrated));
      localStorage.setItem(TEACHING_FLOWS_VER_KEY, TEACHING_FLOWS_VERSION);
      return migrated;
    }
    localStorage.setItem(TEACHING_FLOWS_KEY, JSON.stringify(DEFAULT_TEACHING_FLOWS));
    localStorage.setItem(TEACHING_FLOWS_VER_KEY, TEACHING_FLOWS_VERSION);
  } catch {}
  return DEFAULT_TEACHING_FLOWS;
}

export function saveTeachingFlows(flows: TeachingFlow[]) {
  try { localStorage.setItem(TEACHING_FLOWS_KEY, JSON.stringify(flows)); } catch {}
}

export function getCurrentTeachingFlowIdx(): number {
  if (typeof window === "undefined") return 0;
  try {
    const v = parseInt(localStorage.getItem(TEACHING_FLOW_IDX_KEY) ?? "0");
    return isNaN(v) ? 0 : v;
  } catch { return 0; }
}

export function getCurrentTeachingFlow(flows?: TeachingFlow[]): TeachingFlow {
  const list = flows ?? loadTeachingFlows();
  if (!list.length) return DEFAULT_TEACHING_FLOWS[0];
  return list[getCurrentTeachingFlowIdx() % list.length];
}

export function advanceTeachingFlowIdx() {
  try {
    const flows = loadTeachingFlows();
    const next = (getCurrentTeachingFlowIdx() + 1) % Math.max(flows.length, 1);
    localStorage.setItem(TEACHING_FLOW_IDX_KEY, String(next));
  } catch {}
}

export const newTeachingBlockId = () => `tb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
