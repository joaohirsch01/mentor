"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import lottie from "lottie-web";
import {
  getMentorTextFromNodes, getUserQuestionFromNodes,
  loadNodesFromStorage, N_STAGES, type FlowNode,
} from "@/data/flow";
import { getCurrentLesson, getCurrentLessonIdx, advanceLessonIdx, getLessonTtsText, loadLessons, type Lesson } from "@/data/lessons";
import { getCurrentTeachingFlow, advanceTeachingFlowIdx } from "@/data/teaching-flows";
import { getCurrentMeditation, advanceMeditationIdx } from "@/data/meditations";
import { getCurrentDiaryFlow, advanceDiaryFlowIdx, loadDiaryFlows, isCrisisActive, setCrisisActive, clearCrisisActive, type DiaryFlow, type DiaryBlock } from "@/data/diary-flows";
import { getCurrentGratitudeFlow, advanceGratitudeFlowIdx } from "@/data/gratitude-flows";
import { getCurrentRetomadaFlow, advanceRetomadaFlowIdx } from "@/data/retomada-flows";
import { supabase, syncProgressionFromDB, saveProgressionToDB } from "@/lib/supabase";
import { loadLevelData, getLevel, awardXP, type XPActionType } from "@/lib/levels";
import { ConversationOrb } from "@/components/ConversationOrb";
import HabitsPage, { HabitsHistory, HabitsManage } from "@/components/HabitsPage";
import { loadHabits, saveHabits, type Habit } from "@/data/habits";

/* ─── utils ─── */
function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const CRISIS_RETOMADA_PROMPT = `You are a personal development mentor. The user just worked through a structured reflection: they named an active challenge, separated the facts from their mind's interpretation, explored acceptance, and found a small concrete next step.

Generate the closing speech (Stage 5 — Return) that honors what was explored today.

Guidelines:
- Tone: presence, groundedness. Not congratulatory. Not therapeutic.
- Speak to the ground they found — not to what they should do next.
- No advice, no resolution. Recognition and presence only.
- If they named a small action, echo it lightly — never as a directive.
- Use timing markers: {wait=N} for pauses, <break time="X.Xs" /> between sentences.
- Length: 80–120 words. Short sentences. Natural pauses.
- Write in English.`;

/* ─── data ─── */
const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"]; // Mon→Sun
const STAGE_DISPLAY_NAMES = ["Breathing", "Gratitude", "Teaching", "Journal", "Takeaway"];
const ROMAN = ["I", "II", "III", "IV", "V"];
const N = N_STAGES;

/* ─── settings do app ─── */
const SETTINGS_KEY = "mentor-v4-settings";
interface AppSettingsSlim { userName?: string; voiceStability?: number; voiceSimilarity?: number; voiceSpeakerBoost?: boolean; voiceSpeed?: number; voiceStyle?: number; }
function getSettings(): AppSettingsSlim {
  try { const r = localStorage.getItem(SETTINGS_KEY); return r ? JSON.parse(r) : {}; } catch { return {}; }
}
function interpolate(text: string): string {
  const name = getSettings().userName?.trim() || "you";
  return text.replace(/\[Nome\]/gi, name).replace(/<name>/gi, name);
}

/* ─── persistence ─── */
const KEY = "mentor-v4-state";
const COMPLETED_KEY = "mentor-v4-completed";

type DayState = "fresh" | "paused" | "done";
type ScreenName = "home" | "intro" | "session" | "exit" | "complete" | "checkin" | "user_dashboard" | "teachings" | "teaching_session" | "diary" | "diary_session" | "diary_day" | "diary_continue" | "conversa" | "conversa_active" | "conversa_past" | "habits" | "chat2";
interface AppState { screen: ScreenName; day: DayState; etapa: number; phase: "mentor" | "pre_user" | "user" }
const DEFAULT: AppState = { screen: "home", day: "fresh", etapa: 0, phase: "mentor" };

function load(): AppState {
  try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? "") }; } catch { return { ...DEFAULT }; }
}
function save(s: AppState) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ok */ } }

/* completed stages: array of stage indices (0-based) concluídos na sessão de hoje */
function loadCompleted(): number[] {
  try { return JSON.parse(localStorage.getItem(COMPLETED_KEY) ?? "[]"); } catch { return []; }
}
function markStageComplete(idx: number) {
  try {
    const arr = loadCompleted();
    if (!arr.includes(idx)) { arr.push(idx); localStorage.setItem(COMPLETED_KEY, JSON.stringify(arr)); }
  } catch { /* ok */ }
}
function clearCompleted() {
  try { localStorage.removeItem(COMPLETED_KEY); } catch { /* ok */ }
}

