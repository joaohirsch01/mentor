/* meditation scripts + rotation tracking via localStorage */

export interface Meditation {
  id: string;
  title: string;
  duration: number;
  tag: string;
  script: string;
  voiceSpeed?: number;
  voiceStyle?: number;
}

export const MEDITATIONS_KEY     = "mentor-v4-meditations";
export const MEDITATIONS_VER_KEY = "mentor-v4-meditations-v";
export const MEDITATION_IDX_KEY  = "mentor-v4-meditation-idx";
const MEDITATIONS_VERSION = "4";

export const DEFAULT_MEDITATIONS: Meditation[] = [
  {
    id: "m1", title: "Conscious breathing", duration: 180, tag: "Breathing",
    script: `{t=0}
Close your eyes... Let's begin... Calm the mind... and bring focus to the present moment.

Breathe deeply... slowly... Before releasing the air... feel the moment that exists at the turning point of the breath... Release the air slowly.

{t=45}
Thoughts may come... Let them come... Let them pass... You are the observer... Always returning to the present moment... when you find yourself wandering... without frustration.

{t=95}
Keep breathing slowly... Feel the body... Feel the space around you... The sounds... Notice the silence between thoughts.

{t=165}
Well done... Activity completed successfully.`,
  },
  {
    id: "m2", title: "Body scan", duration: 180, tag: "Body",
    script: `{t=0}
Close your eyes... Bring your attention to the body... Don't try to change anything... Just observe.

Start with the feet... Is there tension?... Tingling?... Just notice.

{t=40}
Move up slowly... Calves... Knees... Thighs... Without judgment... Just presence.

{t=80}
Reach the abdomen... Feel it rise and fall... with each breath... Let any tension release... with each exhale.

{t=120}
Shoulders... Neck... Face... These are the places where we hold the most tension... Allow them to soften.

{t=165}
Well done... You traveled through your body with presence.`,
  },
  {
    id: "m3", title: "Clarity visualization", duration: 180, tag: "Mind",
    script: `{t=0}
Close your eyes... Imagine that your mind is the sky... Vast... Open... Boundless.

Thoughts are clouds... They appear... take shapes... and move on.

{t=50}
You don't need to hold any cloud... You don't need to push any away... Just observe the sky that you are.

{t=100}
If attention was captured by a cloud... a thought... a worry... gently... return to the sky... To the space.

{t=150}
This space is always your nature... It goes nowhere.

{t=170}
Breathe deeply... Welcome back.`,
  },
  {
    id: "m4", title: "Somatic gratitude", duration: 150, tag: "Gratitude",
    script: `{t=0}
Close your eyes... Bring your attention to the center of your chest.

Bring to mind something for which you are genuinely grateful today... It can be small... It can be a person... a moment... a sensation.

{t=45}
Don't think about it... Feel it... Where in the body does this gratitude appear?... Is there warmth?... Lightness?... Expansion?

{t=90}
Allow that sensation to spread... As if gratitude were a warm liquid... filling the body.

{t=130}
Carry this sensation with you... It will be available whenever you need it.`,
  },
];

/* ── localStorage helpers ── */

export function loadMeditations(): Meditation[] {
  if (typeof window === "undefined") return DEFAULT_MEDITATIONS;
  try {
    const ver = localStorage.getItem(MEDITATIONS_VER_KEY);
    const raw = localStorage.getItem(MEDITATIONS_KEY);
    if (raw && ver === MEDITATIONS_VERSION) return JSON.parse(raw) as Meditation[];
    localStorage.setItem(MEDITATIONS_KEY, JSON.stringify(DEFAULT_MEDITATIONS));
    localStorage.setItem(MEDITATIONS_VER_KEY, MEDITATIONS_VERSION);
  } catch {}
  return DEFAULT_MEDITATIONS;
}

export function saveMeditations(meditations: Meditation[]) {
  try { localStorage.setItem(MEDITATIONS_KEY, JSON.stringify(meditations)); } catch {}
}

export function getCurrentMeditationIdx(): number {
  if (typeof window === "undefined") return 0;
  try {
    const v = parseInt(localStorage.getItem(MEDITATION_IDX_KEY) ?? "0");
    return isNaN(v) ? 0 : v;
  } catch { return 0; }
}

export function getCurrentMeditation(meditations?: Meditation[]): Meditation {
  const all = meditations ?? loadMeditations();
  const idx = getCurrentMeditationIdx() % all.length;
  return all[idx];
}

export function advanceMeditationIdx() {
  try {
    const all = loadMeditations();
    const next = (getCurrentMeditationIdx() + 1) % all.length;
    localStorage.setItem(MEDITATION_IDX_KEY, String(next));
  } catch {}
}
