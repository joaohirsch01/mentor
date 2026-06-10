export type HabitStatus = "done" | "skip" | "none";

export interface Habit {
  id: string;
  name: string;
  type: "pos" | "neg";        // pos = do it, neg = avoid it
  today: "done" | "skip" | null;
  history: HabitStatus[];     // 28 entries — index 27 = today
}

const KEY      = "mentor-v4-habits";
const DATE_KEY = "mentor-v4-habits-date";
const VER_KEY  = "mentor-v4-habits-v";
const VERSION  = "2"; // bump to reset to English defaults
let _hid = 200;

export function newHabitId(): string {
  return "h" + String(++_hid);
}

export const DEFAULT_HABITS: Habit[] = [
  { id: "h101", name: "Drink 2L of water",       type: "pos", today: null, history: Array(28).fill("none") },
  { id: "h102", name: "Read 20 minutes",          type: "pos", today: null, history: Array(28).fill("none") },
  { id: "h103", name: "Exercise",                 type: "pos", today: null, history: Array(28).fill("none") },
  { id: "h104", name: "Refined sugar",            type: "neg", today: null, history: Array(28).fill("none") },
  { id: "h105", name: "Social media at night",    type: "neg", today: null, history: Array(28).fill("none") },
];

export function loadHabits(): Habit[] {
  try {
    const today    = new Date().toISOString().split("T")[0];
    const lastDate = localStorage.getItem(DATE_KEY) ?? "";
    // Version check — clear stale Portuguese defaults on first load after bump
    if (localStorage.getItem(VER_KEY) !== VERSION) {
      localStorage.removeItem(KEY);
      localStorage.setItem(VER_KEY, VERSION);
    }
    const raw = localStorage.getItem(KEY);
    let habits: Habit[] = raw
      ? (JSON.parse(raw) as Habit[])
      : DEFAULT_HABITS.map(h => ({ ...h, history: [...h.history] as HabitStatus[] }));

    if (lastDate && lastDate !== today) {
      // new day: rotate history — yesterday goes to index 26, today is index 27 = 'none'
      habits = habits.map(h => {
        const hist: HabitStatus[] = [...h.history.slice(1), "none"];
        return { ...h, today: null, history: hist };
      });
      localStorage.setItem(KEY, JSON.stringify(habits));
    }
    if (!lastDate || lastDate !== today) {
      localStorage.setItem(DATE_KEY, today);
    }
    return habits;
  } catch {
    return DEFAULT_HABITS.map(h => ({ ...h, history: [...h.history] as HabitStatus[] }));
  }
}

export function saveHabits(habits: Habit[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(habits)); } catch {}
}

export function habitStats(habits: Habit[]) {
  const total   = habits.length;
  const marked  = habits.filter(h => h.today !== null).length;
  const pos     = habits.filter(h => h.type === "pos").length;
  const neg     = habits.filter(h => h.type === "neg").length;
  return { total, marked, pos, neg };
}