/* ─── tiny svgs ─── */
function Check({ c = "#fff", w = 15 }: { c?: string; w?: number }) {
  return (
    <svg width={w} height={w} viewBox="0 0 16 16" fill="none">
      <path d="M3.2 8.6l3 3L12.8 5" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function FaintCheck() {
  return (
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
      <path d="M3.2 8.6l3 3L12.8 5" stroke="#c3bdd4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ─── status bar ─── */
function StatusBar() {
  return (
    <div className="statusbar">
      <span className="time">9:41</span>
      <div className="icons">
        <svg width="18" height="11" viewBox="0 0 18 11"><g fill="#191622">
          <rect x="0" y="7" width="3" height="4" rx="1" /><rect x="4.5" y="4.5" width="3" height="6.5" rx="1" />
          <rect x="9" y="2.2" width="3" height="8.8" rx="1" /><rect x="13.5" y="0" width="3" height="11" rx="1" /></g></svg>
        <svg width="16" height="11" viewBox="0 0 16 11" fill="#191622">
          <path d="M8 2.6c2.1 0 4 .8 5.4 2.2l1-1A9 9 0 008 1a9 9 0 00-6.4 2.8l1 1A7.6 7.6 0 018 2.6z" />
          <path d="M8 6c1.2 0 2.3.5 3.1 1.3l1-1A6 6 0 008 4.4 6 6 0 003.9 6.3l1 1A4.6 4.6 0 018 6z" />
          <circle cx="8" cy="9.4" r="1.4" /></svg>
        <svg width="25" height="12" viewBox="0 0 25 12">
          <rect x="0.5" y="0.5" width="21" height="11" rx="3" stroke="#191622" strokeOpacity=".35" fill="none" />
          <rect x="2" y="2" width="18" height="8" rx="1.8" fill="#191622" />
          <path d="M23 4v4c.8-.3 1.3-1 1.3-2S23.8 4.3 23 4z" fill="#191622" fillOpacity=".5" /></svg>
      </div>
    </div>
  );
}

/* ─── waveform ─── */
function Wave({ playing, variant = "white", n = 13 }: { playing: boolean; variant?: "white" | "green"; n?: number }) {
  const heights = useMemo(() => Array.from({ length: n }, () => 0.35 + Math.random() * 0.65), [n]);
  const dels = useMemo(() => Array.from({ length: n }, () => (Math.random() * 0.9).toFixed(2)), [n]);
  return (
    <div className={`wv-overlay ${variant}`}>
      {heights.map((h, i) => (
        <div key={i} className="wbar"
          style={{
            height: 18 + h * 16,
            animationDelay: `${dels[i]}s`,
            // tocando: rápido (0.7–1.0s) | silêncio: lento (3.5–5s)
            animationDuration: playing
              ? `${0.7 + (i % 3) * 0.18}s`
              : `${3.5 + (i % 4) * 0.4}s`,
          }} />
      ))}
    </div>
  );
}

function RecWave() {
  const bars = useMemo(() => Array.from({ length: 48 }, () => 0.25 + Math.random() * 0.75), []);
  const dels = useMemo(() => Array.from({ length: 48 }, () => Math.random().toFixed(2)), []);
  return (
    <div className="recwave playing">
      {bars.map((h, i) => (
        <div key={i} className="wbar"
          style={{ height: 14 + h * 44, animation: "wave 1s ease-in-out infinite", animationDelay: `${dels[i]}s`, animationDuration: `${0.5 + (i % 4) * 0.12}s`, transformOrigin: "center" }} />
      ))}
    </div>
  );
}

/* ─── figure ─── */
function Figure({ shape, wave }: { shape: "oval" | "circle"; wave: React.ReactNode }) {
  const src = shape === "oval" ? "/mentor/mentor-bubble.png" : "/mentor/figure-meditate.png";
  return (
    <div className="figwrap">
      <div className={`figure ${shape}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" />
        {wave}
      </div>
    </div>
  );
}

/* ─── streak ─── */
type WeekDayInfo = { status: "done" | "miss" | "future" | "today" | "paused"; etapa?: number };

function Streak({ weekData }: { weekData: WeekDayInfo[] }) {
  return (
    <div className="card-white streak">
      <div className="lbl">Weekly<br />Streak</div>
      <div className="days">
        {DAY_LABELS.map((d, i) => {
          const info = weekData[i] ?? { status: "future" };
          return (
            <div className="day" key={i}>
              <span className="d">{d}</span>
              <div className={`dot ${info.status}`}>
                {info.status === "done"   && <Check w={14} />}
                {info.status === "paused" && <span style={{ lineHeight: 1 }}>{ROMAN[info.etapa ?? 0]}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── etapa tracker ─── */
function Etapa({ etapa, allDone = false, none = false, onStageClick, completedStages = [] }: {
  etapa?: number; allDone?: boolean; none?: boolean;
  onStageClick?: (stageIdx: number) => void;
  completedStages?: number[];
}) {
  const state = (i: number) => {
    if (allDone) return "done";
    if (none || etapa === undefined) return "future";
    if (completedStages.includes(i)) return "done"; // concluída explicitamente
    if (i < etapa) return "done";
    if (i === etapa) return "current";
    return "future";
  };
  const stageName = allDone ? "Completed" : (etapa !== undefined ? STAGE_DISPLAY_NAMES[etapa] : "—");
  return (
    <div className="card-white etapa">
      <div className="meta"><div className="k">{allDone ? "Session" : "Stage"}</div><div className="v">{stageName}</div></div>
      <div className="steps">
        {ROMAN.map((r, i) => {
          const st = state(i);
          const clickable = !!onStageClick;
          return (
            <div className="step" key={i}
              onClick={clickable ? () => onStageClick(i) : undefined}
              style={clickable ? { cursor: "pointer" } : undefined}
              title={clickable ? `View Stage ${r} in backend` : undefined}
            >
              <span className="r">{r}</span>
              <div className={`scircle ${st}`} style={clickable ? { transition: "transform .15s, opacity .15s" } : undefined}
                onMouseEnter={e => { if (clickable) (e.currentTarget as HTMLElement).style.transform = "scale(1.15)"; }}
                onMouseLeave={e => { if (clickable) (e.currentTarget as HTMLElement).style.transform = "scale(1)"; }}
              >
                {st === "done" && <Check w={13} />}
                {st === "future" && <FaintCheck />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ─── check-in de humor ─── */
const MOOD_COLORS = [
  "#f47171", "#f58461", "#f69452", "#f7a443", "#f0b434",
  "#d4ac24", "#b8bb34", "#88c444", "#55c855", "#22cc66",
];

function CheckIn({ go, onCheckin }: { go: (p: Partial<AppState>) => void; onCheckin: (score: number) => void }) {
  const name = getSettings().userName?.trim() || "";
  return (
    <div className="screen" style={{ background: "#ede9f8", justifyContent: "center", alignItems: "center" }}>
      <h2 style={{ fontSize: 26, fontWeight: 700, color: "#2d1b6e", textAlign: "center", lineHeight: 1.35, margin: "0 28px 44px" }}>
        How are you feeling today{name ? `, ${name}` : ""}?
      </h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 12, padding: "0 20px", width: "100%" }}>
        {MOOD_COLORS.map((color, i) => (
          <button
            key={i}
            onClick={() => { onCheckin(i + 1); go({ screen: "home" }); }}
            style={{
              aspectRatio: "1", borderRadius: "50%", border: "none",
              background: color, color: "#2d1b6e", fontSize: 20, fontWeight: 700,
              cursor: "pointer", fontFamily: "inherit",
              boxShadow: "0 4px 14px rgba(0,0,0,.14)",
              transition: "transform .1s",
            }}
            onMouseDown={e => (e.currentTarget.style.transform = "scale(.9)")}
            onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
            onMouseLeave={e => (e.currentTarget.style.transform = "scale(1)")}
          >
            {i + 1}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ─── avatar com menu ─── */
function AvatarMenu({ onReset, onResetAll }: { onReset: () => void; onResetAll?: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const menuBtn: React.CSSProperties = {
    display: "flex", alignItems: "center", gap: 10, padding: "10px 12px",
    borderRadius: 10, background: "none", border: "none", cursor: "pointer",
    color: "#2a2733", fontSize: 13, fontWeight: 600, width: "100%", fontFamily: "inherit",
  };

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <div className="avatar" style={{ cursor: "pointer" }} onClick={() => setOpen(v => !v)} />
      {open && (
        <div style={{
          position: "absolute", top: "calc(100% + 8px)", right: 0, zIndex: 50,
          background: "#fff", borderRadius: 14, padding: 6, minWidth: 164,
          boxShadow: "0 8px 28px -8px rgba(40,30,70,.28)",
        }}>
          <a href="/dashboard" onClick={() => setOpen(false)} style={{
            display: "flex", alignItems: "center", gap: 10, padding: "10px 12px",
            borderRadius: 10, textDecoration: "none", color: "#2a2733", fontSize: 13, fontWeight: 600,
          }}>⚙️ Backend</a>
          <button onClick={() => { onReset(); setOpen(false); }} style={menuBtn}>↺ Restart</button>
          {onResetAll && (
            <button onClick={async () => { setOpen(false); await onResetAll(); }} style={{ ...menuBtn, color: "#c0392b" }}>
              🗑 DEV: clear all
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── session header ─── */
function SessionHeader({ onBack, showBack = true, onReset, onResetAll }: { onBack?: () => void; showBack?: boolean; onReset: () => void; onResetAll?: () => Promise<void> }) {
  return (
    <div className="h-session">
      {showBack ? (
        <button className="iconbtn" onClick={onBack} aria-label="Back">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none">
            <path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      ) : <div />}
      <div className="title">Session</div>
      <AvatarMenu onReset={onReset} onResetAll={onResetAll} />
    </div>
  );
}

/* ─── user dashboard ─── */
const PROFILE_ITEMS = [
  { key: "Who are you?",    color: "#7c6fae", cat: null            },
  { key: "Life Moment",     color: "#6abf69", cat: "momento_vida"  },
  { key: "Issues",          color: "#f87171", cat: "problema"      },
  { key: "Patterns",        color: "#f5a82a", cat: "padrao"        },
  { key: "Goals",           color: "#60a5fa", cat: "objetivo"      },
] as const;

function parseDigest(texto: string): Record<string, string> {
  const result: Record<string, string> = {};
  const parts = texto.split(/^## /m);
  for (const part of parts) {
    const nl = part.indexOf("\n");
    if (nl === -1) continue;
    const title = part.slice(0, nl).trim();
    const content = part.slice(nl + 1).trim();
    if (title && content) result[title] = content;
  }
  return result;
}

function UserDashboard({ onBack, day, habits, onUpdate }: { onBack: () => void; day: DayState; habits: Habit[]; onUpdate: (h: Habit[]) => void }) {
  const [loading, setLoading] = useState(true);
  const [habSub, setHabSub] = useState<"history" | null>(null);
  const [totalSessions, setTotalSessions] = useState(0);
  type DashSession = { created_at: string; completed_at: string | null; last_etapa: number | null };
  const [sessionByDate, setSessionByDate] = useState<Record<string, DashSession>>({});
  const [moodByDate, setMoodByDate] = useState<Record<string, number>>({});
  const [profileSections, setProfileSections] = useState<Record<string, string>>({});
  const [rawCounts, setRawCounts] = useState<Record<string, number>>({});
  const [rawSamples, setRawSamples] = useState<Record<string, string[]>>({});
  const [rawSubcats, setRawSubcats] = useState<Record<string, Record<string, string[]>>>({});
  const [expandedProfile, setExpandedProfile] = useState<string | null>(null);
  const [profileDetail, setProfileDetail] = useState<{ cat: string; subcat: string } | null>(null);

  const todayStr = useMemo(() => localDateStr(), []);

  const cells = useMemo(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const dow = (today.getDay() + 6) % 7; // 0=Seg
    const start = new Date(today);
    start.setDate(today.getDate() - dow - 21);
    return Array.from({ length: 28 }, (_, i) => {
      const d = new Date(start); d.setDate(start.getDate() + i);
      return d.toISOString().split("T")[0];
    });
  }, []);

  useEffect(() => {
    (async () => {
      type RawEntry = { categoria: string; subcategoria: string | null; resumo: string };
      const [countRes, sessRes, moodRes, digestRes, rawRes] = await Promise.all([
        supabase.from("sessions").select("*", { count: "exact", head: true }),
        supabase.from("sessions").select("*").gte("created_at", cells[0]),
        supabase.from("mood_checkins").select("date, score").eq("user_id", "joao").gte("date", cells[0]),
        supabase.from("mapa_360_digest").select("resultado").eq("user_id", "joao").order("created_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("mapa_360").select("categoria, subcategoria, resumo").eq("user_id", "joao").order("created_at", { ascending: false }).limit(100),
      ]);
      if (countRes.error) console.error("[dashboard] count:", countRes.error.message);
      if (sessRes.error) console.error("[dashboard] sessions:", sessRes.error.message);
      if (moodRes.error) console.error("[dashboard] mood:", moodRes.error.message);
      setTotalSessions(countRes.count ?? 0);
      // agrupa por data, fica com a sessão mais recente de cada dia
      const byDate: Record<string, DashSession> = {};
      (sessRes.data ?? []).forEach((s: DashSession) => {
        const d = s.created_at.split("T")[0];
        if (!byDate[d] || s.created_at > byDate[d].created_at) byDate[d] = s;
      });
      setSessionByDate(byDate);
      const mm: Record<string, number> = {};
      (moodRes.data ?? []).forEach((m: { date: string; score: number }) => {
        mm[m.date.split("T")[0]] = m.score;
      });
      setMoodByDate(mm);
      if (digestRes.data?.resultado) {
        setProfileSections(parseDigest(digestRes.data.resultado));
      }
      // agrupa entradas brutas por categoria para fallback
      const counts: Record<string, number> = {};
      const samples: Record<string, string[]> = {};
      const subcats: Record<string, Record<string, string[]>> = {};
      ((rawRes.data ?? []) as RawEntry[]).forEach(e => {
        counts[e.categoria] = (counts[e.categoria] ?? 0) + 1;
        if (!samples[e.categoria]) samples[e.categoria] = [];
        if (samples[e.categoria].length < 3) samples[e.categoria].push(e.resumo);
        if (e.subcategoria) {
          if (!subcats[e.categoria]) subcats[e.categoria] = {};
          if (!subcats[e.categoria][e.subcategoria]) subcats[e.categoria][e.subcategoria] = [];
          subcats[e.categoria][e.subcategoria].push(e.resumo);
        }
      });
      setRawCounts(counts);
      setRawSamples(samples);
      setRawSubcats(subcats);
      setLoading(false);
    })();
  }, [cells]);

  const WK = ["M", "T", "W", "T", "F", "S", "S"];
  const gridCss: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 5 };

  const renderStreak = (date: string) => {
    if (date > todayStr) return <div style={{ aspectRatio: "1", borderRadius: "50%", border: "2px dashed #c4bddc" }} />;
    const sess = sessionByDate[date];
    const isToday = date === todayStr;

    // fallback local para hoje quando DB não retornou dados
    if (isToday && !sess) {
      if (day === "done") {
        return (
          <div style={{ aspectRatio: "1", borderRadius: "50%", background: "#6abf69", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="11" height="11" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.5 3.5L13 5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
        );
      }
      return <div style={{ aspectRatio: "1", borderRadius: "50%", background: "#7c6fae" }} />;
    }

    if (!sess) {
      return <div style={{ aspectRatio: "1", borderRadius: "50%", background: "#dbd5ef" }} />;
    }
    if (sess.completed_at) {
      return (
        <div style={{ aspectRatio: "1", borderRadius: "50%", background: "#6abf69", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.5 3.5L13 5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
      );
    }
    // pausado — mostra romano laranja
    const etapa = sess.last_etapa ?? 0;
    return (
      <div style={{ aspectRatio: "1", borderRadius: "50%", background: "#f5a82a", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 800, color: "#231a07" }}>
        {ROMAN[etapa]}
      </div>
    );
  };

  const renderMood = (date: string) => {
    if (date > todayStr) return <div style={{ aspectRatio: "1", borderRadius: "50%", border: "2px dashed #c4bddc" }} />;
    const score = moodByDate[date];
    return <div style={{ aspectRatio: "1", borderRadius: "50%", background: score != null ? MOOD_COLORS[score - 1] : "#dbd5ef" }} />;
  };

  const CalCard = ({ title, render }: { title: React.ReactNode; render: (d: string) => React.ReactNode }) => (
    <div style={{ background: "#fff", borderRadius: 20, padding: "18px 14px" }}>
      <div style={{ display: "flex", gap: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#1a1520", lineHeight: 1.4, minWidth: 50, paddingTop: 20, whiteSpace: "pre-line" }}>{title}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ ...gridCss, marginBottom: 6 }}>
            {WK.map((l, i) => <div key={i} style={{ textAlign: "center", fontSize: 10, fontWeight: 600, color: "#b0a8c8" }}>{l}</div>)}
          </div>
          <div style={gridCss}>{cells.map(d => <div key={d}>{render(d)}</div>)}</div>
        </div>
      </div>
    </div>
  );

  if (habSub === "history") {
    return (
      <div className="screen" style={{ background: "#ede9f8", padding: "24px 24px 0" }}>
        <HabitsHistory habits={habits} onBack={() => setHabSub(null)} />
        <BottomNav active="dashboard" onHome={onBack} onDashboard={() => {}} />
      </div>
    );
  }

  if (profileDetail) {
    const { cat, subcat } = profileDetail;
    const resumos = rawSubcats[cat]?.[subcat] ?? [];
    const catLabel = PROFILE_ITEMS.find(p => p.cat === cat)?.key ?? cat;
    return (
      <div className="screen" style={{ background: "#ede9f8", paddingBottom: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "4px 0 12px", flexShrink: 0 }}>
          <button
            onClick={() => setProfileDetail(null)}
            style={{ width: 42, height: 42, borderRadius: "50%", background: "#fff", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, boxShadow: "0 2px 8px -4px rgba(60,45,95,.15)" }}
          >
            <svg width="10" height="16" viewBox="0 0 10 16" fill="none">
              <path d="M8.5 1.5L2 8L8.5 14.5" stroke="#3a3547" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div>
            <div style={{ fontSize: 11, color: "#b0a8c8", fontWeight: 700, letterSpacing: "1.2px", textTransform: "uppercase" }}>{catLabel}</div>
            <div style={{ fontSize: 19, fontWeight: 700, color: "#1a1520", textTransform: "capitalize" }}>{subcat}</div>
          </div>
        </div>
        <div style={{ flex: 1, overflowY: "auto", paddingBottom: 24 }}>
          {resumos.map((text, i) => (
            <div key={i} style={{ background: "#fff", borderRadius: 16, padding: "18px 20px", marginBottom: 10, boxShadow: "0 2px 8px -4px rgba(60,45,95,.12)" }}>
              <p style={{ fontSize: 14, color: "#3a3547", lineHeight: 1.75, margin: 0 }}>{text}</p>
            </div>
          ))}
          {resumos.length === 0 && (
            <div style={{ textAlign: "center", color: "#b0a8c8", paddingTop: 60, fontSize: 14 }}>No records found.</div>
          )}
        </div>
        <BottomNav active="dashboard" onHome={onBack} onDashboard={() => {}} />
      </div>
    );
  }

  return (
    <div className="screen" style={{ background: "#ede9f8", paddingBottom: 0 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 0 8px", flexShrink: 0 }}>
        <div style={{ width: 42 }} />
        <span style={{ fontSize: 19, fontWeight: 700, color: "#1a1520" }}>Dashboard</span>
        <div className="avatar" />
      </div>
      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 8 }}>
        <div style={{ padding: "8px 0 0", display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ background: "#fff", borderRadius: 20, padding: "18px 22px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 14, color: "#3a3547", fontWeight: 500 }}>Total logged sessions</span>
            <span style={{ fontSize: 44, fontWeight: 700, color: "#1a1520", lineHeight: 1 }}>{loading ? "—" : totalSessions}</span>
          </div>
          <CalCard title={"Monthly\nStreak"} render={renderStreak} />
          <CalCard title={"Monthly\nMood"} render={renderMood} />

          {/* ── Profile ── */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "1.4px", color: "#b0a8c8", textTransform: "uppercase", marginBottom: 10, paddingLeft: 2 }}>
              Profile
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {PROFILE_ITEMS.map(({ key, color, cat }) => {
                const digestText = profileSections[key];
                const count = cat ? (rawCounts[cat] ?? 0) : 0;
                const samples = cat ? (rawSamples[cat] ?? []) : [];
                const hasDigest = !!digestText;
                const hasRaw = count > 0;
                const hasData = hasDigest || hasRaw;
                const isOpen = expandedProfile === key;
                const dotColor = hasData ? color : "#dbd5ef";
                return (
                  <div key={key} style={{ background: "#fff", borderRadius: 16, overflow: "hidden", boxShadow: "0 2px 8px -4px rgba(60,45,95,.12)" }}>
                    <button
                      onClick={() => hasData && setExpandedProfile(isOpen ? null : key)}
                      style={{
                        width: "100%", display: "flex", alignItems: "center", gap: 14,
                        padding: "16px 18px", background: "none", border: "none",
                        cursor: hasData ? "pointer" : "default", fontFamily: "inherit",
                        borderBottom: isOpen ? "1px solid #f0edf8" : "none",
                      }}>
                      <div style={{ width: 10, height: 10, borderRadius: "50%", background: dotColor, flexShrink: 0 }} />
                      <span style={{ flex: 1, textAlign: "left", fontSize: 16, fontWeight: 500, color: hasData ? "#1a1520" : "#c4bddc" }}>
                        {key}
                      </span>
                      {hasRaw && !hasDigest && (
                        <span style={{ fontSize: 11, color, background: `${color}18`, borderRadius: 8, padding: "2px 8px", fontWeight: 600 }}>
                          {count}
                        </span>
                      )}
                      {hasData && (
                        <svg width="9" height="14" viewBox="0 0 9 14" fill="none" style={{ transition: "transform .2s", transform: isOpen ? "rotate(90deg)" : "none", flexShrink: 0 }}>
                          <path d="M1.5 1.5L7.5 7L1.5 12.5" stroke="#c4bddc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </button>
                    {isOpen && (
                      <div style={{ padding: "14px 18px 16px" }}>
                        {hasDigest ? (
                          <p style={{ fontSize: 14, color: "#3a3547", lineHeight: 1.7, margin: 0 }}>{digestText}</p>
                        ) : (() => {
                          const subcatMap = cat ? (rawSubcats[cat] ?? {}) : {};
                          const subcatKeys = Object.keys(subcatMap);
                          if (subcatKeys.length > 0) {
                            return (
                              <>
                                {subcatKeys.map((subcat, i) => (
                                  <button
                                    key={subcat}
                                    onClick={() => setProfileDetail({ cat: cat!, subcat })}
                                    style={{
                                      width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                                      padding: "11px 0", background: "none", border: "none",
                                      borderBottom: i < subcatKeys.length - 1 ? "1px solid #f0edf8" : "none",
                                      cursor: "pointer", fontFamily: "inherit",
                                    }}>
                                    <span style={{ fontSize: 14, fontWeight: 500, color: "#1a1520", textTransform: "capitalize" }}>{subcat}</span>
                                    <svg width="7" height="12" viewBox="0 0 9 14" fill="none">
                                      <path d="M1.5 1.5L7.5 7L1.5 12.5" stroke="#c4bddc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                  </button>
                                ))}
                              </>
                            );
                          }
                          if (samples.length > 0) {
                            return (
                              <>
                                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: "#b0a8c8", textTransform: "uppercase", marginBottom: 8 }}>
                                  Recent records
                                </div>
                                {samples.map((s, i) => (
                                  <div key={i} style={{ fontSize: 13, color: "#3a3547", lineHeight: 1.6, padding: "6px 0", borderBottom: i < samples.length - 1 ? "1px solid #f0edf8" : "none" }}>
                                    {s}
                                  </div>
                                ))}
                                <div style={{ fontSize: 11, color: "#b0a8c8", marginTop: 10, fontStyle: "italic" }}>
                                  Generate a diagnosis in the panel to see the full analysis
                                </div>
                              </>
                            );
                          }
                          return null;
                        })()}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Habits Session ── */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "1.4px", color: "#b0a8c8", textTransform: "uppercase", marginBottom: 10, paddingLeft: 2 }}>
              Habits Session
            </div>
            <HabitsManage
              habits={habits}
              onUpdate={onUpdate}
              onBack={onBack}
              hideHeader
            />
          </div>

          <button
            onClick={() => setHabSub("history")}
            style={{ width: "100%", padding: "15px", borderRadius: 50, border: "none", background: "#d4cef0", cursor: "pointer", fontSize: 15, fontWeight: 600, color: "#5a4a80", marginBottom: 16, fontFamily: "inherit" }}
          >
            View 28-day history
          </button>
        </div>
      </div>
      <BottomNav active="dashboard" onHome={onBack} onDashboard={() => {}} />
    </div>
  );
}

/* ─── bottom nav ─── */
function BottomNav({ active, onHome, onDashboard }: { active: "home" | "dashboard"; onHome: () => void; onDashboard: () => void }) {
  const tabs = [
    {
      id: "home" as const,
      label: "Activities",
      icon: (on: boolean) => (
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
          <path d="M11 1.5L13 9.5L21 11L13 13L11 21L9 13L1 11L9 9.5Z" stroke={on ? "#7c6fae" : "#c4bddc"} strokeWidth="1.8" strokeLinejoin="round" fill={on ? "#7c6fae22" : "none"} />
        </svg>
      ),
    },
    {
      id: "dashboard" as const,
      label: "Dashboard",
      icon: (on: boolean) => (
        <svg width="22" height="18" viewBox="0 0 24 18" fill="none">
          <polyline points="1 9 5 9 8 1 12 17 16 5 19 9 23 9" stroke={on ? "#7c6fae" : "#c4bddc"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
  ] as const;

  return (
    <div style={{
      flexShrink: 0,
      background: "#fff",
      borderTop: "1.5px solid rgba(196,189,220,.25)",
      display: "flex",
      paddingTop: 10,
      paddingLeft: 24,
      paddingRight: 24,
      paddingBottom: "calc(max(env(safe-area-inset-bottom), 16px) + 80px)",
      margin: "0 -24px -80px",
    }}>
      {tabs.map(tab => {
        const on = active === tab.id;
        return (
          <button key={tab.id} onClick={tab.id === "home" ? onHome : onDashboard}
            style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, background: "none", border: "none", cursor: "pointer", padding: "2px 0" }}>
            {tab.icon(on)}
            <span style={{ fontSize: 11, fontWeight: on ? 700 : 500, color: on ? "#7c6fae" : "#c4bddc", letterSpacing: on ? "-.1px" : 0 }}>
              {tab.label}
            </span>
            <div style={{ width: 5, height: 5, borderRadius: "50%", background: on ? "#f5a82a" : "transparent", transition: "background .2s" }} />
          </button>
        );
      })}
    </div>
  );
}

/* ─── screens ─── */
function Home({ day, etapa, go, onResume, onRestart, onReset, onResetAll, onOpenDashboard, weekData }: { day: DayState; etapa: number; go: (p: Partial<AppState>) => void; onResume: () => void; onRestart: () => void; onReset: () => void; onResetAll?: () => Promise<void>; onOpenDashboard: () => void; weekData: WeekDayInfo[] }) {
  const badgeCls = day === "fresh" ? "badge fresh" : day === "paused" ? "badge paused" : "badge done";
  const [userLevel, setUserLevel] = useState(1);
  useEffect(() => {
    const data = loadLevelData();
    setUserLevel(getLevel(data));
  }, []);
  const name = getSettings().userName?.trim() || "you";
  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <div style={{ flex: 1, overflowY: "auto", paddingBottom: 8 }}>
        <div className="h-greet">
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <h1>Hello, {name}.</h1>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", color: "#9b8ec4", background: "#ece8f8", borderRadius: 20, padding: "2px 9px", lineHeight: 1.8, flexShrink: 0 }}>LVL {userLevel}</span>
          </div>
          <AvatarMenu onReset={onReset} onResetAll={onResetAll} />
        </div>
        <Streak weekData={weekData} />

        {/* card: Rotina diária — largura total, mesma altura dos cards 1:1 em meia largura → aspect-ratio 2:1 */}
        <div className="hero"
          style={{ height: "auto", aspectRatio: "2/1", marginTop: 14, cursor: day !== "done" ? "pointer" : "default" }}
          onClick={day !== "done" ? () => go({ screen: day === "paused" ? "session" : "intro" }) : undefined}
        >
          <div className="bg" />
          <div className={badgeCls}>
            {day === "fresh" && <svg width="15" height="15" viewBox="0 0 16 16" fill="none"><path d="M3.2 8.6l3 3L12.8 5" stroke="#7a6fae" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            {day === "paused" && <span style={{ fontSize: 12, fontWeight: 800, color: "#231a07", lineHeight: 1 }}>{ROMAN[etapa]}</span>}
            {day === "done" && <Check w={15} />}
          </div>
          <div className="pad">
            <div className="trilha">Session</div>
            <h2>Daily routine</h2>
            <div className="cta">
              {day === "fresh"  && <button className="pill-sm dark"   onClick={e => { e.stopPropagation(); go({ screen: "intro" }); }}>Start</button>}
              {day === "paused" && <button className="pill-sm orange" onClick={e => { e.stopPropagation(); onResume(); go({ screen: "session" }); }}>Continue</button>}
              {day === "done"   && <button className="pill-sm ghost" disabled>Completed</button>}
            </div>
          </div>
        </div>

        {/* cards: Chat 1 + Chat 2 */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 14 }}>
          {/* Chat 1 — text chat */}
          <div className="hero" style={{ margin: 0, height: "auto", aspectRatio: "1/1", cursor: "pointer" }} onClick={() => go({ screen: "conversa_active" })}>
            <img src="/mentor/conversa-hero.jpg" alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 30%", borderRadius: "inherit" }} />
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, rgba(15,12,22,.45) 0%, rgba(15,12,22,.05) 100%)", borderRadius: "inherit" }} />
            <div className="pad" style={{ position: "relative", zIndex: 2 }}>
              <div className="trilha">Chat</div>
              <h2 style={{ fontSize: 22 }}>Chat 1</h2>
            </div>
          </div>

          {/* Chat 2 — voice, session style */}
          <div className="hero" style={{ margin: 0, height: "auto", aspectRatio: "1/1", cursor: "pointer", background: "linear-gradient(135deg, #4f3a8a 0%, #7c5abf 50%, #9c7adf 100%)" }} onClick={() => go({ screen: "chat2" })}>
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, rgba(15,12,22,.3) 0%, rgba(15,12,22,.02) 100%)", borderRadius: "inherit" }} />
            <div className="pad" style={{ position: "relative", zIndex: 2 }}>
              <div className="trilha">Voice</div>
              <h2 style={{ fontSize: 22 }}>Chat 2</h2>
            </div>
          </div>
        </div>

        {/* grid 2 colunas: Diário + Aprender */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 14 }}>

          {/* card: Journal */}
          <div className="hero" style={{ margin: 0, height: "auto", aspectRatio: "1/1", cursor: "pointer" }} onClick={() => go({ screen: "diary" })}>
            <img src="/mentor/diary-hero.jpg" alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 30%", borderRadius: "inherit" }} />
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, rgba(15,12,22,.45) 0%, rgba(15,12,22,.05) 100%)", borderRadius: "inherit" }} />
            <div className="pad" style={{ position: "relative", zIndex: 2 }}>
              <div className="trilha">Activity</div>
              <h2 style={{ fontSize: 22 }}>Journal</h2>
            </div>
          </div>

          {/* card: Learn */}
          <div className="hero" style={{ margin: 0, height: "auto", aspectRatio: "1/1", cursor: "pointer" }} onClick={() => go({ screen: "teachings" })}>
            <img src="/mentor/licoes-hero.jpg" alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 25%", borderRadius: "inherit" }} />
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, rgba(15,12,22,.45) 0%, rgba(15,12,22,.05) 100%)", borderRadius: "inherit" }} />
            <div className="pad" style={{ position: "relative", zIndex: 2 }}>
              <div className="trilha">Activity</div>
              <h2 style={{ fontSize: 22 }}>Learn</h2>
            </div>
          </div>

          {/* card: Habits */}
          <div className="hero" style={{ margin: 0, height: "auto", aspectRatio: "1/1", cursor: "pointer", background: "linear-gradient(135deg, #c8f5c8 0%, #e8f5e0 50%, #d4f0d4 100%)" }} onClick={() => go({ screen: "habits" })}>
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, rgba(15,12,22,.25) 0%, rgba(15,12,22,.02) 100%)", borderRadius: "inherit" }} />
            <div className="pad" style={{ position: "relative", zIndex: 2 }}>
              <div className="trilha">Activity</div>
              <h2 style={{ fontSize: 22 }}>Habits</h2>
            </div>
          </div>

          {/* card: Start */}
          <div className="hero" style={{ margin: 0, height: "auto", aspectRatio: "1/1", cursor: "pointer", background: "linear-gradient(135deg, #818cf8 0%, #a78bfa 50%, #c084fc 100%)" }} onClick={() => go({ screen: "user_dashboard" })}>
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(160deg, rgba(15,12,22,.3) 0%, rgba(15,12,22,.02) 100%)", borderRadius: "inherit" }} />
            <div className="pad" style={{ position: "relative", zIndex: 2 }}>
              <div className="trilha">Home</div>
              <h2 style={{ fontSize: 22 }}>Start</h2>
            </div>
          </div>

        </div>
      </div>

      <BottomNav active="home" onHome={() => {}} onDashboard={() => go({ screen: "user_dashboard" })} />
    </div>
  );
}

const MUSIC_TRACKS = [
  { id: "calm",    title: "Deep Silence",    sub: "Meditation", tag: "Focus",    tagColor: "#6abf69", src: "/mentor/intro-music.mp3" },
  { id: "nature",  title: "Calm Forest",     sub: "Nature",     tag: "Calm",     tagColor: "#60a5fa", src: "/mentor/intro-music.mp3" },
  { id: "ocean",   title: "Ocean Waves",     sub: "Nature",     tag: "Presence", tagColor: "#a78bfa", src: "/mentor/intro-music.mp3" },
  { id: "rain",    title: "Soft Rain",       sub: "Ambient",    tag: "Relax",    tagColor: "#67e8f9", src: "/mentor/intro-music.mp3" },
] as const;
const MUSIC_SEL_KEY = "mentor-v4-selected-music";

function Intro({ go, onStart, onReset, onResetAll }: { go: (p: Partial<AppState>) => void; onStart: () => void; onReset: () => void; onResetAll?: () => Promise<void>; onBack?: () => void }) {
  const [selected, setSelected] = useState<string>(() => {
    try { return localStorage.getItem(MUSIC_SEL_KEY) ?? "calm"; } catch { return "calm"; }
  });
  const [playing, setPlaying] = useState<string | null>(null);
  const previewRef = useRef<HTMLAudioElement | null>(null);

  const togglePreview = (track: typeof MUSIC_TRACKS[number]) => {
    if (playing === track.id) {
      previewRef.current?.pause();
      setPlaying(null);
    } else {
      previewRef.current?.pause();
      const a = new Audio(track.src);
      a.volume = 0.35;
      a.loop = true;
      a.play().catch(() => {});
      previewRef.current = a;
      setPlaying(track.id);
    }
    setSelected(track.id);
    try { localStorage.setItem(MUSIC_SEL_KEY, track.id); } catch {}
  };

  // para preview ao sair
  useEffect(() => () => { previewRef.current?.pause(); }, []);

  const thumbGradients = [
    "linear-gradient(135deg, #c084fc 0%, #818cf8 50%, #38bdf8 100%)",
    "linear-gradient(135deg, #34d399 0%, #22d3ee 50%, #818cf8 100%)",
    "linear-gradient(135deg, #60a5fa 0%, #a78bfa 50%, #f472b6 100%)",
    "linear-gradient(135deg, #94a3b8 0%, #60a5fa 50%, #34d399 100%)",
  ];

  return (
    <div className="screen">
      <div className="h-session">
        <button className="iconbtn" onClick={() => go({ screen: "home" })} aria-label="Back">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none"><path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="title">Session</div>
        <AvatarMenu onReset={onReset} onResetAll={onResetAll} />
      </div>
      <div style={{ marginTop: 8 }}><Etapa none /></div>

      {/* music */}
      <div style={{ flex: 1, overflowY: "auto" }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "1.3px", color: "#b0a8c8", textTransform: "uppercase", marginBottom: 10, paddingLeft: 2 }}>
          Session music
        </div>
        <div style={{ background: "#fff", borderRadius: 20, overflow: "hidden", boxShadow: "0 4px 16px -8px rgba(60,45,95,.14)" }}>
          {MUSIC_TRACKS.map((t, i) => {
            const isSel = selected === t.id;
            const isPlaying = playing === t.id;
            return (
              <div key={t.id} onClick={() => togglePreview(t)}
                style={{
                  display: "flex", alignItems: "center", gap: 14, padding: "13px 16px",
                  cursor: "pointer", borderBottom: i < MUSIC_TRACKS.length - 1 ? "1px solid #f0edf8" : "none",
                  background: isSel ? "#f9f7ff" : "#fff", transition: "background .15s",
                }}>
                {/* thumbnail */}
                <div style={{ width: 52, height: 52, borderRadius: 12, background: thumbGradients[i], flexShrink: 0 }} />
                {/* info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 600, color: "#1a1520", marginBottom: 3 }}>{t.title}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 12, color: "#b0a8c8" }}>{t.sub}</span>
                    <span style={{ fontSize: 10, fontWeight: 700, color: t.tagColor, background: `${t.tagColor}18`, borderRadius: 6, padding: "2px 8px" }}>{t.tag}</span>
                  </div>
                </div>
                {/* play / check */}
                <div style={{
                  width: 36, height: 36, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
                  background: isSel ? (isPlaying ? "#7c6fae" : "#6abf69") : "#ede9f8",
                  transition: "background .2s",
                }}>
                  {isSel && !isPlaying ? (
                    <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.5 3.5L13 5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  ) : (
                    <svg width="12" height="14" viewBox="0 0 12 14" fill="none">
                      {isPlaying
                        ? <><rect x="1" y="1" width="3" height="12" rx="1.5" fill={isSel ? "#fff" : "#7c6fae"}/><rect x="8" y="1" width="3" height="12" rx="1.5" fill={isSel ? "#fff" : "#7c6fae"}/></>
                        : <path d="M2 1.5l9 5-9 5V1.5z" fill={isSel ? "#fff" : "#7c6fae"} />
                      }
                    </svg>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="footer">
        <button className="btn dark" onClick={() => {
          previewRef.current?.pause();
          setPlaying(null);
          onStart();
          go({ screen: "session", etapa: 0, phase: "mentor" });
        }}>Start session</button>
      </div>
    </div>
  );
}

// ── Cache TTS ──────────────────────────────────────────────
type TtsSeg = { blob: Blob; wordTimings: { word: string; startMs: number; endMs: number }[] };
const _ttsMemCache  = new Map<string, TtsSeg>();
const _ttsPending   = new Map<string, Promise<TtsSeg>>(); // deduplicação de requests em-voo
const TTS_CACHE_NAME = "mentor-tts-v2";

function ttsCacheKey(text: string, params: Record<string, unknown>): string {
  const s = text + "|" + Object.entries(params).sort().map(([k, v]) => `${k}=${v}`).join("|");
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function fetchTtsWithCache(ttsText: string, params: Record<string, unknown>): Promise<TtsSeg> {
  const key = ttsCacheKey(ttsText, params);

  // 1. memória (instantâneo)
  if (_ttsMemCache.has(key)) return Promise.resolve(_ttsMemCache.get(key)!);

  // 2. já em voo — retorna a mesma Promise, zero requests duplicados
  if (_ttsPending.has(key)) return _ttsPending.get(key)!;

  const promise = (async (): Promise<TtsSeg> => {
    // 3. Cache API (persiste entre sessões)
    try {
      const cache = await caches.open(TTS_CACHE_NAME);
      const hit = await cache.match(`https://tts.cache/${key}`);
      if (hit) {
        const { audioBase64, wordTimings } = await hit.json();
        const blob = await (await fetch(`data:audio/mpeg;base64,${audioBase64}`)).blob();
        const result: TtsSeg = { blob, wordTimings };
        _ttsMemCache.set(key, result);
        return result;
      }
    } catch { /* Cache API indisponível */ }

    // 4. API ElevenLabs (único momento que gasta crédito)
    const r = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: ttsText, ...params }),
    });
    if (!r.ok) {
      const body = await r.json().catch(() => ({}));
      throw new Error(`TTS ${r.status}: ${body.error ?? "erro desconhecido"}`);
    }
    const { audioBase64, wordTimings } = await r.json();

    // salva no Cache API para próximas sessões
    try {
      const cache = await caches.open(TTS_CACHE_NAME);
      await cache.put(
        `https://tts.cache/${key}`,
        new Response(JSON.stringify({ audioBase64, wordTimings }), { headers: { "Content-Type": "application/json" } })
      );
    } catch { /* ok */ }

    const blob = await (await fetch(`data:audio/mpeg;base64,${audioBase64}`)).blob();
    const result: TtsSeg = { blob, wordTimings };
    _ttsMemCache.set(key, result);
    return result;
  })();

  _ttsPending.set(key, promise);
  promise.finally(() => _ttsPending.delete(key));
  return promise;
}
// ───────────────────────────────────────────────────────────

