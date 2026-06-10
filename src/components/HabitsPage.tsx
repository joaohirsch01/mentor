"use client";
import React, { useState, useEffect, useRef } from "react";
import lottie from "lottie-web";
import { Habit, HabitStatus, newHabitId } from "@/data/habits";

type SubScreen = "checkin" | "history" | "manage" | "success";

function LottieAnim({ src }: { src: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const anim = lottie.loadAnimation({ container: ref.current, renderer: "svg", loop: false, autoplay: true, path: src });
    return () => anim.destroy();
  }, [src]);
  return <div ref={ref} style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 5, display: "flex", alignItems: "center", justifyContent: "center" }} />;
}

const DOT_POS = "#5db85e";
const DOT_NEG = "#f5a623";
const CLR_DONE = "#5db85e";
const CLR_SKIP = "#f2a0a0";
const CLR_NONE = "#ddd8ef";
const CLR_TODAY = "#8b7fcf";

const BG = "#ede9f8";
const CARD = "#ffffff";
const TEXT = "#1a1520";
const MUTED = "#9c8fc8";

function BackBtn({ onBack }: { onBack: () => void }) {
  return (
    <button onClick={onBack} style={{ width: 42, height: 42, borderRadius: "50%", background: "#e0daf0", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
        <path d="M12.5 3L5.5 10l7 7" stroke="#3a3547" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

/* ─── Checkin ─── */
export function HabitsCheckin({ habits, onMark, onBack, onGoHistory, onGoManage, onConclude, simplified }: {
  habits: Habit[];
  onMark: (id: string, val: "done" | "skip") => void;
  onBack: () => void;
  onGoHistory: () => void;
  onGoManage: () => void;
  onConclude?: () => void;
  simplified?: boolean;
}) {
  const today = new Date();
  const DOW   = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][today.getDay()];
  const MON   = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][today.getMonth()];
  const dateStr = `${DOW} · ${today.getDate()} ${MON}`;

  const marked = habits.filter(h => h.today !== null).length;
  const pos    = habits.filter(h => h.type === "pos");
  const neg    = habits.filter(h => h.type === "neg");

  const row = (h: Habit) => {
    const dot = h.type === "pos" ? DOT_POS : DOT_NEG;
    const doneActive = h.today === "done";
    const skipActive = h.today === "skip";
    return (
      <div key={h.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 16px", borderBottom: "1px solid #f0ecf8" }}>
        <span style={{ width: 10, height: 10, borderRadius: "50%", background: dot, flexShrink: 0 }} />
        <span style={{ flex: 1, fontSize: 15, color: TEXT, fontWeight: 500 }}>{h.name}</span>
        <button onClick={() => onMark(h.id, "done")} style={{ width: 36, height: 36, borderRadius: "50%", border: doneActive ? "none" : "1.5px solid #d0cae6", background: doneActive ? CLR_DONE : "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
            <path d="M4 10l5 5 7-8" stroke={doneActive ? "#fff" : "#b0a8cc"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button onClick={() => onMark(h.id, "skip")} style={{ width: 36, height: 36, borderRadius: "50%", border: skipActive ? "none" : "1.5px solid #d0cae6", background: skipActive ? CLR_SKIP : "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
            <path d="M5 5l10 10M15 5L5 15" stroke={skipActive ? "#fff" : "#b0a8cc"} strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    );
  };

  const section = (label: string, count: number, total: number, items: Habit[]) => (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: MUTED, textTransform: "uppercase" }}>{label}</span>
        <span style={{ fontSize: 10, fontWeight: 700, color: MUTED }}>{count}/{total}</span>
      </div>
      <div style={{ background: CARD, borderRadius: 16, overflow: "hidden" }}>
        {items.map(row)}
      </div>
    </div>
  );

  const posMarked = pos.filter(h => h.today !== null).length;
  const negMarked = neg.filter(h => h.today !== null).length;

  return (
    <div style={{ background: BG, minHeight: "100%", display: "flex", flexDirection: "column" }}>
      {/* header */}
      <div style={{ padding: "0 0 16px", display: "flex", alignItems: "center", gap: 12 }}>
        <BackBtn onBack={onBack} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: TEXT }}>Today's habits</div>
          <div style={{ fontSize: 12, color: MUTED, marginTop: 1 }}>{dateStr} — {marked} de {habits.length} marcados</div>
        </div>
        {!simplified && (
          <button onClick={onGoManage} style={{ fontSize: 12, fontWeight: 600, color: MUTED, background: "#e0daf0", border: "none", borderRadius: 20, padding: "7px 14px", cursor: "pointer" }}>
            Gerenciar
          </button>
        )}
        {simplified && <div style={{ width: 46 }} />}
      </div>

      <div style={{ flex: 1, overflowY: "auto" }}>
        {pos.length > 0  && section("Positive · Did it today?",    posMarked, pos.length, pos)}
        {neg.length > 0  && section("Evitar · Consegui hoje?",  negMarked, neg.length, neg)}

        {/* adicionar / remover — só no fluxo completo */}
        {!simplified && (
          <button onClick={onGoManage} style={{ width: "100%", padding: "14px", borderRadius: 14, border: "1.5px dashed #c4bde0", background: "transparent", cursor: "pointer", fontSize: 14, color: MUTED, fontWeight: 500, marginBottom: 16, fontFamily: "inherit" }}>
            + Add or remove habits
          </button>
        )}

        {/* histórico */}
        <button onClick={onGoHistory} style={{ width: "100%", padding: "15px", borderRadius: 50, border: "none", background: "#d4cef0", cursor: "pointer", fontSize: 15, fontWeight: 600, color: "#5a4a80", marginBottom: 14, fontFamily: "inherit" }}>
          View 30-day history
        </button>

        {/* concluir — só no fluxo standalone */}
        {onConclude && (
          <button onClick={onConclude} style={{ width: "100%", padding: "15px", borderRadius: 50, border: "none", background: "#1a1520", cursor: "pointer", fontSize: 15, fontWeight: 600, color: "#fff", marginBottom: 24, fontFamily: "inherit" }}>
            Concluir
          </button>
        )}
      </div>
    </div>
  );
}

/* ─── Histórico 28 dias ─── */
function MiniCal({ history }: { history: HabitStatus[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 5, marginTop: 8 }}>
      {history.map((s, i) => {
        const isToday = i === 27;
        const bg = s === "done" ? CLR_DONE : s === "skip" ? CLR_SKIP : CLR_NONE;
        return (
          <span key={i} style={{
            width: "100%", aspectRatio: "1/1", borderRadius: "50%",
            background: isToday ? "transparent" : bg,
            border: isToday ? `2px solid ${CLR_TODAY}` : "none",
            display: "block",
          }} />
        );
      })}
    </div>
  );
}

export function HabitsHistory({ habits, onBack }: { habits: Habit[]; onBack: () => void }) {
  return (
    <div style={{ background: BG, minHeight: "100%", display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "0 0 16px", display: "flex", alignItems: "center", gap: 12 }}>
        <BackBtn onBack={onBack} />
        <span style={{ flex: 1, fontSize: 18, fontWeight: 700, color: TEXT }}>History</span>
        <span style={{ fontSize: 12, color: MUTED, fontWeight: 600 }}>28 dias</span>
      </div>

      <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 12 }}>
        {habits.map(h => {
          const done    = h.history.filter(x => x === "done").length;
          const tracked = h.history.filter(x => x === "done" || x === "skip").length;
          const pct     = tracked ? Math.round((done / tracked) * 100) : 0;
          const dot     = h.type === "pos" ? DOT_POS : DOT_NEG;
          return (
            <div key={h.id} style={{ background: CARD, borderRadius: 18, padding: "16px 18px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: dot, flexShrink: 0 }} />
                <span style={{ flex: 1, fontSize: 15, fontWeight: 600, color: TEXT }}>{h.name}</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: MUTED }}>{pct}%</span>
              </div>
              <MiniCal history={h.history} />
            </div>
          );
        })}

        <div style={{ fontSize: 11, color: MUTED, textAlign: "center", paddingBottom: 24 }}>
          ● Feito &nbsp;·&nbsp; ● Falhou &nbsp;·&nbsp; ○ Sem registro
        </div>
      </div>
    </div>
  );
}

/* ─── Gerenciar ─── */
interface SheetState { open: boolean; id?: string; name: string; type: "pos" | "neg" }

export function HabitsManage({ habits, onUpdate, onBack, hideHeader }: {
  habits: Habit[];
  onUpdate: (habits: Habit[]) => void;
  onBack: () => void;
  hideHeader?: boolean;
}) {
  const [sheet, setSheet] = useState<SheetState>({ open: false, name: "", type: "pos" });

  const openAdd  = ()           => setSheet({ open: true, name: "", type: "pos" });
  const openEdit = (h: Habit)   => setSheet({ open: true, id: h.id, name: h.name, type: h.type });
  const closeSheet = ()         => setSheet(s => ({ ...s, open: false }));

  const remove   = (id: string) => onUpdate(habits.filter(h => h.id !== id));

  const save = () => {
    const name = sheet.name.trim();
    if (!name) return;
    if (sheet.id) {
      onUpdate(habits.map(h => h.id === sheet.id ? { ...h, name, type: sheet.type } : h));
    } else {
      const nh: Habit = { id: newHabitId(), name, type: sheet.type, today: null, history: Array(28).fill("none") as HabitStatus[] };
      onUpdate([...habits, nh]);
    }
    closeSheet();
  };

  const pos = habits.filter(h => h.type === "pos");
  const neg = habits.filter(h => h.type === "neg");

  const habitRow = (h: Habit) => (
    <div key={h.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 16px", borderBottom: "1px solid #f0ecf8" }}>
      <span style={{ width: 10, height: 10, borderRadius: "50%", background: h.type === "pos" ? DOT_POS : DOT_NEG, flexShrink: 0 }} />
      <span style={{ flex: 1, fontSize: 15, color: TEXT, fontWeight: 500 }}>{h.name}</span>
      <button onClick={() => openEdit(h)} style={{ width: 34, height: 34, borderRadius: "50%", background: "#ede9f8", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
          <path d="M14.5 3.5a1.5 1.5 0 0 1 2 2L7 15l-3 1 1-3 9.5-9.5z" stroke="#9c8fc8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button onClick={() => remove(h.id)} style={{ width: 34, height: 34, borderRadius: "50%", background: "#fce8e8", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width="14" height="14" viewBox="0 0 20 20" fill="none">
          <path d="M5 7h10M8 7V5h4v2M9 10v4M11 10v4M6 7l1 9h6l1-9" stroke="#e07070" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );

  const section = (label: string, count: number, items: Habit[]) => (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: MUTED, textTransform: "uppercase" }}>{label}</span>
        <span style={{ fontSize: 10, fontWeight: 700, color: MUTED }}>{count}</span>
      </div>
      {items.length > 0 && (
        <div style={{ background: CARD, borderRadius: 16, overflow: "hidden" }}>
          {items.map(habitRow)}
        </div>
      )}
    </div>
  );

  return (
    <>
      <div style={{ background: BG, display: "flex", flexDirection: "column" }}>
        {!hideHeader && (
          <div style={{ padding: "0 0 16px", display: "flex", alignItems: "center", gap: 12 }}>
            <BackBtn onBack={onBack} />
            <span style={{ flex: 1, fontSize: 18, fontWeight: 700, color: TEXT }}>Manage habits</span>
          </div>
        )}

        <div>
          {section("Positive", pos.length, pos)}
          {section("Avoid", neg.length, neg)}

          <button onClick={openAdd} style={{ width: "100%", padding: "14px", borderRadius: 14, border: "1.5px dashed #c4bde0", background: "transparent", cursor: "pointer", fontSize: 14, color: MUTED, fontWeight: 500, fontFamily: "inherit", marginBottom: 0 }}>
            + Add habit
          </button>
        </div>
      </div>

      {/* Sheet / Modal */}
      {sheet.open && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", flexDirection: "column", justifyContent: "flex-end" }}>
          <div onClick={closeSheet} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.35)" }} />
          <div style={{ position: "relative", background: "#fff", borderRadius: "24px 24px 0 0", padding: "24px 24px 40px", zIndex: 1 }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: TEXT, marginBottom: 20 }}>
              {sheet.id ? "Edit habit" : "New habit"}
            </div>

            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", color: MUTED, textTransform: "uppercase", marginBottom: 6 }}>Name</div>
              <input
                autoFocus
                value={sheet.name}
                onChange={e => setSheet(s => ({ ...s, name: e.target.value }))}
                onKeyDown={e => e.key === "Enter" && save()}
                placeholder="E.g.: Drink 2L of water"
                style={{ width: "100%", padding: "12px 14px", borderRadius: 12, border: "1.5px solid #ddd8ef", fontSize: 15, fontFamily: "inherit", color: TEXT, outline: "none", boxSizing: "border-box", background: "#faf9fd" }}
              />
            </div>

            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.1em", color: MUTED, textTransform: "uppercase", marginBottom: 8 }}>Type</div>
              <div style={{ display: "flex", gap: 10 }}>
                <button onClick={() => setSheet(s => ({ ...s, type: "pos" }))} style={{ flex: 1, padding: "11px", borderRadius: 12, border: sheet.type === "pos" ? "none" : "1.5px solid #ddd8ef", background: sheet.type === "pos" ? DOT_POS : "transparent", color: sheet.type === "pos" ? "#fff" : MUTED, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                  ● Positive (do it)
                </button>
                <button onClick={() => setSheet(s => ({ ...s, type: "neg" }))} style={{ flex: 1, padding: "11px", borderRadius: 12, border: sheet.type === "neg" ? "none" : "1.5px solid #ddd8ef", background: sheet.type === "neg" ? DOT_NEG : "transparent", color: sheet.type === "neg" ? "#fff" : MUTED, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                  ● To avoid
                </button>
              </div>
            </div>

            <button onClick={save} style={{ width: "100%", padding: "15px", borderRadius: 50, background: "#1a1520", color: "#fff", border: "none", fontSize: 15, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
              {sheet.id ? "Save" : "Add"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/* ─── Page principal ─── */
export default function HabitsPage({ habits, onUpdate, onBack, simplified }: {
  habits: Habit[];
  onUpdate: (habits: Habit[]) => void;
  onBack: () => void;
  simplified?: boolean;
}) {
  const [sub, setSub] = useState<SubScreen>("checkin");

  const mark = (id: string, val: "done" | "skip") => {
    const updated = habits.map(h => {
      if (h.id !== id) return h;
      const today = h.today === val ? null : val;
      const hist  = [...h.history] as HabitStatus[];
      hist[27]    = today === null ? "none" : today;
      return { ...h, today, history: hist };
    });
    onUpdate(updated);
    if (simplified && updated.length > 0 && updated.every(h => h.today !== null)) {
      setSub("success");
    }
  };

  if (sub === "success") {
    return (
      <div className="screen" style={{ background: BG, alignItems: "center", justifyContent: "center", gap: 20 }}>
        <LottieAnim src="/mentor/complete-anim.json" />
        <div style={{ fontSize: 22, fontWeight: 700, color: TEXT, textAlign: "center", zIndex: 10 }}>
          Habits done!
        </div>
        <div style={{ fontSize: 14, color: MUTED, textAlign: "center", lineHeight: 1.6, zIndex: 10 }}>
          You've checked all your habits for today.
        </div>
        <button onClick={onBack} style={{ marginTop: 8, padding: "15px 40px", borderRadius: 50, border: "none", background: "#1a1520", cursor: "pointer", fontSize: 15, fontWeight: 600, color: "#fff", fontFamily: "inherit", zIndex: 10 }}>
          Voltar
        </button>
      </div>
    );
  }

  return (
    <div className="screen" style={{ background: BG, padding: "24px 24px 0" }}>
      {sub === "checkin" && (
        <HabitsCheckin
          habits={habits}
          onMark={mark}
          onBack={onBack}
          onGoHistory={() => setSub("history")}
          onGoManage={() => setSub("manage")}
          onConclude={simplified ? undefined : onBack}
          simplified={simplified}
        />
      )}
      {sub === "history" && (
        <HabitsHistory habits={habits} onBack={() => setSub("checkin")} />
      )}
      {sub === "manage" && (
        <HabitsManage habits={habits} onUpdate={onUpdate} onBack={() => setSub("checkin")} />
      )}
    </div>
  );
}
