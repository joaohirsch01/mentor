/* Level system — XP tracking + level calculation */

export const LEVELS_KEY = "mentor-v4-levels";

export interface XPEntry {
  type: XPActionType;
  xp: number;
  date: string; // ISO date
  label?: string;
}

export interface LevelData {
  totalXP: number;
  lessonCount: number;
  log: XPEntry[];
}

export type XPActionType =
  | "session_complete"
  | "lesson_complete"
  | "chat_text"
  | "chat_voice"
  | "journal"
  | "habits_done"
  | "gratitude"
  | "takeaway";

export interface XPConfig {
  session_complete: number;
  lesson_complete: number;
  chat_text: number;
  chat_voice: number;
  journal: number;
  habits_done: number;
}

export const DEFAULT_XP_CONFIG: XPConfig = {
  session_complete: 60,
  lesson_complete: 100,
  chat_text:        25,
  chat_voice:       40,
  journal:          20,
  habits_done:      15,
};

export const XP_ACTION_LABELS: Record<XPActionType, string> = {
  session_complete: "Full session",
  lesson_complete:  "Lesson / Teaching",
  chat_text:        "Text chat",
  chat_voice:       "Voice chat",
  journal:          "Journal",
  habits_done:      "All habits done",
  gratitude:        "Gratitude",
  takeaway:         "Takeaway",
};

// XP needed to reach each level (index 0 = LVL 1 threshold)
export const LEVEL_THRESHOLDS = [
  0,    // LVL 1
  150,  // LVL 2
  350,  // LVL 3
  650,  // LVL 4
  1050, // LVL 5
  1600, // LVL 6
  2350, // LVL 7
  3300, // LVL 8
  4500, // LVL 9
  6000, // LVL 10
];

// Without enough lessons, level is capped
const LESSON_CAPS: Array<{ minLessons: number; maxLevel: number }> = [
  { minLessons: 0,  maxLevel: 3  },
  { minLessons: 3,  maxLevel: 6  },
  { minLessons: 10, maxLevel: 10 },
];

export function getLevelFromXP(totalXP: number): number {
  let level = 1;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (totalXP >= LEVEL_THRESHOLDS[i]) level = i + 1;
  }
  return level;
}

export function getMaxLevelForLessons(lessonCount: number): number {
  let max = 10;
  for (const cap of LESSON_CAPS) {
    if (lessonCount < cap.minLessons) { max = cap.maxLevel; break; }
  }
  return max;
}

export function getLevel(data: LevelData): number {
  const xpLevel = getLevelFromXP(data.totalXP);
  const cap = getMaxLevelForLessons(data.lessonCount);
  return Math.min(xpLevel, cap);
}

export interface LevelProgress {
  level: number;
  currentXP: number;    // XP within current level band
  neededXP: number;     // XP needed for next level
  totalXP: number;
  pct: number;          // 0–1 progress to next level
  isMax: boolean;
  cappedBy: "xp" | "lessons" | null; // what's limiting them
  lessonCount: number;
  lessonsForNext: number | null; // how many more lessons to unlock next cap
}

export function getLevelProgress(data: LevelData): LevelProgress {
  const xpLevel = getLevelFromXP(data.totalXP);
  const cap = getMaxLevelForLessons(data.lessonCount);
  const level = Math.min(xpLevel, cap);
  const isMax = level >= LEVEL_THRESHOLDS.length;

  const currentThreshold = LEVEL_THRESHOLDS[level - 1] ?? 0;
  const nextThreshold = LEVEL_THRESHOLDS[level] ?? LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1];
  const bandXP = data.totalXP - currentThreshold;
  const bandSize = nextThreshold - currentThreshold;
  const pct = isMax ? 1 : Math.min(1, bandXP / bandSize);

  // Is the user capped by lessons?
  const cappedByLessons = xpLevel > cap;

  // How many more lessons to unlock next cap tier?
  let lessonsForNext: number | null = null;
  for (const c of LESSON_CAPS) {
    if (data.lessonCount < c.minLessons) {
      lessonsForNext = c.minLessons - data.lessonCount;
      break;
    }
  }

  return {
    level,
    currentXP: bandXP,
    neededXP: bandSize,
    totalXP: data.totalXP,
    pct,
    isMax,
    cappedBy: cappedByLessons ? "lessons" : null,
    lessonCount: data.lessonCount,
    lessonsForNext,
  };
}

/* ── storage ── */

export function loadLevelData(): LevelData {
  try {
    const raw = localStorage.getItem(LEVELS_KEY);
    if (raw) return JSON.parse(raw) as LevelData;
  } catch {}
  return { totalXP: 0, lessonCount: 0, log: [] };
}

export function saveLevelData(data: LevelData): void {
  try { localStorage.setItem(LEVELS_KEY, JSON.stringify(data)); } catch {}
}

export function loadXPConfig(): XPConfig {
  try {
    const raw = localStorage.getItem("mentor-v4-xp-config");
    if (raw) return { ...DEFAULT_XP_CONFIG, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULT_XP_CONFIG };
}

export function saveXPConfig(cfg: XPConfig): void {
  try { localStorage.setItem("mentor-v4-xp-config", JSON.stringify(cfg)); } catch {}
}

/* ── award XP ── */

const SESSION_ONLY_XP: Partial<Record<XPActionType, number>> = {
  gratitude: 15,
  takeaway:  15,
};

export function awardXP(type: XPActionType, config?: XPConfig): { gained: number; newLevel: number; prevLevel: number } {
  const cfg = config ?? loadXPConfig();
  const xp = (type in cfg ? (cfg as unknown as Record<string, number>)[type] : SESSION_ONLY_XP[type]) ?? 0;
  if (!xp) return { gained: 0, newLevel: 1, prevLevel: 1 };

  const data = loadLevelData();
  const prevLevel = getLevel(data);

  data.totalXP += xp;
  if (type === "lesson_complete") data.lessonCount += 1;
  data.log = [{ type, xp, date: new Date().toISOString().split("T")[0] }, ...data.log].slice(0, 200);

  saveLevelData(data);
  const newLevel = getLevel(data);
  return { gained: xp, newLevel, prevLevel };
}