// <break time="Xs" /> acima deste limite o ElevenLabs não processa como SSML
const ELEVENLABS_MAX_BREAK_SEC = 3.0;

// Divide texto em segmentos usando {wait=N} e <break time="Xs" /> como separadores
function parseWaitSegments(raw: string): Array<{ text: string; waitAfterMs: number }> {
  // remove bloco inteiro da pergunta — só extrai para o Mentee Speaks, não é falado
  let cleaned = raw.replace(/<question-start>[\s\S]*?<question-end>/g, "").trim();
  // remove {t=N} (timing absoluto, não suportado)
  cleaned = cleaned.replace(/\{t=\d+(?:\.\d+)?\}\n?/g, "");
  // <break> acima de 3s: converte para {wait=N} (nosso sistema de pausa real)
  // <break> até 3s: mantém no texto — o ElevenLabs processa nativamente
  // garante espaço antes/depois para não colar palavras quando a tag for stripada no display
  cleaned = cleaned.replace(/\s*<break\s+time="(\d+(?:\.\d+)?)s"\s*\/>\s*/g, (_, secStr) => {
    const sec = parseFloat(secStr);
    return sec > ELEVENLABS_MAX_BREAK_SEC ? ` {wait=${sec}} ` : ` <break time="${secStr}s" /> `;
  });
  // split por {wait=N}, capturando o valor N
  const parts = cleaned.split(/\{wait=(\d+(?:\.\d+)?)\}/);
  const rawSegs: Array<{ text: string; waitAfterMs: number }> = [];
  for (let i = 0; i < parts.length; i += 2) {
    const text = parts[i].replace(/\s+/g, " ").trim();
    const waitSec = i + 1 < parts.length ? parseFloat(parts[i + 1]) : 0;
    if (text) rawSegs.push({ text, waitAfterMs: waitSec * 1000 });
  }

  // merge segmentos curtos (<30 chars sem pausa) com o próximo — evita overhead de request
  const MIN_SEG_CHARS = 30;
  const segs: Array<{ text: string; waitAfterMs: number }> = [];
  for (const seg of rawSegs) {
    const last = segs[segs.length - 1];
    if (last && last.waitAfterMs === 0 && last.text.length < MIN_SEG_CHARS) {
      segs[segs.length - 1] = { text: last.text + " " + seg.text, waitAfterMs: seg.waitAfterMs };
    } else {
      segs.push({ ...seg });
    }
  }

  return segs.length ? segs : [{ text: cleaned.replace(/\{(?:t|wait)=\d+(?:\.\d+)?\}\n?/g, " ").replace(/\s+/g, " ").trim(), waitAfterMs: 0 }];
}

