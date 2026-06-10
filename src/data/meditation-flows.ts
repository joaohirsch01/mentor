import type { FlowNode } from "@/data/flow";

export type MeditationBlock = Omit<FlowNode, "x" | "y" | "nextId">;

export interface MeditationFlow {
  id: string;
  title: string;
  tag: string;
  blocks: MeditationBlock[];
  voiceSpeed?: number;
  voiceStyle?: number;
}

export const MEDITATION_FLOWS_KEY     = "mentor-v4-meditation-flows";
export const MEDITATION_FLOWS_VER_KEY = "mentor-v4-meditation-flows-v";
export const MEDITATION_FLOW_IDX_KEY  = "mentor-v4-meditation-idx";
const MEDITATION_FLOWS_VERSION = "3";

const mk = (id: string, kind: "mentor_speak" | "user_speak" | "wait", label: string, text?: string, extra?: Partial<MeditationBlock>): MeditationBlock =>
  ({ id, kind, label, text, ...extra });

export const DEFAULT_MEDITATION_FLOWS: MeditationFlow[] = [
  {
    id: "mf1", title: "Conscious breathing", tag: "Breathing",
    blocks: [
      mk("mf1_b1", "mentor_speak", "Mentor Speaks", `Close your eyes... Let's begin... Calm the mind... and bring focus to the present moment.

<break time="1.5s" />

Breathe deeply... slowly...

<break time="3s" />

Before releasing the air... feel the moment that exists at the turning point of the breath...

<break time="1.5s" />

Release the air... slowly... and repeat the process.

<break time="3s" />

Thoughts may come...

<break time="1s" />

Let them come... let them pass...

<break time="1.5s" />

You are the observer... always returning to the present moment.

<break time="3s" />

Keep breathing slowly... Feel the body... Feel the space around you...

<break time="2s" />

Well done... Activity completed successfully.`),
    ],
  },
  {
    id: "mf2", title: "Body scan", tag: "Body",
    blocks: [
      mk("mf2_b1", "mentor_speak", "Mentor Speaks", `Close your eyes... Bring your attention to the body... Don't try to change anything... Just observe.

<break time="1.5s" />

Start with the feet... Is there tension?... Tingling?... Just notice.

<break time="2s" />

Move up slowly... Calves... Knees... Thighs... Without judgment... Just presence.

<break time="2s" />

Reach the abdomen... Feel it rise and fall... with each breath...

<break time="1.5s" />

Let any tension release... with each exhale.

<break time="2s" />

Shoulders... Neck... Face... These are the places where we hold the most tension...

<break time="1s" />

Allow them to soften.

<break time="2s" />

Well done... You traveled through your body with presence.`),
    ],
  },
  {
    id: "mf3", title: "Clarity visualization", tag: "Mind",
    blocks: [
      mk("mf3_b1", "mentor_speak", "Mentor Speaks", `Close your eyes... Imagine that your mind is the sky... Vast... Open... Boundless.

<break time="1.5s" />

Thoughts are clouds... They appear... take shapes... and move on.

<break time="2s" />

You don't need to hold any cloud...

<break time="1s" />

You don't need to push any away...

<break time="1s" />

Just observe the sky that you are.

<break time="2s" />

If attention was captured by a thought... a worry...

<break time="1s" />

gently... return to the sky... To the space.

<break time="2s" />

This space is always your nature... It goes nowhere.

<break time="2s" />

Breathe deeply... Welcome back.`),
    ],
  },
  {
    id: "mf4", title: "Somatic gratitude", tag: "Gratitude",
    blocks: [
      mk("mf4_b1", "mentor_speak", "Mentor Speaks", `Close your eyes... Bring your attention to the center of your chest.

<break time="1.5s" />

Bring to mind something you are genuinely grateful for today...

<break time="1s" />

It can be small... It can be a person... a moment... a sensation.

<break time="2s" />

Don't think about it... Feel it...

<break time="1s" />

Where in the body does this gratitude appear?... Is there warmth?... Lightness?... Expansion?

<break time="2.5s" />

Allow that sensation to spread...

<break time="1s" />

As if gratitude were a warm liquid... filling the body.

<break time="2s" />

Carry this sensation with you... It will be available whenever you need it.`),
    ],
  },
];

export function loadMeditationFlows(): MeditationFlow[] {
  if (typeof window === "undefined") return DEFAULT_MEDITATION_FLOWS;
  try {
    const raw = localStorage.getItem(MEDITATION_FLOWS_KEY);
    if (raw) {
      const ver = localStorage.getItem(MEDITATION_FLOWS_VER_KEY);
      if (ver !== MEDITATION_FLOWS_VERSION) {
        localStorage.setItem(MEDITATION_FLOWS_KEY, JSON.stringify(DEFAULT_MEDITATION_FLOWS));
        localStorage.setItem(MEDITATION_FLOWS_VER_KEY, MEDITATION_FLOWS_VERSION);
        return DEFAULT_MEDITATION_FLOWS;
      }
      return JSON.parse(raw) as MeditationFlow[];
    }
    localStorage.setItem(MEDITATION_FLOWS_KEY, JSON.stringify(DEFAULT_MEDITATION_FLOWS));
    localStorage.setItem(MEDITATION_FLOWS_VER_KEY, MEDITATION_FLOWS_VERSION);
  } catch {}
  return DEFAULT_MEDITATION_FLOWS;
}

export function saveMeditationFlows(flows: MeditationFlow[]) {
  try { localStorage.setItem(MEDITATION_FLOWS_KEY, JSON.stringify(flows)); } catch {}
}

export function getCurrentMeditationFlowIdx(): number {
  if (typeof window === "undefined") return 0;
  try {
    const v = parseInt(localStorage.getItem(MEDITATION_FLOW_IDX_KEY) ?? "0");
    return isNaN(v) ? 0 : v;
  } catch { return 0; }
}

export function getCurrentMeditationFlow(flows?: MeditationFlow[]): MeditationFlow {
  const list = flows ?? loadMeditationFlows();
  if (!list.length) return DEFAULT_MEDITATION_FLOWS[0];
  return list[getCurrentMeditationFlowIdx() % list.length];
}

export function advanceMeditationFlowIdx() {
  try {
    const flows = loadMeditationFlows();
    const next = (getCurrentMeditationFlowIdx() + 1) % Math.max(flows.length, 1);
    localStorage.setItem(MEDITATION_FLOW_IDX_KEY, String(next));
  } catch {}
}

export const newMeditationBlockId = () => `mb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
