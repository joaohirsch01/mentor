/* lesson data + progress tracking via localStorage */

export interface Lesson {
  id: string;
  title: string;
  level: number;
  tag: string;
  content: string;
  reflexao: string;
  voiceSpeed?: number;
  voiceStyle?: number;
}

export const LESSONS_KEY     = "mentor-v4-lessons";
export const LESSONS_VER_KEY = "mentor-v4-lessons-v";
export const LESSON_IDX_KEY  = "mentor-v4-lesson-idx";
const LESSONS_VERSION = "7";

export const DEFAULT_LESSONS: Lesson[] = [
  {
    id: "l1", title: "Acceptance is not agreement", level: 1, tag: "Presence",
    content: `Most human suffering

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
instead of reacting with resistance.`,
    reflexao: `What are you resisting that you could simply acknowledge today?`,
  },
  {
    id: "l2", title: "You are not your thoughts", level: 1, tag: "Awareness",
    content: `There is a fundamental difference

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
a space of freedom opens up.`,
    reflexao: `Which repetitive thought have you been confusing with truth?`,
  },
  {
    id: "l3", title: "The power of the present moment", level: 1, tag: "Presence",
    content: `The past only exists as memory —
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
starts from now.`,
    reflexao: `At what moment of the day do you tend to be most absent?`,
  },
  {
    id: "l4", title: "The pain we create", level: 2, tag: "Patterns",
    content: `There is inevitable pain.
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
is the first step to not being controlled by it.`,
    reflexao: `What recent situation activated a pain that is probably older than it seems?`,
  },
  {
    id: "l5", title: "Action without ego", level: 2, tag: "Identity",
    content: `Most of our actions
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
to feel whole.`,
    reflexao: `Which of your actions is most connected to what others will think rather than what you truly want?`,
  },
];

/* ── localStorage helpers ── */

export function loadLessons(): Lesson[] {
  if (typeof window === "undefined") return DEFAULT_LESSONS;
  try {
    const ver = localStorage.getItem(LESSONS_VER_KEY);
    const raw = localStorage.getItem(LESSONS_KEY);
    if (raw && ver === LESSONS_VERSION) return JSON.parse(raw) as Lesson[];
    localStorage.setItem(LESSONS_KEY, JSON.stringify(DEFAULT_LESSONS));
    localStorage.setItem(LESSONS_VER_KEY, LESSONS_VERSION);
  } catch {}
  return DEFAULT_LESSONS;
}

export function saveLessons(lessons: Lesson[]) {
  try { localStorage.setItem(LESSONS_KEY, JSON.stringify(lessons)); } catch {}
}

export function getCurrentLessonIdx(): number {
  if (typeof window === "undefined") return 0;
  try {
    const v = parseInt(localStorage.getItem(LESSON_IDX_KEY) ?? "0");
    return isNaN(v) ? 0 : v;
  } catch { return 0; }
}

export function getCurrentLesson(lessons?: Lesson[]): Lesson {
  const all = lessons ?? loadLessons();
  const idx = getCurrentLessonIdx() % all.length;
  return all[idx];
}

export function advanceLessonIdx() {
  try {
    const lessons = loadLessons();
    const next = (getCurrentLessonIdx() + 1) % lessons.length;
    localStorage.setItem(LESSON_IDX_KEY, String(next));
  } catch {}
}

export function getLessonTtsText(lesson: Lesson): string {
  const clean = (s: string) => s.replace(/\.\.\./g, '<break time="0.8s" />');
  return `${clean(lesson.content)} <break time="1.5s" /> ${clean(lesson.reflexao)}`;
}