function StreamTranscript({ text, displayText: displayTextProp, playing, onDone, onActiveChange, speed, style }: { text: string; displayText?: string; playing: boolean; onDone?: () => void; onActiveChange?: (active: boolean) => void; speed?: number; style?: number }) {
  // segmentos com pausa entre eles (usa sempre o text TTS)
  const segments = useMemo(() => parseWaitSegments(text), [text]);

  // modo parágrafo: displayText com \n\n → cada parágrafo aparece quando o segmento TTS correspondente termina
  const paragraphs = useMemo(() => {
    if (!displayTextProp?.trim()) return null;
    const ps = displayTextProp.trim().split(/\n\n+/).map(p => p.trim()).filter(Boolean);
    return ps.length >= 1 ? ps : null;
  }, [displayTextProp]);

  // palavras do TTS (base do timing proporcional quando NÃO está em modo parágrafo)
  const ttsWords = useMemo(() => {
    const clean = segments.map(s => s.text).join(" ").replace(/<[^>]+>/g, "").replace(/\.\.\./g, " ").replace(/\s+/g, " ").trim();
    return clean.split(/\s+/).filter(Boolean);
  }, [segments]);

  // palavras para o modo word-by-word (sem parágrafo)
  const words = useMemo(() => {
    const src = (!paragraphs && displayTextProp?.trim())
      ? displayTextProp.trim()
      : ttsWords.join(" ");
    return src.split(/\s+/).filter(Boolean);
  }, [paragraphs, displayTextProp, ttsWords]);

  const [count, setCount] = useState(0);
  const [segsDone, setSegsDone] = useState(0); // quantos segmentos TTS já terminaram

  // modo parágrafo: mostra parágrafos até segsDone; proporcional: mapeia count
  const displayCount = paragraphs
    ? 0 // não usado no modo parágrafo
    : displayTextProp?.trim()
      ? Math.min(words.length, Math.round((count / Math.max(ttsWords.length, 1)) * words.length))
      : count;
  const [status, setStatus] = useState<"idle" | "loading" | "playing" | "done">("idle");
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onActiveChangeRef = useRef(onActiveChange);
  onActiveChangeRef.current = onActiveChange;
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // sinaliza atividade de áudio para o Wave externo
  const signalActive = (active: boolean) => {
    if (silenceTimerRef.current) { clearTimeout(silenceTimerRef.current); silenceTimerRef.current = null; }
    onActiveChangeRef.current?.(active);
  };
  const scheduleInactive = (delayMs = 1500) => {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = setTimeout(() => {
      silenceTimerRef.current = null;
      onActiveChangeRef.current?.(false);
    }, delayMs);
  };

  useEffect(() => {
    if (status === "done") onDoneRef.current?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  useEffect(() => {
    if (!playing) {
      setCount(0);
      setStatus("idle");
      return;
    }

    setCount(0);
    setStatus("loading");
    let cancelled = false;
    let firstSegment = true;

    const clearTimeouts = () => { timeoutsRef.current.forEach(clearTimeout); timeoutsRef.current = []; };
    const stopAudio = () => {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current.src = "";
        activeAudioRef.current = null;
      }
    };

    type FetchedSeg = TtsSeg;

    const fetchSeg = (segText: string, previousText?: string): Promise<FetchedSeg> => {
      const ttsText = segText.replace(/\.\.\./g, '<break time="0.8s" />');
      const cfg = getSettings();
      return fetchTtsWithCache(ttsText, {
        voice:        "male",
        speed:        speed        ?? cfg.voiceSpeed      ?? 0.9,
        style:        style        ?? cfg.voiceStyle      ?? 0.0,
        stability:    cfg.voiceStability  ?? 0.70,
        similarity:   cfg.voiceSimilarity ?? 0.75,
        speakerBoost: cfg.voiceSpeakerBoost ?? true,
        ...(previousText ? { previousText } : {}),
      });
    };

    const playSeg = (blob: Blob, wordTimings: FetchedSeg["wordTimings"], wordOffset: number): Promise<number> =>
      new Promise(resolve => {
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        activeAudioRef.current = audio;

        const done = () => {
          // limpa todos os handlers para evitar ghost events (oncanplaythrough após onended)
          audio.onended = null;
          audio.onerror = null;
          audio.onloadedmetadata = null;
          audio.oncanplaythrough = null;
          URL.revokeObjectURL(url);
          setCount(wordOffset + wordTimings.length);
          activeAudioRef.current = null;
          resolve(wordTimings.length);
        };
        audio.onended = done;
        audio.onerror = done;
        audio.preload = "auto";

        let scheduled = false;
        const scheduleReveals = () => {
          if (scheduled) return;
          scheduled = true;
          if (firstSegment) { setStatus("playing"); firstSegment = false; }
          wordTimings.forEach((t, idx) => {
            timeoutsRef.current.push(setTimeout(() => {
              if (!cancelled) setCount(wordOffset + idx + 1);
            }, t.startMs));
          });
        };

        let playScheduled = false;
        const tryPlay = () => {
          if (cancelled || playScheduled) return;
          playScheduled = true;
          // aguarda 250ms para o decoder MP3 aquecer — evita glitch nas primeiras palavras
          setTimeout(() => {
            if (cancelled) return;
            signalActive(true); // áudio vai começar
            scheduleReveals();
            if (audio.paused) audio.play().catch(done);
          }, 250);
        };

        // só toca quando o browser confirmou que consegue reproduzir sem interrupção
        audio.oncanplaythrough = tryPlay;
        // fallback: se oncanplaythrough não disparar (alguns browsers), toca após metadata + 400ms
        audio.onloadedmetadata = () => {
          if (cancelled) { done(); return; }
          setTimeout(() => { if (!cancelled) tryPlay(); }, 400);
        };
        audio.load();
      });

    const run = async () => {
      let wordOffset = 0;
      // pipeline: começa a buscar seg[1] enquanto seg[0] ainda está tocando
      let nextFetch: Promise<FetchedSeg> | null = segments.length > 0 ? fetchSeg(segments[0].text) : null;

      for (let i = 0; i < segments.length; i++) {
        if (cancelled) return;
        const fetched = await nextFetch!;
        if (cancelled) return;

        // passa o segmento atual como previous_text do próximo (coerência de tom)
        nextFetch = i + 1 < segments.length ? fetchSeg(segments[i + 1].text, segments[i].text) : null;

        const spoken = await playSeg(fetched.blob, fetched.wordTimings, wordOffset);
        wordOffset += spoken;
        if (!cancelled) setSegsDone(i + 1); // parágrafo i pode aparecer
        if (cancelled) return;
        if (i < segments.length - 1 && segments[i].waitAfterMs > 0) {
          scheduleInactive(800);
          await new Promise(r => setTimeout(r, segments[i].waitAfterMs));
        }
      }
      if (!cancelled) { scheduleInactive(300); setStatus("done"); }
    };

    run().catch(() => {
      // TTS falhou — revela todo o texto e avança o bloco normalmente
      if (!cancelled) { setCount(999999); setStatus("done"); }
    });
    return () => { cancelled = true; clearTimeouts(); stopAudio(); signalActive(false); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, playing]);

  const innerRef = useRef<HTMLDivElement>(null);

  return (
    <div style={{
      flex: 1, overflow: "hidden", position: "relative",
      marginTop: 16, borderRadius: 18, background: "#fff",
      boxShadow: "0 8px 22px -12px rgba(60,45,95,.2)",
    }}>
      {/* carregando */}
      {status === "loading" && (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
          {[0, 0.15, 0.3].map(d => (
            <span key={d} style={{ width: 7, height: 7, borderRadius: "50%", background: "#cbc4e2", display: "inline-block", animation: `blink 1.2s ease-in-out ${d}s infinite` }} />
          ))}
        </div>
      )}
      {paragraphs ? (
        /* ── modo parágrafo: revela um parágrafo por segmento TTS ── */
        <div ref={innerRef} style={{
          position: "absolute", inset: 0, overflowY: "auto",
          padding: "18px 20px", display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 14,
        }}>
          {paragraphs.slice(0, segsDone).map((p, i) => (
            <p key={i} style={{
              margin: 0, fontSize: 15, lineHeight: 1.6, color: "#2c2836",
              animation: "fadeSlideIn .45s ease both",
            }}>
              {p}
              {i === segsDone - 1 && status === "playing" && segsDone < segments.length && (
                <span style={{ display: "inline-block", width: 6, height: 14, background: "#9c98ac", borderRadius: 2, marginLeft: 4, verticalAlign: "middle", animation: "blink .9s ease-in-out infinite" }} />
              )}
            </p>
          ))}
        </div>
      ) : (
        /* ── modo word-by-word ── */
        <div ref={innerRef} style={{
          position: "absolute", bottom: 0, left: 0, right: 0,
          padding: "18px 20px", fontSize: 15, lineHeight: 1.42,
          color: "#2c2836", wordBreak: "break-word",
        }}>
          {words.slice(0, displayCount).join(" ")}
          {status === "playing" && count < words.length && (
            <span style={{ display: "inline-block", width: 6, height: 14, background: "#9c98ac", borderRadius: 2, marginLeft: 3, verticalAlign: "middle", animation: "blink .9s ease-in-out infinite" }} />
          )}
        </div>
      )}
    </div>
  );
}

/* resolve texto + metadata do bloco mentor desta etapa */
function resolveMentorBlock(flow: FlowNode[], etapa: number, iaFalaText?: string, diaryBlockIdx = 0, gratidaoBlockIdx = 0, retomadaFlowBlockIdx = 0, teachingFlowBlockIdx = 0): {
  text: string;
  displayText?: string;
  kind: "mentor_speak" | "meditation" | "teaching" | "diary" | "gratidao" | "retomada_flow" | "retomada";
  dynamicTitle?: string;
  voiceSpeed?: number;
  voiceStyle?: number;
  diaryBlock?: DiaryBlock;
} {
  const MENTOR_KINDS = new Set(["mentor_speak", "meditation", "teaching", "diary", "gratidao", "retomada_flow", "retomada"]);
  const stageNode   = flow.find(n => n.id === `s${etapa + 1}_stage`);
  const chainNode   = stageNode?.nextId ? flow.find(n => n.id === stageNode.nextId) : null;
  const node = (chainNode && MENTOR_KINDS.has(chainNode.kind) && chainNode.id !== `s${etapa + 1}_mentor`)
    ? chainNode
    : flow.find(n => n.id === `s${etapa + 1}_mentor`);
  if (!node) return { text: getMentorTextFromNodes(flow, etapa), kind: "mentor_speak" };

  const voiceSpeed = node.voiceSpeed;
  const voiceStyle = node.voiceStyle;

  if (node.kind === "meditation") {
    const med = getCurrentMeditation();
    return { text: med.script, kind: "meditation", dynamicTitle: med.title, voiceSpeed: med.voiceSpeed ?? voiceSpeed, voiceStyle: med.voiceStyle ?? voiceStyle };
  }
  if (node.kind === "teaching") {
    const tf = getCurrentTeachingFlow();
    const block = tf.blocks[teachingFlowBlockIdx];
    if (!block) return { text: "", kind: "teaching", dynamicTitle: tf.title, voiceSpeed: tf.voiceSpeed ?? voiceSpeed, voiceStyle: tf.voiceStyle ?? voiceStyle };
    const text = block.kind === "retomada" ? (iaFalaText || "") : (block.text ?? "");
    return { text, kind: "teaching", dynamicTitle: tf.title, voiceSpeed: tf.voiceSpeed ?? voiceSpeed, voiceStyle: tf.voiceStyle ?? voiceStyle, diaryBlock: block as DiaryBlock };
  }
  if (node.kind === "diary") {
    const df = getCurrentDiaryFlow();
    const block = df.blocks[diaryBlockIdx];
    if (!block) return { text: "", kind: "diary", dynamicTitle: df.title, voiceSpeed: df.voiceSpeed ?? voiceSpeed, voiceStyle: df.voiceStyle ?? voiceStyle };
    const text = block.kind === "retomada" ? (iaFalaText || "") : (block.text ?? "");
    return { text, kind: "diary", dynamicTitle: df.title, voiceSpeed: df.voiceSpeed ?? voiceSpeed, voiceStyle: df.voiceStyle ?? voiceStyle, diaryBlock: block };
  }
  if (node.kind === "gratidao") {
    const gf = getCurrentGratitudeFlow();
    const block = gf.blocks[gratidaoBlockIdx];
    if (!block) return { text: "", kind: "gratidao" as const, dynamicTitle: gf.title, voiceSpeed: gf.voiceSpeed ?? voiceSpeed, voiceStyle: gf.voiceStyle ?? voiceStyle };
    const text = block.kind === "retomada" ? (iaFalaText || "") : (block.text ?? "");
    return { text, kind: "gratidao" as const, dynamicTitle: gf.title, voiceSpeed: gf.voiceSpeed ?? voiceSpeed, voiceStyle: gf.voiceStyle ?? voiceStyle, diaryBlock: block as DiaryBlock };
  }
  if (node.kind === "retomada_flow") {
    const rf = getCurrentRetomadaFlow();
    const block = rf.blocks[retomadaFlowBlockIdx];
    if (!block) return { text: "", kind: "retomada_flow" as const, dynamicTitle: rf.title, voiceSpeed: rf.voiceSpeed ?? voiceSpeed, voiceStyle: rf.voiceStyle ?? voiceStyle };
    const text = block.kind === "retomada" ? (iaFalaText || "") : (block.text ?? "");
    return { text, kind: "retomada_flow" as const, dynamicTitle: rf.title, voiceSpeed: rf.voiceSpeed ?? voiceSpeed, voiceStyle: rf.voiceStyle ?? voiceStyle, diaryBlock: block as DiaryBlock };
  }
  if (node.kind === "retomada") {
    return { text: iaFalaText || "", kind: "retomada", voiceSpeed, voiceStyle };
  }
  return { text: node.text ?? getMentorTextFromNodes(flow, etapa), displayText: node.displayText, kind: "mentor_speak", voiceSpeed, voiceStyle };
}

/* percorre a cadeia nextId entre s{n}_mentor e s{n}_user, retorna o primeiro mentor_speak encontrado */
function resolvePreUserBlock(flow: FlowNode[], etapa: number): { text: string; voiceSpeed?: number; voiceStyle?: number } | null {
  const userId = `s${etapa + 1}_user`;
  const startNode = flow.find(n => n.id === `s${etapa + 1}_mentor`);
  if (!startNode?.nextId || startNode.nextId === userId) return null;
  let cur = flow.find(n => n.id === startNode.nextId);
  while (cur && cur.id !== userId) {
    if (cur.kind === "mentor_speak" && cur.text) return { text: cur.text, voiceSpeed: cur.voiceSpeed, voiceStyle: cur.voiceStyle };
    cur = cur.nextId ? flow.find(n => n.id === cur!.nextId) : undefined;
  }
  return null;
}

function Session({ etapa, phase, go, flow, completedStages, onStageComplete, onUnlockAudio, onReset, onResetAll, onSaveResponse, onSaveProgression, iaFalaText = "", iaFalaQuestion = "", onNeedIaFala }: {
  etapa: number; phase: "mentor" | "pre_user" | "user";
  go: (p: Partial<AppState>) => void;
  flow: FlowNode[];
  completedStages: number[];
  onStageComplete: (idx: number) => void;
  onUnlockAudio: () => void;
  onReset: () => void;
  onResetAll?: () => Promise<void>;
  onSaveResponse: (stageName: string, stageKey: string, transcript: string, question: string) => void;
  onSaveProgression: () => void;
  iaFalaText?: string;
  iaFalaQuestion?: string;
  onNeedIaFala?: (block?: { iaSource?: string; iaSourceKey?: string; iaSystemPrompt?: string; iaSpeechPrompt?: string } | null) => void;
}) {
  const [paused, setPaused] = useState(false);
  const [waveActive, setWaveActive] = useState(false);
  const [diaryBlockIdx, setDiaryBlockIdx] = useState(0);
  const [diaryQuestion, setDiaryQuestion] = useState("");
  const [teachingFlowBlockIdx, setTeachingFlowBlockIdx] = useState(0);
  const [teachingFlowQuestion, setTeachingFlowQuestion] = useState("");
  const [gratidaoBlockIdx, setGratidaoBlockIdx] = useState(0);
  const [gratidaoQuestion, setGratidaoQuestion] = useState("");
  const [retomadaFlowBlockIdx, setRetomadaFlowBlockIdx] = useState(0);
  const [retomadaFlowQuestion, setRetomadaFlowQuestion] = useState("");
  const transcriptRef = useRef<string>("");

  // extrai texto entre <question-start>...<question-end> ou retorna ""
  const extractQTag = (text?: string) => {
    const m = (text ?? "").match(/<question-start>([\s\S]*?)<question-end>/);
    return m ? m[1].replace(/\n/g, " ").replace(/\s+/g, " ").trim() : "";
  };
  // resolve questionForNext de qualquer bloco: campo explícito → tag → ""
  const resolveQFN = (block: { text?: string; questionForNext?: string } | undefined) =>
    block?.questionForNext || extractQTag(block?.text) || "";

  // reseta os índices de blocos ao mudar de etapa
  useEffect(() => {
    setDiaryBlockIdx(0); setDiaryQuestion("");
    setGratidaoBlockIdx(0); setGratidaoQuestion("");
    setRetomadaFlowBlockIdx(0); setRetomadaFlowQuestion("");
    setTeachingFlowBlockIdx(0); setTeachingFlowQuestion("");
  }, [etapa]);


  const mentor  = useMemo(() => resolveMentorBlock(flow, etapa, iaFalaText, diaryBlockIdx, gratidaoBlockIdx, retomadaFlowBlockIdx, teachingFlowBlockIdx), [flow, etapa, iaFalaText, diaryBlockIdx, gratidaoBlockIdx, retomadaFlowBlockIdx, teachingFlowBlockIdx]);
  const preUser = useMemo(() => resolvePreUserBlock(flow, etapa), [flow, etapa]);

  // true quando o bloco ativo é retomada — seja no main flow ou num sub-flow
  const isRetomadaBlock = mentor.kind === "retomada" || mentor.diaryBlock?.kind === "retomada";

  // fallback timeout: se retomada ficar 20s sem texto, usa o texto estático do nó
  const [retomadaFallbackActive, setRetomadaFallbackActive] = useState(false);
  useEffect(() => {
    if (!isRetomadaBlock) { setRetomadaFallbackActive(false); return; }
    if (mentor.text) { setRetomadaFallbackActive(false); return; }
    const t = setTimeout(() => setRetomadaFallbackActive(true), 20000);
    return () => clearTimeout(t);
  }, [isRetomadaBlock, mentor.text]);

  // geração tardia: dispara onNeedIaFala quando o bloco retomada fica ativo sem texto
  const activeRetomadaIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isRetomadaBlock) return;
    if (mentor.text) return;
    // usa ID do bloco para não re-chamar para o mesmo bloco
    const blockId = mentor.diaryBlock?.id ?? flow.find(n => n.kind === "retomada")?.id ?? "main";
    if (activeRetomadaIdRef.current === blockId) return;
    activeRetomadaIdRef.current = blockId;
    // passa as configurações do bloco sub-flow (se existir), ou null para o main flow
    onNeedIaFala?.(mentor.diaryBlock?.kind === "retomada" ? mentor.diaryBlock : null);
  }, [isRetomadaBlock, mentor.text, mentor.diaryBlock?.id, flow, onNeedIaFala]);

  const question = useMemo(() => {
    const stripTags = (s: string) => s.replace(/<[^>]+>/g, "").trim();
    const userNode = flow.find(n => n.id === `s${etapa + 1}_user`);
    // teaching_response legado: usa reflexao da lição atual (backwards compat)
    if (userNode?.kind === "teaching_response") {
      const tf = getCurrentTeachingFlow();
      const block = tf.blocks[teachingFlowBlockIdx];
      if (block?.kind === "user_speak" && block.text) return stripTags(interpolate(block.text));
      return stripTags(interpolate(getCurrentLesson().reflexao || "What did this lesson awaken in you?"));
    }
    // bloco user_speak do teaching flow (etapa com nó teaching)
    {
      const tf = getCurrentTeachingFlow();
      const block = tf.blocks[teachingFlowBlockIdx];
      if (block?.kind === "user_speak") {
        const idx = tf.blocks.indexOf(block);
        const prev = idx > 0 ? tf.blocks[idx - 1] : undefined;
        if (block.useQuestionFromPrev) {
          const q = resolveQFN(prev);
          if (q) return stripTags(interpolate(q));
        }
        if (block.text) return stripTags(interpolate(block.text));
        const q = resolveQFN(prev);
        if (q) return stripTags(interpolate(q));
      }
    }
    // diary_response: pergunta vem do bloco user_speak do flow de diário atual
    if (userNode?.kind === "diary_response") {
      const df = getCurrentDiaryFlow();
      const block = df.blocks[diaryBlockIdx];
      if (block?.kind === "user_speak" && block.text) return stripTags(interpolate(block.text));
      return "What caught your attention the most today?";
    }
    // gratidao_response: pergunta vem do bloco user_speak do flow de gratidão atual
    if (userNode?.kind === "gratidao_response") {
      const gf = getCurrentGratitudeFlow();
      const block = gf.blocks[gratidaoBlockIdx];
      if (block?.kind === "user_speak" && block.text) return stripTags(interpolate(block.text));
      return "What are you grateful for today?";
    }
    // retomada_response: pergunta vem do bloco user_speak do flow de retomada atual
    if (userNode?.kind === "retomada_response") {
      const rf = getCurrentRetomadaFlow();
      const block = rf.blocks[retomadaFlowBlockIdx];
      if (block?.kind === "user_speak" && block.text) return stripTags(interpolate(block.text));
      return "What is your intention for the rest of the day?";
    }
    // bloco user_speak do diário (etapa com nó diary)
    {
      const df = getCurrentDiaryFlow();
      const block = df.blocks[diaryBlockIdx];
      if (block?.kind === "user_speak") {
        const idx = df.blocks.indexOf(block);
        const prev = idx > 0 ? df.blocks[idx - 1] : undefined;
        if (block.useQuestionFromPrev) {
          // retomada dinâmica: usa a pergunta gerada pela IA se disponível
          if (prev?.kind === "retomada" && iaFalaQuestion) return iaFalaQuestion;
          const q = resolveQFN(prev);
          if (q) return stripTags(interpolate(q));
        }
        if (block.text) return stripTags(interpolate(block.text));
        // fallback: tenta extrair do bloco anterior mesmo sem link explícito
        const q = resolveQFN(prev);
        if (q) return stripTags(interpolate(q));
      }
    }
    // retomada (IA Fala): pergunta extraída do texto gerado pela IA
    if (flow.find(n => n.id === `s${etapa + 1}_mentor`)?.kind === "retomada" && iaFalaQuestion) {
      return iaFalaQuestion;
    }
    // user_speak com link para bloco mentor_speak anterior no flow principal
    if (userNode?.kind === "user_speak" && userNode.useQuestionFromPrev) {
      const prevNode = flow.find(n => n.nextId === userNode.id);
      const q = resolveQFN(prevNode);
      if (q) return stripTags(interpolate(q));
    }
    return stripTags(interpolate(getUserQuestionFromNodes(flow, etapa)));
  }, [flow, etapa, diaryBlockIdx, gratidaoBlockIdx, retomadaFlowBlockIdx, teachingFlowBlockIdx, iaFalaQuestion]);

  const STAGE_NAMES = ["respiracao", "gratidao", "reflexao_licao", "diario", "minha_vida"];

  // avança dentro dos blocos do diário, ou conclui a etapa se não há mais blocos
  const advanceDiaryBlock = (isUserResponse = false) => {
    const df = getCurrentDiaryFlow();
    if (isUserResponse || transcriptRef.current.trim()) {
      onSaveResponse(STAGE_NAMES[etapa] ?? `etapa_${etapa + 1}`, `s${etapa + 1}_user`, transcriptRef.current, question);
    }
    transcriptRef.current = "";

    const nextIdx = diaryBlockIdx + 1;
    if (nextIdx < df.blocks.length) {
      setDiaryBlockIdx(nextIdx);
      // sempre volta ao mentor phase — se o próximo for user_speak, o mentor fala a pergunta antes
      go({ phase: "mentor" });
    } else {
      advanceDiaryFlowIdx();
      onStageComplete(etapa);
      if (etapa < N - 1) go({ etapa: etapa + 1, phase: "mentor" });
      else go({ screen: "complete" });
    }
  };

  // avança dentro dos blocos de gratidão, ou conclui a etapa se não há mais blocos
  const advanceGratidaoBlock = (isUserResponse = false) => {
    const gf = getCurrentGratitudeFlow();
    if (isUserResponse || transcriptRef.current.trim()) {
      onSaveResponse(STAGE_NAMES[etapa] ?? `etapa_${etapa + 1}`, `s${etapa + 1}_user`, transcriptRef.current, question);
    }
    transcriptRef.current = "";

    const nextIdx = gratidaoBlockIdx + 1;
    if (nextIdx < gf.blocks.length) {
      setGratidaoBlockIdx(nextIdx);
      go({ phase: "mentor" });
    } else {
      advanceGratitudeFlowIdx();
      onStageComplete(etapa);
      if (etapa < N - 1) go({ etapa: etapa + 1, phase: "mentor" });
      else go({ screen: "complete" });
    }
  };

  // avança dentro dos blocos de teaching flow, ou conclui a etapa se não há mais blocos
  const advanceTeachingFlowBlock = (isUserResponse = false) => {
    const tf = getCurrentTeachingFlow();
    if (isUserResponse || transcriptRef.current.trim()) {
      onSaveResponse(STAGE_NAMES[etapa] ?? `etapa_${etapa + 1}`, `s${etapa + 1}_user`, transcriptRef.current, question);
    }
    transcriptRef.current = "";

    const nextIdx = teachingFlowBlockIdx + 1;
    if (nextIdx < tf.blocks.length) {
      setTeachingFlowBlockIdx(nextIdx);
      go({ phase: "mentor" });
    } else {
      advanceTeachingFlowIdx();
      onStageComplete(etapa);
      if (etapa < N - 1) go({ etapa: etapa + 1, phase: "mentor" });
      else go({ screen: "complete" });
    }
  };

  // avança dentro dos blocos de retomada, ou conclui a etapa se não há mais blocos
  const advanceRetomadaFlowBlock = (isUserResponse = false) => {
    const rf = getCurrentRetomadaFlow();
    if (isUserResponse || transcriptRef.current.trim()) {
      onSaveResponse(STAGE_NAMES[etapa] ?? `etapa_${etapa + 1}`, `s${etapa + 1}_user`, transcriptRef.current, question);
    }
    transcriptRef.current = "";

    const nextIdx = retomadaFlowBlockIdx + 1;
    if (nextIdx < rf.blocks.length) {
      setRetomadaFlowBlockIdx(nextIdx);
      go({ phase: "mentor" });
    } else {
      advanceRetomadaFlowIdx();
      onStageComplete(etapa);
      if (etapa < N - 1) go({ etapa: etapa + 1, phase: "mentor" });
      else go({ screen: "complete" });
    }
  };

  const finishTurn = (isUserResponse = false) => {
    if (isUserResponse || transcriptRef.current.trim()) {
      onSaveResponse(STAGE_NAMES[etapa] ?? `etapa_${etapa + 1}`, `s${etapa + 1}_user`, transcriptRef.current, question);
    }
    transcriptRef.current = "";
    if (mentor.kind === "meditation") { advanceMeditationIdx(); onSaveProgression(); }
    if (mentor.kind === "teaching")   { advanceLessonIdx();     onSaveProgression(); }
    onStageComplete(etapa);
    if (etapa < N - 1) go({ etapa: etapa + 1, phase: "mentor" });
    else go({ screen: "complete" });
  };

  // refs para evitar closure stale dentro do onresult
  const finishTurnRef = useRef(finishTurn);
  finishTurnRef.current = finishTurn;
  const advanceDiaryBlockRef = useRef(advanceDiaryBlock);
  advanceDiaryBlockRef.current = advanceDiaryBlock;
  const advanceGratidaoBlockRef = useRef(advanceGratidaoBlock);
  advanceGratidaoBlockRef.current = advanceGratidaoBlock;
  const advanceRetomadaFlowBlockRef = useRef(advanceRetomadaFlowBlock);
  advanceRetomadaFlowBlockRef.current = advanceRetomadaFlowBlock;
  // ref para parar o reconhecimento de fora do useEffect (botão Terminei)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recRef = useRef<any>(null);
  const mentorKindRef = useRef(mentor.kind);
  mentorKindRef.current = mentor.kind;

  // som de notificação ao abrir o microfone
  useEffect(() => {
    if (phase !== "user") return;
    const plim = new Audio("/mentor/plim.mov");
    plim.volume = 0.7;
    plim.play().catch(() => {});
  }, [phase, etapa]);

  // reconhecimento de voz: detecta "pronto" para avançar
  useEffect(() => {
    if (phase !== "user") return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec: any = new SR();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;
    let triggered = false;
    recRef.current = rec;

    const trigger = () => {
      if (triggered) return;
      triggered = true;
      try { rec.abort(); } catch {}
      recRef.current = null;
      const mk = mentorKindRef.current;
      if (mk === "diary") advanceDiaryBlockRef.current(true);
      else if (mk === "gratidao") advanceGratidaoBlockRef.current(true);
      else if (mk === "retomada_flow") advanceRetomadaFlowBlockRef.current(true);
      else finishTurnRef.current(true);
    };

    rec.onresult = (e: { results: { [key: number]: { [key: number]: { transcript: string } } } & { length: number } }) => {
      if (triggered) return;
      const full = Array.from({ length: e.results.length }, (_, i) => e.results[i][0].transcript).join(" ").trim();
      transcriptRef.current = full;
      const norm = full.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      if (norm.includes("pronto") || norm.includes("terminei")) trigger();
    };

    // reinicia automaticamente se parar por silêncio/timeout antes do "pronto"
    rec.onend = () => {
      if (!triggered) {
        try { rec.start(); } catch {}
      }
    };

    rec.onerror = (ev: { error: string }) => {
      if (ev.error === "aborted" || ev.error === "no-speech") return;
      // em outros erros tenta reiniciar uma vez
      if (!triggered) try { rec.start(); } catch {}
    };

    rec.start();

    return () => {
      triggered = true;
      recRef.current = null;
      try { rec.abort(); } catch {}
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, etapa]);

  return (
    <div className="screen">
      <SessionHeader onBack={() => go({ screen: "home", day: "paused" })} onReset={onReset} onResetAll={onResetAll} />
      <Etapa etapa={etapa} completedStages={completedStages} onStageClick={i => go({ etapa: i, phase: "mentor" })} />

      {phase === "mentor" ? (
        <>
          <div style={{ marginTop: 14, flexShrink: 0 }}>
            <Figure shape="oval" wave={<Wave playing={!paused && waveActive && !(isRetomadaBlock && !mentor.text)} variant="green" n={11} />} />
          </div>
          {mentor.dynamicTitle && !paused && (
            <div style={{ textAlign: "center", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: mentor.kind === "meditation" ? "#818cf8" : "#f472b6", textTransform: "uppercase", marginTop: 10, marginBottom: -4 }}>
              {mentor.kind === "meditation" ? "🧘" : "📖"} {mentor.dynamicTitle}
            </div>
          )}
          {isRetomadaBlock && !mentor.text && !retomadaFallbackActive ? (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12 }}>
              <div style={{ fontSize: 13, color: "#7a6fae", fontWeight: 600 }}>✦ Preparing…</div>
              <div style={{ fontSize: 11, color: "#3a3060" }}>AI is generating your speech</div>
            </div>
          ) : (
            <StreamTranscript
              text={interpolate(retomadaFallbackActive && !mentor.text
                ? (flow.find(n => n.kind === "retomada")?.text || getMentorTextFromNodes(flow, etapa))
                : mentor.text)}
              displayText={mentor.displayText ? interpolate(mentor.displayText) : undefined}
              playing={!paused}
              onActiveChange={active => { if (!paused) setWaveActive(active); }}
              onDone={() => {
                if (paused) return;
                if (mentor.kind === "meditation") { finishTurn(); return; }
                if (mentor.kind === "teaching") {
                  const tf = getCurrentTeachingFlow();
                  const block = mentor.diaryBlock ?? tf.blocks[teachingFlowBlockIdx];
                  if (!block) { finishTurn(); return; }

                  if (block.kind === "user_speak") {
                    const prevB = teachingFlowBlockIdx > 0 ? tf.blocks[teachingFlowBlockIdx - 1] : undefined;
                    const q = block.text?.replace(/<[^>]+>/g, "").trim() || resolveQFN(prevB);
                    setTeachingFlowQuestion(q ?? "");
                    go({ phase: "user" });
                    return;
                  }

                  const nextIdx = teachingFlowBlockIdx + 1;
                  const nextBlock = nextIdx < tf.blocks.length ? tf.blocks[nextIdx] : undefined;
                  if (nextBlock?.kind === "user_speak") {
                    const taggedQ = extractQTag(block.text);
                    if (taggedQ) {
                      setTeachingFlowBlockIdx(nextIdx);
                      setTeachingFlowQuestion(taggedQ);
                      go({ phase: "user" });
                      return;
                    }
                  }
                  if (nextIdx >= tf.blocks.length) {
                    advanceTeachingFlowIdx();
                    onStageComplete(etapa);
                    if (etapa < N - 1) go({ etapa: etapa + 1, phase: "mentor" });
                    else go({ screen: "complete" });
                  } else {
                    setTeachingFlowBlockIdx(nextIdx);
                    go({ phase: "mentor" });
                  }
                  return;
                }
                if (mentor.kind === "diary") {
                  const df = getCurrentDiaryFlow();
                  const block = mentor.diaryBlock ?? df.blocks[diaryBlockIdx];
                  if (!block) { finishTurn(); return; }

                  if (block.kind === "user_speak") {
                    // bloco user_speak: já chegou aqui via mentor phase (re-speaking)
                    const prevB = diaryBlockIdx > 0 ? df.blocks[diaryBlockIdx - 1] : undefined;
                    const q = block.text?.replace(/<[^>]+>/g, "").trim() || resolveQFN(prevB);
                    setDiaryQuestion(q ?? "");
                    go({ phase: "user" });
                    return;
                  }

                  // bloco mentor_speak: avança para o próximo
                  const nextIdx = diaryBlockIdx + 1;
                  const nextBlock = nextIdx < df.blocks.length ? df.blocks[nextIdx] : undefined;
                  // se o próximo é user_speak E a pergunta já foi falada via <question-start>, pula re-speaking
                  if (nextBlock?.kind === "user_speak") {
                    const taggedQ = extractQTag(block.text);
                    if (taggedQ) {
                      setDiaryBlockIdx(nextIdx);
                      setDiaryQuestion(taggedQ);
                      go({ phase: "user" });
                      return;
                    }
                  }
                  if (nextIdx >= df.blocks.length) {
                    advanceDiaryFlowIdx();
                    onStageComplete(etapa);
                    if (etapa < N - 1) go({ etapa: etapa + 1, phase: "mentor" });
                    else go({ screen: "complete" });
                  } else {
                    setDiaryBlockIdx(nextIdx);
                    go({ phase: "mentor" });
                  }
                  return;
                }
                if (mentor.kind === "gratidao") {
                  const gf = getCurrentGratitudeFlow();
                  const block = mentor.diaryBlock ?? gf.blocks[gratidaoBlockIdx];
                  if (!block) { finishTurn(); return; }

                  if (block.kind === "user_speak") {
                    const prevB = gratidaoBlockIdx > 0 ? gf.blocks[gratidaoBlockIdx - 1] : undefined;
                    const q = block.text?.replace(/<[^>]+>/g, "").trim() || resolveQFN(prevB);
                    setGratidaoQuestion(q ?? "");
                    go({ phase: "user" });
                    return;
                  }

                  const nextIdx = gratidaoBlockIdx + 1;
                  const nextBlock = nextIdx < gf.blocks.length ? gf.blocks[nextIdx] : undefined;
                  if (nextBlock?.kind === "user_speak") {
                    const taggedQ = extractQTag(block.text);
                    if (taggedQ) {
                      setGratidaoBlockIdx(nextIdx);
                      setGratidaoQuestion(taggedQ);
                      go({ phase: "user" });
                      return;
                    }
                  }
                  if (nextIdx >= gf.blocks.length) {
                    advanceGratitudeFlowIdx();
                    onStageComplete(etapa);
                    if (etapa < N - 1) go({ etapa: etapa + 1, phase: "mentor" });
                    else go({ screen: "complete" });
                  } else {
                    setGratidaoBlockIdx(nextIdx);
                    go({ phase: "mentor" });
                  }
                  return;
                }
                if (mentor.kind === "retomada_flow") {
                  const rf = getCurrentRetomadaFlow();
                  const block = mentor.diaryBlock ?? rf.blocks[retomadaFlowBlockIdx];
                  if (!block) { finishTurn(); return; }

                  if (block.kind === "user_speak") {
                    const prevB = retomadaFlowBlockIdx > 0 ? rf.blocks[retomadaFlowBlockIdx - 1] : undefined;
                    const q = (block.useQuestionFromPrev && prevB?.kind === "retomada" && iaFalaQuestion)
                      ? iaFalaQuestion
                      : block.text?.replace(/<[^>]+>/g, "").trim() || resolveQFN(prevB);
                    setRetomadaFlowQuestion(q ?? "");
                    go({ phase: "user" });
                    return;
                  }

                  const nextIdx = retomadaFlowBlockIdx + 1;
                  const nextBlock = nextIdx < rf.blocks.length ? rf.blocks[nextIdx] : undefined;
                  if (nextBlock?.kind === "user_speak") {
                    if (nextBlock.useQuestionFromPrev && block.kind === "retomada" && iaFalaQuestion) {
                      setRetomadaFlowBlockIdx(nextIdx);
                      setRetomadaFlowQuestion(iaFalaQuestion);
                      go({ phase: "user" });
                      return;
                    }
                    const taggedQ = extractQTag(block.text);
                    if (taggedQ) {
                      setRetomadaFlowBlockIdx(nextIdx);
                      setRetomadaFlowQuestion(taggedQ);
                      go({ phase: "user" });
                      return;
                    }
                  }
                  if (nextIdx >= rf.blocks.length) {
                    advanceRetomadaFlowIdx();
                    onStageComplete(etapa);
                    if (etapa < N - 1) go({ etapa: etapa + 1, phase: "mentor" });
                    else go({ screen: "complete" });
                  } else {
                    setRetomadaFlowBlockIdx(nextIdx);
                    go({ phase: "mentor" });
                  }
                  return;
                }
                go({ phase: preUser ? "pre_user" : "user" });
              }}
              speed={mentor.voiceSpeed}
              style={mentor.voiceStyle}
            />
          )}
          <div className="footer" style={{ paddingTop: 16, position: "relative", zIndex: 25 }}>
            {paused
              ? <button className="btn white" onClick={() => setPaused(false)}>Resume</button>
              : <button className="btn dark" onClick={() => setPaused(true)}>Pause</button>}
          </div>
          {paused && (
            <div style={{ position: "absolute", inset: 0, borderRadius: "inherit", background: "rgba(7,4,15,.82)", zIndex: 20, display: "flex", alignItems: "flex-end", justifyContent: "center", paddingBottom: 110 }}>
              <span style={{ fontSize: 17, fontWeight: 600, color: "#e2ddf2", letterSpacing: "-.01em" }}>Session paused</span>
            </div>
          )}
        </>
      ) : phase === "pre_user" && preUser ? (
        <>
          <div style={{ marginTop: 14, flexShrink: 0 }}>
            <Figure shape="oval" wave={<Wave playing={!paused && waveActive} variant="green" n={11} />} />
          </div>
          <StreamTranscript text={interpolate(preUser.text)} playing={!paused} onActiveChange={active => { if (!paused) setWaveActive(active); }} onDone={() => { if (!paused) go({ phase: "user" }); }} speed={preUser.voiceSpeed} style={preUser.voiceStyle} />
          <div className="footer" style={{ paddingTop: 16 }}>
            <button className="btn dark" onClick={() => setPaused(true)}>Pause</button>
          </div>
          {paused && (
            <div style={{ position: "absolute", inset: 0, borderRadius: "inherit", background: "rgba(7,4,15,.82)", zIndex: 20, display: "flex", flexDirection: "column" }}>
              <div style={{ flex: 1 }} />
              <div style={{ textAlign: "center", fontSize: 17, fontWeight: 600, color: "#e2ddf2", letterSpacing: "-.01em", marginBottom: 20 }}>Session paused</div>
              <div className="footer" style={{ paddingTop: 0 }}>
                <button className="btn white" onClick={() => setPaused(false)}>Resume</button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <div style={{ marginTop: 10, flexShrink: 0 }}>
            <Figure shape="circle" wave={<Wave playing variant="white" n={12} />} />
          </div>
          <div className="sua-vez">Your turn, recording!</div>
          <div className="question">
            {(() => {
              if (mentor.kind === "teaching") {
                const _tf = getCurrentTeachingFlow();
                const _b  = _tf.blocks[teachingFlowBlockIdx];
                if (_b?.kind === "user_speak") {
                  const _text = _b.text?.replace(/<[^>]+>/g, "").trim();
                  if (_text) return _text;
                  const _prev = teachingFlowBlockIdx > 0 ? _tf.blocks[teachingFlowBlockIdx - 1] : undefined;
                  const _q = resolveQFN(_prev);
                  if (_q) return _q;
                }
                if (teachingFlowQuestion) return teachingFlowQuestion;
              }
              if (mentor.kind === "diary") {
                const _df = getCurrentDiaryFlow();
                const _b  = _df.blocks[diaryBlockIdx];
                if (_b?.kind === "user_speak") {
                  const _text = _b.text?.replace(/<[^>]+>/g, "").trim();
                  if (_text) return _text;
                  const _prev = diaryBlockIdx > 0 ? _df.blocks[diaryBlockIdx - 1] : undefined;
                  const _q = resolveQFN(_prev);
                  if (_q) return _q;
                }
                if (diaryQuestion) return diaryQuestion;
              }
              if (mentor.kind === "gratidao") {
                const _gf = getCurrentGratitudeFlow();
                const _b  = _gf.blocks[gratidaoBlockIdx];
                if (_b?.kind === "user_speak") {
                  const _text = _b.text?.replace(/<[^>]+>/g, "").trim();
                  if (_text) return _text;
                  const _prev = gratidaoBlockIdx > 0 ? _gf.blocks[gratidaoBlockIdx - 1] : undefined;
                  const _q = resolveQFN(_prev);
                  if (_q) return _q;
                }
                if (gratidaoQuestion) return gratidaoQuestion;
              }
              if (mentor.kind === "retomada_flow") {
                const _rf = getCurrentRetomadaFlow();
                const _b  = _rf.blocks[retomadaFlowBlockIdx];
                if (_b?.kind === "user_speak") {
                  if (_b.useQuestionFromPrev && iaFalaQuestion) return iaFalaQuestion;
                  const _text = _b.text?.replace(/<[^>]+>/g, "").trim();
                  if (_text) return _text;
                  const _prev = retomadaFlowBlockIdx > 0 ? _rf.blocks[retomadaFlowBlockIdx - 1] : undefined;
                  const _q = resolveQFN(_prev);
                  if (_q) return _q;
                }
                if (retomadaFlowQuestion) return retomadaFlowQuestion;
              }
              return question;
            })()}
          </div>
          <RecWave />
          <div className="rec-status">
            <span className="rec-dot" />
            Recording… say <b style={{ marginLeft: 4 }}>&quot;pronto&quot;</b> to stop.
          </div>

          <div className="footer">
            <button className="btn green" onClick={() => {
              onUnlockAudio();
              // stops voice recognition immediately
              if (recRef.current) { try { recRef.current.abort(); } catch {} recRef.current = null; }
              if (mentor.kind === "diary") { advanceDiaryBlock(true); }
              else if (mentor.kind === "teaching") { advanceTeachingFlowBlock(true); }
              else if (mentor.kind === "gratidao") { advanceGratidaoBlock(true); }
              else if (mentor.kind === "retomada_flow") { advanceRetomadaFlowBlock(true); }
              else { finishTurn(true); }
            }}>Done</button>
          </div>
        </>
      )}
    </div>
  );
}

function ExitConfirm({ go, onReset, onResetAll }: { go: (p: Partial<AppState>) => void; onReset: () => void; onResetAll?: () => Promise<void> }) {
  return (
    <div className="screen">
      <SessionHeader onBack={() => go({ screen: "session" })} onReset={onReset} onResetAll={onResetAll} />
      <div className="centered-msg">Do you want to exit? The session will be saved where you left off.</div>
      <div className="footer">
        <button className="btn orange" onClick={() => go({ screen: "home", day: "paused" })}>Exit</button>
        <button className="btn dark" onClick={() => go({ screen: "session" })}>Continue</button>
      </div>
    </div>
  );
}

function LottieAnim({ src }: { src: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const anim = lottie.loadAnimation({
      container: ref.current,
      renderer: "svg",
      loop: false,
      autoplay: true,
      path: src,
    });
    return () => anim.destroy();
  }, [src]);
  return (
    <div ref={ref} style={{
      position: "absolute", inset: 0, pointerEvents: "none", zIndex: 5,
      display: "flex", alignItems: "center", justifyContent: "center",
    }} />
  );
}

function Complete({ go, onReset, onResetAll, onComplete }: { go: (p: Partial<AppState>) => void; onReset: () => void; onResetAll?: () => Promise<void>; onComplete: () => void }) {
  return (
    <div className="screen">
      <LottieAnim src="/mentor/complete-anim.json" />
      <SessionHeader showBack={false} onReset={onReset} onResetAll={onResetAll} />
      <Etapa allDone />
      <div style={{ marginTop: 14 }}>
        <Figure shape="circle" wave={<Wave playing={false} variant="white" n={12} />} />
      </div>
      <div className="centered-msg" style={{ marginTop: 26 }}>Congratulations, you completed your daily routine!</div>
      <div style={{ flex: 1 }} />
      <div className="footer">
        <button className="btn green" onClick={() => { onComplete(); go({ screen: "home", day: "done", etapa: 0, phase: "mentor" }); }}>Save</button>
      </div>
    </div>
  );
}

/* ─── splash screen ─── */
function Splash({ onStart }: { onStart: () => void }) {
  return (
    <div style={{ position: "absolute", inset: 0, background: "#07040f", overflow: "hidden", display: "flex", flexDirection: "column" }}>
      {/* imagem de fundo */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/mentor/figure-meditate.png" alt="" style={{
        position: "absolute", inset: 0, width: "100%", height: "100%",
        objectFit: "cover", objectPosition: "50% 18%", opacity: 0.52,
      }} />
      {/* gradiente escuro na base */}
      <div style={{
        position: "absolute", inset: 0,
        background: "linear-gradient(to bottom, rgba(7,4,15,.15) 0%, rgba(7,4,15,.0) 25%, rgba(7,4,15,.55) 62%, rgba(7,4,15,.96) 100%)",
      }} />
      {/* conteúdo */}
      <div style={{ position: "relative", zIndex: 2, marginTop: "auto", padding: "0 26px 44px" }}>
        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.22em", color: "rgba(255,255,255,.38)", textTransform: "uppercase", margin: "0 0 10px" }}>
          Mentor
        </p>
        <h1 style={{ fontSize: 34, fontWeight: 700, color: "#fff", lineHeight: 1.12, letterSpacing: "-.03em", margin: "0 0 30px" }}>
          Your daily<br />routine<br />starts here.
        </h1>
        <button
          onClick={onStart}
          style={{
            width: "100%", height: 64, borderRadius: 32, border: "none",
            background: "#fff", color: "#15131c",
            fontSize: 17, fontWeight: 700, cursor: "pointer",
            fontFamily: "inherit", letterSpacing: "-.01em",
            boxShadow: "0 8px 30px rgba(0,0,0,.4)",
            transition: "transform .15s, filter .15s",
          }}
          onMouseDown={e => (e.currentTarget.style.transform = "scale(.975)")}
          onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
        >
          Begin
        </button>
      </div>
    </div>
  );
}



/* ─── diário page ─── */
const MOOD_DOT_COLORS_DIARY = ["#e74c3c","#e74c3c","#e67e22","#e67e22","#f1c40f","#f1c40f","#2ecc71","#2ecc71","#27ae60","#27ae60"];

const DIARY_TITLES_KEY   = "mentor-v4-diary-titles";
const DIARY_CHAT_CTX_KEY = "mentor-v4-diary-chat-ctx";

type DiaryEntryRaw = { id: string; session_id: string; stage_key: string; transcript: string | null; question: string | null; created_at: string };
type DiaryDateGroup = { date: string; moodScore?: number; entries: DiaryEntryRaw[] };

function DiarioPage({ go, flow, onStartSession, onSelectDate }: {
  go: (p: Partial<AppState>) => void;
  flow: FlowNode[];
  onStartSession: () => void;
  onSelectDate: (date: string) => void;
}) {
  const [flatEntries, setFlatEntries] = useState<DiaryEntryRaw[]>([]);
  const [moodMap, setMoodMap] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [titles, setTitles] = useState<Record<string, string>>({});

  const loadAndGenTitles = (entries: DiaryEntryRaw[]) => {
    try {
      const stored: Record<string, string> = JSON.parse(localStorage.getItem(DIARY_TITLES_KEY) ?? "{}");
      setTitles({ ...stored });
      entries.forEach(e => {
        if (!e.transcript?.trim() || stored[e.id]) return;
        fetch("/api/diary-title", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: e.transcript }),
        })
          .then(r => r.json())
          .then(d => {
            if (!d.title) return;
            stored[e.id] = d.title;
            localStorage.setItem(DIARY_TITLES_KEY, JSON.stringify(stored));
            setTitles(prev => ({ ...prev, [e.id]: d.title }));
          })
          .catch(() => {});
      });
    } catch { /* localStorage indisponível */ }
  };

  useEffect(() => {
    (async () => {
      const { data: resps } = await supabase
        .from("responses")
        .select("id, session_id, stage_key, transcript, question, created_at")
        .in("stage_key", ["s4_user", "diary_standalone"])
        .order("created_at", { ascending: false })
        .limit(60);

      if (!resps) { setLoading(false); return; }

      const entries = resps as DiaryEntryRaw[];
      setFlatEntries(entries);

      const dates = [...new Set(entries.map(r => r.created_at.split("T")[0]))];
      const { data: moods } = await supabase.from("mood_checkins").select("date, score").eq("user_id", "joao").in("date", dates);
      const mm: Record<string, number> = {};
      (moods ?? []).forEach((m: { date: string; score: number }) => { mm[m.date] = m.score; });
      setMoodMap(mm);

      loadAndGenTitles(entries);
      setLoading(false);
    })();
  }, []);

  const fmtDay = (iso: string) => {
    const d = new Date(iso);
    const dow = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()];
    const month = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()];
    return `${dow} · ${d.getDate()} ${month}`;
  };

  return (
    <div className="screen" style={{ background: "#ede9f8", overflowY: "auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 0 16px" }}>
        <button onClick={() => go({ screen: "home" })} style={{ width: 42, height: 42, borderRadius: "50%", background: "#e0daf0", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none"><path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <span style={{ fontSize: 19, fontWeight: 700, color: "#1a1520" }}>Journal</span>
        <div className="avatar" />
      </div>

      {/* record card */}
      <div onClick={onStartSession} style={{ borderRadius: 20, overflow: "hidden", position: "relative", height: 150, cursor: "pointer", marginBottom: 24 }}>
        <img src="/mentor/diary-hero.png" alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 30%" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(135deg, rgba(15,12,22,.55) 0%, rgba(15,12,22,.1) 100%)" }} />
        <div style={{ position: "absolute", bottom: 16, left: 18 }}>
          <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginBottom: 10 }}>Record</div>
          <button className="pill-sm dark" onClick={e => { e.stopPropagation(); onStartSession(); }}>Start</button>
        </div>
      </div>

      {!loading && flatEntries.length > 0 && (
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", color: "#9c8fc8", textTransform: "uppercase", marginBottom: 10 }}>Past entries</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {flatEntries.map(entry => {
              const date = entry.created_at.split("T")[0];
              const moodScore = moodMap[date];
              const title = titles[entry.id];
              return (
                <div key={entry.id} onClick={() => onSelectDate(date)}
                  style={{ background: "#fff", borderRadius: 16, display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", cursor: "pointer" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", flexShrink: 0, background: moodScore != null ? MOOD_DOT_COLORS_DIARY[moodScore - 1] : "#c4bddc" }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "#1a1520", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {title || fmtDay(entry.created_at)}
                    </div>
                    {title && <div style={{ fontSize: 11, color: "#9c8fc8", marginTop: 2 }}>{fmtDay(entry.created_at)}</div>}
                  </div>
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                    <path d="M7.5 3l7 7-7 7" stroke="#9c8fc8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {!loading && flatEntries.length === 0 && (
        <div style={{ textAlign: "center", color: "#c4bddc", fontSize: 13, marginTop: 40 }}>No entries yet.</div>
      )}
    </div>
  );
}

/* ─── diary day detail ─── */
function DiaryDayView({ go, date }: { go: (p: Partial<AppState>) => void; date: string }) {
  const [entries, setEntries] = useState<DiaryEntryRaw[]>([]);
  const [moodScore, setMoodScore] = useState<number | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!date) return;
    (async () => {
      const dayStart = `${date}T00:00:00.000Z`;
      const dayEnd   = `${date}T23:59:59.999Z`;
      const [respRes, moodRes] = await Promise.all([
        supabase.from("responses").select("id, stage_key, transcript, question, created_at")
          .in("stage_key", ["s4_user", "diary_standalone"])
          .gte("created_at", dayStart).lte("created_at", dayEnd)
          .order("created_at", { ascending: true }),
        supabase.from("mood_checkins").select("score").eq("user_id", "joao").eq("date", date).single(),
      ]);
      setEntries((respRes.data as DiaryEntryRaw[]) ?? []);
      if (moodRes.data) setMoodScore(moodRes.data.score);
      setLoading(false);
    })();
  }, [date]);

  const fmtFull = (iso: string) => {
    const d = new Date(iso);
    const dow = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d.getDay()];
    const month = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()];
    return `${dow} · ${d.getDate()} ${month}`;
  };

  const ENTRY_LABELS: Record<string, string> = {
    "s4_user": "Journal entry during session:",
    "diary_standalone": "Standalone journal entry:",
  };

  return (
    <div className="screen" style={{ background: "#ede9f8", overflowY: "auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "4px 0 16px" }}>
        <button onClick={() => go({ screen: "diary" })} style={{ width: 42, height: 42, borderRadius: "50%", background: "#e0daf0", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none"><path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <span style={{ fontSize: 19, fontWeight: 700, color: "#1a1520" }}>Journal</span>
        <div className="avatar" />
      </div>

      {!loading && (
        <div style={{ background: "#fff", borderRadius: 20, padding: "20px 20px 24px" }}>
          {/* featured day */}
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 16 }}>
            <div style={{ width: 22, height: 22, borderRadius: "50%", flexShrink: 0, background: moodScore != null ? MOOD_DOT_COLORS_DIARY[moodScore - 1] : "#c4bddc" }} />
            <span style={{ fontSize: 18, fontWeight: 700, color: "#1a1520" }}>{fmtFull(date + "T12:00:00")}</span>
          </div>
          <div style={{ height: 1, background: "#f0ecfa", marginBottom: 18 }} />

          {entries.length === 0 && <div style={{ color: "#c4bddc", fontSize: 13 }}>No entries found.</div>}

          {entries.map((e, i) => (
            <div key={e.id} style={{ marginBottom: i < entries.length - 1 ? 22 : 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#7c5cbf", marginBottom: 8 }}>
                {ENTRY_LABELS[e.stage_key] ?? "Registro:"}
              </div>
              <div style={{ fontSize: 14, color: "#3a3547", lineHeight: 1.7 }}>
                {e.transcript || <span style={{ color: "#c4bddc", fontStyle: "italic" }}>No transcript</span>}
              </div>
            </div>
          ))}

        </div>
      )}
    </div>
  );
}

/* ─── sessão standalone do diário ─── */
function DiarySession({ go, flow, onComplete }: { go: (p: Partial<AppState>) => void; flow: FlowNode[]; onComplete: (transcript: string, question: string) => void }) {
  // etapa 3 = Diário (0-indexed) — usa o flow atual do backend
  const DIARY_ETAPA = 3;
  const mentorText  = useMemo(() => getMentorTextFromNodes(flow, DIARY_ETAPA),   [flow]);
  const preUser     = useMemo(() => resolvePreUserBlock(flow, DIARY_ETAPA),      [flow]);
  const flowQuestion = useMemo(() => {
    const raw = getUserQuestionFromNodes(flow, DIARY_ETAPA);
    return raw.replace(/<[^>]+>/g, "").trim();
  }, [flow]);

  const userName = (() => { try { return JSON.parse(localStorage.getItem("mentor-v4-settings") ?? "{}").userName || "Alex"; } catch { return "Alex"; } })();
  const question = `What would you like to record, ${userName}?`;

  const [phase, setPhase] = useState<"mentor" | "pre_user" | "user" | "done">("user");
  const [paused, setPaused] = useState(false);
  const [waveActive, setWaveActive] = useState(false);
  const transcriptRef = useRef<string>("");
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (phase !== "user") return;
    const plim = new Audio("/mentor/plim.mov");
    plim.volume = 0.7; plim.play().catch(() => {});
  }, [phase]);

  useEffect(() => {
    if (phase !== "user") return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec: any = new SR();
    rec.lang = "pt-BR"; rec.continuous = true; rec.interimResults = true;
    let triggered = false;
    rec.onresult = (e: { results: { [key: number]: { [key: number]: { transcript: string } } } & { length: number } }) => {
      if (triggered) return;
      const full = Array.from({ length: e.results.length }, (_, i) => e.results[i][0].transcript).join(" ").trim();
      transcriptRef.current = full;
      const norm = full.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      if (norm.includes("pronto")) { triggered = true; rec.stop(); finishRef.current(); }
    };
    rec.onerror = () => {};
    rec.start();
    return () => { rec.stop(); };
  }, [phase]);

  const finish = () => { onComplete(transcriptRef.current, question); };
  finishRef.current = finish;

  return (
    <div className="screen">
      <div className="h-session">
        <button className="iconbtn" onClick={() => go({ screen: "diary" })} aria-label="Back">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none"><path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="title">Journal</div>
        <div style={{ width: 38 }} />
      </div>

      {phase === "mentor" && (
        <>
          <div style={{ marginTop: 14, flexShrink: 0 }}>
            <Figure shape="oval" wave={<Wave playing={!paused && waveActive} variant="green" n={11} />} />
          </div>
          <StreamTranscript text={interpolate(mentorText)} playing={!paused}
            onActiveChange={active => { if (!paused) setWaveActive(active); }}
            onDone={() => { if (!paused) setPhase(preUser ? "pre_user" : "user"); }} />
          <div className="footer" style={{ paddingTop: 16 }}>
            {paused ? <button className="btn white" onClick={() => setPaused(false)}>Resume</button>
                    : <button className="btn dark" onClick={() => setPaused(true)}>Pause</button>}
          </div>
        </>
      )}

      {phase === "pre_user" && preUser && (
        <>
          <div style={{ marginTop: 14, flexShrink: 0 }}>
            <Figure shape="oval" wave={<Wave playing={!paused} variant="green" n={11} />} />
          </div>
          <StreamTranscript text={interpolate(preUser.text)} playing={!paused}
            onDone={() => { if (!paused) setPhase("user"); }} speed={preUser.voiceSpeed} style={preUser.voiceStyle} />
          <div className="footer" style={{ paddingTop: 16 }}>
            {paused ? <button className="btn white" onClick={() => setPaused(false)}>Resume</button>
                    : <button className="btn dark" onClick={() => setPaused(true)}>Pause</button>}
          </div>
        </>
      )}

      {phase === "user" && (
        <>
          <div style={{ marginTop: 10, flexShrink: 0 }}>
            <Figure shape="circle" wave={<Wave playing variant="white" n={12} />} />
          </div>
          <div className="sua-vez">Your turn, recording!</div>
          <div className="question">{question}</div>
          <RecWave />
          <div className="rec-status">
            <span className="rec-dot" />
            Recording… say <b style={{ marginLeft: 4 }}>&quot;pronto&quot;</b> to stop.
          </div>
          <div className="footer">
            <button className="btn green" onClick={finish}>Done</button>
          </div>
        </>
      )}

      {phase === "done" && (
        <div className="center-body" style={{ justifyContent: "center", flexDirection: "column", gap: 16 }}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#6abf69", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="28" height="28" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.5 3.5L13 5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <div style={{ fontSize: 17, fontWeight: 600, color: "#1a1520" }}>Recorded!</div>
          <button className="btn dark" style={{ marginTop: 8 }} onClick={() => go({ screen: "diary" })}>View journal</button>
        </div>
      )}
    </div>
  );
}

/* ─── ensinamentos page ─── */
const LESSON_IMAGES = [
  "/mentor/teaching-hero.png",
  "/mentor/figure-meditate.png",
  "/mentor/teaching-hero.png",
  "/mentor/figure-meditate.png",
  "/mentor/teaching-hero.png",
];

/* ══════════════════════════════════════════
   CONVERSA — landing + sessões + chat ativo
══════════════════════════════════════════ */
const CONVERSA_CONFIG_KEY   = "mentor-v4-conversa-config";
const CONVERSA_SESSIONS_KEY = "mentor-v4-conversa-sessions";

type ConversaSessionStored = {
  id: string; number: number; date: string; topic?: string;
  transcript: { source: "ai" | "user"; text: string }[];
};

function loadConversaSessions(): ConversaSessionStored[] {
  try { return JSON.parse(localStorage.getItem(CONVERSA_SESSIONS_KEY) ?? "[]"); } catch { return []; }
}

function deriveSessionTopic(transcript: { source: "ai" | "user"; text: string }[]): string {
  const userMsgs = transcript.filter(t => t.source === "user").slice(0, 3);
  const combined = userMsgs.map(m => m.text.trim()).join(" · ");
  return combined.length > 65 ? combined.slice(0, 62) + "…" : combined;
}

function saveConversaSession(transcript: { source: "ai" | "user"; text: string }[]) {
  // não salva se o usuário não respondeu nada
  if (!transcript.some(t => t.source === "user")) return null;

  const sessions = loadConversaSessions();
  const topic = deriveSessionTopic(transcript);
  const next: ConversaSessionStored = {
    id: `cs_${Date.now()}`,
    number: sessions.length + 1,
    date: new Date().toISOString(),
    topic,
    transcript,
  };
  localStorage.setItem(CONVERSA_SESSIONS_KEY, JSON.stringify([next, ...sessions]));
  // salva no Supabase (fire-and-forget)
  supabase.from("conversa_sessions").insert({
    id: next.id,
    user_id: "joao",
    number: next.number,
    created_at: next.date,
    transcript: next.transcript,
  }).then(({ error }) => { if (error) console.error("[conversa] save:", error.message); });
  return next;
}

/* ── Landing ── */
function ConversaPage({ go }: { go: (p: Partial<AppState>) => void }) {
  const [sessions, setSessions] = useState<ConversaSessionStored[]>([]);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => { setSessions(loadConversaSessions()); }, []);

  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    const dow = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()];
    const month = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()];
    return `${dow} · ${d.getDate()} ${month}`;
  };

  return (
    <div className="screen" style={{ background: "#ede9f8", display: "flex", flexDirection: "column" }}>
      <div className="h-session" style={{ flexShrink: 0 }}>
        <button className="iconbtn" onClick={() => go({ screen: "home" })} aria-label="Back">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none"><path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="title">Reflection</div>
        <div style={{ width: 46 }} />
      </div>

      <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
      {/* hero */}
      <div onClick={() => go({ screen: "conversa_active" })}
        style={{ borderRadius: 20, overflow: "hidden", position: "relative", height: 150, minHeight: 150, flexShrink: 0, cursor: "pointer", marginBottom: 24 }}>
        <img src="/mentor/conversa-hero.jpg" alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 30%" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(135deg, rgba(15,12,22,.55) 0%, rgba(15,12,22,.1) 100%)" }} />
        <div style={{ position: "absolute", bottom: 16, left: 18 }}>
          <div style={{ fontSize: 24, fontWeight: 700, color: "#fff", marginBottom: 10 }}>Reflection</div>
          <button className="pill-sm dark" onClick={e => { e.stopPropagation(); go({ screen: "conversa_active" }); }}>Start</button>
        </div>
      </div>

      {sessions.length > 0 && (
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", color: "#9c8fc8", textTransform: "uppercase", marginBottom: 10 }}>Past sessions</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {sessions.map(s => (
              <div key={s.id}>
                <div onClick={() => setSelected(selected === s.id ? null : s.id)}
                  style={{ background: "#fff", borderRadius: 16, display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", cursor: "pointer" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", flexShrink: 0, background: "#c084fc", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <span style={{ fontSize: 9, fontWeight: 700, color: "#fff" }}>{s.number}</span>
                  </div>
                  <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: "#1a1520" }}>Session {s.number} · {fmtDate(s.date)}</span>
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none"
                    style={{ transform: selected === s.id ? "rotate(90deg)" : "none", transition: "transform .2s" }}>
                    <path d="M7.5 3l7 7-7 7" stroke="#9c8fc8" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                {selected === s.id && (
                  <div style={{ background: "#f7f4ff", borderRadius: "0 0 16px 16px", padding: "12px 16px", display: "flex", flexDirection: "column", gap: 8, marginTop: -4 }}>
                    {s.transcript.slice(0, 10).map((t, i) => (
                      <div key={i} style={{
                        alignSelf: t.source === "user" ? "flex-end" : "flex-start",
                        maxWidth: "85%", padding: "7px 11px", borderRadius: 12,
                        background: t.source === "user" ? "#e8e2f5" : "#fff",
                        fontSize: 12, color: "#3a3547", lineHeight: 1.5,
                      }}>{t.text}</div>
                    ))}
                    {s.transcript.length > 10 && <div style={{ fontSize: 11, color: "#9c8fc8", textAlign: "center" }}>+{s.transcript.length - 10} messages</div>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {sessions.length === 0 && (
        <div style={{ textAlign: "center", color: "#c4bddc", fontSize: 13, marginTop: 40 }}>No sessions yet.</div>
      )}
      </div>{/* end scroll wrapper */}
    </div>
  );
}

/* ── Chat do Diário (continuar conversa) ── */
function DiaryChatPage({ go }: { go: (p: Partial<AppState>) => void }) {
  type Msg = { role: "user" | "assistant"; content: string };
  type ChatState = "idle" | "listening" | "thinking" | "speaking";

  const ctx = (() => {
    try { return JSON.parse(localStorage.getItem(DIARY_CHAT_CTX_KEY) ?? "{}") as { transcript?: string; question?: string; date?: string }; }
    catch { return {}; }
  })();

  const systemPrompt = [
    `You are a personal development mentor. The user wrote in their journal (${ctx.date ?? "recently"}):`,
    ctx.question ? `Question: "${ctx.question}"` : "",
    `Answer: "${ctx.transcript ?? ""}"`,
    "",
    "Based on this context, continue the conversation in an empathetic and present way. Ask questions that deepen what was said. Maximum 3 sentences per response.",
  ].filter(Boolean).join("\n");

  const [messages, setMessages] = useState<Msg[]>([]);
  const [chatState, setChatState] = useState<ChatState>("idle");
  const [interimText, setInterimText] = useState("");
  const [inputText, setInputText] = useState("");
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const sendOnStopRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, interimText]);
  useEffect(() => () => { audioEl?.pause(); recRef.current?.stop(); }, [audioEl]);

  const playTts = async (text: string) => {
    setChatState("speaking");
    try {
      const res = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, voice: "male", speed: 0.9 }) });
      if (!res.ok) return;
      const { audioBase64 } = await res.json();
      const blob = await (await fetch(`data:audio/mpeg;base64,${audioBase64}`)).blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      setAudioEl(audio);
      await new Promise<void>(resolve => {
        audio.onended = () => { URL.revokeObjectURL(url); resolve(); };
        audio.onerror = () => { URL.revokeObjectURL(url); resolve(); };
        audio.play().catch(() => resolve());
      });
    } catch { /* sem voz */ } finally { setChatState("idle"); setAudioEl(null); }
  };

  const sendMessage = async (userText: string) => {
    const trimmed = userText.trim();
    if (!trimmed) return;
    setInterimText(""); setInputText("");
    const newMessages: Msg[] = [...messages, { role: "user", content: trimmed }];
    setMessages(newMessages);
    setChatState("thinking");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages, user_id: "joao", useBook: true, systemPrompt }),
      });
      const data = await res.json();
      const aiText: string = data.text ?? "...";
      await playTts(aiText);
      setMessages(prev => [...prev, { role: "assistant", content: aiText }]);
    } catch { setChatState("idle"); }
  };

  const toggleMic = () => {
    if (chatState === "listening") { sendOnStopRef.current = true; recRef.current?.stop(); return; }
    if (chatState !== "idle") return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) { inputRef.current?.focus(); return; }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec: any = new SR();
    rec.lang = "pt-BR"; rec.continuous = true; rec.interimResults = true;
    let accumulated = "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (e: any) => {
      accumulated = Array.from({ length: e.results.length }, (_: unknown, i: number) => e.results[i][0].transcript).join(" ").trim();
      const norm = accumulated.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      if (norm.includes("pronto")) { sendOnStopRef.current = true; rec.stop(); return; }
      setInterimText(accumulated);
    };
    rec.onend = () => {
      recRef.current = null; setChatState("idle"); setInterimText("");
      if (sendOnStopRef.current && accumulated.trim()) {
        const clean = accumulated.replace(/\bpronto\b/gi, "").trim();
        if (clean) sendMessage(clean);
      }
      sendOnStopRef.current = false;
    };
    rec.onerror = () => { recRef.current = null; setChatState("idle"); setInterimText(""); sendOnStopRef.current = false; };
    sendOnStopRef.current = false;
    rec.start(); setChatState("listening");
    recRef.current = { stop: () => rec.stop() };
  };

  return (
    <div className="screen" style={{ background: "#f0ecfb", display: "flex", flexDirection: "column" }}>
      <div className="h-session">
        <button className="iconbtn" onClick={() => { audioEl?.pause(); recRef.current?.stop(); go({ screen: "diary_day" }); }} aria-label="Voltar">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none"><path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="title">{ctx.date ? ctx.date.split(" · ").slice(1).join(" ") || "Journal" : "Journal"}</div>
        <div style={{ width: 46 }} />
      </div>

      {/* contexto do diário */}
      {ctx.transcript && (
        <div style={{ margin: "0 0 8px", padding: "10px 16px", background: "#ede9f8", borderRadius: 14, fontSize: 12, color: "#7c5cbf", lineHeight: 1.6, flexShrink: 0 }}>
          <span style={{ fontWeight: 700 }}>Entry: </span>{ctx.transcript.slice(0, 120)}{ctx.transcript.length > 120 ? "…" : ""}
        </div>
      )}

      {/* mensagens */}
      <div style={{ flex: 1, overflowY: "auto", padding: "12px 0 0", display: "flex", flexDirection: "column", gap: 10 }}>
        {messages.length === 0 && chatState === "idle" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, opacity: 0.5 }}>
            <div style={{ fontSize: 28 }}>📓</div>
            <div style={{ fontSize: 13, color: "#7c6fa8", textAlign: "center", lineHeight: 1.6 }}>Press the microphone to continue</div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} style={{
            alignSelf: m.role === "user" ? "flex-end" : "flex-start",
            maxWidth: "82%", padding: "10px 14px",
            borderRadius: m.role === "user" ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
            background: m.role === "user" ? "#7c3aed" : "#fff",
            color: m.role === "user" ? "#fff" : "#2d1a5e",
            fontSize: 14, lineHeight: 1.55, boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
          }}>{m.content}</div>
        ))}
        {interimText && (
          <div style={{ alignSelf: "flex-end", maxWidth: "82%", padding: "10px 14px", borderRadius: "18px 18px 4px 18px", background: "#a78bfa", color: "#fff", fontSize: 14, lineHeight: 1.55, opacity: 0.7 }}>{interimText}</div>
        )}
        {chatState === "thinking" && (
          <div style={{ alignSelf: "flex-start", padding: "12px 16px", borderRadius: "18px 18px 18px 4px", background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,0.08)", display: "flex", gap: 5, alignItems: "center" }}>
            {[0,1,2].map(i => <div key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: "#c4b5f4", animation: "chatDot 1.2s ease-in-out infinite", animationDelay: `${i * 0.2}s` }} />)}
          </div>
        )}
        {chatState === "speaking" && (
          <div style={{ alignSelf: "flex-start", padding: "14px 18px", borderRadius: "18px 18px 18px 4px", background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,0.08)", display: "flex", alignItems: "center", gap: 4, height: 52 }}>
            {[1,2,3,4,5].map(i => <div key={i} style={{ width: 3, borderRadius: 2, background: "#a78bfa", height: `${10 + i * 5}px`, animation: "voiceBar 0.8s ease-in-out infinite alternate", animationDelay: `${i * 0.12}s` }} />)}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* input */}
      <div style={{ padding: "12px 16px 20px", display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
        <input ref={inputRef} value={inputText} onChange={e => setInputText(e.target.value)}
          onKeyDown={e => e.key === "Enter" && !e.shiftKey && sendMessage(inputText)}
          placeholder="Write here..." disabled={chatState !== "idle"}
          style={{ flex: 1, padding: "11px 16px", borderRadius: 22, border: "1.5px solid #d8d0f0", background: "#fff", fontSize: 14, color: "#2d1a5e", outline: "none" }} />
        {inputText.trim() && chatState === "idle"
          ? <button onClick={() => sendMessage(inputText)} style={{ width: 44, height: 44, borderRadius: "50%", background: "#7c3aed", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M3 10l14-7-7 14-2-5-5-2z" fill="#fff" /></svg>
            </button>
          : <button onClick={toggleMic} disabled={chatState === "thinking" || chatState === "speaking"}
              style={{ width: 44, height: 44, borderRadius: "50%", border: "none", cursor: chatState === "thinking" || chatState === "speaking" ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", background: chatState === "listening" ? "#7c3aed" : "#ede9f8" }}>
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                <rect x="7" y="2" width="6" height="10" rx="3" fill={chatState === "listening" ? "#fff" : "#7c3aed"} />
                <path d="M4 10a6 6 0 0012 0" stroke={chatState === "listening" ? "#fff" : "#7c3aed"} strokeWidth="1.8" strokeLinecap="round" fill="none"/>
                <line x1="10" y1="16" x2="10" y2="19" stroke={chatState === "listening" ? "#fff" : "#7c3aed"} strokeWidth="1.8" strokeLinecap="round"/>
              </svg>
            </button>
        }
      </div>
    </div>
  );
}

/* ── Chat ativo ── */
function ConversaActivePage({ go }: { go: (p: Partial<AppState>) => void }) {
  type Msg = { role: "user" | "assistant"; content: string };
  type ChatState = "idle" | "listening" | "thinking" | "speaking";

  const [messages, setMessages] = useState<Msg[]>([]);
  const [chatState, setChatState] = useState<ChatState>("idle");
  const [interimText, setInterimText] = useState("");
  const [inputText, setInputText] = useState("");
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const sendOnStopRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, interimText]);

  // para o áudio se o usuário sair
  useEffect(() => () => { audioEl?.pause(); recRef.current?.stop(); }, [audioEl]);

  // mensagem inicial do mentor ao entrar no chat
  useEffect(() => {
    try {
      const cfg = JSON.parse(localStorage.getItem(CONVERSA_CONFIG_KEY) ?? "{}");
      const first: string = interpolate(cfg.firstMessage?.trim() ?? "");
      if (!first) return;
      // fala primeiro, mostra texto só depois
      setChatState("speaking");
      fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: first, voice: "male", speed: 0.9 }),
      })
        .then(r => r.ok ? r.json() : null)
        .then(async data => {
          if (!data?.audioBase64) { setMessages([{ role: "assistant", content: first }]); return; }
          const blob = await (await fetch(`data:audio/mpeg;base64,${data.audioBase64}`)).blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          setAudioEl(audio);
          audio.onended = () => { URL.revokeObjectURL(url); setChatState("idle"); setAudioEl(null); setMessages([{ role: "assistant", content: first }]); };
          audio.onerror = () => { URL.revokeObjectURL(url); setChatState("idle"); setAudioEl(null); setMessages([{ role: "assistant", content: first }]); };
          audio.play().catch(() => { setChatState("idle"); setAudioEl(null); setMessages([{ role: "assistant", content: first }]); });
        })
        .catch(() => { setChatState("idle"); setMessages([{ role: "assistant", content: first }]); });
    } catch { /* localStorage indisponível */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // no chat o livro é sempre ativo — RAG busca trechos relevantes por mensagem
  const getUseBook = () => true;

  const playTts = async (text: string): Promise<void> => {
    setChatState("speaking");
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice: "male", speed: 0.9 }),
      });
      if (!res.ok) return;
      const { audioBase64 } = await res.json();
      const blob = await (await fetch(`data:audio/mpeg;base64,${audioBase64}`)).blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      setAudioEl(audio);
      await new Promise<void>(resolve => {
        audio.onended = () => { URL.revokeObjectURL(url); resolve(); };
        audio.onerror = () => { URL.revokeObjectURL(url); resolve(); };
        audio.play().catch(() => resolve());
      });
    } catch { /* sem voz */ } finally {
      setChatState("idle");
      setAudioEl(null);
    }
  };

  const sendMessage = async (userText: string) => {
    const trimmed = userText.trim();
    if (!trimmed) return;
    setInterimText("");
    setInputText("");

    const newMessages: Msg[] = [...messages, { role: "user", content: trimmed }];
    setMessages(newMessages);
    setChatState("thinking");

    try {
      const recentSessions = loadConversaSessions().slice(0, 10);
      const conversaCfg = JSON.parse(localStorage.getItem(CONVERSA_CONFIG_KEY) ?? "{}") as { systemPrompt?: string; model?: string };
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages, user_id: "joao", useBook: getUseBook(), systemPrompt: conversaCfg.systemPrompt, model: conversaCfg.model, recentSessions }),
      });
      const data = await res.json();
      const aiText: string = data.text ?? "...";
      // fala primeiro, só exibe o texto depois que o áudio terminar
      await playTts(aiText);
      setMessages(prev => [...prev, { role: "assistant", content: aiText }]);
    } catch {
      setChatState("idle");
    }
  };

  const toggleMic = () => {
    if (chatState === "listening") {
      // usuário clicou para parar → envia
      sendOnStopRef.current = true;
      recRef.current?.stop();
      return;
    }
    if (chatState !== "idle") return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) { inputRef.current?.focus(); return; }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec: any = new SR();
    rec.lang = "pt-BR";
    rec.continuous = true;   // não para sozinho no silêncio
    rec.interimResults = true;

    let accumulated = "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (e: any) => {
      accumulated = Array.from({ length: e.results.length }, (_: unknown, i: number) => e.results[i][0].transcript).join(" ").trim();
      const norm = accumulated.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      if (norm.includes("pronto")) {
        sendOnStopRef.current = true;
        rec.stop();
        return;
      }
      setInterimText(accumulated);
    };
    rec.onend = () => {
      recRef.current = null;
      setChatState("idle");
      setInterimText("");
      if (sendOnStopRef.current && accumulated.trim()) {
        const clean = accumulated.replace(/\bpronto\b/gi, "").trim();
        if (clean) sendMessage(clean);
      }
      sendOnStopRef.current = false;
    };
    rec.onerror = () => { recRef.current = null; setChatState("idle"); setInterimText(""); sendOnStopRef.current = false; };

    sendOnStopRef.current = false;
    rec.start();
    setChatState("listening");
    recRef.current = { stop: () => rec.stop() };
  };

  const handleSend = () => {
    if (chatState === "listening") { recRef.current?.stop(); return; }
    if (inputText.trim()) sendMessage(inputText);
  };

  const handleSave = () => {
    if (messages.length > 0) {
      saveConversaSession(messages.map(m => ({ source: m.role === "user" ? "user" : "ai" as "user" | "ai", text: m.content })));
    }
    audioEl?.pause();
    recRef.current?.stop();
    go({ screen: "home" });
  };

  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    const dow = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()];
    const month = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()];
    return `${dow} · ${d.getDate()} ${month}`;
  };

  const loadSessionIntoChat = (s: ConversaSessionStored) => {
    setMessages(s.transcript.map(t => ({
      role: (t.source === "user" ? "user" : "assistant") as "user" | "assistant",
      content: t.text,
    })));
    setShowHistory(false);
  };

  // overlay: lista de sessões passadas
  if (showHistory) {
    const sessions = loadConversaSessions();
    return (
      <div className="screen" style={{ background: "#ede9f8", display: "flex", flexDirection: "column" }}>
        <div className="h-session">
          <button className="iconbtn" onClick={() => setShowHistory(false)} aria-label="Voltar">
            <svg width="17" height="17" viewBox="0 0 20 20" fill="none"><path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <div className="title">History</div>
          <div style={{ width: 46 }} />
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "4px 0 24px", display: "flex", flexDirection: "column", gap: 8 }}>
          {sessions.length === 0 && (
            <div style={{ textAlign: "center", color: "#c4bddc", fontSize: 13, marginTop: 40 }}>No sessions yet.</div>
          )}
          {sessions.map(s => (
            <button key={s.id} onClick={() => loadSessionIntoChat(s)}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", background: "#fff", borderRadius: 16, border: "none", cursor: "pointer", width: "100%", fontFamily: "inherit", textAlign: "left" }}>
              <div style={{ width: 30, height: 30, borderRadius: "50%", flexShrink: 0, background: "#c084fc", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#fff" }}>{s.number}</span>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: "#1a1520", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {s.topic || `Session ${s.number}`}
                </div>
                <div style={{ fontSize: 11, color: "#9c8fc8", marginTop: 2 }}>{fmtDate(s.date)}</div>
              </div>
              <svg width="9" height="14" viewBox="0 0 9 14" fill="none" style={{ flexShrink: 0 }}>
                <path d="M1.5 1.5L7.5 7L1.5 12.5" stroke="#c4bddc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="screen" style={{ background: "#f0ecfb", display: "flex", flexDirection: "column" }}>
      {/* header */}
      <div className="h-session">
        <button className="iconbtn" onClick={handleSave} aria-label="Voltar">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none">
            <path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="title">Reflection</div>
        <button className="iconbtn" onClick={() => setShowHistory(true)} aria-label="History">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none">
            <circle cx="10" cy="10" r="7.5" stroke="#3a3547" strokeWidth="1.9" />
            <path d="M10 6.5V10.5L12.5 12.5" stroke="#3a3547" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M4.5 4L3 2.5M3 4.5L4.5 3" stroke="#3a3547" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* área de mensagens */}
      <div style={{ flex: 1, overflowY: "auto", padding: "12px 0 0", display: "flex", flexDirection: "column", gap: 10 }}>
        {messages.length === 0 && chatState === "idle" && (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, opacity: 0.5 }}>
            <div style={{ fontSize: 32 }}>🕊️</div>
            <div style={{ fontSize: 13, color: "#7c6fa8", textAlign: "center", lineHeight: 1.6 }}>Press the microphone and speak with the mentor</div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} style={{
            alignSelf: m.role === "user" ? "flex-end" : "flex-start",
            maxWidth: "82%",
            padding: "10px 14px",
            borderRadius: m.role === "user" ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
            background: m.role === "user" ? "#7c3aed" : "#fff",
            color: m.role === "user" ? "#fff" : "#2d1a5e",
            fontSize: 14, lineHeight: 1.55,
            boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
          }}>
            {interpolate(m.content)}
          </div>
        ))}

        {/* interim (usuário falando) */}
        {interimText && (
          <div style={{
            alignSelf: "flex-end", maxWidth: "82%", padding: "10px 14px",
            borderRadius: "18px 18px 4px 18px",
            background: "#a78bfa", color: "#fff",
            fontSize: 14, lineHeight: 1.55, opacity: 0.7,
          }}>
            {interimText}
          </div>
        )}

        {/* thinking */}
        {chatState === "thinking" && (
          <div style={{
            alignSelf: "flex-start", padding: "12px 16px", borderRadius: "18px 18px 18px 4px",
            background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
            display: "flex", gap: 5, alignItems: "center",
          }}>
            {[0, 1, 2].map(i => (
              <div key={i} style={{
                width: 7, height: 7, borderRadius: "50%", background: "#c4b5f4",
                animation: "chatDot 1.2s ease-in-out infinite",
                animationDelay: `${i * 0.2}s`,
              }} />
            ))}
          </div>
        )}

        {/* speaking indicator — barras de voz animadas */}
        {chatState === "speaking" && (
          <div style={{
            alignSelf: "flex-start", padding: "14px 18px",
            borderRadius: "18px 18px 18px 4px",
            background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,0.08)",
            display: "flex", alignItems: "center", gap: 4,
            height: 52,
          }}>
            {[1, 2, 3, 4, 5].map(i => (
              <div key={i} style={{
                width: 3, borderRadius: 2, background: "#a78bfa",
                animation: "voiceBar 0.9s ease-in-out infinite",
                animationDelay: `${(i - 1) * 0.12}s`,
                alignSelf: "center",
              }} />
            ))}
          </div>
        )}

        <div ref={messagesEndRef} style={{ height: 8 }} />
      </div>

      {/* input bar */}
      {chatState === "listening" && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, paddingBottom: 6 }}>
          <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#4ade80", animation: "micPulse 1.2s ease-in-out infinite" }} />
          <span style={{ fontSize: 12, color: "#6a6078" }}>
            Recording… say <strong style={{ color: "#3a3547" }}>"pronto"</strong> or click the button to stop.
          </span>
        </div>
      )}

      <div style={{
        padding: "12px 0 0", background: "#f0ecfb",
        borderTop: "1px solid rgba(167,139,250,0.15)",
        display: "flex", alignItems: "center", gap: 10,
      }}>
        {/* texto (secundário) */}
        <input
          ref={inputRef}
          value={inputText}
          onChange={e => setInputText(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          placeholder="or write here…"
          disabled={chatState === "listening" || chatState === "thinking" || chatState === "speaking"}
          style={{
            flex: 1, background: "#fff", border: "1.5px solid #e2d9f3",
            borderRadius: 24, padding: "10px 16px", fontSize: 14,
            color: "#2d1a5e", outline: "none", fontFamily: "inherit",
            opacity: chatState === "thinking" || chatState === "speaking" ? 0.5 : 1,
          }}
        />

        {/* botão enviar texto (aparece só se tiver texto) */}
        {inputText.trim() && chatState === "idle" && (
          <button onClick={handleSend} style={{
            width: 44, height: 44, borderRadius: "50%", border: "none",
            background: "#7c3aed", color: "#fff", cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
          }}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
              <path d="M3 10l14-7-7 14V10H3z" fill="#fff" />
            </svg>
          </button>
        )}

        {/* mic (primário) */}
        {(!inputText.trim() || chatState === "listening") && (
          <button
            onClick={toggleMic}
            disabled={chatState === "thinking" || chatState === "speaking"}
            style={{
              width: 52, height: 52, borderRadius: "50%", border: "none",
              background: chatState === "listening" ? "#ef4444" : "#7c3aed",
              color: "#fff", cursor: chatState === "thinking" || chatState === "speaking" ? "not-allowed" : "pointer",
              display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
              boxShadow: chatState === "listening" ? "0 0 0 8px rgba(239,68,68,0.2)" : "0 2px 12px rgba(124,58,237,0.35)",
              transition: "all .2s",
              animation: chatState === "listening" ? "micPulse 1.2s ease-in-out infinite" : "none",
              opacity: chatState === "thinking" || chatState === "speaking" ? 0.4 : 1,
            }}
          >
            {chatState === "listening"
              ? <svg width="18" height="18" viewBox="0 0 20 20" fill="none"><rect x="4" y="4" width="12" height="12" rx="2" fill="#fff" /></svg>
              : <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 1a4 4 0 0 1 4 4v7a4 4 0 0 1-8 0V5a4 4 0 0 1 4-4z" fill="#fff"/><path d="M19 11a7 7 0 0 1-14 0" stroke="#fff" strokeWidth="2" strokeLinecap="round"/><line x1="12" y1="18" x2="12" y2="22" stroke="#fff" strokeWidth="2" strokeLinecap="round"/></svg>
            }
          </button>
        )}
      </div>

      <style>{`
        @keyframes chatDot {
          0%, 80%, 100% { transform: scale(0.7); opacity: 0.4; }
          40% { transform: scale(1); opacity: 1; }
        }
        @keyframes micPulse {
          0%, 100% { box-shadow: 0 0 0 8px rgba(239,68,68,0.2); }
          50% { box-shadow: 0 0 0 14px rgba(239,68,68,0.1); }
        }
        @keyframes voiceBar {
          0%, 100% { height: 6px; opacity: 0.4; }
          50% { height: 22px; opacity: 1; }
        }
      `}</style>
    </div>
  );
}


/* ─── Chat 2 — conversa por voz, estilo sessão ─── */
function Chat2Page({ go }: { go: (p: Partial<AppState>) => void }) {
  type Msg = { role: "user" | "assistant"; content: string };
  type C2State = "loading" | "speaking" | "recording";

  const [state, setState]           = useState<C2State>("loading");
  const [currentText, setCurrentText] = useState("");
  const [sentences, setSentences]   = useState<string[]>([]);
  const [revealedCount, setRevealed] = useState(0);
  const [liveText, setLiveText]     = useState("");

  const audioRef    = useRef<HTMLAudioElement | null>(null);
  const recAbortRef = useRef<(() => void) | null>(null);
  const recSendRef  = useRef<(() => void) | null>(null);
  const msgsRef     = useRef<Msg[]>([]);
  const timersRef   = useRef<ReturnType<typeof setTimeout>[]>([]);
  const activeRef   = useRef(true);
  const initRef     = useRef(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const clearTimers = () => { timersRef.current.forEach(clearTimeout); timersRef.current = []; };

  const splitSentences = (text: string): string[] =>
    text.split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);

  const sysPrompt = (): string => {
    try {
      const cfg = JSON.parse(localStorage.getItem(CONVERSA_CONFIG_KEY) ?? "{}");
      return ((cfg.systemPrompt ?? "") as string) +
        "\n\nRULES: ALWAYS end with a reflective question. Write at least 3 sentences per response. Do not use markdown. Never repeat greetings that have already appeared. Continue the conversation naturally.";
    } catch { return ""; }
  };

  const playTtsWithReveal = async (text: string): Promise<void> => {
    if (!activeRef.current) return;
    clearTimers();
    setSentences([]);
    setRevealed(0);
    const cfg = getSettings();
    try {
      const { blob, wordTimings } = await fetchTtsWithCache(text, {
        voice: "male", speed: 0.8,
        stability:    cfg.voiceStability    ?? 0.70,
        similarity:   cfg.voiceSimilarity   ?? 0.75,
        speakerBoost: cfg.voiceSpeakerBoost ?? true,
      });
      if (!activeRef.current) return;
      const sents = splitSentences(text);
      setSentences(sents);
      let wordIdx = 0;
      sents.forEach((sent, sIdx) => {
        const wc = sent.split(/\s+/).filter(Boolean).length;
        const lastIdx = Math.min(wordIdx + wc - 1, wordTimings.length - 1);
        const delay = wordTimings[lastIdx]?.startMs ?? 0;
        timersRef.current.push(
          setTimeout(() => { if (activeRef.current) setRevealed(prev => Math.max(prev, sIdx + 1)); }, delay)
        );
        wordIdx += wc;
      });
      await new Promise<void>(resolve => {
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        const done = () => {
          URL.revokeObjectURL(url); audioRef.current = null;
          if (activeRef.current) setRevealed(sents.length);
          resolve();
        };
        audio.onended = done; audio.onerror = done;
        audio.play().catch(done);
      });
    } catch { /* falha silenciosa — startRecording chamado pelo caller */ }
  };

  const startRecording = () => {
    if (!activeRef.current) return;
    setState("recording");
    setLiveText("");
    let acc = ""; let triggered = false;

    const triggerWith = (text: string) => {
      if (triggered || !activeRef.current) return;
      triggered = true;
      recAbortRef.current = null; recSendRef.current = null;
      setLiveText("");
      const clean = text.replace(/\bpronto\b/gi, "").trim();
      const msgs = clean
        ? [...msgsRef.current, { role: "user" as const, content: clean }]
        : msgsRef.current;
      callAI(msgs);
    };

    recAbortRef.current = () => { triggered = true; setLiveText(""); };
    recSendRef.current  = () => triggerWith(acc);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (SR) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec: any = new SR();
      rec.lang = "pt-BR"; rec.continuous = true; rec.interimResults = true;
      // baseAcc preserves text across automatic restarts (iOS stops recognition after silence)
      let baseAcc = "";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (e: any) => {
        let finalAcc = "";
        for (let i = 0; i < e.results.length; i++) {
          if (e.results[i].isFinal) finalAcc += e.results[i][0].transcript + " ";
        }
        const lastResult = e.results[e.results.length - 1];
        const interim = lastResult?.isFinal ? "" : (lastResult?.[0]?.transcript ?? "");
        const sessionText = (finalAcc + interim).trim();
        acc = baseAcc ? (baseAcc + " " + sessionText).trim() : sessionText;
        setLiveText(acc.replace(/\bpronto\b/gi, "").trim());
        const norm = acc.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
        if (norm.includes("pronto")) { try { rec.stop(); } catch {} triggerWith(acc); }
      };
      let pendingSend = false;
      let pendingSnap = "";
      rec.onend = () => {
        if (pendingSend) {
          pendingSend = false;
          triggerWith(acc.length >= pendingSnap.length ? acc : pendingSnap);
          return;
        }
        // iOS stops recognition silently after a few seconds of silence — restart automatically.
        // Save current acc so the next session appends to it instead of overwriting.
        if (!triggered && activeRef.current) {
          baseAcc = acc;
          try { rec.start(); } catch {}
        }
      };
      rec.onerror = (e: Event & { error?: string }) => {
        if ((e as { error?: string }).error === "aborted") return;
        if (pendingSend) { pendingSend = false; triggerWith(pendingSnap); return; }
        if (!triggered && activeRef.current) {
          baseAcc = acc;
          try { rec.start(); } catch {}
        }
      };
      try { rec.start(); } catch {}
      recAbortRef.current = () => { triggered = true; setLiveText(""); try { rec.stop(); } catch {} };
      recSendRef.current = () => {
        pendingSnap = acc;
        pendingSend = true;
        try { rec.stop(); } catch {}
        setTimeout(() => { if (pendingSend) { pendingSend = false; triggerWith(pendingSnap); } }, 800);
      };
    }
  };

  const callAI = async (msgs: Msg[]) => {
    if (!activeRef.current) return;
    msgsRef.current = msgs;
    setState("loading");
    try {
      const res = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: msgs, user_id: "joao", useBook: true, systemPrompt: sysPrompt(), recentSessions: loadConversaSessions().slice(0, 5) }),
      });
      if (!activeRef.current) return;
      const { text: aiText = "" } = await res.json();
      if (!aiText) { if (activeRef.current) startRecording(); return; }
      const displayed = interpolate(aiText);
      msgsRef.current = [...msgs, { role: "assistant", content: displayed }];
      setCurrentText(displayed);
      setState("speaking");
      await playTtsWithReveal(displayed);
      if (activeRef.current) startRecording();
    } catch { if (activeRef.current) startRecording(); }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    try {
      const cfg = JSON.parse(localStorage.getItem(CONVERSA_CONFIG_KEY) ?? "{}");
      const first = interpolate(cfg.firstMessage?.trim() ?? "");
      if (first) {
        msgsRef.current = [{ role: "assistant", content: first }];
        setCurrentText(first);
        setState("speaking");
        playTtsWithReveal(first).then(() => { if (activeRef.current) startRecording(); });
      } else { callAI([]); }
    } catch { callAI([]); }
  }, []);

  useEffect(() => () => {
    activeRef.current = false;
    clearTimers();
    audioRef.current?.pause();
    recAbortRef.current?.(); // para rec sem enviar
  }, []);

  const handleBack = () => {
    activeRef.current = false;
    clearTimers(); audioRef.current?.pause();
    recAbortRef.current?.();
    const msgs = msgsRef.current;
    if (msgs.length > 0) {
      const transcript = msgs.map(m => ({ source: (m.role === "user" ? "user" : "ai") as "user" | "ai", text: m.content }));
      saveConversaSession(transcript);
      // Stage 1: compact → Stage 2: analyze → Stage 3: digest if enough data
      fetch("/api/compact-session", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: "joao", source: "chat2", transcript }),
      })
        .then(() => fetch("/api/analyze-entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: "joao" }) }))
        .then(r => r.json())
        .then((json: { count?: number }) => {
          if ((json.count ?? 0) >= 5) {
            fetch("/api/digest-profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: "joao" }) }).catch(() => {});
          }
        })
        .catch(() => {});
    }
    go({ screen: "home" });
  };

  // auto-scroll para o fim quando chega nova mensagem ou sentença
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [state, revealedCount]);

  const boldQuestion = (text: string): React.ReactNode => {
    const lastQ = text.lastIndexOf("?");
    if (lastQ === -1) return text;
    const before = text.slice(0, lastQ);
    const prevEnd = Math.max(
      before.lastIndexOf(". "),
      before.lastIndexOf("! "),
      before.lastIndexOf("? "),
    );
    if (prevEnd < 0) return <strong>{text}</strong>;
    const qStart = prevEnd + 2;
    return <>{text.slice(0, qStart)}<strong>{text.slice(qStart)}</strong></>;
  };

  // Chat log: todas as mensagens acumuladas
  const allMsgs = msgsRef.current;
  const lastAsstIdx = state === "speaking"
    ? allMsgs.map(m => m.role).lastIndexOf("assistant")
    : -1;

  const ChatLog = (
    <div style={{ flex: 1, background: "#fff", borderRadius: 20, padding: "14px 14px 10px", margin: "10px 0 0", overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
      {allMsgs.map((msg, i) => {
        const isUser = msg.role === "user";
        const isRevealingNow = i === lastAsstIdx;
        const bubbleText = isRevealingNow
          ? sentences.slice(0, revealedCount).join(" ")
          : msg.content;
        if (!bubbleText) return null;
        return (
          <div key={i} style={{ display: "flex", justifyContent: isUser ? "flex-end" : "flex-start" }}>
            <div style={{
              maxWidth: "82%", padding: "10px 14px", fontSize: 14, lineHeight: 1.65,
              borderRadius: isUser ? "16px 4px 16px 16px" : "4px 16px 16px 16px",
              background: isUser ? "#7c5abf" : "#f0edf8",
              color: isUser ? "#fff" : "#3a3547",
            }}>
              {isUser ? bubbleText : boldQuestion(bubbleText)}
            </div>
          </div>
        );
      })}
      {state === "loading" && (
        <div style={{ display: "flex", justifyContent: "flex-start" }}>
          <div style={{ padding: "10px 14px", borderRadius: "4px 16px 16px 16px", background: "#f0edf8", color: "#9c8fc8", fontSize: 14, fontWeight: 600 }}>
            ✦ Thinking…
          </div>
        </div>
      )}
      <div ref={scrollEndRef} />
    </div>
  );

  return (
    <div className="screen" style={{ background: "#ede9f8" }}>
      {/* header */}
      <div style={{ display: "flex", alignItems: "center", padding: "0 0 6px", flexShrink: 0 }}>
        <button onClick={handleBack} style={{ width: 40, height: 40, borderRadius: "50%", background: "#fff", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 8px -4px rgba(60,45,95,.15)" }}>
          <svg width="10" height="16" viewBox="0 0 10 16" fill="none"><path d="M8.5 1.5L2 8L8.5 14.5" stroke="#3a3547" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <span style={{ flex: 1, textAlign: "center", fontSize: 14, fontWeight: 600, color: "#b0a8c8", letterSpacing: "0.04em" }}>Chat 2</span>
        <div style={{ width: 40 }} />
      </div>

      {/* topo: varia por estado */}
      {state === "loading" && (
        <div style={{ marginTop: 8, flexShrink: 0 }}>
          <Figure shape="circle" wave={<Wave playing={false} variant="green" n={11} />} />
        </div>
      )}
      {state === "speaking" && (
        <div style={{ marginTop: 8, flexShrink: 0 }}>
          <Figure shape="circle" wave={<Wave playing variant="green" n={11} />} />
        </div>
      )}
      {state === "recording" && (
        <div style={{ flexShrink: 0 }}>
          <div style={{ textAlign: "center", fontSize: 12, fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", color: "#7c6fae", marginTop: 4 }}>
            Your turn, recording!
          </div>
          <RecWave />
          {liveText ? (
            <div style={{ fontSize: 14, color: "#3a3547", textAlign: "center", padding: "4px 20px 0", lineHeight: 1.5, minHeight: 22 }}>
              {liveText}
            </div>
          ) : (
            <div style={{ minHeight: 22 }} />
          )}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 2, fontSize: 13, color: "#9c94bc" }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#6abf69", display: "inline-block", flexShrink: 0 }} />
            Recording… say <b style={{ marginLeft: 4, color: "#3a3547" }}>&quot;pronto&quot;</b> to stop.
          </div>
        </div>
      )}

      {/* chat log — fixo nas 3 telas */}
      {ChatLog}

      {/* botão: varia por estado */}
      <div style={{ padding: "12px 0 0", flexShrink: 0 }}>
        {state === "loading" && (
          <div style={{ width: "100%", padding: "15px", borderRadius: 50, background: "#e8e4f4" }} />
        )}
        {state === "speaking" && (
          <button onClick={() => { clearTimers(); audioRef.current?.pause(); startRecording(); }}
            style={{ width: "100%", padding: "15px", borderRadius: 50, border: "none", background: "#3a3547", color: "#fff", fontSize: 15, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
            Skip
          </button>
        )}
        {state === "recording" && (
          <button onClick={() => recSendRef.current?.()}
            style={{ width: "100%", padding: "15px", borderRadius: 50, border: "none", background: "#6abf69", color: "#fff", fontSize: 15, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
            Done
          </button>
        )}
      </div>
    </div>
  );
}

function EnsinamentosPage({ go, onStartTeaching }: { go: (p: Partial<AppState>) => void; onStartTeaching: () => void }) {
  const lessons = loadLessons();
  const rawIdx = getCurrentLessonIdx();
  const currentIdx = rawIdx % lessons.length;
  const doneCount = rawIdx >= lessons.length ? lessons.length : currentIdx;
  const nextLesson = lessons[currentIdx];
  const currentLevel = nextLesson.level;
  const pts = rawIdx * 100;

  return (
    <div className="screen" style={{ background: "#ede9f8", overflowY: "auto", padding: 0 }}>
      {/* hero */}
      <div style={{ position: "relative", height: 280, flexShrink: 0 }}>
        <img src="/mentor/teaching-hero.png" alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 26%" }} />
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, rgba(15,12,22,.4) 0%, rgba(237,233,248,.0) 60%, rgba(237,233,248,1) 100%)" }} />
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, padding: "76px 24px 0" }}>
          <button className="iconbtn" onClick={() => go({ screen: "home" })} aria-label="Back">
            <svg width="17" height="17" viewBox="0 0 20 20" fill="none"><path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
        <div style={{ position: "absolute", bottom: 18, left: 20 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.18em", color: "rgba(255,255,255,.75)", textTransform: "uppercase", marginBottom: 4 }}>Session</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: "#fff", lineHeight: 1.1 }}>Teachings</div>
        </div>
      </div>

      {/* body */}
      <div style={{ padding: "0 24px 40px", display: "flex", flexDirection: "column", gap: 20 }}>
        {/* level card */}
        <div style={{ background: "#fff", borderRadius: 18, padding: "16px 18px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", color: "#9c8fc8", textTransform: "uppercase" }}>Level {currentLevel}</div>
              <div style={{ fontSize: 13, color: "#6a6078", marginTop: 3 }}>{doneCount} of {lessons.length} lessons completed</div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 5, background: "#f3f0fa", borderRadius: 20, padding: "5px 12px" }}>
              <svg width="13" height="13" viewBox="0 0 16 16" fill="#a78bfa"><polygon points="8,1 10.2,5.8 15.5,6.4 11.5,10.2 12.6,15.4 8,12.8 3.4,15.4 4.5,10.2 0.5,6.4 5.8,5.8" /></svg>
              <span style={{ fontSize: 13, fontWeight: 700, color: "#7c5cbf" }}>{pts} pts</span>
            </div>
          </div>
          <div style={{ height: 6, background: "#ede9f8", borderRadius: 3, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${(doneCount / lessons.length) * 100}%`, background: "linear-gradient(90deg, #a78bfa, #7c5cbf)", borderRadius: 3, transition: "width .4s ease" }} />
          </div>
        </div>

        {/* próxima lição */}
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", color: "#9c8fc8", textTransform: "uppercase", marginBottom: 10 }}>Next lesson</div>
          <div onClick={onStartTeaching} style={{ borderRadius: 16, overflow: "hidden", position: "relative", height: 120, cursor: "pointer" }}>
            <img src={LESSON_IMAGES[currentIdx] ?? "/mentor/teaching-hero.png"} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 30%" }} />
            <div style={{ position: "absolute", inset: 0, background: "linear-gradient(135deg, rgba(15,12,22,.65) 0%, rgba(15,12,22,.2) 100%)" }} />
            <div style={{ position: "absolute", bottom: 14, left: 16, right: 16 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "#fff", marginBottom: 4 }}>{nextLesson.title}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "rgba(255,255,255,.85)", fontWeight: 600 }}>
                <svg width="12" height="12" viewBox="0 0 16 16" fill="rgba(255,255,255,.9)"><polygon points="3,2 13,8 3,14" /></svg>
                Start now
              </div>
            </div>
          </div>
        </div>

        {/* todas as lições */}
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", color: "#9c8fc8", textTransform: "uppercase", marginBottom: 10 }}>All lessons</div>
          <div style={{ display: "flex", flexDirection: "column", background: "#fff", borderRadius: 18, overflow: "hidden" }}>
            {lessons.map((l: Lesson, i: number) => {
              const isDone = i < currentIdx;
              const isNext = i === currentIdx;
              const isLocked = i > currentIdx;
              return (
                <div key={l.id} onClick={isNext ? onStartTeaching : undefined}
                  style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderBottom: i < lessons.length - 1 ? "1px solid #f0ecfa" : "none", cursor: isNext ? "pointer" : "default", opacity: isLocked ? 0.45 : 1 }}>
                  {/* thumb */}
                  <div style={{ width: 48, height: 48, borderRadius: 12, overflow: "hidden", flexShrink: 0, position: "relative" }}>
                    <img src={LESSON_IMAGES[i] ?? "/mentor/teaching-hero.png"} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 26%", filter: isLocked ? "saturate(.2)" : "none" }} />
                  </div>
                  {/* info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "#1a1520", lineHeight: 1.3 }}>{l.title}</div>
                    <div style={{ fontSize: 11, color: "#9c8fc8", marginTop: 2 }}>
                      {isLocked ? `Locked · Level ${l.level}` : `Level ${l.level}`}
                      <span style={{ margin: "0 6px", color: "#d4cef0" }}>·</span>
                      <span style={{ background: "#f0ecfa", color: "#7c5cbf", borderRadius: 6, padding: "1px 7px", fontSize: 10, fontWeight: 700 }}>{l.tag}</span>
                    </div>
                  </div>
                  {/* status */}
                  <div style={{ flexShrink: 0 }}>
                    {isDone && (
                      <div style={{ width: 26, height: 26, borderRadius: "50%", background: "#6abf69", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.5 3.5L13 5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </div>
                    )}
                    {isNext && (
                      <div style={{ width: 26, height: 26, borderRadius: "50%", background: "#a78bfa", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <svg width="10" height="10" viewBox="0 0 16 16" fill="#fff"><polygon points="3,2 13,8 3,14" /></svg>
                      </div>
                    )}
                    {isLocked && (
                      <div style={{ width: 26, height: 26, borderRadius: "50%", border: "1.5px solid #d4cef0", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <svg width="10" height="12" viewBox="0 0 12 14" fill="none" stroke="#c4bddc" strokeWidth="1.5" strokeLinecap="round"><rect x="2" y="6" width="8" height="7" rx="2"/><path d="M4 6V4a2 2 0 114 0v2"/></svg>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── mini-sessão standalone de ensinamento ─── */
function TeachingSession({ go, onComplete }: {
  go: (p: Partial<AppState>) => void;
  onComplete: (transcript: string) => void;
}) {
  const lesson = getCurrentLesson(loadLessons());
  const [phase, setPhase] = useState<"mentor" | "user" | "done">("mentor");
  const [paused, setPaused] = useState(false);
  const [waveActive, setWaveActive] = useState(false);
  const transcriptRef = useRef<string>("");
  const question = lesson.reflexao.replace(/<[^>]+>/g, "").trim();

  // speech recognition
  const finishTurnRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (phase !== "user") return;
    const plim = new Audio("/mentor/plim.mov");
    plim.volume = 0.7;
    plim.play().catch(() => {});
  }, [phase]);

  useEffect(() => {
    if (phase !== "user") return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SR = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SR) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rec: any = new SR();
    rec.lang = "pt-BR"; rec.continuous = true; rec.interimResults = true;
    let triggered = false;
    rec.onresult = (e: { results: { [key: number]: { [key: number]: { transcript: string } } } & { length: number } }) => {
      if (triggered) return;
      const full = Array.from({ length: e.results.length }, (_, i) => e.results[i][0].transcript).join(" ").trim();
      transcriptRef.current = full;
      const norm = full.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
      if (norm.includes("pronto")) { triggered = true; rec.stop(); finishTurnRef.current(); }
    };
    rec.onerror = () => {};
    rec.start();
    return () => { rec.stop(); };
  }, [phase]);

  const finish = () => { setPhase("done"); onComplete(transcriptRef.current); };
  finishTurnRef.current = finish;

  return (
    <div className="screen">
      <div className="h-session">
        <button className="iconbtn" onClick={() => go({ screen: "teachings" })} aria-label="Back">
          <svg width="17" height="17" viewBox="0 0 20 20" fill="none"><path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="title">Teaching</div>
        <div style={{ width: 38 }} />
      </div>

      {/* nome da lição */}
      <div style={{ textAlign: "center", fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#f472b6", textTransform: "uppercase", marginTop: 10, marginBottom: -4 }}>
        📖 {lesson.title}
      </div>

      {phase === "mentor" && (
        <>
          <div style={{ marginTop: 14, flexShrink: 0 }}>
            <Figure shape="oval" wave={<Wave playing={!paused && waveActive} variant="green" n={11} />} />
          </div>
          <StreamTranscript
            text={interpolate(lesson.content)}
            playing={!paused}
            onActiveChange={active => { if (!paused) setWaveActive(active); }}
            onDone={() => { if (!paused) setPhase("user"); }}
          />
          <div className="footer" style={{ paddingTop: 16 }}>
            {paused
              ? <button className="btn white" onClick={() => setPaused(false)}>Resume</button>
              : <button className="btn dark" onClick={() => setPaused(true)}>Pause</button>}
          </div>
        </>
      )}

      {phase === "user" && (
        <>
          <div style={{ marginTop: 10, flexShrink: 0 }}>
            <Figure shape="circle" wave={<Wave playing variant="white" n={12} />} />
          </div>
          <div className="sua-vez">Your turn, recording!</div>
          <div className="question">{question}</div>
          <RecWave />
          <div className="rec-status">
            <span className="rec-dot" />
            Recording… say <b style={{ marginLeft: 4 }}>&quot;pronto&quot;</b> to stop.
          </div>
          <div className="footer">
            <button className="btn green" onClick={finish}>Done</button>
          </div>
        </>
      )}

      {phase === "done" && (
        <div className="center-body" style={{ justifyContent: "center", flexDirection: "column", gap: 16 }}>
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#6abf69", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="28" height="28" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.5 3.5L13 5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <div style={{ fontSize: 17, fontWeight: 600, color: "#1a1520" }}>Lesson completed!</div>
          <div style={{ fontSize: 13, color: "#6a6078" }}>{lesson.title}</div>
          <button className="btn dark" style={{ marginTop: 8 }} onClick={() => go({ screen: "teachings" })}>View teachings</button>
        </div>
      )}
    </div>
  );
}

/* ─── app root ─── */
export default function MentorApp() {
  const [s, setS] = useState<AppState>(DEFAULT);
  const [hydrated, setHydrated] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [flow, setFlow] = useState<FlowNode[]>([]);
  const [completedStages, setCompletedStages] = useState<number[]>([]);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const lateIaFalaCalledRef = useRef(false);
  type WeekSession = { created_at: string; completed_at: string | null; last_etapa: number | null };
  const [weekSessions, setWeekSessions] = useState<WeekSession[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const updateHabits = (next: Habit[]) => { setHabits(next); saveHabits(next); };
  const [iaFalaText, setIaFalaText] = useState("");
  const [iaFalaQuestion, setIaFalaQuestion] = useState("");

  const setIaFala = (text: string) => {
    setIaFalaText(text);
    const m = text.match(/<question-start>([\s\S]*?)<question-end>/);
    setIaFalaQuestion(m ? m[1].replace(/\n/g, " ").replace(/\s+/g, " ").trim() : "");
  };

  useEffect(() => {
    setS(load());
    setFlow(loadNodesFromStorage());
    setCompletedStages(loadCompleted());
    setHabits(loadHabits());
    syncProgressionFromDB();
    // busca todas as sessões desta semana (completas e pausadas)
    (async () => {
      const today = new Date();
      const dow = (today.getDay() + 6) % 7;
      const monday = new Date(today);
      monday.setDate(today.getDate() - dow);
      monday.setHours(0, 0, 0, 0);
      const { data } = await supabase
        .from("sessions")
        .select("created_at, completed_at, last_etapa")
        .gte("created_at", monday.toISOString());
      setWeekSessions(data ?? []);
    })();
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) save(s);
  }, [s, hydrated]);

  // recebe postMessage do dashboard para navegar direto a um nó
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.data?.type === "mentor-goto") {
        const patch = e.data.state as Partial<AppState>;
        musicRef.current?.pause();
        setShowSplash(false);
        setS(prev => ({ ...prev, screen: "session", etapa: 0, phase: "mentor", day: "fresh", ...patch }));
        return;
      }
      // injeta texto da IA Fala gerado pelo dashboard (bloco retomada)
      if (e.data?.type === "mentor-set-ia-fala" && typeof e.data.text === "string") {
        setIaFala(e.data.text);
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  const handleSplashStart = () => {
    setShowSplash(false);
    const today = localDateStr();
    const lastCheckin = (() => { try { return localStorage.getItem("mentor-v4-checkin-date") ?? ""; } catch { return ""; } })();
    go({ screen: lastCheckin === today ? "home" : "checkin" });
  };

  const saveCheckin = async (score: number) => {
    const today = localDateStr();
    try { localStorage.setItem("mentor-v4-checkin-date", today); } catch { /* ok */ }
    try {
      const { error } = await supabase.from("mood_checkins").insert({ user_id: "joao", score, date: today });
      if (error) console.error("[checkin] insert error:", error.message, "— rode o SQL do mood_checkins no Supabase");
    } catch { /* ok */ }
  };

  const resetDayData = async () => {
    const today = localDateStr();
    const todayStart = `${today}T00:00:00.000Z`;
    const todayEnd   = `${today}T23:59:59.999Z`;
    // apaga mood, respostas e sessões de hoje
    await supabase.from("mood_checkins").delete().eq("user_id", "joao").eq("date", today);
    const { data: sessions } = await supabase.from("sessions").select("id").gte("created_at", todayStart).lte("created_at", todayEnd);
    const ids = (sessions ?? []).map((s: { id: string }) => s.id);
    if (ids.length) await supabase.from("responses").delete().in("session_id", ids);
    await supabase.from("sessions").delete().gte("created_at", todayStart).lte("created_at", todayEnd);
    localStorage.removeItem("mentor-v4-checkin-date");
  };

  const resetAllData = async () => {
    // apaga tudo do banco (responses em cascade via FK)
    await supabase.from("sessions").delete().gte("created_at", "2000-01-01");
    await supabase.from("mood_checkins").delete().gte("created_at", "2000-01-01");
    await supabase.from("user_progress").update({ meditation_idx: 0, lesson_idx: 0, updated_at: new Date().toISOString() }).eq("user_id", "joao");
    // limpa localStorage
    ["mentor-v4-state", "mentor-v4-completed", "mentor-v4-checkin-date", "mentor-v4-meditation-idx", "mentor-v4-lesson-idx"].forEach(k => { try { localStorage.removeItem(k); } catch { /* ok */ } });
    reset();
  };

  // música começa quando entra na sessão (Iniciar trilha)
  const startMusic = () => {
    if (!musicRef.current) {
      const a = new Audio("/mentor/intro-music.mp3");
      a.loop = true;
      a.volume = 0.18;
      musicRef.current = a;
    }
    musicRef.current.play().catch(() => {});
  };

  // rastreia exatamente em qual etapa/phase o usuário está durante a sessão
  useEffect(() => {
    if (!hydrated || !sessionIdRef.current || s.screen !== "session") return;
    supabase
      .from("sessions")
      .update({ last_etapa: s.etapa, last_phase: s.phase })
      .eq("id", sessionIdRef.current)
      .then(() => {});
  }, [s.etapa, s.phase, s.screen, hydrated]);

  // para música ao voltar pra home/complete
  useEffect(() => {
    if (!hydrated) return;
    const inSession = s.screen === "session" || s.screen === "intro" || s.screen === "exit";
    if (!inSession && musicRef.current) {
      musicRef.current.pause();
      musicRef.current.currentTime = 0;
    }
  }, [s.screen, hydrated]);

  // ── Supabase: cria sessão ao iniciar e salva respostas ──
  const startSession = async () => {
    const ago7 = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [sessionResult, crisisResult] = await Promise.all([
      supabase.from("sessions").insert({}).select("id").single(),
      supabase.from("mapa_360").select("categoria, subcategoria").eq("user_id", "joao").in("categoria", ["problema", "padrao"]).gte("created_at", ago7),
    ]);

    const { data, error } = sessionResult;
    if (error) console.error("[startSession] erro:", error.message, error.details);
    if (data) { sessionIdRef.current = data.id; console.log("[startSession] sessão criada:", data.id); }

    // detecta crise no Mapa 360: mesmo problema/padrão 3+ vezes em 7 dias
    const crisisData = crisisResult.data ?? [];
    if (crisisData.length) {
      const counts: Record<string, number> = {};
      for (const e of crisisData) {
        const k = `${e.categoria}::${e.subcategoria ?? "geral"}`;
        counts[k] = (counts[k] ?? 0) + 1;
      }
      if (Object.values(counts).some(c => c >= 3)) setCrisisActive();
      else clearCrisisActive();
    } else {
      clearCrisisActive();
    }

    // pré-gera texto da Retomada apenas quando fonte é mapa360 e sem crise ativa
    // (em crise a retomada usa entradas_dia, gerado lazily após o diário)
    setIaFalaText(""); setIaFalaQuestion("");
    lateIaFalaCalledRef.current = false;
    try {
      const retomadaNode = flow.find(n => n.kind === "retomada");
      const iaSource = retomadaNode?.iaSource ?? "mapa360";
      const isMapa360Source = iaSource === "mapa360" || /^mapa360_\d+$/.test(iaSource);
      if (isMapa360Source && !isCrisisActive()) {
        const settingsRaw = localStorage.getItem("mentor-v4-settings");
        const settings = settingsRaw ? JSON.parse(settingsRaw) as { iaSystemPrompt?: string; iaSpeechPrompt?: string; iaFalaSources?: string[] } : {};
        const defaultSources = settings.iaFalaSources ?? ["mapa360_30", "compactados_14"];
        fetch("/api/ia-fala", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: "joao",
            iaSources: retomadaNode?.iaSources ?? defaultSources,
            model: retomadaNode?.iaModel || undefined,
            systemPrompt: retomadaNode?.iaSystemPrompt || settings.iaSystemPrompt || undefined,
            speechPrompt: retomadaNode?.iaSpeechPrompt || settings.iaSpeechPrompt || undefined,
            habitos: JSON.stringify(habits),
          }),
        })
          .then(r => r.json())
          .then(d => { if (d.text) setIaFala(d.text); })
          .catch(() => {});
      }
      // para outras fontes, a geração é disparada por onNeedIaFala quando a etapa começa
    } catch { /* localStorage indisponível */ }
  };

  // accumulate session Q&A for Stage 1 compaction
  const sessionTranscriptRef = useRef<{ source: "ai" | "user"; text: string }[]>([]);

  const saveResponse = async (stageName: string, stageKey: string, transcript: string, question: string) => {
    if (!sessionIdRef.current) return;
    // accumulate for compact-session Stage 1
    if (question) sessionTranscriptRef.current.push({ source: "ai", text: question });
    if (transcript.trim()) sessionTranscriptRef.current.push({ source: "user", text: transcript.trim() });
    const { error } = await supabase.from("responses").insert({
      session_id: sessionIdRef.current,
      stage_name: stageName,
      stage_key: stageKey,
      question: question || null,
      transcript: transcript.trim(),
    });
    if (error) console.error("[saveResponse] error:", error.message, error.details);
    else console.log("[saveResponse] saved:", stageKey, transcript.slice(0, 40));
  };

  const triggerAutoAnalysis = () => {
    fetch("/api/analyze-entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: "joao" }) })
      .then(r => r.json())
      .then((json: { count?: number }) => {
        if ((json.count ?? 0) >= 5) {
          fetch("/api/digest-profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: "joao" }) }).catch(() => {});
        }
      })
      .catch(() => {});
  };

  const completeSession = async () => {
    if (!sessionIdRef.current) return;
    await supabase.from("sessions").update({ completed_at: new Date().toISOString() }).eq("id", sessionIdRef.current);
    const transcript = [...sessionTranscriptRef.current];
    sessionIdRef.current = null;
    sessionTranscriptRef.current = [];
    clearCrisisActive();
    awardXP("session_complete");
    // Stage 1: compact session responses → Stage 2: analyze → Stage 3: digest
    if (transcript.length > 0) {
      fetch("/api/compact-session", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: "joao", source: "daily_session", transcript }),
      })
        .then(() => triggerAutoAnalysis())
        .catch(() => triggerAutoAnalysis());
    } else {
      triggerAutoAnalysis();
    }
  };

  const onSaveProgression = () => {
    try {
      const medIdx = parseInt(localStorage.getItem("mentor-v4-meditation-idx") ?? "0");
      const lessonIdx = parseInt(localStorage.getItem("mentor-v4-lesson-idx") ?? "0");
      saveProgressionToDB(medIdx, lessonIdx);
    } catch { /* ok */ }
  };

  // ── sessão standalone do diário ──
  const diarySessionRef = useRef<string | null>(null);

  const startDiarySession = async () => {
    const { data, error } = await supabase.from("sessions").insert({ day_label: "diary" }).select("id").single();
    if (error) console.error("[diary] startSession:", error.message);
    if (data) diarySessionRef.current = data.id;
  };

  const completeDiarySession = async (transcript: string, question: string) => {
    if (diarySessionRef.current) {
      const { data: respData } = await supabase.from("responses").insert({
        session_id: diarySessionRef.current,
        stage_name: "diario",
        stage_key: "diary_standalone",
        question,
        transcript: transcript.trim(),
      }).select("id").single();
      await supabase.from("sessions").update({ completed_at: new Date().toISOString() }).eq("id", diarySessionRef.current);
      diarySessionRef.current = null;
      awardXP("journal");
      // gera título em background e armazena no localStorage
      if (respData?.id && transcript.trim()) {
        fetch("/api/diary-title", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: transcript.trim() }),
        })
          .then(r => r.json())
          .then(d => {
            if (!d.title) return;
            try {
              const stored = JSON.parse(localStorage.getItem(DIARY_TITLES_KEY) ?? "{}");
              stored[respData.id] = d.title;
              localStorage.setItem(DIARY_TITLES_KEY, JSON.stringify(stored));
            } catch { /* ok */ }
          })
          .catch(() => {});
      }
    }
  };

  // ── mini-sessão standalone de ensinamento ──
  const [diarySelectedDate, setDiarySelectedDate] = useState<string>("");
  const teachingSessionRef = useRef<string | null>(null);

  const startTeachingSession = async () => {
    const lesson = getCurrentLesson(loadLessons());
    const { data, error } = await supabase.from("sessions").insert({ day_label: "teaching" }).select("id").single();
    if (error) console.error("[teaching] startSession:", error.message);
    if (data) teachingSessionRef.current = data.id;
    return lesson;
  };

  const completeTeachingLesson = async (transcript: string) => {
    const lesson = getCurrentLesson(loadLessons());
    // salva resposta
    if (teachingSessionRef.current) {
      await supabase.from("responses").insert({
        session_id: teachingSessionRef.current,
        stage_name: lesson.title,
        stage_key: "teaching_standalone",
        question: lesson.reflexao,
        transcript: transcript.trim(),
      });
      await supabase.from("sessions").update({ completed_at: new Date().toISOString() }).eq("id", teachingSessionRef.current);
      teachingSessionRef.current = null;
    }
    // avança lesson_idx (mesmo mecanismo da rotina)
    advanceLessonIdx();
    onSaveProgression();
    awardXP("lesson_complete");
  };

  const go = (patch: Partial<AppState>) => setS(prev => ({ ...prev, ...patch }));

  const reset = () => {
    musicRef.current?.pause();
    if (musicRef.current) { musicRef.current.currentTime = 0; musicRef.current = null; }
    sessionIdRef.current = null;
    clearCompleted();
    setCompletedStages([]);
    setShowSplash(true);
    setS({ ...DEFAULT });
  };
  const restart = () => {
    clearCompleted();
    setCompletedStages([]);
    startMusic();
    go({ screen: "intro", etapa: 0, phase: "mentor" }); // day não muda — streak preservado
  };

  // phase excluída do key — re-montar ao trocar phase resetaria diaryBlockIdx/gratidaoBlockIdx/etc.
  const screenKey = s.screen + s.etapa + s.day;

  // monta o array de 7 dias combinando dados do Supabase (passado) + estado atual (hoje)
  const todayDow = (new Date().getDay() + 6) % 7;
  const weekData: WeekDayInfo[] = DAY_LABELS.map((_, i): WeekDayInfo => {
    if (i > todayDow) return { status: "future" };
    if (i === todayDow) {
      if (s.day === "done")   return { status: "done" };
      if (s.day === "paused") return { status: "paused", etapa: s.etapa };
      return { status: "today" };
    }
    const sess = weekSessions
      .filter(ws => (new Date(ws.created_at).getDay() + 6) % 7 === i)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    if (!sess) return { status: "miss" };
    if (sess.completed_at) return { status: "done" };
    return { status: "paused", etapa: sess.last_etapa ?? 0 };
  });

  let view: React.ReactNode;
  if (s.screen === "checkin") view = <CheckIn go={go} onCheckin={saveCheckin} />;
  else if (s.screen === "user_dashboard") view = <UserDashboard onBack={() => go({ screen: "home" })} day={s.day} habits={habits} onUpdate={updateHabits} />;
  else if (s.screen === "diary") view = <DiarioPage go={go} flow={flow} onStartSession={() => { startDiarySession(); go({ screen: "diary_session" }); }} onSelectDate={date => { setDiarySelectedDate(date); go({ screen: "diary_day" }); }} />;
  else if (s.screen === "diary_session") view = <DiarySession go={go} flow={flow} onComplete={async (t, q) => { await completeDiarySession(t, q); go({ screen: "diary" }); }} />;
  else if (s.screen === "diary_day") view = <DiaryDayView go={go} date={diarySelectedDate} />;
  else if (s.screen === "diary_continue") view = <DiaryChatPage go={go} />;
  else if (s.screen === "conversa")        view = <ConversaPage go={go} />;
  else if (s.screen === "conversa_active") view = <ConversaActivePage go={go} />;
  else if (s.screen === "chat2") view = <Chat2Page go={go} />;
  else if (s.screen === "teachings") view = <EnsinamentosPage go={go} onStartTeaching={() => { startTeachingSession(); go({ screen: "teaching_session" }); }} />;
  else if (s.screen === "teaching_session") view = <TeachingSession go={go} onComplete={async (t) => { await completeTeachingLesson(t); go({ screen: "teachings" }); }} />;
  else if (s.screen === "habits") view = <HabitsPage habits={habits} onUpdate={updateHabits} onBack={() => go({ screen: "home" })} simplified />;
  else if (s.screen === "home") view = <Home day={s.day} etapa={s.etapa} go={go} onResume={startMusic} onRestart={restart} onReset={reset} onResetAll={resetAllData} onOpenDashboard={() => go({ screen: "user_dashboard" })} weekData={weekData} />;
  else if (s.screen === "intro") view = <Intro go={go} onStart={() => { startMusic(); startSession(); }} onReset={reset} onResetAll={resetAllData} />;
  else if (s.screen === "session") {
    const handleNeedIaFala = (block?: { iaSource?: string; iaSourceKey?: string; iaModel?: string; iaSystemPrompt?: string; iaSpeechPrompt?: string } | null) => {
      const isSubFlow = block != null;
      const retomadaNode = isSubFlow ? block : flow.find(n => n.kind === "retomada");
      const iaSource = retomadaNode?.iaSource ?? "mapa360";
      const crisisMainFlow = !isSubFlow && isCrisisActive();

      // main flow com mapa360 já foi pré-gerado no startSession — não re-gerar (exceto em crise)
      if (!isSubFlow && iaSource === "mapa360" && !crisisMainFlow) return;

      try {
        const settingsRaw = localStorage.getItem("mentor-v4-settings");
        const settings = settingsRaw ? JSON.parse(settingsRaw) : {};
        fetch("/api/ia-fala", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: "joao",
            session_id: sessionIdRef.current || undefined,
            iaSources: crisisMainFlow
              ? ["entradas_dia"]
              : ((retomadaNode as FlowNode | null)?.iaSources ?? [iaSource ?? "mapa360"]),
            iaSourceKey: retomadaNode?.iaSourceKey || undefined,
            model: (retomadaNode as FlowNode | null)?.iaModel || undefined,
            systemPrompt: crisisMainFlow
              ? CRISIS_RETOMADA_PROMPT
              : (retomadaNode?.iaSystemPrompt || settings.iaSystemPrompt || undefined),
            speechPrompt: retomadaNode?.iaSpeechPrompt || settings.iaSpeechPrompt || undefined,
            habitos: JSON.stringify(habits),
          }),
        })
          .then(r => r.json())
          .then(d => { if (d.text) setIaFala(d.text); })
          .catch(() => {});
      } catch { /* localStorage indisponível */ }
    };
    const handleNeedIaFalaWithReset = (block?: { iaSource?: string; iaSourceKey?: string; iaSystemPrompt?: string; iaSpeechPrompt?: string } | null) => {
      // reset para que o bloco sub-flow mostre "Preparando..." ao invés do texto anterior
      if (block != null) { setIaFalaText(""); setIaFalaQuestion(""); }
      handleNeedIaFala(block);
    };
    view = <Session etapa={s.etapa} phase={s.phase} go={go} flow={flow} completedStages={completedStages} onStageComplete={idx => { markStageComplete(idx); setCompletedStages(loadCompleted()); }} onUnlockAudio={() => {}} onReset={reset} onResetAll={resetAllData} onSaveResponse={saveResponse} onSaveProgression={onSaveProgression} iaFalaText={iaFalaText} iaFalaQuestion={iaFalaQuestion} onNeedIaFala={handleNeedIaFalaWithReset} />;
  }
  else if (s.screen === "exit") view = <ExitConfirm go={go} onReset={reset} onResetAll={resetAllData} />;
  else view = <Complete go={go} onReset={reset} onResetAll={resetAllData} onComplete={completeSession} />;

  return (
    <div id="root">
      <div className="phone">
        <div className="notch" />
        {!showSplash && <StatusBar />}
        {showSplash
          ? <Splash onStart={handleSplashStart} />
          : <div key={screenKey}>{view}</div>
        }
      </div>
    </div>
  );
}
