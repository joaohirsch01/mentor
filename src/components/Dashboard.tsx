"use client";
import { useState, useRef, useEffect, useCallback, Fragment } from "react";
import {
  type NodeKind, type TtsMode, type FlowNode, type SpeakSegment,
  parseSegments, DEFAULT_NODES, FLOW_KEY, RESPONSE_KEYS,
} from "@/data/flow";
import {
  type Lesson, DEFAULT_LESSONS, LESSONS_KEY, loadLessons, saveLessons,
} from "@/data/lessons";
import {
  type Meditation, DEFAULT_MEDITATIONS, MEDITATIONS_KEY,
  loadMeditations, saveMeditations,
} from "@/data/meditations";
import {
  type DiaryFlow, type DiaryBlock, DEFAULT_DIARY_FLOWS, DIARY_FLOWS_KEY,
  loadDiaryFlows, saveDiaryFlows, getCurrentDiaryFlowIdx, newBlockId,
} from "@/data/diary-flows";
import {
  type GratitudeFlow, DEFAULT_GRATITUDE_FLOWS,
  loadGratitudeFlows, saveGratitudeFlows, getCurrentGratitudeFlowIdx, newGratitudeBlockId,
} from "@/data/gratitude-flows";
import {
  type RetomadaFlow, DEFAULT_RETOMADA_FLOWS,
  loadRetomadaFlows, saveRetomadaFlows, getCurrentRetomadaFlowIdx, newRetomadaBlockId,
} from "@/data/retomada-flows";
import {
  type TeachingFlow, DEFAULT_TEACHING_FLOWS,
  loadTeachingFlows, saveTeachingFlows, getCurrentTeachingFlowIdx, newTeachingBlockId,
} from "@/data/teaching-flows";
import {
  type MeditationFlow, DEFAULT_MEDITATION_FLOWS,
  loadMeditationFlows, saveMeditationFlows, getCurrentMeditationFlowIdx, newMeditationBlockId,
} from "@/data/meditation-flows";
import { supabase, type Session as DbSession, type Response as DbResponse } from "@/lib/supabase";
import {
  loadLevelData, saveLevelData, getLevelProgress, loadXPConfig, saveXPConfig,
  LEVEL_THRESHOLDS, XP_ACTION_LABELS, DEFAULT_XP_CONFIG,
  type XPConfig, type LevelData,
} from "@/lib/levels";

/* ══════════════════════════════════════════
   METADATA BY TYPE
══════════════════════════════════════════ */

type KindMeta = {
  label: string; icon: string; color: string;
  bg: string; border: string; textColor: string;
  group: "control" | "screen" | "action";
  description: string;
};

const KIND: Record<NodeKind, KindMeta> = {
  stage_start:    { label: "Stage Start",       icon: "◈",  color: "#aaaaaa", bg: "#2e2e2e", border: "#60a5fa", textColor: "#eeeeee", group: "control", description: "Marks the start of a new session stage" },
  screen_intro:   { label: "Screen: Start",     icon: "▶",  color: "#94a3b8", bg: "#2a2a2a", border: "#2d3a50", textColor: "#cbd5e1", group: "screen",  description: "Displays the start screen with 'Begin' button" },
  screen_complete:{ label: "Screen: Complete",  icon: "✓",  color: "#34d399", bg: "#2e2e2e", border: "#34d399", textColor: "#6ee7b7", group: "screen",  description: "Displays the congratulations screen on completion" },
  mentor_speak:   { label: "Mentor Speaks",     icon: "🗣", color: "#4ade80", bg: "#1e2a1e", border: "#4ade80", textColor: "#86efac", group: "action",     description: "Activates the mentor screen + speaks the text via TTS (with markers {t=N} and {wait=N})" },
  meditation:     { label: "Meditation",        icon: "🧘", color: "#88aadd", bg: "#2a2a2a", border: "#60a5fa", textColor: "#dddddd", group: "action",     description: "Auto-detects and plays the next meditation in the cycle (sequential rotation)" },
  teaching:          { label: "Teaching",              icon: "📖", color: "#f472b6", bg: "#2a2a2a", border: "#f472b6", textColor: "#f9a8d4", group: "action",     description: "Auto-detects and plays the next incomplete lesson from the database" },
  teaching_response: { label: "Mentee Teaching",       icon: "📖🎤", color: "#f472b6", bg: "#2a2a2a", border: "#f472b6", textColor: "#f9a8d4", group: "action",     description: "Takes the reflection question from the just-narrated lesson and opens the microphone for the response" },
  diary:             { label: "Journal",               icon: "📓", color: "#fb923c", bg: "#2a2a2a", border: "#fb923c", textColor: "#fdba74", group: "action",     description: "Auto-detects and plays the next journal flow in the cycle (sequential rotation)" },
  diary_response:    { label: "Mentee Journal",        icon: "📓🎤", color: "#fb923c", bg: "#2a2a2a", border: "#fb923c", textColor: "#fdba74", group: "action",     description: "Takes the question from the current journal flow and opens the microphone for the response" },
  gratidao:          { label: "Gratitude",             icon: "🙏", color: "#fcd34d", bg: "#2a2a2a", border: "#fcd34d", textColor: "#fef08a", group: "action",     description: "Auto-detects and plays the next gratitude flow in the cycle (sequential rotation)" },
  gratidao_response: { label: "Mentee Gratitude",      icon: "🙏🎤", color: "#fcd34d", bg: "#2a2a2a", border: "#fcd34d", textColor: "#fef08a", group: "action",     description: "Takes the question from the current gratitude flow and opens the microphone for the response" },
  retomada_flow:     { label: "Takeaway",              icon: "✨", color: "#67e8f9", bg: "#2e2e2e", border: "#67e8f9", textColor: "#a5f3fc", group: "action",     description: "Auto-detects and plays the next takeaway flow in the cycle (sequential rotation)" },
  retomada_response: { label: "Mentee Takeaway",       icon: "✨🎤", color: "#67e8f9", bg: "#2e2e2e", border: "#67e8f9", textColor: "#a5f3fc", group: "action",     description: "Takes the question from the current takeaway flow and opens the microphone for the response" },
  retomada:          { label: "AI Speaks",             icon: "✦",  color: "#cccccc", bg: "#2a2a2a", border: "#67e8f9", textColor: "#dddddd", group: "action",     description: "AI-generated speech based on the user's 360 Map (pre-generated at session start)" },
  wait:           { label: "Wait",              icon: "⏱", color: "#fbbf24", bg: "#1a1608", border: "#5c4a10", textColor: "#fcd34d", group: "action",     description: "Pause for X seconds before the next block" },
  user_speak:     { label: "Mentee Speaks",     icon: "🎤", color: "#60a5fa", bg: "#2a2a2a", border: "#555555", textColor: "#93c5fd", group: "action",     description: "Activates the mentee screen, displays the question and automatically records the response" },
  music:          { label: "Music",             icon: "🎵", color: "#f59e0b", bg: "#2a2a2a", border: "#f59e0b", textColor: "#fcd34d", group: "action",     description: "Starts or pauses the session background music" },
  end:            { label: "End of Session",    icon: "⏹", color: "#6b7280", bg: "#2a2a2a", border: "#2d2d2d", textColor: "#9ca3af", group: "control", description: "Ends the session and returns to Home" },
};

const GROUP_ORDER: Array<KindMeta["group"]> = ["control", "screen", "action"];
const GROUP_LABELS = { control: "Flow Control", screen: "Screens", action: "Actions" };


/* ══════════════════════════════════════════
   NODE CARD (SVG)
══════════════════════════════════════════ */

const NODE_W = 222;
const NODE_H = 82;
const PORT_R = 7;

const PLAYABLE_KINDS = new Set(["stage_start","mentor_speak","meditation","teaching","diary","gratidao","retomada_flow","retomada","user_speak","teaching_response","diary_response","gratidao_response","retomada_response","screen_complete"]);

function NodeCard({
  node, selected, isConnectTarget, onSelect, onMove, onAddAfter, onStartConnect, onPlay,
}: {
  node: FlowNode;
  selected: boolean;
  isConnectTarget: boolean;
  onSelect: () => void;
  onMove: (id: string, x: number, y: number) => void;
  onAddAfter: (afterId: string, pos: { x: number; y: number }) => void;
  onStartConnect: (fromId: string) => void;
  onPlay?: (node: FlowNode) => void;
}) {
  const m = KIND[node.kind];
  const drag = useRef<{ sx: number; sy: number; nx: number; ny: number } | null>(null);

  const onBodyMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation();
    drag.current = { sx: e.clientX, sy: e.clientY, nx: node.x, ny: node.y };
    const onMv = (ev: MouseEvent) => { if (!drag.current) return; onMove(node.id, drag.current.nx + ev.clientX - drag.current.sx, drag.current.ny + ev.clientY - drag.current.sy); };
    const onUp = () => { drag.current = null; window.removeEventListener("mousemove", onMv); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMv);
    window.addEventListener("mouseup", onUp);
    onSelect();
  };

  const segsForPreview = node.kind === "mentor_speak" ? parseSegments(node.text ?? "") : [];
  const hasMarkersForPreview = segsForPreview.some(s => s.marker !== "implicit");
  const previewText = node.kind === "mentor_speak" && hasMarkersForPreview
    ? `${segsForPreview.length} seg · ${node.ttsMode === "single" ? "single" : "multiple"}`
    : node.kind === "user_speak" && node.text ? `"${node.text.slice(0, 36)}${node.text.length > 36 ? "…" : ""}"`
    : node.text ? node.text.replace(/\{[^}]+\}\n?/g, "").trim().slice(0, 42) + (node.text.length > 42 ? "…" : "")
    : node.seconds !== undefined ? `${node.seconds}s`
    : node.stageName ?? "";

  const borderColor = isConnectTarget ? "#ffffff" : selected ? "#60a5fa" : m.border;
  const borderWidth = isConnectTarget ? 2.5 : selected ? 2 : 1.5;

  return (
    <g transform={`translate(${node.x},${node.y})`}>
      {/* glow when connect target */}
      {isConnectTarget && <rect x="-4" y="-4" width={NODE_W + 8} height={NODE_H + 8} rx="13" fill="rgba(255,255,255,.08)" />}

      {/* shadow */}
      <rect x="2" y="3" width={NODE_W} height={NODE_H} rx="10" fill="rgba(0,0,0,.55)" />

      {/* body */}
      <rect width={NODE_W} height={NODE_H} rx="10"
        fill={isConnectTarget ? "#3a3a3a" : selected ? "#3a3a3a" : m.bg}
        stroke={borderColor} strokeWidth={borderWidth}
        onMouseDown={onBodyMouseDown} style={{ cursor: "grab" }}
      />
      <rect x="0" y="0" width="5" height={NODE_H} rx="10" fill={m.color} opacity="0.85" onMouseDown={onBodyMouseDown} />
      <rect x="0" y="10" width="5" height={NODE_H - 20} fill={m.color} opacity="0.85" onMouseDown={onBodyMouseDown} />
      <rect x="5" y="0" width={NODE_W - 5} height={34} fill={m.color} opacity="0.1" onMouseDown={onBodyMouseDown} />
      <rect x="5" y="24" width={NODE_W - 5} height="10" fill={m.color} opacity="0.1" onMouseDown={onBodyMouseDown} />

      <text x="18" y="22" fontSize="13" fill={m.color} style={{ userSelect: "none" }} onMouseDown={onBodyMouseDown}>{m.icon}</text>
      <text x="36" y="22" fontSize="10" fontWeight="700" letterSpacing="0.08em" fill={m.textColor} style={{ userSelect: "none", textTransform: "uppercase" }} onMouseDown={onBodyMouseDown}>{m.label}</text>
      <text x="14" y="50" fontSize="15" fontWeight="700" fill="rgba(255,255,255,.9)" style={{ userSelect: "none" }} onMouseDown={onBodyMouseDown}>{node.label}</text>
      {previewText && <text x="14" y="68" fontSize="12" fontWeight="500" fill="rgba(255,255,255,.5)" style={{ userSelect: "none" }} onMouseDown={onBodyMouseDown}>{previewText}</text>}

      {/* play button */}
      {onPlay && PLAYABLE_KINDS.has(node.kind) && (
        <g style={{ cursor: "pointer" }} onClick={e => { e.stopPropagation(); onPlay(node); }}>
          <circle cx={NODE_W - 14} cy={NODE_H - 14} r="11" fill={m.color} opacity="0.18" />
          <circle cx={NODE_W - 14} cy={NODE_H - 14} r="11" fill="transparent" stroke={m.color} strokeWidth="1" opacity="0.5" />
          <polygon points={`${NODE_W - 18},${NODE_H - 18} ${NODE_W - 18},${NODE_H - 10} ${NODE_W - 8},${NODE_H - 14}`} fill={m.color} opacity="0.9" />
        </g>
      )}

      {/* input port — todos os nós aceitam conexões de entrada */}
      <circle cx={0} cy={NODE_H / 2} r={PORT_R + 6} fill="transparent" style={{ cursor: "crosshair" }} />
      <circle cx={0} cy={NODE_H / 2} r={PORT_R}
        fill={isConnectTarget ? "#ffffff" : m.border}
        stroke={isConnectTarget ? "#ffffff" : m.color} strokeWidth="1.5"
      />

      {/* output port — starts connection drag */}
      {node.kind !== "end" && (
        <>
          {/* large invisible hit area for the port */}
          <circle cx={NODE_W} cy={NODE_H / 2} r={PORT_R + 8} fill="transparent" style={{ cursor: "crosshair" }}
            onMouseDown={e => { e.stopPropagation(); onStartConnect(node.id); }}
          />
          <circle cx={NODE_W} cy={NODE_H / 2} r={PORT_R} fill={m.color} opacity="0.85"
            onMouseDown={e => { e.stopPropagation(); onStartConnect(node.id); }}
          />
          <circle cx={NODE_W} cy={NODE_H / 2} r="3.5" fill="#fff" opacity="0.9" style={{ pointerEvents: "none" }} />

          {/* + button (only visible when NOT connecting) */}
          <g style={{ cursor: "pointer" }} onClick={e => { e.stopPropagation(); onAddAfter(node.id, { x: node.x + NODE_W + 24, y: node.y + NODE_H / 2 }); }}>
            <circle cx={NODE_W + 24} cy={NODE_H / 2} r="10" fill="#3a3a3a" stroke="#555555" strokeWidth="1.5" />
            <text x={NODE_W + 24} y={NODE_H / 2 + 4.5} fontSize="14" textAnchor="middle" fill="#60a5fa" style={{ userSelect: "none" }}>+</text>
          </g>
        </>
      )}
    </g>
  );
}

/* ══════════════════════════════════════════
   CONNECTION ARROW (SVG)
══════════════════════════════════════════ */

function Arrow({ from, to, onDelete }: { from: FlowNode; to: FlowNode; onDelete: () => void }) {
  const [hovered, setHovered] = useState(false);

  const x1 = from.x + NODE_W + PORT_R;
  const y1 = from.y + NODE_H / 2;
  const x2 = to.x - PORT_R;
  const y2 = to.y + NODE_H / 2;
  const dx = Math.abs(x2 - x1);
  const cx1 = x1 + Math.max(60, dx * 0.45);
  const cx2 = x2 - Math.max(60, dx * 0.45);
  // midpoint for delete button
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;

  return (
    <g onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      {/* invisible wide hit area */}
      <path d={`M${x1},${y1} C${cx1},${y1} ${cx2},${y2} ${x2},${y2}`}
        fill="none" stroke="transparent" strokeWidth="16" style={{ cursor: "pointer" }} />
      {/* visible line */}
      <path d={`M${x1},${y1} C${cx1},${y1} ${cx2},${y2} ${x2},${y2}`}
        fill="none" stroke={hovered ? "#ef4444" : "#888888"} strokeWidth={hovered ? 2.5 : 2}
        strokeDasharray="6 4" style={{ pointerEvents: "none" }} />
      {/* arrowhead */}
      <polygon points={`${x2},${y2} ${x2 - 8},${y2 - 4} ${x2 - 8},${y2 + 4}`}
        fill={hovered ? "#ef4444" : "#eeeeee"} style={{ pointerEvents: "none" }} />
      {/* delete button at midpoint (visible on hover) */}
      {hovered && (
        <g onClick={e => { e.stopPropagation(); onDelete(); }} style={{ cursor: "pointer" }}>
          <circle cx={mx} cy={my} r="11" fill="#1a0d0d" stroke="#ef4444" strokeWidth="1.5" />
          <text x={mx} y={my + 4.5} fontSize="13" textAnchor="middle" fill="#ef4444" style={{ userSelect: "none" }}>×</text>
        </g>
      )}
    </g>
  );
}

/* ══════════════════════════════════════════
   ADD NODE MENU (popup)
══════════════════════════════════════════ */

function AddMenu({ screenPos, onPick, onClose }: {
  screenPos: { x: number; y: number };
  onPick: (kind: NodeKind) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const h = () => onClose();
    window.addEventListener("mousedown", h);
    return () => window.removeEventListener("mousedown", h);
  }, [onClose]);

  return (
    <div
      onMouseDown={e => e.stopPropagation()}
      style={{
        position: "fixed", left: screenPos.x, top: screenPos.y - 10,
        background: "#383838", border: "1.5px solid #3d2f7f", borderRadius: 14,
        boxShadow: "0 20px 48px rgba(0,0,0,.6)", zIndex: 200, minWidth: 240,
        overflow: "hidden", fontFamily: "'Quicksand',system-ui,sans-serif",
      }}
    >
      <div style={{ padding: "10px 14px 6px", fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", color: "#9c98ac", textTransform: "uppercase" }}>
        Insert block
      </div>
      {GROUP_ORDER.map(group => {
        const items = (Object.entries(KIND) as [NodeKind, KindMeta][]).filter(([, m]) => m.group === group);
        return (
          <div key={group}>
            <div style={{ padding: "6px 14px 4px", fontSize: 9, fontWeight: 700, letterSpacing: "0.16em", color: "#cccccc", textTransform: "uppercase" }}>
              {GROUP_LABELS[group]}
            </div>
            {items.map(([kind, m]) => (
              <button key={kind} onClick={() => onPick(kind)} style={{
                display: "flex", alignItems: "center", gap: 10, width: "100%",
                padding: "9px 14px", background: "none", border: "none", cursor: "pointer",
                textAlign: "left", fontFamily: "inherit",
                transition: "background .12s",
              }}
                onMouseEnter={e => (e.currentTarget.style.background = "#2a2040")}
                onMouseLeave={e => (e.currentTarget.style.background = "none")}
              >
                <span style={{ fontSize: 15 }}>{m.icon}</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: m.textColor }}>{m.label}</div>
                  <div style={{ fontSize: 10, color: "#cccccc", marginTop: 1 }}>{m.description}</div>
                </div>
              </button>
            ))}
          </div>
        );
      })}
      <div style={{ height: 8 }} />
    </div>
  );
}

/* ══════════════════════════════════════════
   RIGHT PANEL — estado local para evitar cursor jumping
══════════════════════════════════════════ */

const panelInputStyle: React.CSSProperties = {
  width: "100%", background: "#323232", border: "1px solid #505050",
  color: "#ffffff", borderRadius: 8, padding: "10px 12px",
  fontSize: 13, fontFamily: "inherit", outline: "none",
};
const panelLabelStyle: React.CSSProperties = {
  display: "block", fontSize: 10, fontWeight: 700, letterSpacing: "0.13em",
  color: "#9a9a9a", textTransform: "uppercase", marginBottom: 6,
};

const IA_SOURCE_STAGE_KEYS = [
  { key: "s1_user", label: "Breathing" },
  { key: "s2_user", label: "Gratitude" },
  { key: "s3_user", label: "Teaching" },
  { key: "s4_user", label: "Journal" },
];

function IaFalaTestPanel({ systemPrompt, speechPrompt, iaSource, iaSources, iaSourceKey, model, useBook, onGenerated }: {
  systemPrompt: string;
  speechPrompt: string;
  iaSource?: string;
  iaSources?: string[];
  iaSourceKey?: string;
  model?: string;
  useBook?: boolean;
  onGenerated?: (text: string) => void;
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [result, setResult] = useState("");

  const run = async () => {
    setStatus("loading");
    setResult("");
    try {
      const res = await fetch("/api/ia-fala", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: "joao",
          iaSources: iaSources ?? (iaSource ? [iaSource] : undefined),
          iaSourceKey: iaSourceKey || undefined,
          model: model || undefined,
          useBook: useBook ?? false,
          systemPrompt: systemPrompt || undefined,
          speechPrompt: speechPrompt || undefined,
        }),
      });
      const data = await res.json();
      if (data.text) {
        setResult(data.text);
        setStatus("done");
        onGenerated?.(data.text);
      }
      else { setResult(data.error ?? "No response"); setStatus("error"); }
    } catch (e) {
      setResult(String(e));
      setStatus("error");
    }
  };

  return (
    <div style={{ background: "#2e2e2e", border: "1px solid #3d1a60", borderRadius: 12, padding: "14px 16px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: result ? 12 : 0 }}>
        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#cccccc", textTransform: "uppercase" }}>
          Test generation
        </div>
        <button
          onClick={run}
          disabled={status === "loading"}
          style={{
            display: "flex", alignItems: "center", gap: 6,
            background: status === "loading" ? "#484848" : "#484848",
            border: "1px solid #7a40c0", color: "#cccccc",
            borderRadius: 8, padding: "7px 16px", fontSize: 12,
            fontWeight: 700, cursor: status === "loading" ? "default" : "pointer",
            fontFamily: "inherit", opacity: status === "loading" ? 0.7 : 1,
            transition: "all .12s",
          }}
        >
          {status === "loading" ? (
            <>⏳ Generating...</>
          ) : (
            <><span style={{ fontSize: 10 }}>▶</span> Run now</>
          )}
        </button>
      </div>

      {status === "done" && result && (() => {
        const qMatch = result.match(/<question-start>([\s\S]*?)<question-end>/);
        const extractedQ = qMatch ? qMatch[1].replace(/\n/g, " ").replace(/\s+/g, " ").trim() : null;
        return (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.12em", color: "#888888", textTransform: "uppercase", marginBottom: 8 }}>
              Generated result
            </div>
            <pre style={{
              margin: 0, background: "#2e2e2e", border: "1px solid #2d1a50",
              borderRadius: 9, padding: "12px 14px", fontSize: 11,
              color: "#dddddd", lineHeight: 1.8, whiteSpace: "pre-wrap",
              fontFamily: "'Quicksand',system-ui,sans-serif", maxHeight: 280, overflowY: "auto",
            }}>
              {result}
            </pre>
            {extractedQ && (
              <div style={{ marginTop: 10, background: "#282828", border: "1.5px solid #1a3878", borderRadius: 8, padding: "8px 12px" }}>
                <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.12em", color: "#3a5090", textTransform: "uppercase", marginBottom: 5 }}>
                  Extracted question → next block
                </div>
                <div style={{ fontSize: 12, color: "#93c5fd", fontStyle: "italic", lineHeight: 1.5 }}>{extractedQ}</div>
              </div>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6 }}>
              <button
                onClick={() => { setStatus("idle"); setResult(""); }}
                style={{ background: "none", border: "none", cursor: "pointer", color: "#3a2060", fontSize: 10, fontFamily: "inherit" }}
                onMouseEnter={e => (e.currentTarget.style.color = "#aaaaaa")}
                onMouseLeave={e => (e.currentTarget.style.color = "#3a2060")}
              >✕ clear</button>
            </div>
          </div>
        );
      })()}

      {status === "error" && result && (
        <div style={{ marginTop: 10, fontSize: 11, color: "#f87171", background: "#2e2e2e", border: "1px solid #4a1010", borderRadius: 8, padding: "8px 12px" }}>
          {result}
        </div>
      )}
    </div>
  );
}

function PanelField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <label style={panelLabelStyle}>{label}</label>
      {children}
    </div>
  );
}

function PanelTField({ label, placeholder, rows, value, onChange, onBlur }: {
  label: string; placeholder?: string; rows?: number;
  value: string;
  onChange: (v: string) => void;
  onBlur: (v: string) => void;
}) {
  return (
    <PanelField label={label}>
      {rows ? (
        <textarea rows={rows}
          style={{ ...panelInputStyle, resize: "vertical", lineHeight: 1.65, fontFamily: "monospace", fontSize: 12 }}
          value={value}
          onChange={e => onChange(e.target.value)}
          onBlur={e => onBlur(e.target.value)}
          placeholder={placeholder}
        />
      ) : (
        <input style={panelInputStyle}
          value={value}
          onChange={e => onChange(e.target.value)}
          onBlur={e => onBlur(e.target.value)}
          placeholder={placeholder}
        />
      )}
    </PanelField>
  );
}

function extractQuestions(text: string): string[] {
  if (!text) return [];
  const clean = text
    .replace(/<[^>]+>/g, " ")
    .replace(/\{[^}]+\}/g, " ")
    .replace(/\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const questions: string[] = [];
  const regex = /[^.!?]*\?/g;
  let m;
  while ((m = regex.exec(clean)) !== null) {
    const q = m[0].trim();
    if (q.length > 4) questions.push(q);
  }
  return questions;
}

// extrai texto entre <question-start> e <question-end>; retorna undefined se não há tags
function extractTaggedQuestion(text: string): string | undefined {
  const m = text.match(/<question-start>([\s\S]*?)<question-end>/);
  if (!m) return undefined;
  return m[1].replace(/\n/g, " ").replace(/\s+/g, " ").trim();
}

// remove as tags <question-start> e <question-end> mas mantém o texto entre elas
export function stripQuestionTags(text: string): string {
  return text.replace(/<question-start>/g, "").replace(/<question-end>/g, "");
}

/* ── Source picker para blocos retomada ── */
const RETOMADA_SOURCE_DEFS: { id: string; label: string; desc: string; icon: string; color: string; bg: string; exclusive?: string }[] = [
  { id: "mapa360",        label: "Mapa 360 — completo",  desc: "Todos os itens do perfil, sem janela de tempo",               icon: "🧭", color: "#a855f7", bg: "#1e0d35", exclusive: "mapa360_win" },
  { id: "mapa360_7",      label: "Mapa 360 — 7 dias de atividade",    desc: "Itens do Mapa 360 dos últimos 7 dias de atividade",   icon: "🧭", color: "#a855f7", bg: "#1e0d35", exclusive: "mapa360_win" },
  { id: "mapa360_14",     label: "Mapa 360 — 14 dias de atividade",   desc: "Itens do Mapa 360 dos últimos 14 dias de atividade",  icon: "🧭", color: "#a855f7", bg: "#1e0d35", exclusive: "mapa360_win" },
  { id: "mapa360_21",     label: "Mapa 360 — 21 dias de atividade",   desc: "Itens do Mapa 360 dos últimos 21 dias de atividade",  icon: "🧭", color: "#a855f7", bg: "#1e0d35", exclusive: "mapa360_win" },
  { id: "mapa360_30",     label: "Mapa 360 — 30 dias de atividade",   desc: "Itens do Mapa 360 dos últimos 30 dias de atividade",  icon: "🧭", color: "#a855f7", bg: "#1e0d35", exclusive: "mapa360_win" },
  { id: "mapa360_60",     label: "Mapa 360 — 60 dias de atividade",   desc: "Itens do Mapa 360 dos últimos 60 dias de atividade",  icon: "🧭", color: "#a855f7", bg: "#1e0d35", exclusive: "mapa360_win" },
  { id: "book",           label: "Livros (RAG)",          desc: "Trechos relevantes dos livros indexados",                     icon: "📚", color: "#f59e0b", bg: "#1e1500", exclusive: undefined },
  { id: "compactados_7",  label: "Logs — 7 dias de atividade",  desc: "Sessões compactadas dos últimos 7 dias de atividade",  icon: "🕐", color: "#34d399", bg: "#0d1f1a", exclusive: "compactados" },
  { id: "compactados_14", label: "Logs — 14 dias de atividade", desc: "Sessões compactadas dos últimos 14 dias de atividade", icon: "🕐", color: "#34d399", bg: "#0d1f1a", exclusive: "compactados" },
  { id: "compactados_21", label: "Logs — 21 dias de atividade", desc: "Sessões compactadas dos últimos 21 dias de atividade", icon: "🕐", color: "#34d399", bg: "#0d1f1a", exclusive: "compactados" },
  { id: "compactados_30", label: "Logs — 30 dias de atividade", desc: "Sessões compactadas dos últimos 30 dias de atividade", icon: "🕐", color: "#34d399", bg: "#0d1f1a", exclusive: "compactados" },
  { id: "compactados_60", label: "Logs — 60 dias de atividade", desc: "Sessões compactadas dos últimos 60 dias de atividade", icon: "🕐", color: "#34d399", bg: "#0d1f1a", exclusive: "compactados" },
  { id: "last_node",      label: "Last Node",                  desc: "Última resposta do mentee nesta sessão (node anterior)",            icon: "↩", color: "#fb923c", bg: "#2a1408", exclusive: undefined },
  { id: "last_nodes",     label: "Last Nodes",                 desc: "Todas as respostas do mentee nesta sessão (todos os nodes anteriores)", icon: "↩", color: "#fb923c", bg: "#2a1408", exclusive: undefined },
];

function RetomadaSourcePicker({ sources, onChange }: { sources: string[]; onChange: (next: string[]) => void }) {
  const [open, setOpen] = useState(false);

  const toggle = (id: string) => {
    const def = RETOMADA_SOURCE_DEFS.find(d => d.id === id);
    if (sources.includes(id)) {
      const next = sources.filter(s => s !== id);
      onChange(next.length ? next : ["mapa360"]);
    } else {
      const next = def?.exclusive
        ? [...sources.filter(s => !RETOMADA_SOURCE_DEFS.find(d => d.id === s && d.exclusive === def.exclusive)), id]
        : [...sources, id];
      onChange(next);
    }
  };

  const activeLabels = sources.map(s => RETOMADA_SOURCE_DEFS.find(d => d.id === s)?.label ?? s).join(", ");

  return (
    <div style={{ position: "relative" }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#cccccc", textTransform: "uppercase", marginBottom: 6 }}>Context sources</div>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
          background: "#1e0d35", border: "1.5px solid #a855f7", borderRadius: 10, padding: "10px 14px",
          cursor: "pointer", fontFamily: "inherit", textAlign: "left",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 15 }}>🧭</span>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#dddddd" }}>{activeLabels || "Nenhuma fonte selecionada"}</div>
            <div style={{ fontSize: 10, color: "#7a4a9a", marginTop: 1 }}>Clique para editar</div>
          </div>
        </div>
        <span style={{ fontSize: 11, color: "#a855f7", marginLeft: 8 }}>{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div style={{
          position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0, zIndex: 99,
          background: "#1a1a2a", border: "1.5px solid #a855f7", borderRadius: 10,
          boxShadow: "0 8px 32px rgba(0,0,0,0.6)", overflow: "hidden",
          maxHeight: 320, overflowY: "auto",
        }}>
          {RETOMADA_SOURCE_DEFS.map((def, i) => {
            const active = sources.includes(def.id);
            const isFirstMapa360Win = def.exclusive === "mapa360_win" && RETOMADA_SOURCE_DEFS[i - 1]?.exclusive !== "mapa360_win";
            const isFirstCompact = def.exclusive === "compactados" && RETOMADA_SOURCE_DEFS[i - 1]?.exclusive !== "compactados";
            return (
              <Fragment key={def.id}>
                {isFirstMapa360Win && (
                  <div style={{ padding: "6px 14px 4px", fontSize: 9, fontWeight: 700, letterSpacing: "0.1em", color: "#555555", textTransform: "uppercase" }}>
                    Mapa 360 (escolha uma janela)
                  </div>
                )}
                {isFirstCompact && (
                  <div style={{ padding: "6px 14px 4px", fontSize: 9, fontWeight: 700, letterSpacing: "0.1em", color: "#555555", textTransform: "uppercase", borderTop: "1px solid #2a2a3a" }}>
                    Logs de sessões (escolha um período)
                  </div>
                )}
                <button
                  onClick={() => toggle(def.id)}
                  style={{
                    width: "100%", display: "flex", alignItems: "center", gap: 10,
                    padding: "10px 14px", background: active ? def.bg : "transparent",
                    border: "none", borderBottom: "1px solid #2a2a3a", cursor: "pointer",
                    fontFamily: "inherit", textAlign: "left", transition: "background .12s",
                  }}
                  onMouseEnter={e => { if (!active) e.currentTarget.style.background = "#252535"; }}
                  onMouseLeave={e => { if (!active) e.currentTarget.style.background = "transparent"; }}
                >
                  <span style={{ fontSize: 16, flexShrink: 0 }}>{def.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: active ? def.color : "#aaaaaa" }}>{def.label}</div>
                    <div style={{ fontSize: 10, color: active ? "#7a7a9a" : "#555555", marginTop: 1, lineHeight: 1.4 }}>{def.desc}</div>
                  </div>
                  <div style={{
                    width: 16, height: 16, borderRadius: "50%", flexShrink: 0,
                    background: active ? def.color : "transparent",
                    border: `2px solid ${active ? def.color : "#444444"}`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    {active && <span style={{ fontSize: 9, color: "#000", fontWeight: 900 }}>✓</span>}
                  </div>
                </button>
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}

function RightPanel({ node, onChange, onDelete, onClose, onIaFalaGenerated, onGlobalBookToggle, suggestedQuestions, prevBlockKind }: {
  node: FlowNode;
  onChange: (patch: Partial<FlowNode>) => void;
  onDelete: () => void;
  onClose: () => void;
  onIaFalaGenerated?: (text: string) => void;
  onGlobalBookToggle?: (useBook: boolean) => void;
  suggestedQuestions?: string[];
  prevBlockKind?: string;
}) {
  const m = KIND[node.kind];

  // questionForNext efetivo: campo explícito → <question-start> tag → ""
  const effectiveQFN = (text: string, stored: string) =>
    stored || extractTaggedQuestion(text) || "";

  // estado local — espelha o nó e persiste imediatamente a cada tecla
  const [local, setLocal] = useState({
    label:            node.label,
    text:             node.text             ?? "",
    displayText:      node.displayText      ?? "",
    stageName:        node.stageName        ?? "",
    responseKey:      node.responseKey      ?? "",
    nextId:           node.nextId           ?? "",
    iaSystemPrompt:   node.iaSystemPrompt   ?? DEFAULT_IA_SYSTEM_PROMPT,
    iaSpeechPrompt:   node.iaSpeechPrompt   ?? DEFAULT_IA_SPEECH_PROMPT,
    iaModel:          node.iaModel          ?? "deepseek-chat",
    questionForNext:  effectiveQFN(node.text ?? "", node.questionForNext ?? ""),
    iaSource:         node.iaSource         ?? "mapa360",
    iaSourceKey:      node.iaSourceKey      ?? "",
    useBook:          node.useBook          ?? false,
    iaSources:        node.iaSources        ?? [node.iaSource ?? "mapa360", ...(node.useBook ? ["book"] : [])],
  });
  const [detectedQuestions, setDetectedQuestions] = useState<string[]>([]);

  // sincroniza só quando muda o nó selecionado
  const prevIdRef = useRef(node.id);
  useEffect(() => {
    if (prevIdRef.current !== node.id) {
      prevIdRef.current = node.id;
      setLocal({
        label:            node.label,
        text:             node.text             ?? "",
        displayText:      node.displayText      ?? "",
        stageName:        node.stageName        ?? "",
        responseKey:      node.responseKey      ?? "",
        nextId:           node.nextId           ?? "",
        iaSystemPrompt:   node.iaSystemPrompt   ?? DEFAULT_IA_SYSTEM_PROMPT,
        iaSpeechPrompt:   node.iaSpeechPrompt   ?? DEFAULT_IA_SPEECH_PROMPT,
        iaModel:          node.iaModel          ?? "deepseek-chat",
        questionForNext:  effectiveQFN(node.text ?? "", node.questionForNext ?? ""),
        iaSource:         node.iaSource         ?? "mapa360",
        iaSourceKey:      node.iaSourceKey      ?? "",
        useBook:          node.useBook          ?? false,
        iaSources:        node.iaSources        ?? [node.iaSource ?? "mapa360", ...(node.useBook ? ["book"] : [])],
      });
      setDetectedQuestions([]);
    }
  });

  // commit um campo específico ao desfocar
  const commit = (field: keyof typeof local, value: string) => {
    const patch: Partial<FlowNode> = {};
    if (field === "label")           patch.label           = value || node.label;
    if (field === "text")            patch.text            = value || undefined;
    if (field === "displayText")     patch.displayText     = value || undefined;
    if (field === "stageName")       patch.stageName       = value || undefined;
    if (field === "responseKey")     patch.responseKey     = value || undefined;
    if (field === "nextId")          patch.nextId          = value || undefined;
    if (field === "iaSystemPrompt")  patch.iaSystemPrompt  = value || undefined;
    if (field === "iaSpeechPrompt")  patch.iaSpeechPrompt  = value || undefined;
    if (field === "iaModel")         patch.iaModel         = value || undefined;
    if (field === "questionForNext") patch.questionForNext = value || undefined;
    if (field === "iaSource")        patch.iaSource        = (value as FlowNode["iaSource"]) || undefined;
    if (field === "iaSourceKey")     patch.iaSourceKey     = value || undefined;
    onChange(patch);
  };


  return (
    <div
      onMouseDown={e => e.stopPropagation()} // impede que cliques no painel cheguem ao canvas
      style={{
        position: "absolute", right: 0, top: 0, bottom: 0, width: 380,
        background: "#2a2a2a", borderLeft: `2px solid ${m.border}`,
        display: "flex", flexDirection: "column", zIndex: 50,
        fontFamily: "'Quicksand',system-ui,sans-serif",
        boxShadow: "-8px 0 32px rgba(0,0,0,.4)",
      }}>
      {/* header */}
      <div style={{ padding: "16px 18px 14px", borderBottom: "1px solid #484848", display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ width: 34, height: 34, borderRadius: 9, background: m.color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 17, flexShrink: 0 }}>
          {m.icon}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", color: "#9a9a9a", textTransform: "uppercase" }}>{m.label}</div>
          <div style={{ fontSize: 14, fontWeight: 700, color: m.textColor, marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{local.label || node.label}</div>
        </div>
        <button onClick={onDelete} style={{ background: "rgba(239,68,68,.14)", border: "1px solid rgba(239,68,68,.3)", color: "#f87171", borderRadius: 7, padding: "5px 10px", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
          Delete
        </button>
        <button onClick={onClose} style={{ background: "none", border: "none", color: "#cccccc", cursor: "pointer", fontSize: 20, padding: "2px 4px", lineHeight: 1 }}>✕</button>
      </div>

      {/* type badge + description */}
      <div style={{ padding: "12px 18px", background: `${m.color}0f`, borderBottom: "1px solid #484848" }}>
        <div style={{ fontSize: 12, color: m.textColor, opacity: 0.8, lineHeight: 1.5 }}>{m.description}</div>
      </div>

      {/* fields */}
      <div style={{ flex: 1, overflowY: "auto", padding: "20px 18px 30px" }}>

        <PanelTField label="Block name" value={local.label} onChange={v => { setLocal(l => ({ ...l, label: v })); commit("label", v); }} onBlur={v => commit("label", v)} />

        {/* stage_start */}
        {node.kind === "stage_start" && (() => {
          const STAGE_NAMES_PT = ["Breathing", "Gratitude", "Teaching", "Journal", "Takeaway"];
          const ROMAN_LIST = ["I", "II", "III", "IV", "V"];
          const current = (node.stageNum ?? 1) - 1; // 0-indexed

          return (
            <>
              {/* seletor visual de etapa */}
              <PanelField label="Stage">
                <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
                  {ROMAN_LIST.map((r, i) => {
                    const isActive = i === current;
                    return (
                      <button key={i} onClick={() => onChange({ stageNum: i + 1, stageName: STAGE_NAMES_PT[i] })}
                        style={{
                          flex: 1, padding: "10px 0", borderRadius: 9, border: "1.5px solid",
                          borderColor: isActive ? "#60a5fa" : "#505050",
                          background: isActive ? "#505050" : "#323232",
                          color: isActive ? "#eeeeee" : "#bbbbbb",
                          fontWeight: 800, fontSize: 12, cursor: "pointer", fontFamily: "inherit",
                          transition: "all .12s",
                        }}
                      >{r}</button>
                    );
                  })}
                </div>

                {/* tracker visual com bolinhas */}
                <div style={{ display: "flex", alignItems: "center", gap: 4, margin: "4px 0 14px" }}>
                  {ROMAN_LIST.map((_, i) => {
                    const isDone = i < current;
                    const isCurrent = i === current;
                    return (
                      <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, flex: 1 }}>
                        <div style={{
                          width: "100%", aspectRatio: "1", borderRadius: "50%",
                          background: isDone ? "#4ade80" : isCurrent ? "#60a5fa" : "transparent",
                          border: isDone || isCurrent ? "none" : "1.5px dashed #505050",
                          display: "flex", alignItems: "center", justifyContent: "center",
                        }}>
                          {isDone && <svg width="10" height="10" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.5 3.5L13 5" stroke="#0e2c14" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* nome da etapa atual */}
                <div style={{ background: "#484848", border: "1px solid #3d2f7f", borderRadius: 8, padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.14em", color: "#9a9a9a", textTransform: "uppercase", marginBottom: 3 }}>Stage {node.stageNum ?? 1}</div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: "#eeeeee" }}>{STAGE_NAMES_PT[current]}</div>
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: "#888888" }}>{ROMAN_LIST[current]}</div>
                </div>
              </PanelField>

              <PanelTField label="Custom name (optional)" placeholder={STAGE_NAMES_PT[current]} value={local.stageName} onChange={v => { setLocal(l => ({ ...l, stageName: v })); commit("stageName", v); }} onBlur={v => commit("stageName", v)} />
            </>
          );
        })()}

        {/* mentor_speak — tela + TTS com sintaxe de marcadores */}
        {node.kind === "mentor_speak" && (() => {
          const segs = parseSegments(local.text);
          const hasMarkers = segs.some(s => s.marker !== "implicit");
          const mode = node.ttsMode ?? "single";

          return (
            <>
              {/* modo de geração — seletor por bloco */}
              <div style={{ marginBottom: 20 }}>
                <button
                  onClick={() => onChange({ ttsMode: "single" })}
                  style={{
                    width: "100%", padding: "10px 14px", borderRadius: 9,
                    border: `1.5px solid ${mode === "single" ? "#4ade80" : "#484848"}`,
                    background: mode === "single" ? "#252525" : "#282828",
                    display: "flex", alignItems: "center", gap: 10,
                    cursor: "pointer", fontFamily: "inherit", marginBottom: 6,
                    transition: "all .15s",
                  }}
                >
                  <span style={{ fontSize: 16 }}>🎵</span>
                  <div style={{ flex: 1, textAlign: "left" }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: mode === "single" ? "#4ade80" : "#5a6070" }}>Single audio</div>
                    <div style={{ fontSize: 10, color: "#3a4030", marginTop: 2 }}>All text in a single TTS call</div>
                  </div>
                  {mode === "single" && <span style={{ fontSize: 12, color: "#4ade80" }}>✓</span>}
                </button>
                <button
                  onClick={() => onChange({ ttsMode: "multi" })}
                  style={{
                    width: "100%", padding: "7px 12px", borderRadius: 7,
                    border: `1px solid ${mode === "multi" ? "#60a5fa" : "#15121e"}`,
                    background: "transparent",
                    display: "flex", alignItems: "center", gap: 8,
                    cursor: "pointer", fontFamily: "inherit",
                    transition: "all .15s", opacity: mode === "multi" ? 1 : 0.55,
                  }}
                >
                  <span style={{ fontSize: 13 }}>🎙</span>
                  <span style={{ fontSize: 11, color: mode === "multi" ? "#eeeeee" : "#bbbbbb" }}>Multiple audio clips</span>
                  {mode === "multi" && <span style={{ fontSize: 11, color: "#aaaaaa", marginLeft: "auto" }}>✓</span>}
                </button>
              </div>

              {/* ── COMO CONTROLAR A VOZ ── */}
              <div style={{ marginBottom: 16, background: "#2e2e2e", border: "1px solid #505050", borderRadius: 10, padding: "14px 16px" }}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#9a9a9a", textTransform: "uppercase", marginBottom: 12 }}>How to control pause and rhythm</div>

                {/* precise pause */}
                <div style={{ marginBottom: 14, padding: "9px 11px", background: "#2e2e2e", border: "1px solid #1a5c2a", borderRadius: 7 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "#34d399", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 7 }}>✓ Precise pause — use this</div>
                  {[
                    { tag: '<break time="0.5s" />', desc: "0.5s of silence" },
                    { tag: '<break time="1.5s" />', desc: "1.5s of silence" },
                    { tag: '<break time="3.0s" />', desc: "maximum recommended" },
                  ].map(r => (
                    <div key={r.tag} style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 4 }}>
                      <code style={{ background: "#484848", color: "#34d399", padding: "2px 6px", borderRadius: 4, fontSize: 10, fontFamily: "monospace", flexShrink: 0 }}>{r.tag}</code>
                      <span style={{ fontSize: 10, color: "#3a6050" }}>{r.desc}</span>
                    </div>
                  ))}
                </div>

                {/* punctuation pauses */}
                <div style={{ fontSize: 10, fontWeight: 700, color: "#eeeeee", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 7 }}>Punctuation (approximate)</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 14 }}>
                  {[
                    { tag: "...", desc: "~0.7s — inconsistent" },
                    { tag: "—",  desc: "~0.4s — em dash" },
                    { tag: ",",  desc: "~0.2s" },
                  ].map(r => (
                    <div key={r.tag} style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                      <code style={{ background: "#484848", color: "#aaaaaa", padding: "2px 8px", borderRadius: 5, fontSize: 12, fontFamily: "monospace", flexShrink: 0, minWidth: 28, textAlign: "center" }}>{r.tag}</code>
                      <span style={{ fontSize: 11, color: "#cccccc" }}>{r.desc}</span>
                    </div>
                  ))}
                </div>

                {/* long silence */}
                <div style={{ fontSize: 10, fontWeight: 700, color: "#eeeeee", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 7 }}>Long silence</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 14 }}>
                  <code style={{ background: "#484848", color: "#fbbf24", padding: "2px 7px", borderRadius: 5, fontSize: 10, fontFamily: "monospace", flexShrink: 0 }}>{"{wait=10}"}</code>
                  <span style={{ fontSize: 11, color: "#cccccc" }}>10s of real silence (2 separate requests)</span>
                </div>

                {/* questions — new section */}
                <div style={{ borderTop: "1px solid #1e1840", paddingTop: 12, marginBottom: 8 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "#60a5fa", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>Questions (auto-send)</div>
                  <div style={{ background: "#282828", border: "1px solid #1a3058", borderRadius: 7, padding: "9px 11px", marginBottom: 8 }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                        <code style={{ background: "#2a2a2a", color: "#60a5fa", padding: "2px 6px", borderRadius: 4, fontSize: 10, fontFamily: "monospace", flexShrink: 0, whiteSpace: "nowrap" }}>&lt;question-start&gt;</code>
                        <span style={{ fontSize: 10, color: "#2a5090" }}>start of question</span>
                      </div>
                      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                        <code style={{ background: "#2a2a2a", color: "#60a5fa", padding: "2px 6px", borderRadius: 4, fontSize: 10, fontFamily: "monospace", flexShrink: 0, whiteSpace: "nowrap" }}>&lt;question-end&gt;</code>
                        <span style={{ fontSize: 10, color: "#2a5090" }}>end of question</span>
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: 10, color: "#3a4a60", lineHeight: 1.7 }}>
                    The text between the tags is spoken normally and automatically sent to <strong style={{ color: "#60a5fa" }}>Question for next block</strong>.
                  </div>
                  <div style={{ marginTop: 8, background: "#282828", border: "1px solid #1a3058", borderRadius: 6, padding: "8px 10px" }}>
                    <code style={{ fontSize: 10, color: "#4a6a90", fontFamily: "monospace", lineHeight: 1.8, whiteSpace: "pre-wrap" }}>{`…what happened today?\n\n<question-start>\nWhat would you do differently?\n<question-end>`}</code>
                  </div>
                </div>

                <div style={{ fontSize: 10, color: "#888888", lineHeight: 1.6, borderTop: "1px solid #1e1840", paddingTop: 8 }}>
                  <strong style={{ color: "#f87171" }}>{"{t=N}"} does not create a pause</strong> — it is removed before TTS. Use <code style={{ fontFamily: "monospace", color: "#34d399" }}>&lt;break time="Xs" /&gt;</code>.
                </div>
              </div>

              {/* textarea */}
              <PanelField label="Mentor text">
                <textarea
                  style={{ ...panelInputStyle, resize: "vertical", minHeight: 180, lineHeight: 1.7, fontFamily: "monospace", fontSize: 12 }}
                  value={local.text}
                  onChange={e => {
                    const v = e.target.value;
                    setLocal(l => ({ ...l, text: v }));
                    commit("text", v);
                    // auto-extrai pergunta tagged e popula questionForNext
                    const tagged = extractTaggedQuestion(v);
                    if (tagged !== undefined) {
                      setLocal(l => ({ ...l, text: v, questionForNext: tagged }));
                      commit("questionForNext", tagged);
                      onChange({ questionForNext: tagged || undefined });
                    }
                  }}
                  onBlur={e => commit("text", e.target.value)}
                  placeholder={`{t=0}\nClose your eyes... Let's begin...\n\n{t=45}\nThoughts may come... Let them come... Let them pass...\n\n{t=95}\nKeep breathing slowly...`}
                />
              </PanelField>

              {/* texto exibido na tela (sem SSML) */}
              <PanelField label="Text displayed on screen (optional)">
                <textarea
                  style={{ ...panelInputStyle, resize: "vertical", minHeight: 80, lineHeight: 1.7, fontSize: 13 }}
                  value={local.displayText}
                  onChange={e => { setLocal(l => ({ ...l, displayText: e.target.value })); commit("displayText", e.target.value); }}
                  onBlur={e => commit("displayText", e.target.value)}
                  placeholder="If empty, displays the script without SSML tags. Fill in to show different text on screen."
                />
              </PanelField>

              {/* pergunta para o próximo bloco */}
              {(() => {
                const taggedQ = extractTaggedQuestion(local.text);
                const hasTag = taggedQ !== undefined && taggedQ !== "";

                return (
                  <div style={{ marginBottom: 20 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                      <label style={panelLabelStyle}>Question for next block</label>
                      {!hasTag && (
                        <button
                          onClick={() => setDetectedQuestions(extractQuestions(local.text))}
                          style={{ background: "#2a2a2a", border: "1px solid #1a3878", color: "#60a5fa", borderRadius: 6, padding: "3px 9px", fontSize: 10, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
                        >
                          🔍 Detect
                        </button>
                      )}
                    </div>

                    {/* chip locked — só aparece quando há tag no texto */}
                    {hasTag && (
                      <div style={{ background: "#282828", border: "1.5px solid #1a3878", borderRadius: 8, padding: "4px 8px 8px", marginBottom: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                          <code style={{ background: "#2a2a2a", color: "#60a5fa", fontSize: 9, fontFamily: "monospace", padding: "2px 6px", borderRadius: 4 }}>&lt;question-start&gt;</code>
                          <div style={{ fontSize: 9, color: "#2a5090", marginLeft: "auto" }}>linked to text</div>
                        </div>
                        <div style={{
                          background: "#2a2a2a", border: "1px solid #2a4878", borderRadius: 6,
                          padding: "9px 12px", fontSize: 13, color: "#93c5fd",
                          lineHeight: 1.6, fontStyle: "italic",
                          userSelect: "none", pointerEvents: "none",
                        }}>
                          {taggedQ}
                        </div>
                        <div style={{ marginTop: 6, fontSize: 9, color: "#2a3a50" }}>
                          Edit the text in the field above to change this question.
                        </div>
                      </div>
                    )}

                    {/* textarea manual — só aparece quando NÃO há tag */}
                    {!hasTag && (
                      <>
                        {detectedQuestions.length > 0 && (
                          <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 8 }}>
                            {detectedQuestions.map((q, i) => (
                              <button key={i} onClick={() => { setLocal(l => ({ ...l, questionForNext: q })); commit("questionForNext", q); }}
                                style={{
                                  display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left",
                                  background: local.questionForNext === q ? "#2a2a2a" : "#282828",
                                  border: `1px solid ${local.questionForNext === q ? "#60a5fa" : "#555555"}`,
                                  borderRadius: 7, padding: "7px 10px", cursor: "pointer", fontFamily: "inherit",
                                }}>
                                <span style={{ fontSize: 9, color: "#2a5090", fontWeight: 700, flexShrink: 0 }}>{i + 1}</span>
                                <span style={{ fontSize: 11, color: "#60a5fa", fontStyle: "italic", lineHeight: 1.4 }}>{q}</span>
                                {local.questionForNext === q && <span style={{ fontSize: 9, color: "#60a5fa", marginLeft: "auto" }}>✓</span>}
                              </button>
                            ))}
                          </div>
                        )}
                        <textarea rows={2}
                          style={{ ...panelInputStyle, resize: "vertical", lineHeight: 1.6, fontSize: 12 }}
                          value={local.questionForNext}
                          onChange={e => { setLocal(l => ({ ...l, questionForNext: e.target.value })); commit("questionForNext", e.target.value); }}
                          onBlur={e => commit("questionForNext", e.target.value)}
                          placeholder="Write the question to send to the next block (or use <question-start> in the text)…"
                        />
                      </>
                    )}

                    <div style={{ marginTop: 5, fontSize: 10, color: "#2a3a28", lineHeight: 1.5 }}>
                      Not spoken via TTS — used to display in the following Mentee Speaks block.
                    </div>
                  </div>
                );
              })()}

              {/* preview dos segmentos parseados */}
              {segs.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#9a9a9a", textTransform: "uppercase", marginBottom: 8 }}>
                    {hasMarkers ? `${segs.length} segment${segs.length > 1 ? "s" : ""} detected` : "1 segment (no markers)"}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {segs.map((seg, i) => (
                      <div key={i} style={{ background: "#2e2e2e", border: "1px solid #1e1840", borderRadius: 8, padding: "9px 12px", display: "flex", gap: 10 }}>
                        {/* badge de tempo */}
                        <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 54 }}>
                          <div style={{ background: seg.marker === "t" ? "#505050" : seg.marker === "wait" ? "#1a1505" : "#1a1a1a", border: `1px solid ${seg.marker === "t" ? "#666666" : seg.marker === "wait" ? "#5c4a10" : "#2d2d2d"}`, borderRadius: 6, padding: "3px 7px", fontSize: 10, fontWeight: 700, color: seg.marker === "t" ? "#60a5fa" : seg.marker === "wait" ? "#fbbf24" : "#6b7280", fontFamily: "monospace", whiteSpace: "nowrap" }}>
                            {seg.marker === "t" ? `t=${seg.seconds}s` : seg.marker === "wait" ? `+${seg.seconds}s` : "t=0s"}
                          </div>
                          {hasMarkers && seg.absSeconds !== undefined && seg.marker !== "t" && (
                            <div style={{ fontSize: 9, color: "#bbbbbb" }}>abs: {seg.absSeconds}s</div>
                          )}
                        </div>
                        {/* texto preview */}
                        <div style={{ fontSize: 11, color: "rgba(255,255,255,.55)", lineHeight: 1.5, overflow: "hidden" }}>
                          {seg.text.slice(0, 90)}{seg.text.length > 90 ? "…" : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          );
        })()}

        {/* ── MEDITATION — painel informativo ── */}
        {node.kind === "meditation" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#2a2a2a", border: "1px solid #2a2870", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#88aadd", textTransform: "uppercase", marginBottom: 12 }}>Execution logic</div>
              {[
                { n: "1", text: "Reads the current meditation index from the user's database" },
                { n: "2", text: "Selects the next meditation from the library" },
                { n: "3", text: "Plays the full script via TTS" },
                { n: "4", text: "When done, saves the current index → advances to the next block in the flow" },
              ].map(s => (
                <div key={s.n} style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "flex-start" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#60a5fa", color: "#88aadd", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                  <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>{s.text}</span>
                </div>
              ))}
            </div>
            <div style={{ background: "#2a2a2a", border: "1px solid #2a2870", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#88aadd", textTransform: "uppercase", marginBottom: 10 }}>Cycle rule</div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>↺</span>
                <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>
                  When the user reaches the <strong style={{ color: "#dddddd" }}>last meditation</strong> in the library and completes it, the system <strong style={{ color: "#dddddd" }}>automatically returns to meditation 1</strong> and the cycle restarts.
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>→</span>
                <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>
                  Each session uses exactly <strong style={{ color: "#dddddd" }}>one meditation</strong>. The next session will always play the meditation following the previous session's.
                </span>
              </div>
              <div style={{ marginTop: 14, padding: "10px 12px", background: "#333333", borderRadius: 8, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 10, fontFamily: "monospace" }}>
                {["M1", "M2", "M3", "M4"].map((m, i, arr) => (
                  <span key={m} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ background: "#2a2a2a", color: "#88aadd", border: "1px solid #2a2870", borderRadius: 5, padding: "2px 8px" }}>{m}</span>
                    {i < arr.length - 1
                      ? <span style={{ color: "#88aadd" }}>→</span>
                      : <span style={{ color: "#88aadd" }}>↩ M1</span>}
                  </span>
                ))}
              </div>
            </div>
            <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#88aadd" }}>Meditation library</div>
                <div style={{ fontSize: 10, color: "#999999", marginTop: 3 }}>Configure scripts in 🧘 Meditations</div>
              </div>
              <span style={{ fontSize: 20 }}>🧘</span>
            </div>
            <div style={{ background: "#252525", border: "1px solid #404040", borderRadius: 8, padding: "9px 12px", fontSize: 10, color: "#bbbbbb", fontFamily: "monospace" }}>
              No fixed text — one meditation per session, content generated at runtime
            </div>
          </div>
        )}

        {/* ── TEACHING — painel informativo ── */}
        {node.kind === "teaching" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

            {/* lógica principal */}
            <div style={{ background: "#2a2a2a", border: "1px solid #5c1858", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#f472b6", textTransform: "uppercase", marginBottom: 12 }}>Execution logic</div>
              {[
                { n: "1", text: "Reads the index of the last lesson played (lesson_progress in database)" },
                { n: "2", text: "Advances to the next index in the Teachings library" },
                { n: "3", text: "Plays that lesson's content via TTS" },
                { n: "4", text: "Saves the current index as the last completed lesson" },
              ].map(s => (
                <div key={s.n} style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "flex-start" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#f472b6", color: "#f472b6", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                  <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>{s.text}</span>
                </div>
              ))}
            </div>

            {/* regra do ciclo */}
            <div style={{ background: "#2a2a2a", border: "1px solid #5c1858", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#f472b6", textTransform: "uppercase", marginBottom: 10 }}>Cycle rule</div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>↺</span>
                <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>
                  When the user reaches the <strong style={{ color: "#f9a8d4" }}>last lesson</strong> in the library and completes it, the system <strong style={{ color: "#f9a8d4" }}>automatically returns to lesson 1</strong> and the cycle restarts.
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>→</span>
                <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>
                  Each session advances exactly <strong style={{ color: "#f9a8d4" }}>one lesson</strong>. The next session will always play the lesson following the previous session's.
                </span>
              </div>
              {/* diagrama visual do ciclo */}
              <div style={{ marginTop: 14, padding: "10px 12px", background: "#333333", borderRadius: 8, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 10, fontFamily: "monospace" }}>
                {["L1", "L2", "L3", "L4", "L5"].map((l, i, arr) => (
                  <span key={l} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ background: "#2e2e2e", color: "#f472b6", border: "1px solid #5c1858", borderRadius: 5, padding: "2px 8px" }}>{l}</span>
                    {i < arr.length - 1
                      ? <span style={{ color: "#888888" }}>→</span>
                      : <span style={{ color: "#f472b6" }}>↩ L1</span>}
                  </span>
                ))}
              </div>
            </div>

            <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#f472b6" }}>Teachings library</div>
                <div style={{ fontSize: 10, color: "#999999", marginTop: 3 }}>Edit lessons in 📖 Teachings</div>
              </div>
              <span style={{ fontSize: 20 }}>📖</span>
            </div>

            <div style={{ background: "#252525", border: "1px solid #404040", borderRadius: 8, padding: "9px 12px", fontSize: 10, color: "#bbbbbb", fontFamily: "monospace" }}>
              No fixed text — lesson selected dynamically at runtime
            </div>
          </div>
        )}

        {/* diary */}
        {node.kind === "diary" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#2a2a2a", border: "1px solid #5c3010", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#fb923c", textTransform: "uppercase", marginBottom: 12 }}>Execution logic</div>
              {[
                { n: "1", text: "Reads the index of the last journal flow played (localStorage)" },
                { n: "2", text: "Runs the blocks of the selected flow (defined in 📓 Journal)" },
              ].map(s => (
                <div key={s.n} style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "flex-start" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#fb923c", color: "#fb923c", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                  <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>{s.text}</span>
                </div>
              ))}
            </div>

            <div style={{ background: "#2a2a2a", border: "1px solid #5c3010", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#fb923c", textTransform: "uppercase", marginBottom: 10 }}>Cycle rule</div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>↺</span>
                <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>
                  When the user reaches the <strong style={{ color: "#fdba74" }}>last flow</strong> in the library and completes it, the system <strong style={{ color: "#fdba74" }}>automatically returns to flow 1</strong> and the cycle restarts.
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>→</span>
                <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>
                  Each session advances exactly <strong style={{ color: "#fdba74" }}>one flow</strong>. The next session will always play the flow following the previous session's.
                </span>
              </div>
              <div style={{ marginTop: 14, padding: "10px 12px", background: "#333333", borderRadius: 8, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 10, fontFamily: "monospace" }}>
                {["D1", "D2", "D3", "D4"].map((d, i, arr) => (
                  <span key={d} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ background: "#2a2a2a", color: "#fb923c", border: "1px solid #5c3010", borderRadius: 5, padding: "2px 8px" }}>{d}</span>
                    {i < arr.length - 1
                      ? <span style={{ color: "#3a2010" }}>→</span>
                      : <span style={{ color: "#fb923c" }}>↩ D1</span>}
                  </span>
                ))}
              </div>
            </div>

            <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#fb923c" }}>Journal Flow Library</div>
                <div style={{ fontSize: 10, color: "#999999", marginTop: 3 }}>Create and edit flows in 📓 Journal</div>
              </div>
              <span style={{ fontSize: 20 }}>📓</span>
            </div>

            <div style={{ background: "#252525", border: "1px solid #404040", borderRadius: 8, padding: "9px 12px", fontSize: 10, color: "#bbbbbb", fontFamily: "monospace" }}>
              No fixed text — flow selected dynamically at runtime
            </div>
          </div>
        )}

        {/* diary_response */}
        {node.kind === "diary_response" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#2a2a2a", border: "1px solid #5c3010", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#fb923c", textTransform: "uppercase", marginBottom: 12 }}>Execution logic</div>
              {[
                { n: "1", text: "Identifies which journal flow was just narrated by the previous Journal block" },
                { n: "2", text: "Takes the 'Question' field of that flow from the Journal library" },
                { n: "3", text: "Displays the question on the mentee screen and opens the microphone automatically" },
                { n: "4", text: "Records the response with response_key = diario" },
              ].map(s => (
                <div key={s.n} style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "flex-start" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#fb923c", color: "#fb923c", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                  <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>{s.text}</span>
                </div>
              ))}
            </div>
            <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#fb923c" }}>Question comes from</div>
                <div style={{ fontSize: 10, color: "#999999", marginTop: 3 }}>Journal → Question field of the current flow</div>
              </div>
              <span style={{ fontSize: 20 }}>📓</span>
            </div>
            <div style={{ background: "#252525", border: "1px solid #404040", borderRadius: 8, padding: "9px 12px", fontSize: 10, color: "#bbbbbb", fontFamily: "monospace" }}>
              No fixed text — question generated dynamically at runtime
            </div>
          </div>
        )}

        {/* gratidao */}
        {node.kind === "gratidao" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#2a2a2a", border: "1px solid #5c4800", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#fcd34d", textTransform: "uppercase", marginBottom: 12 }}>Execution logic</div>
              {[
                { n: "1", text: "Reads the index of the last gratitude flow played (localStorage)" },
                { n: "2", text: "Runs the blocks of the selected flow (defined in 🙏 Gratitude)" },
                { n: "3", text: "Plays the content via TTS following the flow block sequence" },
                { n: "4", text: "When done, saves the current index → advances to the next block in the flow" },
              ].map(s => (
                <div key={s.n} style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "flex-start" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#fcd34d", color: "#fcd34d", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                  <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>{s.text}</span>
                </div>
              ))}
            </div>
            <div style={{ background: "#2a2a2a", border: "1px solid #5c4800", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#fcd34d", textTransform: "uppercase", marginBottom: 10 }}>Cycle rule</div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>↺</span>
                <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>
                  When the user reaches the <strong style={{ color: "#fef08a" }}>last flow</strong> in the library and completes it, the system <strong style={{ color: "#fef08a" }}>automatically returns to flow 1</strong> and the cycle restarts.
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>→</span>
                <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>
                  Each session advances exactly <strong style={{ color: "#fef08a" }}>one flow</strong>. The next session will always play the flow following the previous session's.
                </span>
              </div>
              <div style={{ marginTop: 14, padding: "10px 12px", background: "#333333", borderRadius: 8, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 10, fontFamily: "monospace" }}>
                {["G1", "G2", "G3"].map((g, i, arr) => (
                  <span key={g} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ background: "#2a2a2a", color: "#fcd34d", border: "1px solid #5c4800", borderRadius: 5, padding: "2px 8px" }}>{g}</span>
                    {i < arr.length - 1
                      ? <span style={{ color: "#3a2010" }}>→</span>
                      : <span style={{ color: "#fcd34d" }}>↩ G1</span>}
                  </span>
                ))}
              </div>
            </div>
            <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#fcd34d" }}>Gratitude Flow Library</div>
                <div style={{ fontSize: 10, color: "#999999", marginTop: 3 }}>Create and edit flows in 🙏 Gratitude</div>
              </div>
              <span style={{ fontSize: 20 }}>🙏</span>
            </div>
            <div style={{ background: "#252525", border: "1px solid #404040", borderRadius: 8, padding: "9px 12px", fontSize: 10, color: "#bbbbbb", fontFamily: "monospace" }}>
              Sem texto fixo — flow selecionado dinamicamente em runtime
            </div>
          </div>
        )}

        {/* gratidao_response */}
        {node.kind === "gratidao_response" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#2a2a2a", border: "1px solid #5c4800", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#fcd34d", textTransform: "uppercase", marginBottom: 12 }}>Execution logic</div>
              {[
                { n: "1", text: "Identifies which gratitude flow was just narrated by the previous Gratitude block" },
                { n: "2", text: "Gets the 'Question' field from that flow in the Gratitude library" },
                { n: "3", text: "Displays the question on the mentee screen and opens the microphone automatically" },
                { n: "4", text: "Records the response with response_key = gratidao" },
              ].map(s => (
                <div key={s.n} style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "flex-start" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#fcd34d", color: "#fcd34d", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                  <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>{s.text}</span>
                </div>
              ))}
            </div>
            <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#fcd34d" }}>Question comes from</div>
                <div style={{ fontSize: 10, color: "#999999", marginTop: 3 }}>Gratitude → Question field of the current flow</div>
              </div>
              <span style={{ fontSize: 20 }}>🙏</span>
            </div>
            <div style={{ background: "#252525", border: "1px solid #404040", borderRadius: 8, padding: "9px 12px", fontSize: 10, color: "#bbbbbb", fontFamily: "monospace" }}>
              Sem texto fixo — pergunta gerada dinamicamente em runtime
            </div>
          </div>
        )}

        {/* retomada_flow */}
        {node.kind === "retomada_flow" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#2e2e2e", border: "1px solid #1a5c6a", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#67e8f9", textTransform: "uppercase", marginBottom: 12 }}>Execution logic</div>
              {[
                { n: "1", text: "Reads the index of the last takeaway flow played (localStorage)" },
                { n: "2", text: "Runs the blocks of the selected flow (defined in ✨ Takeaway)" },
                { n: "3", text: "Plays the content via TTS following the flow block sequence" },
                { n: "4", text: "When done, saves the current index → advances to the next block in the flow" },
              ].map(s => (
                <div key={s.n} style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "flex-start" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#67e8f9", color: "#67e8f9", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                  <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>{s.text}</span>
                </div>
              ))}
            </div>
            <div style={{ background: "#2e2e2e", border: "1px solid #1a5c6a", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#67e8f9", textTransform: "uppercase", marginBottom: 10 }}>Cycle rule</div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>↺</span>
                <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>
                  When the user reaches the <strong style={{ color: "#a5f3fc" }}>last flow</strong> in the library and completes it, the system <strong style={{ color: "#a5f3fc" }}>automatically returns to flow 1</strong> and the cycle restarts.
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <span style={{ fontSize: 18, flexShrink: 0 }}>→</span>
                <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>
                  Each session advances exactly <strong style={{ color: "#a5f3fc" }}>one flow</strong>. The next session will always play the flow following the previous session's.
                </span>
              </div>
              <div style={{ marginTop: 14, padding: "10px 12px", background: "#333333", borderRadius: 8, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 10, fontFamily: "monospace" }}>
                {["R1", "R2", "R3"].map((r, i, arr) => (
                  <span key={r} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ background: "#2e2e2e", color: "#67e8f9", border: "1px solid #1a5c6a", borderRadius: 5, padding: "2px 8px" }}>{r}</span>
                    {i < arr.length - 1
                      ? <span style={{ color: "#1a3040" }}>→</span>
                      : <span style={{ color: "#67e8f9" }}>↩ R1</span>}
                  </span>
                ))}
              </div>
            </div>
            <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#67e8f9" }}>Takeaway Flow Library</div>
                <div style={{ fontSize: 10, color: "#999999", marginTop: 3 }}>Create and edit flows in ✨ Takeaway</div>
              </div>
              <span style={{ fontSize: 20 }}>✨</span>
            </div>
            <div style={{ background: "#252525", border: "1px solid #404040", borderRadius: 8, padding: "9px 12px", fontSize: 10, color: "#bbbbbb", fontFamily: "monospace" }}>
              Sem texto fixo — flow selecionado dinamicamente em runtime
            </div>
          </div>
        )}

        {/* retomada_response */}
        {node.kind === "retomada_response" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#2e2e2e", border: "1px solid #1a5c6a", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#67e8f9", textTransform: "uppercase", marginBottom: 12 }}>Execution logic</div>
              {[
                { n: "1", text: "Identifies which takeaway flow was just narrated by the previous Takeaway block" },
                { n: "2", text: "Takes the 'Question' field of that flow from the Takeaway library" },
                { n: "3", text: "Displays the question on the mentee screen and opens the microphone automatically" },
                { n: "4", text: "Records the response with response_key = minha_vida" },
              ].map(s => (
                <div key={s.n} style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "flex-start" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#67e8f9", color: "#67e8f9", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                  <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>{s.text}</span>
                </div>
              ))}
            </div>
            <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#67e8f9" }}>Question comes from</div>
                <div style={{ fontSize: 10, color: "#999999", marginTop: 3 }}>Takeaway → Question field of the current flow</div>
              </div>
              <span style={{ fontSize: 20 }}>✨</span>
            </div>
            <div style={{ background: "#252525", border: "1px solid #404040", borderRadius: 8, padding: "9px 12px", fontSize: 10, color: "#bbbbbb", fontFamily: "monospace" }}>
              Sem texto fixo — pergunta gerada dinamicamente em runtime
            </div>
          </div>
        )}

        {/* wait */}
        {node.kind === "wait" && (
          <PanelField label="Duration (seconds)">
            <input type="number" min="0" style={panelInputStyle} value={node.seconds ?? 2}
              onChange={e => onChange({ seconds: Number(e.target.value) })} />
          </PanelField>
        )}

        {/* user_speak — mentee screen + question + database key */}
        {node.kind === "user_speak" && (
          <>
            <div style={{ marginBottom: 20 }}>
              <label style={panelLabelStyle}>Question displayed on screen</label>

              {/* unified toggle: appears whenever the previous block has a question (mentor_speak with questionForNext OR takeaway/AI Speaks) */}
              {(() => {
                const fromPrev = suggestedQuestions?.[0] ?? "";
                // mostra toggle sempre que há bloco anterior de mentor (com ou sem pergunta) ou retomada
                const hasPrevQuestion = !!prevBlockKind && ["mentor_speak", "retomada", "teaching", "diary", "gratidao", "retomada_flow"].includes(prevBlockKind);
                const isIaFala = prevBlockKind === "retomada";
                const choseFromPrev = !!node.useQuestionFromPrev;
                const choseManual = node.useQuestionFromPrev === false;

                return (
                  <>
                    {/* botões toggle — só quando há fonte de pergunta no bloco anterior */}
                    {hasPrevQuestion && (
                      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
                        {[
                          { val: true,  label: "✦ Question from previous block" },
                          { val: false, label: "⌘ Manual" },
                        ].map(opt => {
                          const active = opt.val ? choseFromPrev : choseManual;
                          return (
                            <button key={String(opt.val)} onClick={() => onChange({ useQuestionFromPrev: opt.val })}
                              style={{
                                flex: 1, padding: "7px 0", borderRadius: 7, border: "1.5px solid",
                                fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
                                borderColor: active ? "#aaaaaa" : "#505050",
                                background: active ? "#1e0d3a" : "#323232",
                                color: active ? "#dddddd" : "#cccccc",
                                transition: "all .15s",
                              }}>
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* box do bloco anterior — mentor_speak (texto real) ou retomada (runtime) */}
                    {!choseManual && choseFromPrev && hasPrevQuestion && (
                      <div style={{
                        background: "#2e2e2e",
                        border: `1.5px solid ${fromPrev ? "#4ade80" : "#444444"}`,
                        borderRadius: 8, padding: "12px 14px", fontSize: 13,
                        color: fromPrev ? "#4ade80" : "#4a8090",
                        lineHeight: 1.6, fontStyle: "italic",
                        minHeight: 64, userSelect: "none", pointerEvents: "none",
                        marginBottom: 8,
                      }}>
                        {fromPrev || "✦ Question from previous block — available at runtime"}
                      </div>
                    )}

                    {/* textarea manual — sem fonte anterior ou escolheu Manual */}
                    {(!hasPrevQuestion || choseManual) && (
                      <div>
                        <textarea rows={3}
                          style={{ ...panelInputStyle, resize: "vertical", lineHeight: 1.65, fontFamily: "inherit", fontSize: 13 }}
                          value={local.text}
                          onChange={e => { setLocal(l => ({ ...l, text: e.target.value })); commit("text", e.target.value); }}
                          onBlur={e => commit("text", e.target.value)}
                          placeholder="Write a manual question here…"
                        />
                        <div style={{ marginTop: 4, fontSize: 10, color: "#999999" }}>
                          Used when the previous block does not define a question
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* chave no banco */}
            <div style={{ marginBottom: 20 }}>
              <label style={panelLabelStyle}>Database key (response_key)</label>
              <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                {RESPONSE_KEYS.map(rk => (
                  <button key={rk.key} onClick={() => onChange({ responseKey: rk.key })}
                    title={rk.description}
                    style={{
                      padding: "5px 11px", borderRadius: 6, border: "1.5px solid",
                      fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
                      borderColor: node.responseKey === rk.key ? "#60a5fa" : "#484848",
                      background: node.responseKey === rk.key ? "#2a2a2a" : "transparent",
                      color: node.responseKey === rk.key ? "#93c5fd" : "#bbbbbb",
                      transition: "all .12s",
                    }}>
                    {rk.key}
                  </button>
                ))}
              </div>
              <input style={panelInputStyle}
                value={local.responseKey}
                onChange={e => { setLocal(l => ({ ...l, responseKey: e.target.value })); commit("responseKey", e.target.value); }}
                onBlur={e => commit("responseKey", e.target.value)}
                placeholder="or type a custom key…"
              />
              {node.responseKey && (
                <div style={{ marginTop: 6, fontSize: 11, color: "#3a5080", lineHeight: 1.5 }}>
                  {RESPONSE_KEYS.find(r => r.key === node.responseKey)?.description ?? "Custom key — will be used as a category in the database."}
                </div>
              )}
              <div style={{ marginTop: 8, background: "#252525", border: "1px solid #404040", borderRadius: 7, padding: "8px 11px" }}>
                <div style={{ fontSize: 10, color: "#bbbbbb", fontFamily: "monospace" }}>
                  session_responses WHERE response_key = <span style={{ color: "#60a5fa" }}>&apos;{node.responseKey || "…"}&apos;</span>
                </div>
              </div>
            </div>

            <div style={{ background: "#2e2e2e", border: "1px solid #1a4030", borderRadius: 8, padding: "10px 13px", marginBottom: 20 }}>
              <div style={{ fontSize: 11, color: "#34d399", fontWeight: 600, marginBottom: 3 }}>⏺ Automatic recording</div>
              <div style={{ fontSize: 11, color: "#1a6045", lineHeight: 1.5 }}>
                When this block is entered, the microphone activates. The response is saved with the key above.
              </div>
            </div>
          </>
        )}

        {/* teaching_response */}
        {node.kind === "teaching_response" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ background: "#2a2a2a", border: "1px solid #5c1858", borderRadius: 12, padding: "16px 18px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#f472b6", textTransform: "uppercase", marginBottom: 12 }}>Execution logic</div>
              {[
                { n: "1", text: "Identifies which lesson was just narrated by the previous Teaching block" },
                { n: "2", text: "Takes the 'Reflection question' field of that lesson from the Teachings library" },
                { n: "3", text: "Displays the question on the mentee screen and opens the microphone automatically" },
                { n: "4", text: "Records the response with response_key = reflexao_licao + lesson_id of the lesson" },
              ].map(s => (
                <div key={s.n} style={{ display: "flex", gap: 10, marginBottom: 10, alignItems: "flex-start" }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#f472b6", color: "#f472b6", fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{s.n}</div>
                  <span style={{ fontSize: 12, color: "#cccccc", lineHeight: 1.6 }}>{s.text}</span>
                </div>
              ))}
            </div>
            <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#f472b6" }}>Question comes from</div>
                <div style={{ fontSize: 10, color: "#999999", marginTop: 3 }}>Teachings → Reflection question</div>
              </div>
              <span style={{ fontSize: 20 }}>📖</span>
            </div>
            <div style={{ background: "#252525", border: "1px solid #404040", borderRadius: 8, padding: "9px 12px", fontSize: 10, color: "#bbbbbb", fontFamily: "monospace" }}>
              Sem texto fixo — pergunta gerada dinamicamente em runtime
            </div>
          </div>
        )}

        {/* wait */}
        {node.kind === "wait" && (
          <PanelField label="Duration (seconds)">
            <input type="number" min="0" style={panelInputStyle} value={node.seconds ?? 2}
              onChange={e => onChange({ seconds: Number(e.target.value) })} />
          </PanelField>
        )}

        {/* music */}
        {node.kind === "music" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <PanelField label="Action">
              <div style={{ display: "flex", gap: 10 }}>
                {(["start", "pause"] as const).map(action => {
                  const isActive = (node.musicAction ?? "start") === action;
                  return (
                    <button key={action} onClick={() => onChange({ musicAction: action })}
                      style={{
                        flex: 1, padding: "12px 0", borderRadius: 10, border: "1.5px solid",
                        fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
                        borderColor: isActive ? "#f59e0b" : "#505050",
                        background: isActive ? "#1a1200" : "#323232",
                        color: isActive ? "#fcd34d" : "#cccccc",
                        transition: "all .15s",
                      }}>
                      {action === "start" ? "▶ Start" : "⏸ Pause"}
                    </button>
                  );
                })}
              </div>
            </PanelField>
            <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px", fontSize: 11, color: "#bbbbbb", lineHeight: 1.6 }}>
              {(node.musicAction ?? "start") === "start"
                ? "Starts background track playback as soon as this block is reached in the flow. Music continues playing through subsequent blocks."
                : "Stops or fades out the background track. Use before the End of Session block."}
            </div>
          </div>
        )}

        {/* retomada — prompts editáveis */}
        {node.kind === "retomada" && (() => {
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>

              {/* context source picker */}
              <RetomadaSourcePicker
                sources={local.iaSources}
                onChange={next => { setLocal(l => ({ ...l, iaSources: next })); onChange({ iaSources: next }); }}
              />

              {/* model selector */}
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#cccccc", textTransform: "uppercase", marginBottom: 8 }}>AI Model</div>
                <div style={{ display: "flex", gap: 6 }}>
                  {DEEPSEEK_MODELS.map(m => (
                    <button key={m.id} onClick={() => { setLocal(l => ({ ...l, iaModel: m.id })); onChange({ iaModel: m.id }); }} style={{
                      flex: 1, padding: "7px 10px", borderRadius: 7, border: "1.5px solid", cursor: "pointer",
                      fontFamily: "inherit", textAlign: "left",
                      borderColor: local.iaModel === m.id ? "#a78bfa" : "#484848",
                      background: local.iaModel === m.id ? "#1e1a2e" : "#2a2a2a",
                    }}>
                      <div style={{ fontSize: 11, fontWeight: 600, color: local.iaModel === m.id ? "#c4b5fd" : "#aaaaaa" }}>{m.label}</div>
                      <div style={{ fontSize: 9, color: "#666", marginTop: 1 }}>{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* system prompt */}
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#cccccc", textTransform: "uppercase", marginBottom: 6 }}>Analysis prompt</div>
                <div style={{ fontSize: 10, color: "#bbbbbb", marginBottom: 8, lineHeight: 1.5 }}>
                  How the AI reads and interprets the 360 Map to build today's sweep. Leave empty to use the default.
                </div>
                <textarea rows={8}
                  style={{ ...panelInputStyle as React.CSSProperties, resize: "vertical", lineHeight: 1.65, fontSize: 11, fontFamily: "monospace", whiteSpace: "pre-wrap" }}
                  value={local.iaSystemPrompt}
                  placeholder={DEFAULT_IA_SYSTEM_PROMPT}
                  onChange={e => { setLocal(l => ({ ...l, iaSystemPrompt: e.target.value })); commit("iaSystemPrompt", e.target.value); }}
                  onBlur={e => commit("iaSystemPrompt", e.target.value)}
                />
              </div>

              {/* speech prompt */}
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#cccccc", textTransform: "uppercase", marginBottom: 6 }}>Speech generation prompt</div>
                <div style={{ fontSize: 10, color: "#bbbbbb", marginBottom: 8, lineHeight: 1.5 }}>
                  Shapes the structure and tone of the spoken output (Daily Sweep + Depth Dive). Leave empty to use the default.
                </div>
                <textarea rows={9}
                  style={{ ...panelInputStyle as React.CSSProperties, resize: "vertical", lineHeight: 1.65, fontSize: 11, fontFamily: "monospace", whiteSpace: "pre-wrap" }}
                  value={local.iaSpeechPrompt}
                  placeholder={DEFAULT_IA_SPEECH_PROMPT}
                  onChange={e => { setLocal(l => ({ ...l, iaSpeechPrompt: e.target.value })); commit("iaSpeechPrompt", e.target.value); }}
                  onBlur={e => commit("iaSpeechPrompt", e.target.value)}
                />
              </div>

              {/* Q-tag guide */}
              <div style={{ background: "#282828", border: "1px solid #1a3058", borderRadius: 10, padding: "12px 14px" }}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", color: "#60a5fa", textTransform: "uppercase", marginBottom: 8 }}>Question for the next block (optional)</div>
                <div style={{ fontSize: 10, color: "#3a4a60", lineHeight: 1.7, marginBottom: 8 }}>
                  Instruct the AI to include a question in the speech using the tags below. It will be extracted automatically and sent to the next Mentee Speaks block.
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 8 }}>
                  {[
                    { tag: "<question-start>", desc: "start of question" },
                    { tag: "<question-end>",   desc: "end of question" },
                  ].map(r => (
                    <div key={r.tag} style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                      <code style={{ background: "#2a2a2a", color: "#60a5fa", padding: "2px 6px", borderRadius: 4, fontSize: 10, fontFamily: "monospace", flexShrink: 0, whiteSpace: "nowrap" }}>{r.tag}</code>
                      <span style={{ fontSize: 10, color: "#2a5090" }}>{r.desc}</span>
                    </div>
                  ))}
                </div>
                <div style={{ background: "#2a2a2a", border: "1px solid #1a2a3a", borderRadius: 6, padding: "8px 10px", fontSize: 10, color: "#aaaaaa", fontFamily: "monospace", lineHeight: 1.8, whiteSpace: "pre-wrap" }}>{`In the Speech Prompt, add something like:\n\nEnd with a question using:\n<question-start>\n[your question here]\n<question-end>`}</div>
              </div>

              <IaFalaTestPanel
                systemPrompt={local.iaSystemPrompt}
                speechPrompt={local.iaSpeechPrompt}
                iaSources={local.iaSources}
                iaSourceKey={undefined}
                model={local.iaModel}
                useBook={false}
                onGenerated={onIaFalaGenerated}
              />

              <div style={{ background: "#333333", border: "1px solid #404040", borderRadius: 8, padding: "10px 13px" }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: "#cccccc", marginBottom: 4 }}>Fallback (if AI fails)</div>
                <div style={{ fontSize: 10, color: "#bbbbbb", lineHeight: 1.5 }}>The "Block text" field above is spoken if generation fails or the API is unavailable.</div>
              </div>
            </div>
          );
        })()}

        {/* next node */}
        <PanelField label="Next block (ID)">
          <input style={panelInputStyle}
            value={local.nextId}
            onChange={e => { setLocal(l => ({ ...l, nextId: e.target.value })); commit("nextId", e.target.value); }}
            onBlur={e => commit("nextId", e.target.value)}
            placeholder="Next block ID (or empty)" />
          <div style={{ marginTop: 5, fontSize: 10, color: "#cccccc" }}>Current ID: <code style={{ color: "#aaaaaa" }}>{node.id}</code></div>
        </PanelField>

        {/* json preview */}
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#9a9a9a", textTransform: "uppercase", marginBottom: 8 }}>Block JSON</div>
          <pre style={{ background: "#2e2e2e", border: "1px solid #484848", borderRadius: 9, padding: "12px 14px", fontSize: 10.5, color: "#9a9a9a", overflow: "auto", maxHeight: 180, margin: 0 }}>
            {JSON.stringify(node, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
}

/* Lesson e DEFAULT_LESSONS agora vêm de @/data/lessons — importados no topo */

/* ══════════════════════════════════════════
   NAV SIDEBAR — áreas do dashboard
══════════════════════════════════════════ */

type NavSection = "flow" | "meditations" | "teachings" | "diario" | "gratidao" | "retomada" | "conversa" | "registros" | "mapa360" | "database" | "settings" | "levels";

const NAV_ITEMS: Array<{ id: NavSection; icon: string; label: string; sub: string }> = [
  { id: "flow",        icon: "⚡", label: "Flow: Daily Routine", sub: "Blocks and flow" },
  { id: "meditations", icon: "🧘", label: "Meditations",         sub: "Meditation scripts" },
  { id: "gratidao",    icon: "🙏", label: "Gratitude",           sub: "Gratitude flows" },
  { id: "teachings",   icon: "📖", label: "Teachings",           sub: "Lessons and classes" },
  { id: "diario",      icon: "📓", label: "Journal",             sub: "Journal flows" },
  { id: "retomada",    icon: "✨", label: "Takeaway",            sub: "Takeaway flows" },
  { id: "conversa",    icon: "💬", label: "Chat",                sub: "AI chat (ElevenLabs)" },
  { id: "registros",   icon: "📋", label: "Records",             sub: "Sessions and responses" },
  { id: "mapa360",     icon: "🧭", label: "360 Map",             sub: "Individual profile" },
  { id: "database",    icon: "🗄", label: "Database",            sub: "Tables and schemas" },
  { id: "levels",      icon: "⭐", label: "Levels",              sub: "XP and progression" },
  { id: "settings",    icon: "⚙️", label: "Settings",            sub: "Voice and persona" },
];

/* ══════════════════════════════════════════
   REGISTROS SECTION — dados reais do Supabase
══════════════════════════════════════════ */

const MOOD_DOT_COLORS = ["#e74c3c","#e74c3c","#e67e22","#e67e22","#f1c40f","#f1c40f","#2ecc71","#2ecc71","#27ae60","#27ae60"];

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "short", year: "numeric" });
}
function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

type MoodCheckin = { id: string; user_id: string; score: number; date: string; created_at: string };

type ConversaSessionReg = { id: string; number: number; date: string; transcript: { source: "ai" | "user"; text: string }[] };

function RegistrosSection() {
  const [sessions, setSessions] = useState<DbSession[]>([]);
  const [responsesBySession, setResponsesBySession] = useState<Record<string, DbResponse[]>>({});
  const [moodByDate, setMoodByDate] = useState<Record<string, number>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [conversas, setConversas] = useState<ConversaSessionReg[]>([]);
  const [expandedChat, setExpandedChat] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    const errors: string[] = [];

    // sessões
    let sess: DbSession[] = [];
    try {
      const { data, error } = await supabase
        .from("sessions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) { console.error("[registros] sessions:", error); errors.push(`sessions: ${error.message}`); }
      else sess = data ?? [];
      setSessions(sess);
    } catch (e) { console.error("[registros] sessions catch:", e); errors.push("sessions: unexpected error"); }

    // respostas
    if (sess.length > 0) {
      try {
        const ids = sess.map(s => s.id);
        const { data, error } = await supabase
          .from("responses")
          .select("*")
          .in("session_id", ids)
          .order("created_at", { ascending: true });
        if (error) { console.error("[registros] responses:", error); errors.push(`responses: ${error.message}`); }
        else {
          const grouped: Record<string, DbResponse[]> = {};
          (data ?? []).forEach((r: DbResponse) => {
            if (!grouped[r.session_id]) grouped[r.session_id] = [];
            grouped[r.session_id].push(r);
          });
          setResponsesBySession(grouped);
        }
      } catch (e) { console.error("[registros] responses catch:", e); errors.push("responses: unexpected error"); }
    }

    // mood
    try {
      const { data, error } = await supabase
        .from("mood_checkins")
        .select("date, score")
        .eq("user_id", "joao")
        .order("date", { ascending: false })
        .limit(60);
      if (error) { console.error("[registros] mood:", error); errors.push(`mood: ${error.message}`); }
      else {
        const mm: Record<string, number> = {};
        (data ?? []).forEach((m: { date: string; score: number }) => { mm[m.date] = m.score; });
        setMoodByDate(mm);
      }
    } catch (e) { console.error("[registros] mood catch:", e); errors.push("mood: unexpected error"); }

    if (errors.length) setError(errors.join(" · "));
    setLoading(false);

    // chats de conversa (localStorage)
    try {
      const raw = typeof window !== "undefined" ? localStorage.getItem("mentor-v4-conversa-sessions") : null;
      setConversas(raw ? JSON.parse(raw) : []);
    } catch { setConversas([]); }
  };

  useEffect(() => { load(); }, []);

  const totalRespostas = Object.values(responsesBySession).reduce((acc, r) => acc + r.length, 0);
  const concluidas = sessions.filter(s => !!s.completed_at).length;

  const mono: React.CSSProperties = { fontFamily: "monospace" };
  const badge = (label: string, color: string, bg: string): React.CSSProperties => ({
    display: "inline-block", padding: "2px 9px", borderRadius: 5, fontSize: 10,
    fontWeight: 700, color, background: bg, border: `1px solid ${color}44`,
  });

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, background: "#2e2e2e", fontFamily: "'Quicksand',system-ui,sans-serif" }}>

      {/* header */}
      <div style={{ padding: "18px 28px 14px", borderBottom: "1px solid #404040", background: "#2e2e2e", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "#eeeeee" }}>📋 Records</div>
          <div style={{ fontSize: 11, color: "#bbbbbb", marginTop: 3 }}>Sessions and responses for user joao</div>
        </div>
        <button onClick={load} style={{ background: "#484848", border: "1px solid #3d2f7f", color: "#aaaaaa", borderRadius: 8, padding: "7px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
          🔄 Refresh
        </button>
      </div>

      {/* stats bar */}
      {!loading && !error && (
        <div style={{ display: "flex", gap: 0, borderBottom: "1px solid #404040", flexShrink: 0 }}>
          {[
            { label: "Sessions", value: sessions.length, color: "#aaaaaa" },
            { label: "Completed", value: concluidas, color: "#34d399" },
            { label: "Responses", value: totalRespostas, color: "#60a5fa" },
          ].map((s, i) => (
            <div key={i} style={{ flex: 1, padding: "12px 24px", borderRight: i < 2 ? "1px solid #404040" : "none" }}>
              <div style={{ fontSize: 22, fontWeight: 700, color: s.color, lineHeight: 1 }}>{s.value}</div>
              <div style={{ fontSize: 10, color: "#bbbbbb", marginTop: 3 }}>{s.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* body */}
      <div style={{ flex: 1, overflowY: "auto", padding: "20px 28px 48px" }}>

        {loading && (
          <div style={{ color: "#bbbbbb", fontSize: 13, padding: "40px 0", textAlign: "center" }}>Loading…</div>
        )}

        {error && (
          <div style={{ color: "#f87171", fontSize: 12, background: "#2e2e2e", border: "1px solid #5c1818", borderRadius: 10, padding: "14px 18px" }}>{error}</div>
        )}

        {!loading && !error && sessions.length === 0 && conversas.length === 0 && (
          <div style={{ color: "#bbbbbb", fontSize: 13, padding: "40px 0", textAlign: "center" }}>No sessions found.</div>
        )}

        {!loading && !error && (() => {
          // lista unificada ordenada por data desc
          type Item = { _type: "session"; _date: string; sess: DbSession } | { _type: "conversa"; _date: string; c: ConversaSessionReg };
          const items: Item[] = [
            ...sessions.map(s => ({ _type: "session" as const, _date: s.created_at, sess: s })),
            ...conversas.map(c => ({ _type: "conversa" as const, _date: c.date, c })),
          ].sort((a, b) => b._date.localeCompare(a._date));

          return items.map(item => {
            if (item._type === "conversa") {
              const c = item.c;
              const isExp = expandedChat === c.id;
              const d = new Date(c.date);
              return (
                <div key={c.id} style={{ marginBottom: 12, border: "1px solid #1a3058", borderRadius: 12, overflow: "hidden", background: "#282828" }}>
                  <button onClick={() => setExpandedChat(isExp ? null : c.id)}
                    style={{ width: "100%", display: "flex", alignItems: "center", gap: 14, padding: "14px 18px", background: "none", border: "none", cursor: "pointer", textAlign: "left", fontFamily: "inherit", borderBottom: isExp ? "1px solid #1a3058" : "none" }}>
                    <span style={{ color: "#4a6080", fontSize: 12, flexShrink: 0, transition: "transform .15s", transform: isExp ? "rotate(90deg)" : "none" }}>▶</span>
                    <span style={{ flexShrink: 0, padding: "3px 9px", borderRadius: 6, fontSize: 10, fontWeight: 700, color: "#67e8f9", background: "#2e2e2e", border: "1px solid #1a5c6a" }}>
                      💬 Chat #{c.number}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#a5f3fc" }}>{fmtDate(c.date)}</div>
                      <div style={{ fontSize: 10, color: "#aaaaaa", marginTop: 2 }}>
                        Started {d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })} · {c.transcript.length} messages
                      </div>
                    </div>
                    <span style={{ fontSize: 10, fontWeight: 700, color: "#34d399", background: "#2e2e2e", border: "1px solid #1a6045", padding: "2px 9px", borderRadius: 5 }}>✓ Completed</span>
                  </button>
                  {isExp && (
                    <div style={{ padding: "14px 18px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
                      {c.transcript.map((t, i) => (
                        <div key={i} style={{ background: t.source === "user" ? "#2a2a2a" : "#060d18", border: `1px solid ${t.source === "user" ? "#555555" : "#444444"}`, borderRadius: 8, padding: "8px 12px" }}>
                          <div style={{ fontSize: 9, fontWeight: 700, color: t.source === "user" ? "#60a5fa" : "#67e8f9", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>
                            {t.source === "user" ? "You" : "Mentor"}
                          </div>
                          <div style={{ fontSize: 12, color: "#ffffff", lineHeight: 1.65 }}>{t.text}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            const sess = item.sess;
          const resps = responsesBySession[sess.id] ?? [];
          const dateKey = sess.created_at.split("T")[0];
          const mood = moodByDate[dateKey];
          const isExpanded = expanded === sess.id;
          const isDone = !!sess.completed_at;
          const etapaLabel = sess.last_etapa != null ? `Etapa ${sess.last_etapa + 1}/5` : "—";

          const sessionType = sess.day_label === "teaching" ? "teaching"
            : sess.day_label === "diary" ? "diary"
            : "routine";
          const TYPE_META = {
            routine:  { label: "⚡ Routine",       color: "#aaaaaa", bg: "#484848" },
            teaching: { label: "📖 Teaching",      color: "#f472b6", bg: "#2a2a2a" },
            diary:    { label: "📓 Journal",        color: "#fb923c", bg: "#2a2a2a" },
          } as const;
          const tm = TYPE_META[sessionType];

          return (
            <div key={sess.id} style={{ marginBottom: 12, border: "1px solid #484848", borderRadius: 12, overflow: "hidden", background: "#2e2e2e" }}>

              {/* session header */}
              <button
                onClick={() => setExpanded(isExpanded ? null : sess.id)}
                style={{
                  width: "100%", display: "flex", alignItems: "center", gap: 14,
                  padding: "14px 18px", background: "none", border: "none",
                  cursor: "pointer", textAlign: "left", fontFamily: "inherit",
                  borderBottom: isExpanded ? "1px solid #484848" : "none",
                }}
              >
                {/* chevron */}
                <span style={{ color: "#bbbbbb", fontSize: 12, flexShrink: 0, transition: "transform .15s", transform: isExpanded ? "rotate(90deg)" : "none" }}>▶</span>

                {/* type badge */}
                <span style={{ flexShrink: 0, padding: "3px 9px", borderRadius: 6, fontSize: 10, fontWeight: 700, color: tm.color, background: tm.bg, border: `1px solid ${tm.color}33` }}>
                  {tm.label}
                </span>

                {/* date + time */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#eeeeee" }}>{fmtDate(sess.created_at)}</div>
                  <div style={{ fontSize: 10, color: "#bbbbbb", marginTop: 2 }}>
                    Started {fmtTime(sess.created_at)}
                    {sess.completed_at && ` · Completed ${fmtTime(sess.completed_at)}`}
                    {" · "}<code style={{ ...mono, color: "#888888" }}>{sess.id.slice(0, 8)}…</code>
                  </div>
                </div>

                {/* etapa */}
                <span style={{ fontSize: 10, color: "#cccccc", flexShrink: 0 }}>{etapaLabel}</span>

                {/* mood dot */}
                {mood != null ? (
                  <div title={`Humor: ${mood}/10`} style={{ width: 22, height: 22, borderRadius: "50%", background: MOOD_DOT_COLORS[mood - 1], display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, color: "#fff", flexShrink: 0 }}>{mood}</div>
                ) : (
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#484848", flexShrink: 0 }} title="No mood" />
                )}

                {/* status badge */}
                <span style={isDone ? badge("Completed", "#34d399", "#0d201a") : badge("Incomplete", "#fbbf24", "#1a1508")}>
                  {isDone ? "✓ Completed" : "⏸ Incomplete"}
                </span>

                {/* respostas count */}
                <span style={{ fontSize: 10, color: "#bbbbbb", flexShrink: 0 }}>{resps.length} resp.</span>
              </button>

              {/* expanded: responses */}
              {isExpanded && (
                <div style={{ padding: "14px 18px 18px" }}>

                  {/* mapeamento de cores por seção */}
                  {(() => {
                    const SEC: Record<string, { color: string; bg: string; border: string; tagBg: string }> = {
                      s1_user:             { color: "#88aadd", bg: "#2a2a2a", border: "#60a5fa", tagBg: "#1a1840" },
                      s2_user:             { color: "#34d399", bg: "#2e2e2e", border: "#34d399", tagBg: "#0a1e14" },
                      s3_user:             { color: "#f472b6", bg: "#2a2a2a", border: "#f472b6", tagBg: "#200a1a" },
                      s4_user:             { color: "#fb923c", bg: "#2a2a2a", border: "#7c3d18", tagBg: "#200e08" },
                      s5_user:             { color: "#aaaaaa", bg: "#2e2e2e", border: "#60a5fa", tagBg: "#3a3a3a" },
                      teaching_standalone: { color: "#f472b6", bg: "#2a2a2a", border: "#f472b6", tagBg: "#200a1a" },
                      diary_standalone:    { color: "#fb923c", bg: "#2a2a2a", border: "#7c3d18", tagBg: "#200e08" },
                    };
                    const DEFAULT_SEC = { color: "#aaaaaa", bg: "#2e2e2e", border: "#484848", tagBg: "#484848" };

                    const ETAPAS = [
                      { num: 1, roman: "I",   name: "Breathing",  key: "s1_user", auto: true,  clr: SEC.s1_user },
                      { num: 2, roman: "II",  name: "Gratitude",  key: "s2_user", auto: false, clr: SEC.s2_user },
                      { num: 3, roman: "III", name: "Teaching",   key: "s3_user", auto: false, clr: SEC.s3_user },
                      { num: 4, roman: "IV",  name: "Journal",    key: "s4_user", auto: false, clr: SEC.s4_user },
                      { num: 5, roman: "V",   name: "Takeaway",   key: "s5_user", auto: false, clr: SEC.s5_user },
                    ];
                    const lastEtapa = sess.last_etapa ?? -1;

                    // lição concluída — routine ou standalone
                    const teachingResp = resps.find(r => r.stage_key === "s3_user" || r.stage_key === "teaching_standalone");
                    const lessonTitle = teachingResp
                      ? (teachingResp.stage_key === "teaching_standalone"
                          ? teachingResp.stage_name
                          : (DEFAULT_LESSONS.find(l => l.reflexao.trim() === (teachingResp.question ?? "").trim())?.title
                             ?? loadLessons().find(l => l.reflexao.trim() === (teachingResp.question ?? "").trim())?.title
                             ?? null))
                      : null;

                    return (
                      <>
                        {/* bloco de etapas — só para rotinas */}
                        {sessionType === "routine" && (
                          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
                            {ETAPAS.map(e => {
                              const hasResp = resps.some(r => r.stage_key === e.key);
                              const reached = lastEtapa >= e.num - 1;
                              const done = e.auto ? reached : hasResp;
                              const partial = !done && reached;
                              const c = done ? e.clr : partial ? { color: "#fbbf24", bg: "#2e2e2e", border: "#fbbf24", tagBg: "" } : { color: "#585858", bg: "#2e2e2e", border: "#484848", tagBg: "" };
                              return (
                                <div key={e.num} title={e.name} style={{ flex: 1, background: c.bg, border: `1px solid ${c.border}`, borderRadius: 10, padding: "10px 8px", textAlign: "center" }}>
                                  <div style={{ fontSize: 13, fontWeight: 800, color: c.color, marginBottom: 4 }}>{e.roman}</div>
                                  <div style={{ fontSize: 9, fontWeight: 600, letterSpacing: "0.06em", color: c.color, opacity: done ? 0.7 : 0.4, textTransform: "uppercase", lineHeight: 1.3 }}>{e.name}</div>
                                  <div style={{ marginTop: 6 }}>
                                    {done    && <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.5 3.5L13 5" stroke={c.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                                    {partial && <svg width="10" height="10" viewBox="0 0 16 16" fill="#fbbf24"><circle cx="8" cy="8" r="4"/></svg>}
                                    {!done && !partial && <div style={{ width: 8, height: 8, borderRadius: "50%", border: `1.5px solid ${c.color}`, margin: "0 auto" }} />}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* bloco lição concluída */}
                        {lessonTitle && (
                          <div style={{ background: "#2a2a2a", border: "1px solid #5c1858", borderRadius: 10, padding: "12px 16px", marginBottom: 12, display: "flex", alignItems: "center", gap: 12 }}>
                            <div style={{ width: 32, height: 32, borderRadius: 8, background: "#2e2e2e", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 16 }}>📖</div>
                            <div style={{ flex: 1 }}>
                              <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.14em", color: "#f472b6", textTransform: "uppercase", marginBottom: 3 }}>Lesson completed</div>
                              <div style={{ fontSize: 13, fontWeight: 700, color: "#f9a8d4" }}>{lessonTitle}</div>
                            </div>
                            {teachingResp && <span style={{ fontSize: 9, color: "#f472b6", opacity: 0.5, ...mono, flexShrink: 0 }}>{fmtTime(teachingResp.created_at)}</span>}
                          </div>
                        )}

                        {/* response cards coloridos por seção */}
                        {resps.length === 0 ? (
                          <div style={{ fontSize: 12, color: "#888888", fontStyle: "italic" }}>No responses recorded.</div>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                            {resps.map(r => {
                              const c = SEC[r.stage_key] ?? DEFAULT_SEC;
                              return (
                                <div key={r.id} style={{ background: c.bg, border: `1px solid ${c.border}`, borderRadius: 10, padding: "12px 16px" }}>
                                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                                    <span style={{ fontSize: 10, fontWeight: 700, color: c.color, background: c.tagBg, padding: "2px 8px", borderRadius: 5, ...mono }}>{r.stage_key}</span>
                                    <span style={{ fontSize: 11, fontWeight: 700, color: c.color, opacity: 0.8 }}>{r.stage_name}</span>
                                    <span style={{ marginLeft: "auto", fontSize: 9, color: c.color, opacity: 0.4, ...mono }}>{fmtTime(r.created_at)}</span>
                                  </div>
                                  {r.question && (
                                    <div style={{ fontSize: 11, color: c.color, opacity: 0.6, marginBottom: 7, fontStyle: "italic", lineHeight: 1.5 }}>
                                      "{r.question}"
                                    </div>
                                  )}
                                  {r.transcript ? (
                                    <div style={{ fontSize: 12, color: "#ffffff", lineHeight: 1.65, background: "#333333", borderRadius: 7, padding: "10px 13px" }}>
                                      {r.transcript}
                                    </div>
                                  ) : (
                                    <div style={{ fontSize: 11, color: c.color, opacity: 0.3, fontStyle: "italic" }}>No transcript</div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          );
          });
        })()}

      </div>
    </div>
  );
}

/* ══════════════════════════════════════════
   MAPA 360
══════════════════════════════════════════ */

const CATEGORIA_META: Record<string, { label: string; icon: string; color: string; bg: string; border: string }> = {
  quem_voce_e:       { label: "Who are you?",      icon: "🔮", color: "#c084fc", bg: "#2e2e2e", border: "#c084fc" },
  momento_vida:      { label: "Life Moment",        icon: "🌱", color: "#34d399", bg: "#2e2e2e", border: "#34d399" },
  problema:          { label: "Problems",           icon: "⚡", color: "#f87171", bg: "#2e2e2e", border: "#f87171" },
  padrao:            { label: "Patterns",           icon: "🔄", color: "#fbbf24", bg: "#2e2e2e", border: "#fbbf24" },
  objetivo_horizonte:{ label: "Horizon",            icon: "🎯", color: "#60a5fa", bg: "#2e2e2e", border: "#60a5fa" },
  intencao_pratica:  { label: "Intentions",         icon: "✅", color: "#4ade80", bg: "#2e2e2e", border: "#4ade80" },
  recurso_ativo:     { label: "Active Resources",   icon: "🛠", color: "#fb923c", bg: "#2e2e2e", border: "#fb923c" },
};

const DEFAULT_DIGEST_PROMPT = `Given the following classified insights from a personal development app user — split into an active window (last 90 days) and historical context (older):

{entradas}

Generate a consolidated living profile. Be specific — use the user's own patterns, not generalizations.
Distinguish what is currently active from what has diminished or been resolved.

Output format (use exactly these headings):

## Who are you?
[2-3 sentences: core identity, stable values, what defines this person regardless of circumstances]

## Life Moment
[2-3 sentences: what is objectively happening in their life right now — circumstances, not feelings]

## What's Active Now
[the problems, patterns, and challenges that appear in the recent window — specific, dense]

## What's Working
[recurso_ativo and intencao_pratica entries: tools, practices, decisions that are producing results]

## What Has Shifted
[things that appear in historical context but not in the active window — resolved, diminished, or transformed. Mark clearly: "resolved:", "diminished:", "transformed:"]

## Horizon
[objetivo_horizonte entries: where the person's deeper self is pointing — stable desires anchored in being]`;

/* ══════════════════════════════════════════
   INÍCIO SECTION — fluxo de onboarding
══════════════════════════════════════════ */

const ON_W = 160, ON_H = 120;
type OnboardNodeKind = "start" | "input" | "choice" | "action" | "config" | "end";
const ON_KIND: Record<OnboardNodeKind, { label: string; color: string; bg: string; icon: string }> = {
  start:  { label: "START",   color: "#34d399", bg: "#2a2a2a", icon: "▶" },
  input:  { label: "INPUT",    color: "#60a5fa", bg: "#2a2a2a", icon: "?" },
  choice: { label: "CHOICE",   color: "#aaaaaa", bg: "#2a2a2a", icon: "◆" },
  action: { label: "ACTION",   color: "#f59e0b", bg: "#2a2a2a", icon: "⚡" },
  config: { label: "CONFIG",   color: "#94a3b8", bg: "#2a2a2a", icon: "⚙" },
  end:    { label: "FINISH",   color: "#f472b6", bg: "#2a2a2a", icon: "✦" },
};
const ONBOARD_NODES: Array<{ id: string; kind: OnboardNodeKind; label: string; sub: string; x: number; y: number }> = [
  { id: "o1", kind: "start",  label: "First access",    sub: "App opened for the first time", x: 60,  y: 60   },
  { id: "o2", kind: "input",  label: "Name",            sub: "What should we call you?",      x: 280, y: 260  },
  { id: "o3", kind: "input",  label: "Goal",            sub: "What do you want to transform?", x: 60, y: 460  },
  { id: "o4", kind: "choice", label: "Focus area",      sub: "Work · Health · Mind",          x: 280, y: 660  },
  { id: "o5", kind: "action", label: "Initial habits",  sub: "Set up 2-3 base habits",        x: 60,  y: 860  },
  { id: "o6", kind: "config", label: "Mentor tone",     sub: "Directive · Gentle · Free",     x: 280, y: 1060 },
  { id: "o7", kind: "end",    label: "Begin journey",   sub: "Onboarding complete ✓",         x: 170, y: 1260 },
];
const ONBOARD_EDGES = [
  { from: "o1", to: "o2" }, { from: "o2", to: "o3" }, { from: "o3", to: "o4" },
  { from: "o4", to: "o5" }, { from: "o5", to: "o6" }, { from: "o6", to: "o7" },
];

function InicioSection() {
  const SVG_W = 500, SVG_H = 1440;
  return (
    <div style={{ flex: 1, display: "flex", minHeight: 0, overflow: "hidden" }}>
      {/* sidebar */}
      <div style={{ width: 220, borderRight: "1px solid #404040", background: "#2e2e2e", padding: "20px 16px", overflowY: "auto", flexShrink: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: "#aaaaaa", marginBottom: 2 }}>Flow: Início</div>
        <div style={{ fontSize: 11, color: "#bbbbbb", marginBottom: 24 }}>User onboarding</div>
        <div style={{ fontSize: 10, fontWeight: 700, color: "#505050", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 10 }}>Node types</div>
        {(Object.entries(ON_KIND) as [OnboardNodeKind, typeof ON_KIND[OnboardNodeKind]][]).map(([kind, meta]) => (
          <div key={kind} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 8, marginBottom: 6, background: "#0a0814", border: `1px solid ${meta.color}28` }}>
            <span style={{ fontSize: 13, color: meta.color, lineHeight: 1 }}>{meta.icon}</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: meta.color, letterSpacing: "0.06em" }}>{meta.label}</span>
          </div>
        ))}
        <div style={{ marginTop: 24, fontSize: 10, fontWeight: 700, color: "#505050", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 10 }}>Steps</div>
        {ONBOARD_NODES.map((n, i) => (
          <div key={n.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", borderRadius: 8, marginBottom: 4, background: "#0a0814", cursor: "default" }}>
            <span style={{ fontSize: 10, fontWeight: 700, color: ON_KIND[n.kind].color, minWidth: 14, textAlign: "center" }}>{i + 1}</span>
            <span style={{ fontSize: 12, color: "#a09ac0", fontWeight: 500 }}>{n.label}</span>
          </div>
        ))}
      </div>

      {/* canvas */}
      <div style={{ flex: 1, overflow: "auto", background: "#2e2e2e", backgroundImage: "radial-gradient(circle, #1a1635 1px, transparent 1px)", backgroundSize: "24px 24px" }}>
        <svg width={SVG_W + 60} height={SVG_H} style={{ display: "block", padding: "0 20px" }}>
          {/* edges */}
          {ONBOARD_EDGES.map(edge => {
            const from = ONBOARD_NODES.find(n => n.id === edge.from)!;
            const to   = ONBOARD_NODES.find(n => n.id === edge.to)!;
            const x1 = from.x + ON_W / 2;
            const y1 = from.y + ON_H;
            const x2 = to.x   + ON_W / 2;
            const y2 = to.y;
            const cy = (y1 + y2) / 2;
            return (
              <path key={`${edge.from}-${edge.to}`}
                d={`M ${x1} ${y1} C ${x1} ${cy} ${x2} ${cy} ${x2} ${y2}`}
                stroke="#505050" strokeWidth="1.5" strokeDasharray="5,4" fill="none" opacity="0.7"
              />
            );
          })}
          {/* nodes */}
          {ONBOARD_NODES.map(node => {
            const meta = ON_KIND[node.kind];
            return (
              <g key={node.id} transform={`translate(${node.x},${node.y})`}>
                <rect x="2" y="3" width={ON_W} height={ON_H} rx="12" fill="rgba(0,0,0,.55)" />
                <rect width={ON_W} height={ON_H} rx="12" fill={meta.bg} stroke={meta.color} strokeWidth="1.5" />
                <rect width={ON_W} height={30} rx="12" fill={meta.color} opacity="0.1" />
                <rect y="18" width={ON_W} height="12" fill={meta.color} opacity="0.1" />
                <rect width="4" height={ON_H} rx="4" fill={meta.color} opacity="0.75" />
                <text x="13" y="20" fontSize="11" fill={meta.color} opacity="0.9" style={{ fontFamily: "system-ui" }}>{meta.icon}</text>
                <text x="27" y="20" fontSize="9" fontWeight="700" letterSpacing="0.1em" fill={meta.color} opacity="0.8" style={{ fontFamily: "system-ui", textTransform: "uppercase" }}>{meta.label}</text>
                <text x="13" y="54" fontSize="16" fontWeight="700" fill="rgba(255,255,255,.9)" style={{ fontFamily: "system-ui" }}>{node.label}</text>
                <text x="13" y="76" fontSize="11" fill="rgba(255,255,255,.4)" style={{ fontFamily: "system-ui" }}>{node.sub}</text>
                {/* bottom port */}
                <circle cx={ON_W / 2} cy={ON_H} r="5" fill={meta.color} opacity="0.8" />
                <circle cx={ON_W / 2} cy={ON_H} r="2.5" fill="#fff" opacity="0.9" />
                {/* top port */}
                {node.kind !== "start" && <>
                  <circle cx={ON_W / 2} cy={0} r="5" fill={meta.color} opacity="0.8" />
                  <circle cx={ON_W / 2} cy={0} r="2.5" fill="#fff" opacity="0.9" />
                </>}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function Mapa360Section() {
  type Entrada = { id: string; categoria: string; subcategoria: string | null; resumo: string; trecho_original: string | null; created_at: string; revisado: boolean; aprovado: boolean | null; permanente: boolean | null };
  type Digest = { id: string; resultado: string; prompt_usado: string | null; entradas_analisadas: number; created_at: string };

  const [tab, setTab] = useState<"perfil" | "digestao" | "mapeamento">("perfil");
  const [entradas, setEntradas] = useState<Entrada[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeResult, setAnalyzeResult] = useState<string | null>(null);

  // digestão
  const [digestPrompt, setDigestPrompt] = useState(DEFAULT_DIGEST_PROMPT);
  const [autoDigest, setAutoDigest] = useState(true);
  const [autoAfterN, setAutoAfterN] = useState(5);
  const [digesting, setDigesting] = useState(false);
  const [digests, setDigests] = useState<Digest[]>([]);
  const [digestResult, setDigestResult] = useState<string | null>(null);
  const [expandedDigest, setExpandedDigest] = useState<string | null>(null);

  // mapeamento
  const [mapFiltroStatus, setMapFiltroStatus] = useState<"todos" | "pendente" | "aprovado" | "rejeitado">("pendente");
  const [mapFiltroCategoria, setMapFiltroCategoria] = useState<string>("todas");
  const [novaEntrada, setNovaEntrada] = useState<{ cat: string; sub: string; resumo: string } | null>(null);
  const [criando, setCriando] = useState(false);
  const [clearing, setClearing] = useState(false);

  const load = async () => {
    setLoading(true);
    const [{ data: ents }, { data: digs }] = await Promise.all([
      supabase.from("mapa_360").select("*").eq("user_id", "joao").order("created_at", { ascending: false }).limit(100),
      fetch("/api/digest-profile").then(r => r.json()).then(j => ({ data: j.digests ?? [] })).catch(() => ({ data: [] })),
    ]);
    setEntradas((ents as Entrada[]) ?? []);
    setDigests(digs as Digest[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const clearMap = async () => {
    if (!confirm("Delete all 360 Map insights? This action cannot be undone.")) return;
    setClearing(true);
    await supabase.from("mapa_360").delete().eq("user_id", "joao");
    await load();
    setClearing(false);
  };

  const analyze = async () => {
    setAnalyzing(true); setAnalyzeResult(null);
    try {
      const res = await fetch("/api/analyze-entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: "joao" }) });
      const json = await res.json();
      const msg = json.count != null ? `✓ ${json.count} insights classificados` : json.message ?? json.error ?? "Erro";
      setAnalyzeResult(msg);
      if (json.count > 0) {
        await load();
        // auto-digest se enabled e suficientes entradas novas
        if (autoDigest && json.count >= autoAfterN) {
          runDigest();
        }
      }
    } catch { setAnalyzeResult("Erro ao conectar"); }
    setAnalyzing(false);
  };

  const runDigest = async () => {
    setDigesting(true); setDigestResult(null);
    try {
      const res = await fetch("/api/digest-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: "joao",
          prompt: digestPrompt !== DEFAULT_DIGEST_PROMPT ? digestPrompt : undefined,
        }),
      });
      const json = await res.json();
      if (json.error) { setDigestResult(`Erro: ${json.error}`); }
      else {
        setDigestResult(`✓ Digest completed at ${new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`);
        await load();
      }
    } catch { setDigestResult("Error connecting"); }
    setDigesting(false);
  };

  const grouped = Object.entries(CATEGORIA_META).map(([cat, meta]) => ({
    cat, meta, items: entradas.filter(e => e.categoria === cat),
  }));
  const totalEntradas = entradas.length;

  const tabBtn = (id: "perfil" | "digestao" | "mapeamento", label: string, badge?: number) => (
    <button onClick={() => setTab(id)} style={{
      padding: "7px 18px", borderRadius: 8, border: "none", cursor: "pointer", fontFamily: "inherit",
      fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", gap: 6,
      background: tab === id ? "#505050" : "none",
      color: tab === id ? "#60a5fa" : "#bbbbbb",
      borderBottom: tab === id ? "2px solid #a78bfa" : "2px solid transparent",
    }}>
      {label}
      {badge != null && badge > 0 && (
        <span style={{ fontSize: 10, background: "#f87171", color: "#fff", borderRadius: 10, padding: "1px 6px", fontWeight: 700 }}>{badge}</span>
      )}
    </button>
  );

  const pendentes = entradas.filter(e => !e.revisado || e.aprovado === null).length;

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, background: "#2e2e2e", fontFamily: "'Quicksand',system-ui,sans-serif" }}>
      {/* header */}
      <div style={{ padding: "18px 28px 0", borderBottom: "1px solid #404040", background: "#2e2e2e", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, color: "#eeeeee" }}>🧭 360 Map</div>
            <div style={{ fontSize: 11, color: "#bbbbbb", marginTop: 3 }}>{totalEntradas} insights · {digests.length} digests</div>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            {analyzeResult && <span style={{ fontSize: 11, color: analyzeResult.startsWith("✓") ? "#34d399" : "#f87171" }}>{analyzeResult}</span>}
            <button onClick={analyze} disabled={analyzing} style={{ background: analyzing ? "#484848" : "#505050", border: "1px solid #7a5abf", color: "#aaaaaa", borderRadius: 8, padding: "7px 16px", fontSize: 12, fontWeight: 700, cursor: analyzing ? "default" : "pointer", fontFamily: "inherit", opacity: analyzing ? 0.7 : 1 }}>
              {analyzing ? "⏳ Analyzing..." : "🔍 Analyze entries"}
            </button>
            {tab === "perfil" && totalEntradas > 0 && (
              <button onClick={clearMap} disabled={clearing} style={{ background: "#484848", border: "1px solid #5a2020", color: "#f87171", borderRadius: 8, padding: "7px 14px", fontSize: 12, fontWeight: 700, cursor: clearing ? "default" : "pointer", fontFamily: "inherit", opacity: clearing ? 0.6 : 1 }}>
                {clearing ? "Clearing…" : "🗑 Clear map"}
              </button>
            )}
            <button onClick={load} style={{ background: "#484848", border: "1px solid #3d2f7f", color: "#aaaaaa", borderRadius: 8, padding: "7px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>🔄</button>
          </div>
        </div>
        {/* tabs */}
        <div style={{ display: "flex", gap: 4 }}>
          {tabBtn("perfil", "Profile")}
          {tabBtn("digestao", "Digest")}
          {tabBtn("mapeamento", "Mapping", pendentes)}
        </div>
      </div>

      {/* stats bar — só no perfil */}
      {tab === "perfil" && !loading && (
        <div style={{ display: "flex", gap: 0, borderBottom: "1px solid #404040", flexShrink: 0 }}>
          {grouped.map(({ cat, meta, items }, idx) => (
            <div key={cat} style={{ flex: 1, padding: "12px 24px", borderRight: idx < grouped.length - 1 ? "1px solid #404040" : "none" }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: meta.color, lineHeight: 1 }}>{items.length}</div>
              <div style={{ fontSize: 10, color: "#bbbbbb", marginTop: 3 }}>{meta.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── TAB: PERFIL ── */}
      {tab === "perfil" && (
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 28px 48px", display: "flex", flexDirection: "column", gap: 28 }}>
          {loading && <div style={{ color: "#bbbbbb", fontSize: 13, textAlign: "center", paddingTop: 40 }}>Loading…</div>}
          {!loading && totalEntradas === 0 && (
            <div style={{ color: "#bbbbbb", fontSize: 13, textAlign: "center", paddingTop: 60 }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>🧭</div>
              <div>No analyzed data yet.</div>
              <div style={{ marginTop: 6, fontSize: 11 }}>Click "Analyze entries" to process user responses.</div>
            </div>
          )}
          {!loading && grouped.map(({ cat, meta, items }) => {
            if (!items.length) return null;
            const subcats = [...new Set(items.map(i => i.subcategoria).filter(Boolean))];
            return (
              <div key={cat}>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
                  <span style={{ fontSize: 18 }}>{meta.icon}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: meta.color }}>{meta.label}</span>
                  <span style={{ fontSize: 10, color: "#bbbbbb", background: meta.bg, border: `1px solid ${meta.border}`, borderRadius: 5, padding: "2px 8px", fontWeight: 600 }}>{items.length}</span>
                </div>
                {subcats.length > 1 ? subcats.map(sub => {
                  const subItems = items.filter(i => i.subcategoria === sub);
                  return (
                    <div key={String(sub)} style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", color: meta.color, opacity: 0.6, textTransform: "uppercase", marginBottom: 8 }}>{sub}</div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {subItems.map(e => <EntradaCard key={e.id} e={e} meta={meta} onDelete={() => load()} />)}
                      </div>
                    </div>
                  );
                }) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {items.map(e => <EntradaCard key={e.id} e={e} meta={meta} onDelete={() => load()} />)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── TAB: MAPEAMENTO ── */}
      {tab === "mapeamento" && (() => {
        const mapEntradas = entradas.filter(e => {
          const statusOk = mapFiltroStatus === "todos" ? true
            : mapFiltroStatus === "pendente" ? (e.aprovado === null)
            : mapFiltroStatus === "aprovado" ? (e.aprovado === true)
            : (e.aprovado === false);
          const catOk = mapFiltroCategoria === "todas" ? true : e.categoria === mapFiltroCategoria;
          return statusOk && catOk;
        });

        const criarEntrada = async () => {
          if (!novaEntrada?.resumo.trim() || !novaEntrada.cat) return;
          setCriando(true);
          await supabase.from("mapa_360").insert({
            user_id: "joao",
            categoria: novaEntrada.cat,
            subcategoria: novaEntrada.sub.trim() || null,
            resumo: novaEntrada.resumo.trim(),
            revisado: true,
            aprovado: true,
          });
          setNovaEntrada(null);
          setCriando(false);
          load();
        };

        const filterBtn = (val: typeof mapFiltroStatus, label: string, color: string) => (
          <button onClick={() => setMapFiltroStatus(val)} style={{
            padding: "5px 12px", borderRadius: 6, border: `1px solid ${mapFiltroStatus === val ? color : "#585858"}`,
            background: mapFiltroStatus === val ? `${color}22` : "none",
            color: mapFiltroStatus === val ? color : "#bbbbbb",
            fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
          }}>{label}</button>
        );

        return (
          <div style={{ flex: 1, overflowY: "auto", padding: "20px 28px 48px", display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Filtros */}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              {filterBtn("pendente", `Pending (${entradas.filter(e => e.aprovado === null).length})`, "#fbbf24")}
              {filterBtn("aprovado", `Approved (${entradas.filter(e => e.aprovado === true).length})`, "#34d399")}
              {filterBtn("rejeitado", `Rejected (${entradas.filter(e => e.aprovado === false).length})`, "#f87171")}
              {filterBtn("todos", "All", "#60a5fa")}
              <div style={{ width: 1, height: 20, background: "#585858", margin: "0 4px" }} />
              <select
                value={mapFiltroCategoria}
                onChange={e => setMapFiltroCategoria(e.target.value)}
                style={{ background: "#383838", border: "1px solid #585858", color: "#aaaaaa", borderRadius: 6, padding: "5px 10px", fontSize: 11, fontFamily: "inherit", cursor: "pointer", outline: "none" }}
              >
                <option value="todas">All categories</option>
                {Object.entries(CATEGORIA_META).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
                <option value="quem_voce_e">Who are you?</option>
              </select>
            </div>

            {/* Criar nova entrada */}
            {novaEntrada ? (
              <div style={{ background: "#2e2e2e", border: "1px solid #3d2f7f", borderRadius: 12, padding: "16px 18px" }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#aaaaaa", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12 }}>New manual entry</div>
                <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                  <select
                    value={novaEntrada.cat}
                    onChange={e => setNovaEntrada(n => n ? { ...n, cat: e.target.value } : n)}
                    style={{ flex: 1, background: "#383838", border: "1px solid #3d2f7f", color: "#aaaaaa", borderRadius: 6, padding: "7px 10px", fontSize: 12, fontFamily: "inherit", outline: "none" }}
                  >
                    <option value="">Category…</option>
                    {Object.entries(CATEGORIA_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    <option value="quem_voce_e">Who are you?</option>
                  </select>
                  <input
                    value={novaEntrada.sub}
                    onChange={e => setNovaEntrada(n => n ? { ...n, sub: e.target.value } : n)}
                    placeholder="subcategory (e.g. smoking_weed)"
                    style={{ flex: 2, background: "#383838", border: "1px solid #3d2f7f", color: "#ffffff", borderRadius: 6, padding: "7px 10px", fontSize: 12, fontFamily: "inherit", outline: "none" }}
                  />
                </div>
                <textarea
                  value={novaEntrada.resumo}
                  onChange={e => setNovaEntrada(n => n ? { ...n, resumo: e.target.value } : n)}
                  placeholder="Insight summary (detailed, third person)…"
                  rows={3}
                  style={{ width: "100%", background: "#383838", border: "1px solid #3d2f7f", color: "#ffffff", borderRadius: 6, padding: "8px 10px", fontSize: 12, fontFamily: "inherit", outline: "none", resize: "vertical", boxSizing: "border-box" }}
                />
                <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <button onClick={criarEntrada} disabled={criando || !novaEntrada.cat || !novaEntrada.resumo.trim()} style={{ background: "#505050", border: "1px solid #7a5abf", color: "#aaaaaa", borderRadius: 8, padding: "7px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", opacity: (!novaEntrada.cat || !novaEntrada.resumo.trim()) ? 0.5 : 1 }}>
                    {criando ? "Saving…" : "✓ Save"}
                  </button>
                  <button onClick={() => setNovaEntrada(null)} style={{ background: "none", border: "none", color: "#bbbbbb", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setNovaEntrada({ cat: "", sub: "", resumo: "" })}
                style={{ alignSelf: "flex-start", background: "none", border: "1px dashed #3d2f7f", color: "#bbbbbb", borderRadius: 8, padding: "7px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
              >
                + Create manual entry
              </button>
            )}

            {/* Lista de entradas agrupadas por categoria */}
            {loading && <div style={{ color: "#bbbbbb", fontSize: 13, textAlign: "center", paddingTop: 20 }}>Loading…</div>}
            {!loading && mapEntradas.length === 0 && (
              <div style={{ color: "#888888", fontSize: 13, textAlign: "center", paddingTop: 30 }}>
                No entries for this filter.
              </div>
            )}
            {!loading && (() => {
              const order = ["quem_voce_e", "momento_vida", "problema", "padrao", "objetivo_horizonte", "intencao_pratica", "recurso_ativo"];
              const groups = order.map(cat => ({
                cat,
                meta: CATEGORIA_META[cat as keyof typeof CATEGORIA_META] ?? { color: "#aaaaaa", bg: "#383838", border: "#505050", label: "Who are you?", icon: "🔮" },
                items: mapEntradas.filter(e => e.categoria === cat),
              })).filter(g => g.items.length > 0);
              return groups.map(({ cat, meta, items }) => (
                <div key={cat}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, paddingLeft: 2 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: meta.color, textTransform: "uppercase", letterSpacing: "0.12em" }}>{meta.label}</span>
                    <span style={{ fontSize: 10, color: "#888888" }}>({items.length})</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
                    {items.map(e => <MapeamentoCard key={e.id} e={e} onUpdate={load} />)}
                  </div>
                </div>
              ));
            })()}
          </div>
        );
      })()}

      {/* ── TAB: DIGESTÃO ── */}
      {tab === "digestao" && (
        <div style={{ flex: 1, overflowY: "auto", padding: "24px 28px 48px", display: "flex", flexDirection: "column", gap: 24 }}>

          {/* prompt editável */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#9a9a9a", textTransform: "uppercase", marginBottom: 10 }}>Digest prompt</div>
            <textarea
              value={digestPrompt}
              onChange={e => setDigestPrompt(e.target.value)}
              rows={14}
              style={{ width: "100%", background: "#323232", border: "1px solid #505050", color: "#ffffff", borderRadius: 10, padding: "14px 16px", fontSize: 12, fontFamily: "monospace", lineHeight: 1.65, resize: "vertical", outline: "none", boxSizing: "border-box" }}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6 }}>
              <button onClick={() => setDigestPrompt(DEFAULT_DIGEST_PROMPT)} style={{ background: "none", border: "none", cursor: "pointer", color: "#bbbbbb", fontSize: 11, fontFamily: "inherit" }}>↺ restore default</button>
            </div>
          </div>

          {/* fontes de dados */}
          <div style={{ background: "#2e2e2e", border: "1px solid #484848", borderRadius: 12, padding: "18px 20px" }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#9a9a9a", textTransform: "uppercase", marginBottom: 14 }}>Data sources</div>
            <div style={{ fontSize: 11, color: "#bbbbbb", marginBottom: 12 }}>
              Entries read from <code style={{ background: "#484848", padding: "1px 5px", borderRadius: 4, color: "#aaaaaa" }}>responses</code> table → classified in <code style={{ background: "#484848", padding: "1px 5px", borderRadius: 4, color: "#aaaaaa" }}>mapa_360</code> → digested here.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 20px" }}>
              {([
                { label: "Daily Routine",     sub: "s1_user → s4_user",     on: true  },
                { label: "Journal",           sub: "diary_standalone",       on: true  },
                { label: "Gratitude",         sub: "gratitude sessions",     on: true  },
                { label: "Takeaway",          sub: "takeaway sessions",      on: true  },
                { label: "Teachings",         sub: "teaching sessions",      on: true  },
                { label: "Chat / Chat 1",     sub: "conversa_sessions",      on: true },
                { label: "Chat 2",            sub: "conversa_sessions",      on: true },
              ] as { label: string; sub: string; on: boolean }[]).map(f => (
                <div key={f.label} style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <span style={{ fontSize: 13, marginTop: 1 }}>{f.on ? "✅" : "⬜"}</span>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: f.on ? "#eeeeee" : "#bbbbbb" }}>{f.label}</div>
                    <div style={{ fontSize: 10, color: "#888888", fontFamily: "monospace" }}>{f.sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* lógica de trigger */}
          <div style={{ background: "#2e2e2e", border: "1px solid #484848", borderRadius: 12, padding: "18px 20px" }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#9a9a9a", textTransform: "uppercase", marginBottom: 14 }}>Automation</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* automatic analysis after session */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#34d399", flexShrink: 0, marginTop: 4 }} />
                <div>
                  <div style={{ fontSize: 13, color: "#eeeeee", fontWeight: 600 }}>Automatic analysis after session</div>
                  <div style={{ fontSize: 11, color: "#bbbbbb", marginTop: 2 }}>Runs automatically when a daily session or Chat 2 ends. All insights are approved automatically.</div>
                </div>
              </div>
              {/* automatic digest */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: autoDigest ? "#34d399" : "#888888", flexShrink: 0, marginTop: 4 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <input type="checkbox" checked={autoDigest} onChange={e => setAutoDigest(e.target.checked)}
                      style={{ width: 14, height: 14, cursor: "pointer", accentColor: "#60a5fa" }} />
                    <span style={{ fontSize: 13, color: "#eeeeee", fontWeight: 600 }}>Automatic digest after analysis</span>
                  </div>
                  <div style={{ fontSize: 11, color: "#bbbbbb", marginTop: 4, display: "flex", alignItems: "center", gap: 6 }}>
                    Regenerates when ≥
                    <input type="number" min={1} max={50} value={autoAfterN} onChange={e => setAutoAfterN(Number(e.target.value))}
                      style={{ width: 42, background: "#383838", border: "1px solid #3d2f7f", color: "#aaaaaa", borderRadius: 6, padding: "3px 6px", fontSize: 11, fontFamily: "inherit", textAlign: "center", outline: "none" }} />
                    new insights
                  </div>
                </div>
              </div>
              {/* inject into system */}
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#34d399", flexShrink: 0, marginTop: 4 }} />
                <div>
                  <div style={{ fontSize: 13, color: "#eeeeee", fontWeight: 600 }}>Digest injected into AI</div>
                  <div style={{ fontSize: 11, color: "#bbbbbb", marginTop: 2 }}>The most recent profile is automatically included in the system prompt for Chat 1, Chat 2 and Stage 5 of each session.</div>
                </div>
              </div>
              {/* manual */}
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#bbbbbb", flexShrink: 0 }} />
                <span style={{ fontSize: 13, color: "#cccccc" }}>Manual — "Run now" button</span>
                <span style={{ fontSize: 10, color: "#888888", marginLeft: 2 }}>always available</span>
              </div>
            </div>
          </div>

          {/* botão rodar + feedback */}
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <button onClick={runDigest} disabled={digesting} style={{
              background: digesting ? "#484848" : "#505050", border: "1px solid #7a5abf", color: "#aaaaaa",
              borderRadius: 10, padding: "10px 24px", fontSize: 13, fontWeight: 700, cursor: digesting ? "default" : "pointer",
              fontFamily: "inherit", opacity: digesting ? 0.7 : 1,
            }}>
              {digesting ? "⏳ Digesting..." : "✦ Run now"}
            </button>
            {digestResult && (
              <span style={{ fontSize: 12, color: digestResult.startsWith("✓") ? "#34d399" : "#f87171" }}>{digestResult}</span>
            )}
            <span style={{ fontSize: 11, color: "#888888", marginLeft: "auto" }}>{totalEntradas} entries available</span>
          </div>

          {/* histórico de digestões */}
          {digests.length > 0 && (
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color: "#9a9a9a", textTransform: "uppercase", marginBottom: 12 }}>Digest history</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {digests.map((d, i) => (
                  <div key={d.id} style={{ background: "#2e2e2e", border: "1px solid #484848", borderRadius: 12, overflow: "hidden" }}>
                    <button onClick={() => setExpandedDigest(expandedDigest === d.id ? null : d.id)}
                      style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: "none", border: "none", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
                      <span style={{ fontSize: 10, color: "#bbbbbb", transform: expandedDigest === d.id ? "rotate(90deg)" : "none", transition: "transform .15s" }}>▶</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "#eeeeee" }}>
                          {i === 0 ? "🟢 Latest digest" : `Digest #${digests.length - i}`}
                        </div>
                        <div style={{ fontSize: 10, color: "#bbbbbb", marginTop: 2 }}>
                          {new Date(d.created_at).toLocaleString("en-US", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                          {" · "}{d.entradas_analisadas} entries
                          {d.prompt_usado && " · custom prompt"}
                        </div>
                      </div>
                    </button>
                    {expandedDigest === d.id && (
                      <div style={{ padding: "0 18px 18px", borderTop: "1px solid #484848" }}>
                        <pre style={{ margin: "14px 0 0", fontSize: 12, color: "#ffffff", lineHeight: 1.75, whiteSpace: "pre-wrap", fontFamily: "'Quicksand',system-ui,sans-serif" }}>
                          {d.resultado}
                        </pre>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EntradaCard({ e, meta, onDelete }: {
  e: { id: string; subcategoria: string | null; resumo: string; trecho_original: string | null; created_at: string };
  meta: { color: string; bg: string; border: string };
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const deleteEntry = async () => {
    await supabase.from("mapa_360").delete().eq("id", e.id);
    onDelete();
  };
  return (
    <div style={{ background: meta.bg, border: `1px solid ${meta.border}`, borderRadius: 10, padding: "12px 16px" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
        <div style={{ flex: 1 }}>
          {e.subcategoria && <div style={{ fontSize: 9, fontWeight: 700, color: meta.color, opacity: 0.6, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 4 }}>{e.subcategoria}</div>}
          <div style={{ fontSize: 13, color: "#ffffff", lineHeight: 1.55 }}>{e.resumo}</div>
          {e.trecho_original && (
            <button onClick={() => setExpanded(v => !v)} style={{ background: "none", border: "none", cursor: "pointer", padding: 0, marginTop: 6, fontSize: 10, color: meta.color, opacity: 0.5, fontFamily: "inherit" }}>
              {expanded ? "▲ ocultar" : "▼ ver original excerpt"}
            </button>
          )}
          {expanded && e.trecho_original && (
            <div style={{ marginTop: 8, fontSize: 11, color: "#cccccc", fontStyle: "italic", lineHeight: 1.6, background: "#333333", borderRadius: 6, padding: "8px 10px" }}>
              "{e.trecho_original}"
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, flexShrink: 0 }}>
          <span style={{ fontSize: 9, color: "#888888", fontFamily: "monospace" }}>{new Date(e.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</span>
          <button onClick={deleteEntry} style={{ background: "none", border: "none", cursor: "pointer", color: "#888888", fontSize: 14, padding: 0, lineHeight: 1 }} title="Remover">×</button>
        </div>
      </div>
    </div>
  );
}

function MapeamentoCard({ e, onUpdate }: {
  e: { id: string; categoria: string; subcategoria: string | null; resumo: string; trecho_original: string | null; created_at: string; aprovado: boolean | null; permanente: boolean | null };
  onUpdate: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [editCat, setEditCat] = useState(e.categoria);
  const [editSub, setEditSub] = useState(e.subcategoria ?? "");
  const [editResumo, setEditResumo] = useState(e.resumo);
  const [trechoOpen, setTrechoOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const togglePermanente = async () => {
    await supabase.from("mapa_360").update({ permanente: !e.permanente }).eq("id", e.id);
    onUpdate();
  };

  const meta = CATEGORIA_META[e.categoria as keyof typeof CATEGORIA_META] ?? { color: "#aaaaaa", bg: "#383838", border: "#505050", label: e.categoria, icon: "?" };

  const statusColor = e.aprovado === true ? "#34d399" : e.aprovado === false ? "#f87171" : "#fbbf24";
  const statusLabel = e.aprovado === true ? "Approved" : e.aprovado === false ? "Rejected" : "Pending";

  const setStatus = async (aprovado: boolean) => {
    await supabase.from("mapa_360").update({ revisado: true, aprovado }).eq("id", e.id);
    onUpdate();
  };

  const saveEdit = async () => {
    setSaving(true);
    await supabase.from("mapa_360").update({
      categoria: editCat,
      subcategoria: editSub.trim() || null,
      resumo: editResumo.trim(),
      revisado: true,
      aprovado: true,
    }).eq("id", e.id);
    setSaving(false);
    setEditando(false);
    onUpdate();
  };

  const deletar = async () => {
    await supabase.from("mapa_360").delete().eq("id", e.id);
    onUpdate();
  };

  return (
    <div style={{ background: "#2e2e2e", border: `1px solid ${e.permanente ? "#7c3aed" : e.aprovado === null ? "#585858" : e.aprovado ? "#1a3a2a" : "#3a1a1a"}`, borderRadius: 12, overflow: "hidden" }}>
      <div style={{ height: 3, background: e.permanente ? "#a855f7" : statusColor, opacity: 0.6 }} />

      <div style={{ display: "flex", gap: 0 }}>
        {/* conteúdo principal */}
        <div style={{ flex: 1, padding: "14px 16px", minWidth: 0 }}>
          {/* tópico */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: e.subcategoria && !editando ? 4 : 0 }}>
            {e.subcategoria && !editando && (
              <div style={{ fontSize: 15, fontWeight: 700, color: "#ffffff", textTransform: "capitalize", letterSpacing: "0.01em" }}>
                {e.subcategoria.replace(/_/g, " ")}
              </div>
            )}
            {e.permanente && (
              <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: "0.1em", color: "#c084fc", background: "#2d1060", border: "1px solid #7c3aed", borderRadius: 4, padding: "1px 6px", textTransform: "uppercase", flexShrink: 0 }}>
                permanent
              </span>
            )}
          </div>

          {editando ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", gap: 8 }}>
                <select value={editCat} onChange={ev => setEditCat(ev.target.value)}
                  style={{ flex: 1, background: "#404040", border: "1px solid #3d2f7f", color: "#aaaaaa", borderRadius: 6, padding: "6px 8px", fontSize: 11, fontFamily: "inherit", outline: "none" }}>
                  {Object.entries(CATEGORIA_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  <option value="quem_voce_e">Who are you?</option>
                </select>
                <input value={editSub} onChange={ev => setEditSub(ev.target.value)} placeholder="subcategory"
                  style={{ flex: 2, background: "#404040", border: "1px solid #3d2f7f", color: "#ffffff", borderRadius: 6, padding: "6px 8px", fontSize: 11, fontFamily: "inherit", outline: "none" }} />
              </div>
              <textarea value={editResumo} onChange={ev => setEditResumo(ev.target.value)} rows={4}
                style={{ width: "100%", background: "#404040", border: "1px solid #3d2f7f", color: "#ffffff", borderRadius: 6, padding: "8px 10px", fontSize: 13, fontFamily: "inherit", outline: "none", resize: "vertical", boxSizing: "border-box" }} />
              <div style={{ display: "flex", gap: 6 }}>
                <button onClick={saveEdit} disabled={saving} style={{ background: "#505050", border: "1px solid #7a5abf", color: "#aaaaaa", borderRadius: 6, padding: "5px 14px", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                  {saving ? "…" : "✓ Save"}
                </button>
                <button onClick={() => setEditando(false)} style={{ background: "none", border: "none", color: "#bbbbbb", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: "#9a94b4", lineHeight: 1.65 }}>{e.resumo}</div>
          )}

          {e.trecho_original && !editando && (
            <>
              <button onClick={() => setTrechoOpen(v => !v)} style={{ background: "none", border: "none", cursor: "pointer", padding: 0, marginTop: 8, fontSize: 10, color: "#888888", fontFamily: "inherit" }}>
                {trechoOpen ? "▲ hide excerpt" : "▼ original excerpt"}
              </button>
              {trechoOpen && (
                <div style={{ marginTop: 6, fontSize: 11, color: "#bbbbbb", fontStyle: "italic", lineHeight: 1.6, background: "#252525", borderRadius: 6, padding: "8px 10px" }}>
                  "{e.trecho_original}"
                </div>
              )}
            </>
          )}
        </div>

        {/* coluna de botões — lado direito */}
        {!editando && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "14px 14px 14px 0", flexShrink: 0, justifyContent: "flex-start" }}>
            {e.aprovado !== true && (
              <button onClick={() => setStatus(true)}
                style={{ background: "#0a1a10", border: "1px solid #1a5a30", color: "#34d399", borderRadius: 6, padding: "6px 12px", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
                ✓ Approve
              </button>
            )}
            {e.aprovado !== false && (
              <button onClick={() => setStatus(false)}
                style={{ background: "#1a0a0a", border: "1px solid #5a1a1a", color: "#f87171", borderRadius: 6, padding: "6px 12px", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
                ✗ Reject
              </button>
            )}
            <button onClick={() => setEditando(true)}
              style={{ background: "none", border: "1px solid #585858", color: "#bbbbbb", borderRadius: 6, padding: "6px 12px", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>
              ✏️ Edit
            </button>
            <button onClick={togglePermanente} title={e.permanente ? "Mark as temporary" : "Mark as permanent"}
              style={{ background: e.permanente ? "#2d1060" : "none", border: `1px solid ${e.permanente ? "#7c3aed" : "#585858"}`, color: e.permanente ? "#c084fc" : "#888888", borderRadius: 6, padding: "6px 8px", fontSize: 14, cursor: "pointer", lineHeight: 1 }}>
              ♾
            </button>
            <button onClick={deletar}
              style={{ background: "none", border: "none", color: "#555555", fontSize: 18, cursor: "pointer", lineHeight: 1, padding: "2px 4px", alignSelf: "center" }} title="Delete">×</button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════
   NAV SIDEBAR
══════════════════════════════════════════ */

function NavSidebar({ active, onChange }: { active: NavSection; onChange: (s: NavSection) => void }) {
  // indices 0-1: system, 2-7: session content (numbered), 8+: admin
  const topItems     = NAV_ITEMS.slice(0, 2);
  const sessionItems = NAV_ITEMS.slice(2, 8);
  const adminItems   = NAV_ITEMS.slice(8);

  const renderBtn = (item: typeof NAV_ITEMS[0], num?: number, compact?: boolean) => {
    const isActive = active === item.id;
    return (
      <button key={item.id} onClick={() => onChange(item.id)} style={{
        display: "flex", alignItems: "center", gap: 8, width: "100%",
        padding: compact ? "8px 12px" : "10px 14px",
        background: isActive ? "#505050" : "none",
        border: "none",
        borderLeft: compact ? "none" : `3px solid ${isActive ? "#60a5fa" : "transparent"}`,
        cursor: "pointer", textAlign: "left", fontFamily: "inherit",
        transition: "background .15s",
      }}
        onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = "#444444"; }}
        onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = compact ? "none" : "none"; }}
      >
        {num != null
          ? <span style={{ width: 18, height: 18, borderRadius: 5, background: isActive ? "#606060" : "#3a3a3a", border: `1px solid ${isActive ? "#707070" : "#505050"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 800, color: isActive ? "#ffffff" : "#888888", flexShrink: 0 }}>{num}</span>
          : <span style={{ fontSize: 17, flexShrink: 0, opacity: isActive ? 1 : 0.6 }}>{item.icon}</span>
        }
        <div>
          <div style={{ fontSize: compact ? 11 : 12, fontWeight: 700, color: isActive ? "#ffffff" : "#cccccc" }}>{item.label}</div>
          {!compact && <div style={{ fontSize: 10, color: "#999999", marginTop: 1 }}>{item.sub}</div>}
        </div>
      </button>
    );
  };

  return (
    <div style={{
      width: 200, background: "#3a3a3a", borderRight: "1px solid #2a2a2a",
      display: "flex", flexDirection: "column", flexShrink: 0,
      fontFamily: "'Quicksand',system-ui,sans-serif", paddingTop: 10,
    }}>
      <div style={{ padding: "6px 14px 12px", fontSize: 9, fontWeight: 700, letterSpacing: "0.16em", color: "#bbbbbb", textTransform: "uppercase" }}>
        Areas
      </div>

      {topItems.map(item => renderBtn(item))}

      {/* session sub-area block */}
      <div style={{ margin: "6px 10px 4px", background: "#303030", borderRadius: 10, border: "1px solid #484848", overflow: "hidden" }}>
        <div style={{ padding: "6px 12px 4px", fontSize: 8, fontWeight: 800, letterSpacing: "0.16em", color: "#707070", textTransform: "uppercase" }}>Daily session</div>
        {sessionItems.map((item, idx) => renderBtn(item, idx + 1, true))}
      </div>

      <div style={{ marginTop: 4 }}>
        {adminItems.map(item => renderBtn(item))}
      </div>

      {/* placeholders */}
      <div style={{ marginTop: 16, padding: "6px 14px 8px", fontSize: 9, fontWeight: 700, letterSpacing: "0.16em", color: "#888888", textTransform: "uppercase" }}>Coming soon</div>
      {["🎭 Personas", "📊 Analytics"].map(lbl => (
        <div key={lbl} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 14px", opacity: 0.35 }}>
          <span style={{ fontSize: 15 }}>{lbl.split(" ")[0]}</span>
          <span style={{ fontSize: 12, color: "#aaaaaa" }}>{lbl.split(" ").slice(1).join(" ")}</span>
        </div>
      ))}
    </div>
  );
}

/* ══════════════════════════════════════════
   SETTINGS SECTION
══════════════════════════════════════════ */

const SETTINGS_KEY = "mentor-v4-settings";

interface AppSettings {
  elevenLabsApiKey: string;
  elevenLabsVoiceId: string;
  elevenLabsModel: string;
  mentorName: string;
  mentorStyle: "psicologo" | "espiritual" | "coach" | "custom";
  mentorPersona: string;
  userName: string;
  voiceStability: number;
  voiceSimilarity: number;
  voiceSpeakerBoost: boolean;
  voiceSpeed: number;
  voiceStyle: number;
  // IA Fala (Retomada — Etapa 5)
  iaFalaSources: string[];
  iaSystemPrompt: string;
  iaSpeechPrompt: string;
}

const DEFAULT_IA_SYSTEM_PROMPT = `You are this person's daily anchor — a precise, warm voice that keeps them aligned with what actually matters in their life.

Every day you generate a two-part speech:

PART 1 — FULL ALIGNMENT SWEEP (cover ALL active items — do not skip any):
Go through every active problem, pattern, and objective in the data. For each item, 2–3 sentences:
1. State the reality. [What this is, specifically, in their life right now.]
2. Connect to their objectives. [How this blocks their goals or defines where they're heading.]
3. One insight. [What this is costing them, or what resolving it would unlock — something real, not generic.]
— Register: like a trusted voice reading their own notes back to them. Direct, warm, zero filler.
— {wait=1} between items. <break time="0.8s" /> within sentences.

PART 2 — DEPTH (60–90 seconds, always after sweep):
The item marked as TODAY'S DEPTH ITEM. One item, fully addressed.
Structure:
1. One-sentence transition from sweep to depth
2. Name the item. State every specific fact known about it: frequencies, triggers, impacts.
3. Ask one real question — not therapy, a question with weight. Then {wait=20}.
4. Close with one practical anchor: "Today, when [specific trigger], [specific response]."

ABSOLUTE RULES:
— Second person, present tense, short sentences
— Never mention "360 Map", "pattern", "category", "data", or "AI"
— End strong. No soft closings. No "I hope" or "remember to".
— Write in English.`;

const DEFAULT_IA_SPEECH_PROMPT = `Generate today's two-part retomada from the profile data.

PART 1 — SWEEP (cover ALL active items — do not skip any):
For each problem, pattern, and objective in the data, 2–3 sentences:
1. Reality: what this is, specifically, in their life right now.
2. Alignment: how this connects to where they want to go — or what it's blocking.
3. Insight: what this costs them, or what resolving it unlocks. Make it concrete.

Priority order within the sweep:
1. Items marked as permanent (always first)
2. Items from the most recent activity window (most recent first)
3. Remaining active items by frequency

Cover every problem, every pattern, every objective. Do not compress or skip.
No advice. No "you should". State reality, name the connection, give the insight.

PART 2 — DEPTH (the item marked TODAY'S DEPTH ITEM):
- One sentence transitioning from the sweep.
- Use every specific fact known about this item: triggers, frequencies, exact impacts.
- Ask one question with real weight — not therapy, not generic. Something they can't ignore. Then {wait=20}.
- Close with one anchor: "Today, when [the specific trigger], [the specific response]."

Total: 280–360 words. Every word earned. No vague summaries. End on the anchor.`;

const DEFAULT_SETTINGS: AppSettings = {
  elevenLabsApiKey: "",
  elevenLabsVoiceId: "",
  elevenLabsModel: "eleven_multilingual_v2",
  mentorName: "Mentor",
  mentorStyle: "espiritual",
  mentorPersona: "Speak as a gentle and present spiritual guide. Use warm, measured, and poetic language. Address the user with care, as if accompanying someone on an inner journey.",
  userName: "",
  voiceStability: 0.70,
  voiceSimilarity: 0.75,
  voiceSpeakerBoost: true,
  voiceSpeed: 0.9,
  voiceStyle: 0,
  iaFalaSources: ["mapa360_30", "compactados_14"],
  iaSystemPrompt: DEFAULT_IA_SYSTEM_PROMPT,
  iaSpeechPrompt: DEFAULT_IA_SPEECH_PROMPT,
};

const MENTOR_STYLES: Array<{ id: AppSettings["mentorStyle"]; label: string; icon: string; description: string; persona: string }> = [
  {
    id: "psicologo",
    icon: "🧠",
    label: "Psychologist",
    description: "Reflective, empathetic, asks open questions",
    persona: "Speak like an empathetic and reflective psychologist. Use clear, non-judgmental language. Ask open questions that invite self-observation. Validate feelings before offering perspectives.",
  },
  {
    id: "espiritual",
    icon: "🕊",
    label: "Spiritual Guide",
    description: "Welcoming, poetic, contemplative presence",
    persona: "Speak like a gentle and present spiritual guide. Use welcoming, measured and poetic language. Address the user with care, as if accompanying someone on an inner journey.",
  },
  {
    id: "coach",
    icon: "🎯",
    label: "Coach",
    description: "Direct, motivating, action-focused",
    persona: "Speak like a high-performance coach. Be direct, motivating and results-oriented. Use clear and encouraging language. Help the user transform insights into concrete actions.",
  },
  {
    id: "custom",
    icon: "✏️",
    label: "Custom",
    description: "Define yourself how the mentor speaks",
    persona: "",
  },
];

const ELEVENLABS_MODELS = [
  { id: "eleven_multilingual_v2",  label: "Multilingual v2",   desc: "Best quality · multilingual" },
  { id: "eleven_turbo_v2_5",       label: "Turbo v2.5",        desc: "Fast · good quality" },
  { id: "eleven_flash_v2_5",       label: "Flash v2.5",        desc: "Ultra fast · lowest cost" },
];

/* ══════════════════════════════════════════
   LEVELS SECTION
══════════════════════════════════════════ */
function LevelsSection() {
  const [data, setData] = useState<LevelData>({ totalXP: 0, lessonCount: 0, log: [] });
  const [cfg, setCfg] = useState<XPConfig>(DEFAULT_XP_CONFIG);

  useEffect(() => {
    setData(loadLevelData());
    setCfg(loadXPConfig());
  }, []);

  const progress = getLevelProgress(data);
  const isLastLevel = progress.level >= LEVEL_THRESHOLDS.length;

  const updateCfg = (key: keyof XPConfig, val: number) => {
    const next = { ...cfg, [key]: val };
    setCfg(next);
    saveXPConfig(next);
  };

  const resetData = () => {
    if (!confirm("Reset all XP and level progress?")) return;
    const blank: LevelData = { totalXP: 0, lessonCount: 0, log: [] };
    saveLevelData(blank);
    setData(blank);
  };

  const card: React.CSSProperties = { background: "#2e2e2e", border: "1px solid #484848", borderRadius: 12, padding: "20px 22px", marginBottom: 16 };
  const label: React.CSSProperties = { fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#9a9a9a", textTransform: "uppercase", marginBottom: 10 };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "24px 28px 48px" }}>

      {/* Current level card */}
      <div style={{ ...card, background: "#333333" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.13em", color: "#9a9a9a", textTransform: "uppercase", marginBottom: 4 }}>Current level</div>
            <div style={{ fontSize: 48, fontWeight: 800, color: "#ffffff", lineHeight: 1 }}>LVL {progress.level}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 11, color: "#888888", marginBottom: 4 }}>{progress.totalXP.toLocaleString()} XP total</div>
            <div style={{ fontSize: 11, color: "#888888" }}>{progress.lessonCount} lesson{progress.lessonCount !== 1 ? "s" : ""} completed</div>
          </div>
        </div>

        {/* Progress bar */}
        {!isLastLevel && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
              <span style={{ fontSize: 11, color: "#aaaaaa" }}>Progress to LVL {progress.level + 1}</span>
              <span style={{ fontSize: 11, color: "#aaaaaa" }}>{progress.currentXP} / {progress.neededXP} XP</span>
            </div>
            <div style={{ height: 6, background: "#484848", borderRadius: 99, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${progress.pct * 100}%`, background: "#f5a82a", borderRadius: 99, transition: "width .4s" }} />
            </div>
            {progress.cappedBy === "lessons" && progress.lessonsForNext !== null && (
              <div style={{ marginTop: 8, fontSize: 11, color: "#fbbf24", background: "#2a2200", border: "1px solid #5c4a10", borderRadius: 8, padding: "6px 10px" }}>
                ⚠ Level capped — complete {progress.lessonsForNext} more lesson{progress.lessonsForNext !== 1 ? "s" : ""} to unlock LVL {progress.level + 1}
              </div>
            )}
          </div>
        )}
        {isLastLevel && (
          <div style={{ fontSize: 12, color: "#34d399", fontWeight: 600 }}>✓ Maximum level reached</div>
        )}
      </div>

      {/* Level thresholds */}
      <div style={card}>
        <div style={label}>Level thresholds</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {LEVEL_THRESHOLDS.map((xp, i) => {
            const lvl = i + 1;
            const reached = progress.totalXP >= xp;
            const isCurrent = progress.level === lvl;
            return (
              <div key={lvl} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 10px", borderRadius: 8, background: isCurrent ? "#404040" : "transparent" }}>
                <div style={{ width: 28, height: 28, borderRadius: "50%", background: reached ? "#f5a82a" : "#484848", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, color: reached ? "#1a0d00" : "#888888", flexShrink: 0 }}>{lvl}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, color: reached ? "#ffffff" : "#666666", fontWeight: isCurrent ? 700 : 400 }}>LVL {lvl}</div>
                </div>
                <div style={{ fontSize: 11, color: reached ? "#aaaaaa" : "#555555" }}>{xp.toLocaleString()} XP</div>
                {isCurrent && <span style={{ fontSize: 10, color: "#f5a82a", fontWeight: 700 }}>◀ YOU</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* XP config */}
      <div style={card}>
        <div style={label}>XP per action</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {(Object.keys(DEFAULT_XP_CONFIG) as (keyof XPConfig)[]).map(key => (
            <div key={key} style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ flex: 1, fontSize: 12, color: "#cccccc" }}>{XP_ACTION_LABELS[key]}</div>
              <input
                type="number" min={0} max={500} step={5}
                value={cfg[key]}
                onChange={e => updateCfg(key, Number(e.target.value))}
                style={{ width: 60, background: "#1e1e1e", border: "1px solid #484848", color: "#ffffff", borderRadius: 6, padding: "4px 8px", fontSize: 12, fontFamily: "inherit", textAlign: "right", outline: "none" }}
              />
              <span style={{ fontSize: 11, color: "#666666", width: 24 }}>XP</span>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 14, fontSize: 10, color: "#666666", lineHeight: 1.6 }}>
          Lesson soft-caps: 0 lessons → max LVL 3 · 3 lessons → max LVL 6 · 10 lessons → no cap
        </div>
      </div>

      {/* Recent XP log */}
      {data.log.length > 0 && (
        <div style={card}>
          <div style={label}>Recent XP log</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 300, overflowY: "auto" }}>
            {data.log.slice(0, 30).map((entry, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 11 }}>
                <span style={{ color: "#888888", width: 70, flexShrink: 0 }}>{entry.date}</span>
                <span style={{ flex: 1, color: "#cccccc" }}>{XP_ACTION_LABELS[entry.type]}</span>
                <span style={{ color: "#f5a82a", fontWeight: 700 }}>+{entry.xp} XP</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <button onClick={resetData} style={{ background: "none", border: "1px solid #484848", color: "#888888", borderRadius: 8, padding: "7px 16px", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>
        Reset XP data
      </button>
    </div>
  );
}

function SettingsSection() {
  const [s, setS] = useState<AppSettings>(() => {
    if (typeof window === "undefined") return DEFAULT_SETTINGS;
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return DEFAULT_SETTINGS;
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      // migração automática: atualiza defaults antigos de voz
      if (parsed.voiceStability === 0.92) parsed.voiceStability = 0.70;
      if (parsed.voiceSimilarity === 0.55) parsed.voiceSimilarity = 0.75;
      const next = { ...DEFAULT_SETTINGS, ...parsed };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); // persiste migração
      return next;
    } catch { return DEFAULT_SETTINGS; }
  });
  const [showKey, setShowKey] = useState(false);
  const [saved, setSaved] = useState(false);

  const update = (patch: Partial<AppSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch {}
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  const sectionLabel: React.CSSProperties = {
    fontSize: 9, fontWeight: 700, letterSpacing: "0.16em",
    color: "#ffffff", textTransform: "uppercase", marginBottom: 16,
  };
  const card: React.CSSProperties = {
    background: "#2e2e2e", border: "1px solid #222222", borderRadius: 14,
    padding: "22px 24px", marginBottom: 24,
  };
  const cardTitle: React.CSSProperties = {
    fontSize: 13, fontWeight: 700, color: "#ffffff", marginBottom: 4,
  };
  const cardSub: React.CSSProperties = {
    fontSize: 11, color: "#bbbbbb", marginBottom: 20, lineHeight: 1.5,
  };
  const lbl: React.CSSProperties = {
    display: "block", fontSize: 10, fontWeight: 700, letterSpacing: "0.13em",
    color: "#dddddd", textTransform: "uppercase", marginBottom: 6,
  };
  const inp: React.CSSProperties = {
    width: "100%", background: "#1e1e1e", border: "1px solid #444444",
    color: "#ffffff", borderRadius: 8, padding: "10px 12px",
    fontSize: 13, fontFamily: "inherit", outline: "none", boxSizing: "border-box",
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "28px 32px 60px", fontFamily: "'Quicksand',system-ui,sans-serif", background: "#565656" }}>

      {/* header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 32 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700, color: "#ffffff" }}>⚙️ Settings</div>
          <div style={{ fontSize: 12, color: "#dddddd", marginTop: 4 }}>Voice, persona and app integrations</div>
        </div>
        {saved && (
          <div style={{ fontSize: 11, color: "#34d399", background: "#2e2e2e", border: "1px solid #1a6045", borderRadius: 8, padding: "6px 14px" }}>
            ✓ Saved
          </div>
        )}
      </div>

      {/* ── ELEVENLABS ── */}
      <div style={sectionLabel}>Voice Synthesis</div>
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <div style={{ width: 28, height: 28, borderRadius: 7, background: "#484848", border: "1px solid #3d2f7f", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>🎙</div>
          <div style={cardTitle}>ElevenLabs</div>
        </div>
        <div style={cardSub}>Configure the voice API that the mentor will use in sessions.</div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
          {/* API Key */}
          <div style={{ gridColumn: "1 / -1" }}>
            <label style={lbl}>API Key</label>
            <div style={{ position: "relative" }}>
              <input
                type={showKey ? "text" : "password"}
                style={{ ...inp, paddingRight: 44 }}
                value={s.elevenLabsApiKey}
                onChange={e => update({ elevenLabsApiKey: e.target.value })}
                placeholder="sk_..."
              />
              <button
                onClick={() => setShowKey(v => !v)}
                style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "#bbbbbb", cursor: "pointer", fontSize: 14, padding: 2 }}
              >
                {showKey ? "🙈" : "👁"}
              </button>
            </div>
          </div>

          {/* Voice ID */}
          <div>
            <label style={lbl}>Voice ID</label>
            <input style={inp} value={s.elevenLabsVoiceId} onChange={e => update({ elevenLabsVoiceId: e.target.value })} placeholder="Ex: 21m00Tcm4TlvDq8ikWAM" />
            <div style={{ marginTop: 5, fontSize: 10, color: "#bbbbbb", lineHeight: 1.5 }}>
              Find the ID in the ElevenLabs panel → Voices
            </div>
          </div>

          {/* Model */}
          <div>
            <label style={lbl}>Model</label>
            <select style={{ ...inp, cursor: "pointer" }} value={s.elevenLabsModel} onChange={e => update({ elevenLabsModel: e.target.value })}>
              {ELEVENLABS_MODELS.map(m => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
            <div style={{ marginTop: 5, fontSize: 10, color: "#bbbbbb" }}>
              {ELEVENLABS_MODELS.find(m => m.id === s.elevenLabsModel)?.desc}
            </div>
          </div>
        </div>

        {/* status */}
        <div style={{ background: "#1e1e1e", border: "1px solid #444444", borderRadius: 8, padding: "10px 14px", display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: s.elevenLabsApiKey && s.elevenLabsVoiceId ? "#34d399" : "#888888", flexShrink: 0 }} />
          <span style={{ fontSize: 11, color: s.elevenLabsApiKey && s.elevenLabsVoiceId ? "#34d399" : "#aaaaaa" }}>
            {s.elevenLabsApiKey && s.elevenLabsVoiceId ? "Configured — ready to use" : "API Key and Voice ID required"}
          </span>
        </div>
      </div>

      {/* ── QUALIDADE DE VOZ ── */}
      <div style={sectionLabel}>Voice Quality</div>
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <div style={{ width: 28, height: 28, borderRadius: 7, background: "#484848", border: "1px solid #3d2f7f", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>🎙️</div>
          <div style={cardTitle}>ElevenLabs Parameters</div>
        </div>
        <div style={cardSub}>Controls voice consistency and presence of breathing/artifacts. Applies to all app audio.</div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16 }}>
          <div>
            <label style={lbl}>Speed <span style={{ color: "#eeeeee" }}>0.5–2.0</span></label>
            <input type="number" step="0.05" min="0.5" max="2" style={{ ...inp }} value={s.voiceSpeed}
              onChange={e => update({ voiceSpeed: Math.min(2, Math.max(0.5, parseFloat(e.target.value) || 1)) })} />
            <div style={{ fontSize: 10, color: "#999999", marginTop: 4 }}>0.9 = slightly slower · 1.0 = normal</div>
          </div>
          <div>
            <label style={lbl}>Expressiveness <span style={{ color: "#eeeeee" }}>0–1</span></label>
            <input type="number" step="0.05" min="0" max="1" style={{ ...inp }} value={s.voiceStyle}
              onChange={e => update({ voiceStyle: Math.min(1, Math.max(0, parseFloat(e.target.value) || 0)) })} />
            <div style={{ fontSize: 10, color: "#999999", marginTop: 4 }}>0 = neutral · 0.3 = gentle — avoid above 0.5</div>
          </div>
          <div>
            <label style={lbl}>Stability <span style={{ color: "#eeeeee" }}>0–1</span></label>
            <input type="number" step="0.01" min="0" max="1" style={{ ...inp }} value={s.voiceStability}
              onChange={e => update({ voiceStability: Math.min(1, Math.max(0, parseFloat(e.target.value) || 0)) })} />
            <div style={{ fontSize: 10, color: "#999999", marginTop: 4 }}>Higher = less breathing and variation</div>
          </div>
          <div>
            <label style={lbl}>Similarity <span style={{ color: "#eeeeee" }}>0–1</span></label>
            <input type="number" step="0.01" min="0" max="1" style={{ ...inp }} value={s.voiceSimilarity}
              onChange={e => update({ voiceSimilarity: Math.min(1, Math.max(0, parseFloat(e.target.value) || 0)) })} />
            <div style={{ fontSize: 10, color: "#999999", marginTop: 4 }}>Lower = fewer artifacts and noise</div>
          </div>
        </div>

        <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 10 }}>
          <input type="checkbox" id="speakerBoost" checked={s.voiceSpeakerBoost}
            onChange={e => update({ voiceSpeakerBoost: e.target.checked })}
            style={{ accentColor: "#666666", width: 15, height: 15, cursor: "pointer" }} />
          <label htmlFor="speakerBoost" style={{ ...lbl, marginBottom: 0, cursor: "pointer" }}>
            Speaker Boost — improves overall audio clarity
          </label>
        </div>

        <div style={{ marginTop: 12, background: "#2e2e2e", border: "1px solid #404040", borderRadius: 8, padding: "8px 12px", fontSize: 10, color: "#eeeeee" }}>
          Current values: stability={s.voiceStability} · similarity={s.voiceSimilarity} · speaker_boost={String(s.voiceSpeakerBoost)}
        </div>
      </div>

      {/* ── PERSONA ── */}
      <div style={sectionLabel}>Mentor Persona</div>
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <div style={{ width: 28, height: 28, borderRadius: 7, background: "#484848", border: "1px solid #3d2f7f", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>🎭</div>
          <div style={cardTitle}>How the mentor speaks</div>
        </div>
        <div style={cardSub}>Defines the tone, style and communication form of the mentor. This is injected into the system prompt for each session.</div>

        {/* user name */}
        <div style={{ marginBottom: 20 }}>
          <label style={lbl}>User name</label>
          <input style={{ ...inp, maxWidth: 280 }} value={s.userName} onChange={e => update({ userName: e.target.value })} placeholder="E.g.: João, Maria…" />
          <div style={{ fontSize: 10, color: "#eeeeee", marginTop: 6 }}>Use <code style={{ background: "#383838", padding: "1px 5px", borderRadius: 4 }}>[Name]</code> in any text to insert this value.</div>
        </div>

        {/* mentor name */}
        <div style={{ marginBottom: 20 }}>
          <label style={lbl}>Mentor name</label>
          <input style={{ ...inp, maxWidth: 280 }} value={s.mentorName} onChange={e => update({ mentorName: e.target.value })} placeholder="E.g.: Lucas, Path, Guide…" />
        </div>

        {/* style — presets */}
        <div style={{ marginBottom: 20 }}>
          <label style={lbl}>Communication style</label>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
            {MENTOR_STYLES.map(st => {
              const isActive = s.mentorStyle === st.id;
              return (
                <button key={st.id}
                  onClick={() => update({ mentorStyle: st.id, ...(st.id !== "custom" ? { mentorPersona: st.persona } : {}) })}
                  style={{
                    padding: "12px 10px", borderRadius: 10, border: "1.5px solid",
                    borderColor: isActive ? "#60a5fa" : "#484848",
                    background: isActive ? "#3a3a3a" : "#2e2e2e",
                    cursor: "pointer", textAlign: "center", fontFamily: "inherit",
                    transition: "all .15s",
                  }}
                >
                  <div style={{ fontSize: 20, marginBottom: 6 }}>{st.icon}</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: isActive ? "#eeeeee" : "#cccccc" }}>{st.label}</div>
                  <div style={{ fontSize: 9, color: "#999999", marginTop: 3, lineHeight: 1.4 }}>{st.description}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* persona text */}
        <div>
          <label style={lbl}>Persona instructions</label>
          <textarea
            rows={5}
            style={{ ...inp, resize: "vertical", lineHeight: 1.65, fontSize: 12 }}
            value={s.mentorPersona}
            onChange={e => update({ mentorPersona: e.target.value, mentorStyle: "custom" })}
            placeholder="Describe how the mentor should communicate…"
          />
          <div style={{ marginTop: 8, fontSize: 10, color: "#999999", lineHeight: 1.6 }}>
            This text is added to the system prompt before each session. The mentor will adapt their language according to these instructions.
          </div>
        </div>
      </div>

      {/* ── PREVIEW ── */}
      <div style={sectionLabel}>System Prompt Preview</div>
      <div style={{ background: "#2e2e2e", border: "1px solid #484848", borderRadius: 12, padding: "16px 18px" }}>
        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", color: "#999999", textTransform: "uppercase", marginBottom: 10 }}>
          How it will be injected into the session
        </div>
        <pre style={{ margin: 0, fontSize: 11, color: "#6a5abf", lineHeight: 1.75, fontFamily: "monospace", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
{`You are ${s.mentorName || "Mentor"}, a personal development assistant.

${s.mentorPersona || "(no persona instructions defined)"}

Always respond in English.`}
        </pre>
      </div>

    </div>
  );
}

/* ══════════════════════════════════════════
   DATABASE SECTION
══════════════════════════════════════════ */

interface DbColumn { name: string; type: string; nullable?: boolean; pk?: boolean; fk?: string; desc: string }
interface DbQuery  { label: string; sql: string; use: string }
interface DbWrite  { trigger: string; from: string; fields: string[] }
interface DbTable  {
  id: string; name: string; icon: string; color: string;
  purpose: string;
  columns: DbColumn[];
  queries: DbQuery[];
  writes: DbWrite[];
  exampleRow: Record<string, string>;
}

const DB_TABLES: DbTable[] = [
  {
    id: "sessions",
    name: "sessions",
    icon: "📅",
    color: "#aaaaaa",
    purpose: "One row per daily routine session. Tracks streak, last stage and current phase.",
    columns: [
      { name: "id",           type: "UUID",        pk: true,  desc: "Primary key (gen_random_uuid)" },
      { name: "user_id",      type: "TEXT",                   desc: "User ID (e.g. 'joao')" },
      { name: "created_at",   type: "TIMESTAMPTZ",            desc: "When the session was started" },
      { name: "completed_at", type: "TIMESTAMPTZ", nullable: true, desc: "When completed — NULL = incomplete" },
      { name: "day_label",    type: "TEXT",        nullable: true, desc: "Day label (e.g. 'Monday')" },
      { name: "last_etapa",   type: "INT",         nullable: true, desc: "Last saved stage (0–4)" },
      { name: "last_phase",   type: "TEXT",        nullable: true, desc: "Last phase: 'mentor' | 'user' | 'done'" },
    ],
    queries: [
      { label: "Monthly streak",    use: "Progress calendar in Dashboard",       sql: `SELECT created_at, completed_at, last_etapa\nFROM sessions\nWHERE user_id = $1\n  AND created_at >= NOW() - INTERVAL '28 days'\nORDER BY created_at DESC;` },
      { label: "Total sessions",    use: "Session counter in Dashboard",         sql: `SELECT COUNT(*) FROM sessions\nWHERE user_id = $1;` },
      { label: "Today's session",   use: "Detect if already started/completed today", sql: `SELECT id, completed_at, last_etapa\nFROM sessions\nWHERE user_id = $1\n  AND created_at::date = CURRENT_DATE\nORDER BY created_at DESC\nLIMIT 1;` },
    ],
    writes: [
      { trigger: "User starts the routine",        from: "startSession() in MentorApp",    fields: ["user_id", "day_label"] },
      { trigger: "Stage completed or paused",      from: "saveResponse() in MentorApp",    fields: ["last_etapa", "last_phase"] },
      { trigger: "User clicks 'Save' at the end",  from: "completeSession() in MentorApp", fields: ["completed_at"] },
    ],
    exampleRow: { id: "a1b2c3…", user_id: "joao", created_at: "2026-06-06 09:14:32", completed_at: "2026-06-06 09:31:18", day_label: "Friday", last_etapa: "4", last_phase: "done" },
  },
  {
    id: "responses",
    name: "responses",
    icon: "🎙",
    color: "#60a5fa",
    purpose: "One row per voice response. Stores transcript, question and which stage it belongs to.",
    columns: [
      { name: "id",          type: "UUID",   pk: true,          desc: "Primary key" },
      { name: "session_id",  type: "UUID",   fk: "sessions",    desc: "Session in which it occurred" },
      { name: "stage_name",  type: "TEXT",                      desc: "Readable name: 'gratidao', 'diario'…" },
      { name: "stage_key",   type: "TEXT",                      desc: "Block key in the flow" },
      { name: "question",    type: "TEXT",   nullable: true,    desc: "Question displayed to the user" },
      { name: "transcript",  type: "TEXT",   nullable: true,    desc: "Transcript of what the user said" },
      { name: "created_at",  type: "TIMESTAMPTZ",               desc: "Response timestamp" },
    ],
    queries: [
      { label: "Session responses", use: "See what the user said per stage",    sql: `SELECT stage_name, question, transcript\nFROM responses\nWHERE session_id = $1\nORDER BY created_at;` },
      { label: "Recent journals",   use: "Journal entry feed",                  sql: `SELECT question, transcript, created_at\nFROM responses\nWHERE stage_name = 'diario'\nORDER BY created_at DESC\nLIMIT 30;` },
    ],
    writes: [
      { trigger: "User finishes speaking at each stage", from: "saveResponse() in MentorApp", fields: ["session_id", "stage_name", "stage_key", "question", "transcript"] },
    ],
    exampleRow: { id: "r9x1…", session_id: "a1b2…", stage_name: "diario", stage_key: "s4_user", question: "What from your day deserves kindness?", transcript: "Today I got angry in traffic…", created_at: "2026-06-06 09:28:41" },
  },
  {
    id: "user_progress",
    name: "user_progress",
    icon: "📈",
    color: "#4ade80",
    purpose: "One row per user. Tracks current meditation and lesson index to resume from where they left off.",
    columns: [
      { name: "user_id",       type: "TEXT",        pk: true, desc: "User ID (primary key)" },
      { name: "meditation_idx",type: "INT",                   desc: "Current meditation index (0-based)" },
      { name: "lesson_idx",    type: "INT",                   desc: "Current lesson index (0-based)" },
      { name: "updated_at",    type: "TIMESTAMPTZ",           desc: "Last updated" },
    ],
    queries: [
      { label: "Where did they stop?", use: "Load progress when opening the app", sql: `SELECT meditation_idx, lesson_idx\nFROM user_progress\nWHERE user_id = $1;` },
    ],
    writes: [
      { trigger: "Session completed or stage advanced", from: "saveProgressionToDB() in supabase.ts", fields: ["meditation_idx", "lesson_idx", "updated_at"] },
    ],
    exampleRow: { user_id: "joao", meditation_idx: "3", lesson_idx: "2", updated_at: "2026-06-06 09:31:18" },
  },
  {
    id: "mood_checkins",
    name: "mood_checkins",
    icon: "🌡",
    color: "#f472b6",
    purpose: "Daily mood check-in. One row per day — score from 1 to 10 displayed in the Dashboard mood calendar.",
    columns: [
      { name: "id",         type: "UUID",        pk: true,        desc: "Primary key" },
      { name: "user_id",    type: "TEXT",                         desc: "User ID" },
      { name: "score",      type: "INT",                          desc: "Mood score from 1 (terrible) to 10 (great)" },
      { name: "date",       type: "DATE",                         desc: "Check-in date (YYYY-MM-DD)" },
      { name: "created_at", type: "TIMESTAMPTZ",                  desc: "Exact check-in timestamp" },
    ],
    queries: [
      { label: "Mood last 28 days", use: "Mood calendar in Dashboard", sql: `SELECT date, score\nFROM mood_checkins\nWHERE user_id = $1\n  AND date >= NOW() - INTERVAL '28 days'\nORDER BY date;` },
    ],
    writes: [
      { trigger: "User completes mood check-in", from: "CheckIn screen in MentorApp", fields: ["user_id", "score", "date"] },
    ],
    exampleRow: { id: "m1x2…", user_id: "joao", score: "7", date: "2026-06-06", created_at: "2026-06-06 08:03:11" },
  },
  {
    id: "mapa_360",
    name: "mapa_360",
    icon: "🧭",
    color: "#fb923c",
    purpose: "Individual entries in the user's 360 profile — each row is an insight in a category (life moment, problem, pattern, goal, etc.).",
    columns: [
      { name: "id",              type: "UUID",        pk: true,        desc: "Primary key" },
      { name: "user_id",         type: "TEXT",                         desc: "User ID" },
      { name: "categoria",       type: "TEXT",                         desc: "E.g.: 'momento_vida', 'problema', 'padrao', 'objetivo'" },
      { name: "subcategoria",    type: "TEXT",        nullable: true,  desc: "Optional subcategory within the category" },
      { name: "resumo",          type: "TEXT",                         desc: "Insight text generated by AI" },
      { name: "trecho_original", type: "TEXT",        nullable: true,  desc: "Transcript excerpt that originated the insight" },
      { name: "created_at",      type: "TIMESTAMPTZ",                  desc: "When it was generated" },
    ],
    queries: [
      { label: "Full profile",     use: "User Dashboard — Profile section",     sql: `SELECT categoria, subcategoria, resumo\nFROM mapa_360\nWHERE user_id = $1\nORDER BY created_at DESC;` },
      { label: "By category",      use: "Filter insights by type",              sql: `SELECT resumo, created_at\nFROM mapa_360\nWHERE user_id = $1\n  AND categoria = $2\nORDER BY created_at DESC;` },
    ],
    writes: [
      { trigger: "AI analyzes journal/session responses", from: "POST /api/analyze-entries", fields: ["user_id", "categoria", "subcategoria", "resumo", "trecho_original"] },
    ],
    exampleRow: { id: "m360…", user_id: "joao", categoria: "problema", subcategoria: "anxiety", resumo: "Feels anxious before important meetings", trecho_original: "I get nervous before meetings…", created_at: "2026-06-05 10:22" },
  },
  {
    id: "mapa_360_digest",
    name: "mapa_360_digest",
    icon: "📋",
    color: "#e879f9",
    purpose: "Consolidated digest of the 360 map. One row per generation — the most recent is used as AI context and shown in the Dashboard.",
    columns: [
      { name: "id",         type: "UUID",        pk: true, desc: "Primary key" },
      { name: "user_id",    type: "TEXT",                  desc: "User ID" },
      { name: "resultado",  type: "TEXT",                  desc: "Digest text in markdown" },
      { name: "created_at", type: "TIMESTAMPTZ",           desc: "When it was generated" },
    ],
    queries: [
      { label: "Current digest", use: "Chat system prompt and Dashboard", sql: `SELECT resultado\nFROM mapa_360_digest\nWHERE user_id = $1\nORDER BY created_at DESC\nLIMIT 1;` },
    ],
    writes: [
      { trigger: "Admin clicks 'Generate digest'", from: "POST /api/digest-profile", fields: ["user_id", "resultado"] },
    ],
    exampleRow: { id: "d1…", user_id: "joao", resultado: "## Life Moment\nIn professional transition…", created_at: "2026-06-05 11:00" },
  },
  {
    id: "livro_chunks",
    name: "livro_chunks",
    icon: "📚",
    color: "#34d399",
    purpose: "Vectorized chunks of the 3 library books (The Power of Now, A New Earth, Atomic Habits). Used for RAG in the Reflection chat.",
    columns: [
      { name: "id",          type: "UUID",          pk: true,        desc: "Primary key" },
      { name: "livro",       type: "TEXT",                           desc: "Book key: 'o_poder_do_agora' | 'a_new_earth' | 'habitos_atomicos'" },
      { name: "chunk_index", type: "INT",                            desc: "Sequential chunk position in the book" },
      { name: "texto",       type: "TEXT",                           desc: "Book excerpt" },
      { name: "tema",        type: "TEXT",          nullable: true,  desc: "Excerpt theme/chapter" },
      { name: "embedding",   type: "VECTOR(1536)",                   desc: "OpenAI text-embedding-3-small embedding" },
      { name: "created_at",  type: "TIMESTAMPTZ",                    desc: "When it was indexed" },
    ],
    queries: [
      { label: "Semantic search", use: "RAG in chat — excerpts relevant to the user's message", sql: `SELECT livro, texto, tema,\n       1 - (embedding <=> $1) AS similarity\nFROM livro_chunks\nORDER BY embedding <=> $1\nLIMIT 3;` },
    ],
    writes: [
      { trigger: "Book indexing script", from: "scripts/embed-book.ts", fields: ["livro", "chunk_index", "texto", "tema", "embedding"] },
    ],
    exampleRow: { id: "lc9…", livro: "o_poder_do_agora", chunk_index: "42", texto: "Presence is the state of pure consciousness…", tema: "Presence", embedding: "[0.023, -0.14, …]", created_at: "2026-05-20" },
  },
  {
    id: "conversa_sessions",
    name: "conversa_sessions",
    icon: "💬",
    color: "#88aadd",
    purpose: "Full history of Reflection chat sessions — each row stores the mentor + user transcript.",
    columns: [
      { name: "id",         type: "TEXT",        pk: true, desc: "Unique session ID (cs_<timestamp>)" },
      { name: "user_id",    type: "TEXT",                  desc: "User ID" },
      { name: "number",     type: "INT",                   desc: "Sequential session number (1, 2, 3…)" },
      { name: "created_at", type: "TIMESTAMPTZ",           desc: "When the session was saved" },
      { name: "transcript", type: "JSONB",                 desc: "Message array: [{source: 'ai'|'user', text: string}]" },
    ],
    queries: [
      { label: "Last 10 sessions", use: "Reflection chat context (system prompt)", sql: `SELECT number, created_at, transcript\nFROM conversa_sessions\nWHERE user_id = $1\nORDER BY created_at DESC\nLIMIT 10;` },
      { label: "Specific session",  use: "View history of a chat",                  sql: `SELECT transcript\nFROM conversa_sessions\nWHERE id = $1;` },
    ],
    writes: [
      { trigger: "User exits chat (← button)", from: "handleSave() in ConversaActivePage", fields: ["id", "user_id", "number", "transcript"] },
    ],
    exampleRow: { id: "cs_1749…", user_id: "joao", number: "21", created_at: "2026-06-06 08:45", transcript: '[{"source":"ai","text":"Hello…"},{"source":"user","text":"All good"}]' },
  },
];

function DatabaseSection() {
  const [selectedTable, setSelectedTable] = useState<string>(DB_TABLES[0].id);
  const [tab, setTab] = useState<"colunas" | "queries" | "escrita">("colunas");
  const [liveSchema, setLiveSchema] = useState<{ tables: { name: string; columns: { name: string; type: string; nullable: boolean; pk: boolean; fk?: string }[] }[] } | null>(null);
  const [syncedAt, setSyncedAt] = useState<string>("");
  const [syncing, setSyncing] = useState(false);

  const syncSchema = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/schema");
      if (res.ok) {
        const data = await res.json();
        setLiveSchema(data);
        setSyncedAt(new Date(data.synced_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }));
      }
    } catch { /* usa estático como fallback */ }
    setSyncing(false);
  }, []);

  useEffect(() => { syncSchema(); }, [syncSchema]);

  // lista de tabelas: combina live + estático
  const allTables = (() => {
    const staticIds = new Set(DB_TABLES.map(t => t.name));
    const liveNames = liveSchema?.tables.map(t => t.name) ?? [];
    const extra = liveNames.filter(n => !staticIds.has(n));
    return [
      ...DB_TABLES,
      ...extra.map(n => ({ id: n, name: n, icon: "🗂", color: "#cccccc", purpose: "", columns: [], queries: [], writes: [], exampleRow: {} } as DbTable)),
    ];
  })();

  const table = allTables.find(t => t.id === selectedTable) ?? allTables[0];

  // colunas: prefere live (nomes/tipos/pk/fk reais), descrições do estático
  const displayCols = (() => {
    const liveT = liveSchema?.tables.find(t => t.name === table.name);
    if (!liveT) return table.columns;
    const staticCols = DB_TABLES.find(t => t.name === table.name)?.columns ?? [];
    return liveT.columns.map(lc => ({
      ...lc,
      desc: staticCols.find(sc => sc.name === lc.name)?.desc ?? "",
    }));
  })();

  const mono: React.CSSProperties = { fontFamily: "monospace", fontSize: 11 };

  return (
    <div style={{ flex: 1, display: "flex", minHeight: 0, fontFamily: "'Quicksand',system-ui,sans-serif" }}>

      {/* lista de tabelas */}
      <div style={{ width: 220, background: "#333333", borderRight: "1px solid #404040", display: "flex", flexDirection: "column", flexShrink: 0 }}>
        <div style={{ padding: "14px 16px 10px", borderBottom: "1px solid #404040" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: "#eeeeee" }}>Tables</span>
            <button onClick={syncSchema} disabled={syncing} title="Sync schema" style={{ background: "none", border: "none", cursor: syncing ? "default" : "pointer", color: syncing ? "#999999" : "#60a5fa", fontSize: 13, padding: 0, lineHeight: 1 }}>↻</button>
          </div>
          {syncedAt && <div style={{ fontSize: 9, color: "#999999", marginTop: 4 }}>✓ synced {syncedAt}</div>}
        </div>
        {allTables.map(t => {
          const isActive = t.id === selectedTable;
          const liveCols = liveSchema?.tables.find(lt => lt.name === t.name)?.columns.length;
          const colCount = liveCols ?? t.columns.length;
          return (
            <button key={t.id} onClick={() => { setSelectedTable(t.id); setTab("colunas"); }} style={{
              display: "flex", alignItems: "center", gap: 10, width: "100%",
              padding: "12px 14px", background: isActive ? "#484848" : "none",
              border: "none", borderLeft: `3px solid ${isActive ? t.color : "transparent"}`,
              cursor: "pointer", textAlign: "left", fontFamily: "inherit",
              borderBottom: "1px solid #3a3a3a",
            }}>
              <span style={{ fontSize: 18 }}>{t.icon}</span>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: isActive ? t.color : "#cccccc", ...mono }}>{t.name}</div>
                <div style={{ fontSize: 9, color: liveCols ? "#34d399" : "#999999", marginTop: 2 }}>{colCount} columns{liveCols ? " ✓" : ""}</div>
              </div>
            </button>
          );
        })}

        {/* legenda de tipos */}
        <div style={{ marginTop: "auto", padding: "14px 16px", borderTop: "1px solid #404040" }}>
          <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.14em", color: "#999999", textTransform: "uppercase", marginBottom: 8 }}>Conventions</div>
          {[["PK", "#60a5fa", "Primary key"], ["FK", "#60a5fa", "Foreign key"], ["?", "#fbbf24", "Can be NULL"]].map(([badge, color, desc]) => (
            <div key={badge} style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 5 }}>
              <span style={{ background: `${color}22`, color, border: `1px solid ${color}55`, borderRadius: 4, padding: "1px 5px", fontSize: 9, fontWeight: 700, ...mono }}>{badge}</span>
              <span style={{ fontSize: 10, color: "#bbbbbb" }}>{desc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* detalhe da tabela */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, background: "#2e2e2e" }}>

        {/* header */}
        <div style={{ padding: "16px 24px 14px", borderBottom: "1px solid #404040", background: "#2e2e2e" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ fontSize: 24 }}>{table.icon}</span>
            <div>
              <code style={{ fontSize: 18, fontWeight: 700, color: table.color, ...mono }}>{table.name}</code>
              <div style={{ fontSize: 12, color: "#cccccc", marginTop: 3, maxWidth: 600, lineHeight: 1.5 }}>{table.purpose}</div>
            </div>
          </div>

          {/* tabs */}
          <div style={{ display: "flex", gap: 4, marginTop: 14 }}>
            {(["colunas", "queries", "escrita"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)} style={{
                padding: "6px 14px", borderRadius: 7, border: "1.5px solid",
                fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
                borderColor: tab === t ? table.color : "#484848",
                background: tab === t ? `${table.color}18` : "transparent",
                color: tab === t ? table.color : "#bbbbbb",
                transition: "all .12s",
              }}>
                {t === "colunas" ? "📋 Columns" : t === "queries" ? "🔍 Queries" : "✏️ Written by"}
              </button>
            ))}
          </div>
        </div>

        {/* content */}
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px 40px" }}>

          {/* ── COLUNAS ── */}
          {tab === "colunas" && (
            <>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    {["Column", "Type", "Flags", "Description"].map(h => (
                      <th key={h} style={{ textAlign: "left", fontSize: 9, fontWeight: 700, letterSpacing: "0.14em", color: "#999999", textTransform: "uppercase", padding: "0 12px 10px 0", borderBottom: "1px solid #404040" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayCols.map((col, i) => (
                    <tr key={col.name} style={{ borderBottom: i < displayCols.length - 1 ? "1px solid #3a3a3a" : "none" }}>
                      <td style={{ padding: "10px 12px 10px 0", verticalAlign: "top" }}>
                        <code style={{ color: col.pk ? "#60a5fa" : col.fk ? "#60a5fa" : "#ffffff", fontWeight: 700, ...mono }}>{col.name}</code>
                      </td>
                      <td style={{ padding: "10px 12px 10px 0", verticalAlign: "top" }}>
                        <code style={{ color: "#fbbf24", fontSize: 11, ...mono }}>{col.type}</code>
                      </td>
                      <td style={{ padding: "10px 12px 10px 0", verticalAlign: "top", whiteSpace: "nowrap" }}>
                        {col.pk && <span style={{ background: "#60a5fa22", color: "#aaaaaa", border: "1px solid #a78bfa55", borderRadius: 4, padding: "1px 5px", fontSize: 9, fontWeight: 700, marginRight: 4, ...mono }}>PK</span>}
                        {col.fk && <span style={{ background: "#60a5fa22", color: "#60a5fa", border: "1px solid #60a5fa55", borderRadius: 4, padding: "1px 5px", fontSize: 9, fontWeight: 700, marginRight: 4, ...mono }}>FK→{col.fk}</span>}
                        {col.nullable && <span style={{ background: "#fbbf2422", color: "#fbbf24", border: "1px solid #fbbf2455", borderRadius: 4, padding: "1px 5px", fontSize: 9, fontWeight: 700, ...mono }}>?</span>}
                      </td>
                      <td style={{ padding: "10px 0 10px 0", verticalAlign: "top", fontSize: 12, color: "#cccccc", lineHeight: 1.5 }}>{col.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* exemplo de linha */}
              <div style={{ marginTop: 28 }}>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#999999", textTransform: "uppercase", marginBottom: 10 }}>Example row</div>
                <div style={{ background: "#2e2e2e", border: "1px solid #404040", borderRadius: 10, padding: "14px 16px", overflowX: "auto" }}>
                  <pre style={{ margin: 0, fontSize: 11, color: "#aaaaaa", lineHeight: 1.7, ...mono }}>
                    {`{\n${Object.entries(table.exampleRow).map(([k, v]) => `  "${k}": "${v}"`).join(",\n")}\n}`}
                  </pre>
                </div>
              </div>
            </>
          )}

          {/* ── QUERIES ── */}
          {tab === "queries" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {table.queries.map((q, i) => (
                <div key={i} style={{ background: "#2e2e2e", border: "1px solid #404040", borderRadius: 12, overflow: "hidden" }}>
                  <div style={{ padding: "12px 16px", borderBottom: "1px solid #404040", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: table.color }}>{q.label}</div>
                      <div style={{ fontSize: 11, color: "#bbbbbb", marginTop: 2 }}>{q.use}</div>
                    </div>
                  </div>
                  <pre style={{ margin: 0, padding: "14px 16px", fontSize: 12, color: "#eeeeee", lineHeight: 1.75, overflowX: "auto", ...mono }}>{q.sql}</pre>
                </div>
              ))}
            </div>
          )}

          {/* ── WRITTEN BY ── */}
          {tab === "escrita" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div style={{ fontSize: 12, color: "#bbbbbb", marginBottom: 6, lineHeight: 1.6 }}>
                These are the actions that trigger a write to this table. Each one will become an API route in the backend.
              </div>
              {table.writes.map((w, i) => (
                <div key={i} style={{ background: "#2e2e2e", border: "1px solid #404040", borderRadius: 12, padding: "16px 18px" }}>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 12 }}>
                    <div style={{ width: 28, height: 28, borderRadius: 8, background: `${table.color}22`, border: `1px solid ${table.color}44`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }}>→</div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "#ffffff" }}>{w.trigger}</div>
                      <code style={{ fontSize: 11, color: table.color, marginTop: 3, display: "block", ...mono }}>{w.from}</code>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {w.fields.map(f => (
                      <span key={f} style={{ background: "#404040", border: "1px solid #505050", borderRadius: 5, padding: "3px 8px", fontSize: 10, color: "#aaaaaa", ...mono }}>{f}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════
   BLOCK PALETTE — painel flutuante no flow
══════════════════════════════════════════ */

function BlockPalette({ onAdd, onClose }: { onAdd: (kind: NodeKind) => void; onClose: () => void }) {
  return (
    <div style={{
      position: "absolute", top: 12, left: 12, zIndex: 30,
      width: 210, background: "#383838", border: "1.5px solid #505050",
      borderRadius: 12, boxShadow: "0 16px 40px rgba(0,0,0,.55)",
      fontFamily: "'Quicksand',system-ui,sans-serif", overflow: "hidden",
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px 8px" }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.14em", color: "#9a9a9a", textTransform: "uppercase" }}>Add block</span>
        <button onClick={onClose} style={{ background: "none", border: "none", color: "#bbbbbb", cursor: "pointer", fontSize: 16, lineHeight: 1, padding: 2 }}>✕</button>
      </div>
      {GROUP_ORDER.map(group => {
        const items = (Object.entries(KIND) as [NodeKind, KindMeta][]).filter(([, m]) => m.group === group);
        return (
          <div key={group}>
            <div style={{ padding: "4px 12px 3px", fontSize: 9, fontWeight: 700, letterSpacing: "0.16em", color: "#888888", textTransform: "uppercase" }}>
              {GROUP_LABELS[group]}
            </div>
            {items.map(([kind, m]) => (
              <button key={kind} onClick={() => { onAdd(kind); onClose(); }} style={{
                display: "flex", alignItems: "center", gap: 8, width: "100%",
                padding: "7px 12px", background: "none", border: "none", cursor: "pointer",
                borderLeft: `3px solid ${m.color}28`, fontFamily: "inherit", textAlign: "left",
                transition: "background .1s",
              }}
                onMouseEnter={e => { e.currentTarget.style.background = `${m.color}12`; }}
                onMouseLeave={e => { e.currentTarget.style.background = "none"; }}
              >
                <span style={{ fontSize: 14, flexShrink: 0 }}>{m.icon}</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: m.textColor }}>{m.label}</span>
              </button>
            ))}
          </div>
        );
      })}
      <div style={{ height: 6 }} />
    </div>
  );
}

/* ══════════════════════════════════════════
   VOICE GUIDE PANEL — referência de escrita TTS
══════════════════════════════════════════ */

function VoiceGuidePanel({ accentColor = "#60a5fa" }: { accentColor?: string }) {
  const mono: React.CSSProperties = { fontFamily: "monospace", fontSize: 11 };
  const row = (tag: string, desc: string, color = "#60a5fa") => (
    <div key={tag} style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
      <code style={{ background: "#484848", color, padding: "2px 8px", borderRadius: 5, fontSize: 11, ...mono, flexShrink: 0 }}>{tag}</code>
      <span style={{ fontSize: 11, color: "#cccccc" }}>{desc}</span>
    </div>
  );
  return (
    <div style={{ background: "#2e2e2e", border: `1px solid ${accentColor}44`, borderRadius: 12, padding: "16px 18px", marginTop: 24 }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: accentColor, textTransform: "uppercase", marginBottom: 14 }}>
        Guia de escrita para TTS (ElevenLabs v2)
      </div>

      {/* pausa precisa — destaque */}
      <div style={{ marginBottom: 14, padding: "10px 12px", background: "#2e2e2e", border: "1px solid #1a5c2a", borderRadius: 8 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: "#34d399", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>✓ Pausas precisas — use isto</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {row('<break time="0.5s" />', "Pausa de 0.5 segundos", "#34d399")}
          {row('<break time="1.5s" />', "Pausa de 1.5 segundos", "#34d399")}
          {row('<break time="3.0s" />', "Maximum 3-second pause", "#34d399")}
        </div>
        <div style={{ marginTop: 8, fontSize: 10, color: "#1a6045" }}>
          Funciona no modelo eleven_multilingual_v2. Máximo recomendado: 3s por tag.
        </div>
      </div>

      <div style={{ fontSize: 10, fontWeight: 700, color: "#eeeeee", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>Pausas por pontuação (aproximadas)</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
        {row("...", "Pause ~0.7s — inconsistent between generations")}
        {row("—",   "Pausa ~0.4s — em dash")}
        {row(",",   "Pausa ~0.2s")}
        {row(".",   "Pausa ~0.4s")}
      </div>

      <div style={{ fontSize: 10, fontWeight: 700, color: "#eeeeee", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8 }}>Silêncio longo entre segmentos</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
        {row("{wait=10}", "10s of real silence (2 TTS requests)", "#fbbf24")}
      </div>

      <div style={{ padding: "9px 12px", background: "#2e2e2e", border: "1px solid #5c1010", borderRadius: 8, fontSize: 10, color: "#f87171", lineHeight: 1.65 }}>
        ✗ <strong>{"{t=N}"}</strong> does not create a pause — it is removed before TTS. Use <code style={{ ...mono }}>&lt;break time="Xs" /&gt;</code> para pausas precisas.
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════
   MEDITATIONS SECTION
══════════════════════════════════════════ */

function MeditationsSection({ onPlay }: { onPlay?: (idx: number) => void }) {
  const [flows, setFlows] = useState<DiaryFlow[]>(() => {
    if (typeof window === "undefined") return DEFAULT_MEDITATION_FLOWS as unknown as DiaryFlow[];
    return loadMeditationFlows() as unknown as DiaryFlow[];
  });
  return (
    <FlowLibrarySection
      flows={flows}
      onSave={next => { setFlows(next); saveMeditationFlows(next as unknown as MeditationFlow[]); }}
      accentColor="#60a5fa"
      accentBg="#10102a"
      accentBorder="#60a5fa"
      accentText="#cccccc"
      getIdx={getCurrentMeditationFlowIdx}
      label="Meditations"
      cycleDiagram={flows.map((_, i) => `M${i + 1}`)}
      idxKey="mentor-v4-meditation-idx"
      newBlockIdFn={newMeditationBlockId}
      onPlay={onPlay}
    />
  );
}

/* ══════════════════════════════════════════
   TEACHINGS SECTION (Ensinamentos) — flow-based
══════════════════════════════════════════ */

function TeachingsSection({ onPlay }: { onPlay?: (idx: number) => void }) {
  const [flows, setFlows] = useState<DiaryFlow[]>(() => {
    if (typeof window === "undefined") return DEFAULT_TEACHING_FLOWS as unknown as DiaryFlow[];
    return loadTeachingFlows() as unknown as DiaryFlow[];
  });
  return (
    <FlowLibrarySection
      flows={flows}
      onSave={next => { setFlows(next); saveTeachingFlows(next as unknown as TeachingFlow[]); }}
      accentColor="#f472b6"
      accentBg="#1a0d1a"
      accentBorder="#f472b6"
      accentText="#f9a8d4"
      getIdx={getCurrentTeachingFlowIdx}
      label="Teachings"
      cycleDiagram={flows.map((_, i) => `L${i + 1}`)}
      idxKey="mentor-v4-teaching-flow-idx"
      newBlockIdFn={newTeachingBlockId}
      onPlay={onPlay}
    />
  );
}

/* ══════════════════════════════════════════
   DIARY FLOWS SECTION (Diário)
══════════════════════════════════════════ */

const DIARY_ALLOWED_KINDS: NodeKind[] = ["mentor_speak", "user_speak", "wait", "retomada"];

/* ══════════════════════════════════════════
   JOURNAL SECTION (novo — substitui DiaryFlowsSection no nav)
══════════════════════════════════════════ */

const JOURNAL_Q1_DEFAULT = "Without filtering it — what's been taking the most space in your mind lately? Not what should be, but what actually is.";

const JOURNAL_SYSTEM_PROMPT_DEFAULT = `You are a precise, warm presence accompanying someone in their daily reflection.

You have today's session entries — specifically their diary response. Read it carefully.

Your task: generate a brief spoken follow-up that opens the next layer of what they brought.

Rules:
— One sentence that reflects what you heard, without interpreting or labeling it.
— One question that points downward — to the emotional structure, the recurring charge, or what the mind is skirting around.
— Never say "I hear that..." or "It sounds like..." — be direct.
— Never mention "patterns", "360 Map", "AI", or technical terms.
— The question must point to structure, not narrative. Ask about what happened inside, not what happened outside.
— Write in English.`;

const JOURNAL_SPEECH_PROMPT_DEFAULT = `Based on the person's diary response in today's session entries:

1. Speak one sentence that reflects what they brought — without adding interpretation or resolution.
2. Ask one follow-up question that goes deeper. Use this style:
   — "Does this remind you of another time you felt exactly this way?"
   — "What would you have needed to hear in that moment?"
   — "Which part of this is really about now — and which part is resolving something older?"
   — "What do you already know about this that your mind would rather not admit?"
   — "If you were watching yourself in this situation, what would you see?"

Format:
[One sentence reflecting what you heard]

<break time="0.8s" />

[The follow-up question]

Tag the question at the very end:
<question-start>
[the question, exactly as spoken]
<question-end>

Total: 2 sentences. No advice. No resolution. Write in English.`;

function JournalSection() {
  const [flows, setFlows] = useState<DiaryFlow[]>(() =>
    typeof window === "undefined" ? DEFAULT_DIARY_FLOWS : loadDiaryFlows()
  );
  const [saved, setSaved]   = useState(false);

  // df1 é o flow "Free account" — o único editado aqui
  const df1   = flows.find(f => f.id === "df1") ?? flows[0];
  const q1Block  = df1?.blocks.find(b => b.kind === "user_speak");
  const retBlock = df1?.blocks.find(b => b.kind === "retomada");

  const [q1,      setQ1]      = useState(q1Block?.text      ?? JOURNAL_Q1_DEFAULT);
  const [sysP,    setSysP]    = useState(retBlock?.iaSystemPrompt ?? JOURNAL_SYSTEM_PROMPT_DEFAULT);
  const [speechP, setSpeechP] = useState(retBlock?.iaSpeechPrompt ?? JOURNAL_SPEECH_PROMPT_DEFAULT);

  const persist = (nextQ1: string, nextSys: string, nextSpeech: string) => {
    const next = flows.map(f => {
      if (f.id !== "df1") return f;
      return {
        ...f,
        blocks: f.blocks.map(b => {
          if (b.kind === "user_speak" && b === q1Block) return { ...b, text: nextQ1 };
          if (b.kind === "retomada"  && b === retBlock) return { ...b, iaSystemPrompt: nextSys, iaSpeechPrompt: nextSpeech };
          return b;
        }),
      };
    });
    setFlows(next);
    saveDiaryFlows(next);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const inp: React.CSSProperties = {
    width: "100%", background: "#1e1e1e", border: "1px solid #3a3a3a", color: "#e0e0e0",
    borderRadius: 8, padding: "12px 14px", fontSize: 12, fontFamily: "monospace",
    outline: "none", boxSizing: "border-box", resize: "vertical", lineHeight: 1.65,
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "32px 40px 60px", display: "flex", flexDirection: "column", gap: 0, maxWidth: 780 }}>

      {/* header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700, color: "#ffffff", marginBottom: 4 }}>Journal</div>
          <div style={{ fontSize: 12, color: "#999999" }}>AI-driven diary session — adaptive questions based on what the person brings.</div>
        </div>
        {saved && <span style={{ fontSize: 11, color: "#34d399", fontWeight: 600 }}>✓ saved</span>}
      </div>

      {/* context source badge */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#0d1f1a", border: "1.5px solid #34d399", borderRadius: 12, padding: "12px 16px", marginBottom: 12 }}>
        <span style={{ fontSize: 18 }}>📓</span>
        <div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#dddddd" }}>Session entries — always active</div>
          <div style={{ fontSize: 11, color: "#2d6b55", marginTop: 2, lineHeight: 1.5 }}>
            Today's responses are loaded at journal start so the AI reads what the person brought before generating follow-up questions.
          </div>
        </div>
      </div>

      {/* session rule */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#1a1a1a", border: "1px solid #333333", borderRadius: 8, padding: "10px 14px", marginBottom: 28 }}>
        <span style={{ fontSize: 14 }}>⏱</span>
        <div style={{ fontSize: 11, color: "#aaaaaa", lineHeight: 1.5 }}>
          <strong style={{ color: "#dddddd" }}>Session: 2 questions</strong> — Q1 is a static opener (editable below). Q2 is generated by the AI based on the person's response. Questions point to structure, not narrative.
        </div>
      </div>

      {/* Q1 opening question */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#cccccc", textTransform: "uppercase" }}>Opening question (Q1)</div>
          {q1 !== JOURNAL_Q1_DEFAULT && (
            <button onClick={() => { setQ1(JOURNAL_Q1_DEFAULT); persist(JOURNAL_Q1_DEFAULT, sysP, speechP); }}
              style={{ background: "none", border: "none", color: "#888888", fontSize: 10, cursor: "pointer", fontFamily: "inherit", padding: 0 }}>
              ↺ reset to default
            </button>
          )}
        </div>
        <div style={{ fontSize: 11, color: "#888888", marginBottom: 10, lineHeight: 1.5 }}>
          Displayed on screen when the person's microphone opens. Points downward — not outward.
        </div>
        <textarea
          rows={3}
          style={inp}
          value={q1}
          onChange={e => setQ1(e.target.value)}
          onBlur={() => persist(q1, sysP, speechP)}
        />
      </div>

      {/* analysis prompt */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#cccccc", textTransform: "uppercase" }}>Analysis prompt</div>
          {sysP !== JOURNAL_SYSTEM_PROMPT_DEFAULT && (
            <button onClick={() => { setSysP(JOURNAL_SYSTEM_PROMPT_DEFAULT); persist(q1, JOURNAL_SYSTEM_PROMPT_DEFAULT, speechP); }}
              style={{ background: "none", border: "none", color: "#888888", fontSize: 10, cursor: "pointer", fontFamily: "inherit", padding: 0 }}>
              ↺ reset to default
            </button>
          )}
        </div>
        <div style={{ fontSize: 11, color: "#888888", marginBottom: 10, lineHeight: 1.5 }}>
          How the AI reads the person's response and decides what layer to probe next.
        </div>
        <textarea
          rows={10}
          style={inp}
          value={sysP}
          onChange={e => setSysP(e.target.value)}
          onBlur={() => persist(q1, sysP, speechP)}
        />
      </div>

      {/* speech generation prompt */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#cccccc", textTransform: "uppercase" }}>Question generation prompt</div>
          {speechP !== JOURNAL_SPEECH_PROMPT_DEFAULT && (
            <button onClick={() => { setSpeechP(JOURNAL_SPEECH_PROMPT_DEFAULT); persist(q1, sysP, JOURNAL_SPEECH_PROMPT_DEFAULT); }}
              style={{ background: "none", border: "none", color: "#888888", fontSize: 10, cursor: "pointer", fontFamily: "inherit", padding: 0 }}>
              ↺ reset to default
            </button>
          )}
        </div>
        <div style={{ fontSize: 11, color: "#888888", marginBottom: 10, lineHeight: 1.5 }}>
          Shapes how the AI reflects and asks. The question must be tagged with{" "}
          <code style={{ background: "#2a2a2a", padding: "1px 5px", borderRadius: 4, fontSize: 10 }}>&lt;question-start&gt;...&lt;question-end&gt;</code>{" "}
          so it shows on screen when the mic opens.
        </div>
        <textarea
          rows={14}
          style={inp}
          value={speechP}
          onChange={e => setSpeechP(e.target.value)}
          onBlur={() => persist(q1, sysP, speechP)}
        />
      </div>

      {/* test panel */}
      <IaFalaTestPanel
        systemPrompt={sysP}
        speechPrompt={speechP}
        iaSource="mapa360"
        onGenerated={() => {}}
      />
    </div>
  );
}

function DiaryFlowsSection({ onPlay }: { onPlay?: (idx: number) => void }) {
  const [items, setItems] = useState<DiaryFlow[]>(() => {
    if (typeof window === "undefined") return DEFAULT_DIARY_FLOWS;
    return loadDiaryFlows();
  });
  const [selectedFlowId, setSelectedFlowId] = useState<string>(items[0]?.id ?? "");
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  const flow = items.find(f => f.id === selectedFlowId) ?? items[0];
  const selectedBlock = flow?.blocks.find(b => b.id === selectedBlockId) ?? null;

  const [diaryHistory, setDiaryHistory] = useState<DiaryFlow[][]>([]);

  const pushDiaryHistory = (snap: DiaryFlow[]) =>
    setDiaryHistory(h => [...h.slice(-39), snap]);

  const undoDiary = () => {
    setDiaryHistory(h => {
      if (!h.length) return h;
      const prev = h[h.length - 1];
      setItems(prev);
      saveDiaryFlows(prev);
      return h.slice(0, -1);
    });
  };

  const update = (patch: Partial<DiaryFlow>) => {
    pushDiaryHistory(items);
    const next = items.map(f => f.id === selectedFlowId ? { ...f, ...patch } : f);
    setItems(next);
    saveDiaryFlows(next);
  };

  const updateBlock = (blockId: string, patch: Partial<DiaryBlock>) => {
    const next = (flow.blocks ?? []).map(b => b.id === blockId ? { ...b, ...patch } : b);
    update({ blocks: next });
  };

  const addBlock = (kind: NodeKind) => {
    const m = KIND[kind];
    const newBlock: DiaryBlock = {
      id: newBlockId(), kind, label: m.label,
      ...(kind === "mentor_speak" ? { text: "Write mentor text here..." } : {}),
      ...(kind === "user_speak" ? { responseKey: "diario" } : {}),
      ...(kind === "wait" ? { seconds: 3 } : {}),
      ...(kind === "retomada" ? { iaSource: "mapa360" } : {}),
    };
    const next = [...(flow.blocks ?? []), newBlock];
    update({ blocks: next });
    setSelectedBlockId(newBlock.id);
  };

  const removeBlock = (blockId: string) => {
    update({ blocks: (flow.blocks ?? []).filter(b => b.id !== blockId) });
    if (selectedBlockId === blockId) setSelectedBlockId(null);
  };

  const moveBlock = (blockId: string, dir: -1 | 1) => {
    const blocks = [...(flow.blocks ?? [])];
    const idx = blocks.findIndex(b => b.id === blockId);
    if (idx < 0) return;
    const swap = idx + dir;
    if (swap < 0 || swap >= blocks.length) return;
    [blocks[idx], blocks[swap]] = [blocks[swap], blocks[idx]];
    update({ blocks });
  };

  const removeFlow = (id: string) => {
    pushDiaryHistory(items);
    const next = items.filter(f => f.id !== id);
    setItems(next); saveDiaryFlows(next);
    if (selectedFlowId === id) { setSelectedFlowId(next[0]?.id ?? ""); setSelectedBlockId(null); }
  };

  const inp: React.CSSProperties = { width: "100%", background: "#333333", border: "1px solid #484848", color: "#ffffff", borderRadius: 8, padding: "10px 12px", fontSize: 13, fontFamily: "inherit", outline: "none", boxSizing: "border-box" };

  return (
    <div style={{ flex: 1, display: "flex", minHeight: 0, fontFamily: "'Quicksand',system-ui,sans-serif", position: "relative" }}>

      {/* área de blocos — sem sidebar, sem header de título */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, minWidth: 0 }}>
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px 40px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 20, maxWidth: 700 }}>
            {(flow?.blocks ?? []).map((block, bi) => {
              const m = KIND[block.kind];
              const total = flow.blocks?.length ?? 0;
              const isSelected = block.id === selectedBlockId;
              const cleanText = block.text?.replace(/\{[^}]+\}\n?/g, "").replace(/<[^>]+>/g, "").trim() ?? "";
              const preview = block.kind === "wait"
                ? `${block.seconds ?? 0}s`
                : cleanText.slice(0, 60) + (cleanText.length > 60 ? "…" : "");

              return (
                <div
                  key={block.id}
                  onClick={() => setSelectedBlockId(isSelected ? null : block.id)}
                  style={{
                    display: "flex", alignItems: "center", gap: 0,
                    background: isSelected ? m.bg : "#2e2e2e",
                    border: `1px solid ${isSelected ? m.color : m.border}`,
                    borderRadius: 10, overflow: "hidden", cursor: "pointer",
                    transition: "border-color .12s, background .12s",
                    boxShadow: isSelected ? `0 0 0 1px ${m.border}` : "none",
                  }}
                >
                  {/* accent left bar */}
                  <div style={{ width: 4, background: m.color, alignSelf: "stretch", flexShrink: 0, opacity: isSelected ? 1 : 0.6 }} />

                  {/* content */}
                  <div style={{ flex: 1, padding: "10px 14px", display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span style={{ fontSize: 15, flexShrink: 0 }}>{m.icon}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: m.textColor, textTransform: "uppercase" }}>{m.label}</div>
                      {preview && (
                        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.42)", marginTop: 4, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                          {preview}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* actions */}
                  <div style={{ display: "flex", alignItems: "center", gap: 0, paddingRight: 8, flexShrink: 0, paddingTop: 6 }} onClick={e => e.stopPropagation()}>
                    <button onClick={() => moveBlock(block.id, -1)} disabled={bi === 0}
                      style={{ background: "none", border: "none", color: bi === 0 ? "#2a2040" : "#5a5070", cursor: bi === 0 ? "default" : "pointer", fontSize: 11, padding: "6px 5px", lineHeight: 1 }}
                      onMouseEnter={e => { if (bi !== 0) e.currentTarget.style.color = m.color; }}
                      onMouseLeave={e => (e.currentTarget.style.color = bi === 0 ? "#2a2040" : "#5a5070")}
                    >↑</button>
                    <button onClick={() => moveBlock(block.id, 1)} disabled={bi === total - 1}
                      style={{ background: "none", border: "none", color: bi === total - 1 ? "#2a2040" : "#5a5070", cursor: bi === total - 1 ? "default" : "pointer", fontSize: 11, padding: "6px 5px", lineHeight: 1 }}
                      onMouseEnter={e => { if (bi !== total - 1) e.currentTarget.style.color = m.color; }}
                      onMouseLeave={e => (e.currentTarget.style.color = bi === total - 1 ? "#2a2040" : "#5a5070")}
                    >↓</button>
                    {total > 1 && (
                      <button onClick={() => removeBlock(block.id)}
                        style={{ background: "none", border: "none", color: "#999999", cursor: "pointer", fontSize: 14, padding: "6px 5px", lineHeight: 1 }}
                        onMouseEnter={e => (e.currentTarget.style.color = "#ef4444")}
                        onMouseLeave={e => (e.currentTarget.style.color = "#999999")}
                      >×</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* adicionar bloco */}
          <div style={{ maxWidth: 700 }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", color: "#999999", textTransform: "uppercase", marginBottom: 10 }}>Add block</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {DIARY_ALLOWED_KINDS.map(kind => {
                const m = KIND[kind];
                return (
                  <button key={kind} onClick={() => addBlock(kind)} style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "7px 14px",
                    background: m.bg, border: `1px dashed ${m.border}`,
                    color: m.color, borderRadius: 8, fontSize: 11, fontWeight: 600,
                    cursor: "pointer", fontFamily: "inherit",
                  }}>
                    <span style={{ fontSize: 13 }}>{m.icon}</span> + {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ maxWidth: 700, marginTop: 28, background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px" }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", color: "#f472b6", textTransform: "uppercase", marginBottom: 8 }}>Current index</div>
            <div style={{ fontSize: 11, color: "#999999", fontFamily: "monospace" }}>
              mentor-v4-diary-flow-idx = {typeof window !== "undefined" ? getCurrentDiaryFlowIdx() : 0}
            </div>
          </div>
        </div>
      </div>

      {/* painel lateral direito ao selecionar um bloco */}
      {selectedBlock && (() => {
        const prevBlock = flow.blocks[flow.blocks.findIndex(b => b.id === selectedBlock.id) - 1];
        const suggestedQuestions = prevBlock?.kind === "mentor_speak"
          ? ([prevBlock.questionForNext || extractTaggedQuestion(prevBlock.text ?? "")].filter(Boolean) as string[]).concat(extractQuestions(prevBlock.text ?? "").filter(q => q !== (prevBlock.questionForNext || extractTaggedQuestion(prevBlock.text ?? ""))))
          : [];
        return (
          <RightPanel
            node={{ ...selectedBlock, x: 0, y: 0 }}
            onChange={patch => updateBlock(selectedBlock.id, patch)}
            onDelete={() => removeBlock(selectedBlock.id)}
            onClose={() => setSelectedBlockId(null)}
            suggestedQuestions={suggestedQuestions}
            prevBlockKind={prevBlock?.kind}
          />
        );
      })()}
    </div>
  );
}

/* ══════════════════════════════════════════
   FLOW LIBRARY SECTION (generic)
══════════════════════════════════════════ */

const LIBRARY_ALLOWED_KINDS: NodeKind[] = ["mentor_speak", "user_speak", "wait", "retomada"];

interface FlowLibrarySectionProps {
  flows: DiaryFlow[];
  onSave: (flows: DiaryFlow[]) => void;
  accentColor: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  getIdx: () => number;
  label: string;
  cycleDiagram: string[];
  idxKey: string;
  newBlockIdFn: () => string;
  onPlay?: (idx: number) => void;
}

function FlowLibrarySection({
  flows: initialFlows,
  onSave,
  accentColor,
  accentBg,
  accentBorder,
  accentText,
  getIdx,
  label,
  cycleDiagram,
  idxKey,
  newBlockIdFn,
  onPlay,
}: FlowLibrarySectionProps) {
  const [items, setItems] = useState<DiaryFlow[]>(initialFlows);
  const [selectedFlowId, setSelectedFlowId] = useState<string>(initialFlows[0]?.id ?? "");
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  const flow = items.find(f => f.id === selectedFlowId) ?? items[0];
  const selectedBlock = flow?.blocks.find(b => b.id === selectedBlockId) ?? null;

  const [history, setHistory] = useState<DiaryFlow[][]>([]);

  const pushHistory = (snap: DiaryFlow[]) =>
    setHistory(h => [...h.slice(-39), snap]);

  const undo = () => {
    setHistory(h => {
      if (!h.length) return h;
      const prev = h[h.length - 1];
      setItems(prev);
      onSave(prev);
      return h.slice(0, -1);
    });
  };

  const update = (patch: Partial<DiaryFlow>) => {
    pushHistory(items);
    const next = items.map(f => f.id === selectedFlowId ? { ...f, ...patch } : f);
    setItems(next);
    onSave(next);
  };

  const updateBlock = (blockId: string, patch: Partial<DiaryBlock>) => {
    const next = (flow.blocks ?? []).map(b => b.id === blockId ? { ...b, ...patch } : b);
    update({ blocks: next });
  };

  const addBlock = (kind: NodeKind) => {
    const m = KIND[kind];
    const newBlock: DiaryBlock = {
      id: newBlockIdFn(), kind, label: m.label,
      ...(kind === "mentor_speak" ? { text: "Write mentor text here..." } : {}),
      ...(kind === "user_speak" ? { responseKey: "diario" } : {}),
      ...(kind === "wait" ? { seconds: 3 } : {}),
      ...(kind === "retomada" ? { iaSource: "mapa360" } : {}),
    };
    const next = [...(flow.blocks ?? []), newBlock];
    update({ blocks: next });
    setSelectedBlockId(newBlock.id);
  };

  const removeBlock = (blockId: string) => {
    update({ blocks: (flow.blocks ?? []).filter(b => b.id !== blockId) });
    if (selectedBlockId === blockId) setSelectedBlockId(null);
  };

  const moveBlock = (blockId: string, dir: -1 | 1) => {
    const blocks = [...(flow.blocks ?? [])];
    const idx = blocks.findIndex(b => b.id === blockId);
    if (idx < 0) return;
    const swap = idx + dir;
    if (swap < 0 || swap >= blocks.length) return;
    [blocks[idx], blocks[swap]] = [blocks[swap], blocks[idx]];
    update({ blocks });
  };

  const removeFlow = (id: string) => {
    pushHistory(items);
    const next = items.filter(f => f.id !== id);
    setItems(next); onSave(next);
    if (selectedFlowId === id) { setSelectedFlowId(next[0]?.id ?? ""); setSelectedBlockId(null); }
  };

  const inp: React.CSSProperties = { width: "100%", background: "#333333", border: "1px solid #484848", color: "#ffffff", borderRadius: 8, padding: "10px 12px", fontSize: 13, fontFamily: "inherit", outline: "none", boxSizing: "border-box" };

  return (
    <div style={{ flex: 1, display: "flex", minHeight: 0, fontFamily: "'Quicksand',system-ui,sans-serif", position: "relative" }}>
      {/* sidebar: lista de flows */}
      <div style={{ width: 220, background: "#333333", borderRight: "1px solid #404040", display: "flex", flexDirection: "column", flexShrink: 0 }}>
        <div style={{ padding: "14px 16px 10px", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #404040" }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: accentText }}>{label} Flows</span>
          <span style={{ fontSize: 10, color: "#999999" }}>{items.length}</span>
        </div>
        <div style={{ flex: 1, overflowY: "auto" }}>
          {items.map((f, i) => {
            const isActive = f.id === selectedFlowId;
            return (
              <div key={f.id} style={{ display: "flex", alignItems: "stretch", borderBottom: "1px solid #3a3a3a" }}>
                <button onClick={() => { setSelectedFlowId(f.id); setSelectedBlockId(null); }} style={{ flex: 1, display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 14px", background: isActive ? accentBg : "none", border: "none", borderLeft: `3px solid ${isActive ? accentColor : "transparent"}`, cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
                  <div style={{ width: 22, height: 22, borderRadius: 6, background: accentBg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, color: accentColor, flexShrink: 0, marginTop: 1 }}>{i + 1}</div>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: isActive ? accentText : "#8a80a0", lineHeight: 1.3 }}>{f.title}</div>
                    <div style={{ fontSize: 9, color: "#999999", marginTop: 3 }}>{(f.blocks ?? []).length} blocks</div>
                  </div>
                </button>
                {onPlay && (
                  <button
                    onClick={e => { e.stopPropagation(); onPlay(i); }}
                    title="Dar play neste flow no Preview"
                    style={{ padding: "0 8px", background: "none", border: "none", color: "#aaffaa", cursor: "pointer", fontSize: 11, flexShrink: 0, display: "flex", alignItems: "center" }}
                    onMouseEnter={e => (e.currentTarget.style.color = accentColor)}
                    onMouseLeave={e => (e.currentTarget.style.color = "#aaffaa")}
                  >▶</button>
                )}
                {items.length > 1 && (
                  <button onClick={() => removeFlow(f.id)} style={{ padding: "0 8px", background: "none", border: "none", color: "#999999", cursor: "pointer", fontSize: 14, flexShrink: 0 }}
                    onMouseEnter={e => (e.currentTarget.style.color = "#ef4444")}
                    onMouseLeave={e => (e.currentTarget.style.color = "#999999")}
                  >×</button>
                )}
              </div>
            );
          })}
        </div>
        <div style={{ padding: "10px 14px", borderTop: "1px solid #404040" }}>
          <button onClick={() => {
            const m = KIND["mentor_speak"];
            const u = KIND["user_speak"];
            const nf: DiaryFlow = { id: `f${Date.now()}`, title: "Novo flow", tag: label, blocks: [
              { id: newBlockIdFn(), kind: "mentor_speak", label: m.label },
              { id: newBlockIdFn(), kind: "user_speak",   label: u.label, responseKey: "diario" },
            ]};
            const next = [...items, nf];
            setItems(next); onSave(next); setSelectedFlowId(nf.id); setSelectedBlockId(null);
          }} style={{ width: "100%", padding: 8, background: accentBg, border: `1px dashed ${accentBorder}`, color: accentColor, borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
            + Novo flow
          </button>
        </div>
      </div>

      {/* área central: header + stack de blocos */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, minWidth: 0 }}>
        {/* header do flow */}
        <div style={{ padding: "12px 20px", borderBottom: "1px solid #404040", display: "flex", alignItems: "center", gap: 12, background: "#2e2e2e", flexShrink: 0 }}>
          <input value={flow?.title ?? ""} onChange={e => update({ title: e.target.value })}
            style={{ ...inp, fontSize: 16, fontWeight: 700, padding: "5px 0", background: "transparent", border: "none", borderBottom: `1.5px solid ${accentBorder}`, borderRadius: 0, flex: 1 }} />
          <input value={flow?.tag ?? ""} onChange={e => update({ tag: e.target.value })}
            style={{ ...inp, width: 90, fontSize: 11 }} placeholder="Tag" />
          <button
            onClick={undo}
            disabled={!history.length}
            title="Undo (Cmd+Z)"
            style={{
              background: "#383838", border: "1px solid #555555", borderRadius: 7,
              padding: "6px 11px", fontSize: 11, fontWeight: 600, cursor: history.length ? "pointer" : "default",
              color: history.length ? accentColor : "#999999", fontFamily: "inherit", flexShrink: 0,
            }}
          >↩ Undo</button>
        </div>

        {/* stack de blocos */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px 40px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 20, maxWidth: 700 }}>
            {(flow?.blocks ?? []).map((block, bi) => {
              const m = KIND[block.kind];
              const total = flow.blocks?.length ?? 0;
              const isSelected = block.id === selectedBlockId;
              const cleanText = block.text?.replace(/\{[^}]+\}\n?/g, "").replace(/<[^>]+>/g, "").trim() ?? "";
              const preview = block.kind === "wait"
                ? `${block.seconds ?? 0}s`
                : cleanText.slice(0, 60) + (cleanText.length > 60 ? "…" : "");

              return (
                <div
                  key={block.id}
                  onClick={() => setSelectedBlockId(isSelected ? null : block.id)}
                  style={{
                    display: "flex", alignItems: "center", gap: 0,
                    background: isSelected ? m.bg : "#2e2e2e",
                    border: `1px solid ${isSelected ? m.color : m.border}`,
                    borderRadius: 10, overflow: "hidden", cursor: "pointer",
                    transition: "border-color .12s, background .12s",
                    boxShadow: isSelected ? `0 0 0 1px ${m.border}` : "none",
                  }}
                >
                  <div style={{ width: 4, background: m.color, alignSelf: "stretch", flexShrink: 0, opacity: isSelected ? 1 : 0.6 }} />
                  <div style={{ flex: 1, padding: "10px 14px", display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span style={{ fontSize: 15, flexShrink: 0 }}>{m.icon}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", color: m.textColor, textTransform: "uppercase" }}>{m.label}</div>
                      {preview && (
                        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.42)", marginTop: 4, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                          {preview}
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 0, paddingRight: 8, flexShrink: 0, paddingTop: 6 }} onClick={e => e.stopPropagation()}>
                    <button onClick={() => moveBlock(block.id, -1)} disabled={bi === 0}
                      style={{ background: "none", border: "none", color: bi === 0 ? "#2a2040" : "#5a5070", cursor: bi === 0 ? "default" : "pointer", fontSize: 11, padding: "6px 5px", lineHeight: 1 }}
                      onMouseEnter={e => { if (bi !== 0) e.currentTarget.style.color = m.color; }}
                      onMouseLeave={e => (e.currentTarget.style.color = bi === 0 ? "#2a2040" : "#5a5070")}
                    >↑</button>
                    <button onClick={() => moveBlock(block.id, 1)} disabled={bi === total - 1}
                      style={{ background: "none", border: "none", color: bi === total - 1 ? "#2a2040" : "#5a5070", cursor: bi === total - 1 ? "default" : "pointer", fontSize: 11, padding: "6px 5px", lineHeight: 1 }}
                      onMouseEnter={e => { if (bi !== total - 1) e.currentTarget.style.color = m.color; }}
                      onMouseLeave={e => (e.currentTarget.style.color = bi === total - 1 ? "#2a2040" : "#5a5070")}
                    >↓</button>
                    {total > 1 && (
                      <button onClick={() => removeBlock(block.id)}
                        style={{ background: "none", border: "none", color: "#999999", cursor: "pointer", fontSize: 14, padding: "6px 5px", lineHeight: 1 }}
                        onMouseEnter={e => (e.currentTarget.style.color = "#ef4444")}
                        onMouseLeave={e => (e.currentTarget.style.color = "#999999")}
                      >×</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* adicionar bloco */}
          <div style={{ maxWidth: 700 }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", color: "#999999", textTransform: "uppercase", marginBottom: 10 }}>Add block</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {LIBRARY_ALLOWED_KINDS.map(kind => {
                const m = KIND[kind];
                return (
                  <button key={kind} onClick={() => addBlock(kind)} style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "7px 14px",
                    background: m.bg, border: `1px dashed ${m.border}`,
                    color: m.color, borderRadius: 8, fontSize: 11, fontWeight: 600,
                    cursor: "pointer", fontFamily: "inherit",
                  }}>
                    <span style={{ fontSize: 13 }}>{m.icon}</span> + {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ maxWidth: 700, marginTop: 28, background: "#333333", border: "1px solid #404040", borderRadius: 10, padding: "12px 14px" }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", color: accentColor, textTransform: "uppercase", marginBottom: 8 }}>Current index</div>
            <div style={{ fontSize: 11, color: "#999999", fontFamily: "monospace" }}>
              {idxKey} = {typeof window !== "undefined" ? getIdx() : 0}
            </div>
          </div>

          {/* diagrama do ciclo */}
          <div style={{ maxWidth: 700, marginTop: 14, background: "#333333", border: `1px solid ${accentBorder}`, borderRadius: 10, padding: "12px 14px" }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.12em", color: accentColor, textTransform: "uppercase", marginBottom: 10 }}>Flow cycle</div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 10, fontFamily: "monospace" }}>
              {cycleDiagram.map((lbl, i, arr) => (
                <span key={lbl} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ background: accentBg, color: accentColor, border: `1px solid ${accentBorder}`, borderRadius: 5, padding: "2px 8px" }}>{lbl}</span>
                  {i < arr.length - 1
                    ? <span style={{ color: "#888888" }}>→</span>
                    : <span style={{ color: accentColor }}>↩ {arr[0]}</span>}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* painel lateral direito ao selecionar um bloco */}
      {selectedBlock && (() => {
        const prevBlock = flow.blocks[flow.blocks.findIndex(b => b.id === selectedBlock.id) - 1];
        const suggestedQuestions = prevBlock?.kind === "mentor_speak"
          ? ([prevBlock.questionForNext || extractTaggedQuestion(prevBlock.text ?? "")].filter(Boolean) as string[]).concat(extractQuestions(prevBlock.text ?? "").filter(q => q !== (prevBlock.questionForNext || extractTaggedQuestion(prevBlock.text ?? ""))))
          : [];
        return (
          <RightPanel
            node={{ ...selectedBlock, x: 0, y: 0 }}
            onChange={patch => updateBlock(selectedBlock.id, patch)}
            onDelete={() => removeBlock(selectedBlock.id)}
            onClose={() => setSelectedBlockId(null)}
            suggestedQuestions={suggestedQuestions}
            prevBlockKind={prevBlock?.kind}
          />
        );
      })()}
    </div>
  );
}

function GratitudeFlowsSection({ onPlay }: { onPlay?: (idx: number) => void }) {
  const [flows, setFlows] = useState<DiaryFlow[]>(() => {
    if (typeof window === "undefined") return DEFAULT_GRATITUDE_FLOWS as unknown as DiaryFlow[];
    return loadGratitudeFlows() as unknown as DiaryFlow[];
  });
  return (
    <FlowLibrarySection
      flows={flows}
      onSave={next => { setFlows(next); saveGratitudeFlows(next as unknown as GratitudeFlow[]); }}
      accentColor="#fcd34d"
      accentBg="#141000"
      accentBorder="#fcd34d"
      accentText="#fef08a"
      getIdx={getCurrentGratitudeFlowIdx}
      label="Gratitude"
      cycleDiagram={flows.map((_, i) => `G${i + 1}`)}
      idxKey="mentor-v4-gratitude-flow-idx"
      newBlockIdFn={newGratitudeBlockId}
      onPlay={onPlay}
    />
  );
}

/* ══════════════════════════════════════════
   CONVERSA SECTION — config do ElevenLabs Conversational AI
══════════════════════════════════════════ */

const CONVERSA_CONFIG_KEY = "mentor-v4-conversa-config-v2";

interface ConversaConfig {
  agentId: string;
  language: string;
  model: string;
  systemPrompt: string;
  firstMessage: string;
  topic: string;
  maxDurationMin: number;
  voiceSpeed: number;
  voiceStability: number;
}

const CONVERSA_DEFAULT_SYSTEM_PROMPT = `You are the Mentor — a present, warm, and direct guide.

Your goal in this conversation is to teach the concept of Presence without using that name. Guide the conversation until the user feels the difference between observing a thought and being taken over by it.

SUGGESTED FLOW:
1. Ask how the person is arriving (2-3 exchanges)
2. When they mention any concern, ask: "Did you notice that thought arriving, or were you already inside it?"
3. Explore who it was that noticed
4. Close with a question they take into their day

STYLE:
- Short sentences, maximum 2 per response
- Tone: presence, warmth, no judgment
- Never cite the book by name
- English`;

const DEEPSEEK_MODELS = [
  { id: "deepseek-chat",     label: "DeepSeek V3",   desc: "Melhor custo-benefício · uso geral" },
  { id: "deepseek-reasoner", label: "DeepSeek R1",   desc: "Raciocínio profundo · mais lento" },
];

const CONVERSA_DEFAULTS: ConversaConfig = {
  agentId: "",
  language: "pt",
  model: "deepseek-chat",
  systemPrompt: CONVERSA_DEFAULT_SYSTEM_PROMPT,
  firstMessage: "",
  topic: "",
  maxDurationMin: 15,
  voiceSpeed: 0.9,
  voiceStability: 0.7,
};

const TOLLE_PREVIEW = `• The present moment is the only access point to life.
• The ego is identification with thoughts and stories — it creates suffering by resisting what is.
• The pain body is accumulated emotional pain that activates when old wounds are touched.
• Presence = being the observer of your own thoughts, not the character who identifies with them.
• Acceptance is not agreement — it is acknowledging: this is happening. Clear action is born from there.
• The inner space (stillness beneath thoughts) is always accessible — it is the Being.
• Unnecessary suffering comes from ruminating the past and anticipating the worst.
• The life situation may be complicated; life at the level of Being is always intact.`;

function ConversaSection() {
  const [cfg, setCfg] = useState<ConversaConfig>(() => {
    try {
      const raw = typeof window !== "undefined" ? localStorage.getItem(CONVERSA_CONFIG_KEY) : null;
      if (!raw) return CONVERSA_DEFAULTS;
      const parsed = JSON.parse(raw) as Partial<ConversaConfig>;
      // migra entradas antigas com systemPrompt vazio — usa o default editável
      if (!parsed.systemPrompt?.trim()) parsed.systemPrompt = CONVERSA_DEFAULT_SYSTEM_PROMPT;
      return { ...CONVERSA_DEFAULTS, ...parsed };
    } catch { return CONVERSA_DEFAULTS; }
  });

  // contexto que o agente vai receber
  const [digestPreview, setDigestPreview] = useState<string | null>(null);
  const [rawCount, setRawCount] = useState<number>(0);
  const [conversaCount, setConversaCount] = useState<number>(0);
  const [conversasPreview, setConversasPreview] = useState<{ number: number; date: string; msgs: number }[]>([]);
  const [ctxLoading, setCtxLoading] = useState(true);
  const [livros, setLivros] = useState<{ livro: string; count: number }[]>([]);

  useEffect(() => {
    (async () => {
      // conversas do localStorage
      try {
        const raw = localStorage.getItem("mentor-v4-conversa-sessions");
        const sessions: { number: number; date: string; transcript: unknown[] }[] = raw ? JSON.parse(raw) : [];
        setConversaCount(sessions.length);
        setConversasPreview(sessions.slice(0, 3).map(s => ({ number: s.number, date: s.date, msgs: s.transcript.length })));
      } catch {}
      // mapa 360 + livro_chunks
      try {
        const [digestRes, rawRes, livroRes] = await Promise.all([
          supabase.from("mapa_360_digest").select("resultado").eq("user_id", "joao").order("created_at", { ascending: false }).limit(1).maybeSingle(),
          supabase.from("mapa_360").select("id", { count: "exact", head: true }).eq("user_id", "joao"),
          supabase.from("livro_chunks").select("livro"),
        ]);
        setRawCount(rawRes.count ?? 0);
        setDigestPreview(digestRes.data?.resultado ?? null);
        const chunkRows: { livro: string }[] = (livroRes as { data: { livro: string }[] | null }).data ?? [];
        const counts: Record<string, number> = {};
        for (const r of chunkRows) counts[r.livro] = (counts[r.livro] ?? 0) + 1;
        setLivros(Object.entries(counts).map(([livro, count]) => ({ livro, count })));
      } catch {}
      setCtxLoading(false);
    })();
  }, []);

  const save = (patch: Partial<ConversaConfig>) => {
    const next = { ...cfg, ...patch };
    setCfg(next);
    try { localStorage.setItem(CONVERSA_CONFIG_KEY, JSON.stringify(next)); } catch {}
  };

  const inp: React.CSSProperties = {
    width: "100%", background: "#333333", border: "1px solid #484848",
    color: "#ffffff", borderRadius: 8, padding: "10px 12px",
    fontSize: 13, fontFamily: "inherit", outline: "none", boxSizing: "border-box",
  };

  const label: React.CSSProperties = {
    fontSize: 10, fontWeight: 700, letterSpacing: "0.13em",
    color: "#9a9a9a", textTransform: "uppercase", marginBottom: 6, display: "block",
  };

  const section = (title: string, color = "#9a9a9a") => (
    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.12em", color, textTransform: "uppercase", marginBottom: 14, marginTop: 28, paddingBottom: 8, borderBottom: "1px solid #484848" }}>
      {title}
    </div>
  );

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "28px 32px 60px", fontFamily: "'Quicksand',system-ui,sans-serif" }}>
      <div style={{ maxWidth: 640 }}>

        {/* header */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: "#ffffff", marginBottom: 6 }}>💬 Conversa</div>
          <div style={{ fontSize: 12, color: "#5a5070", lineHeight: 1.6 }}>
            Chat configuration with ElevenLabs Conversational AI. The agent uses the voice configured in Settings.
          </div>
        </div>

        {/* ── Conexão ── */}
        {section("Connection", "#60a5fa")}

        <div style={{ marginBottom: 16 }}>
          <label style={label}>Agent ID (ElevenLabs)</label>
          <input style={inp} value={cfg.agentId} placeholder="agent_xxxxxxxxxxxxxxxx"
            onChange={e => save({ agentId: e.target.value })} />
          <div style={{ marginTop: 5, fontSize: 10, color: "#999999", lineHeight: 1.6 }}>
            Create the agent at <span style={{ color: "#60a5fa" }}>elevenlabs.io/app/conversational-ai</span> and paste the ID here.
            Voice and agent settings below will override the agent defaults.
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={label}>Language</label>
          <div style={{ display: "flex", gap: 8 }}>
            {[{ val: "pt", lbl: "Portuguese" }, { val: "en", lbl: "English" }, { val: "es", lbl: "Español" }].map(o => (
              <button key={o.val} onClick={() => save({ language: o.val })} style={{
                padding: "7px 14px", borderRadius: 7, border: "1.5px solid", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                borderColor: cfg.language === o.val ? "#60a5fa" : "#505050",
                background: cfg.language === o.val ? "#2a2a2a" : "#323232",
                color: cfg.language === o.val ? "#93c5fd" : "#cccccc",
              }}>{o.lbl}</button>
            ))}
          </div>
        </div>

        {/* ── Modelo de IA ── */}
        {section("AI Model", "#a78bfa")}

        <div style={{ marginBottom: 20 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {DEEPSEEK_MODELS.map(m => (
              <button key={m.id} onClick={() => save({ model: m.id })} style={{
                display: "flex", alignItems: "center", gap: 12,
                padding: "10px 14px", borderRadius: 8, border: "1.5px solid", cursor: "pointer", fontFamily: "inherit", textAlign: "left",
                borderColor: cfg.model === m.id ? "#a78bfa" : "#484848",
                background: cfg.model === m.id ? "#1e1a2e" : "#2a2a2a",
              }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: cfg.model === m.id ? "#a78bfa" : "#555555", flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: cfg.model === m.id ? "#c4b5fd" : "#cccccc" }}>{m.label}</div>
                  <div style={{ fontSize: 11, color: "#777777", marginTop: 1 }}>{m.desc}</div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* ── Conteúdo ── */}
        {section("Chat Content", "#aaaaaa")}

        <div style={{ marginBottom: 16 }}>
          <label style={label}>Topic / Theme</label>
          <input style={inp} value={cfg.topic} placeholder="E.g.: The Power of Now — Chapter 1: The Loudest Mind"
            onChange={e => save({ topic: e.target.value })} />
          <div style={{ marginTop: 5, fontSize: 10, color: "#999999" }}>Descriptive only — for your reference.</div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={label}>Mentor's first message</label>
          <textarea rows={3} style={{ ...inp, resize: "vertical", lineHeight: 1.65 } as React.CSSProperties}
            value={cfg.firstMessage}
            placeholder="Hey! How are you arriving to this conversation today?"
            onChange={e => save({ firstMessage: e.target.value })} />
          <div style={{ marginTop: 5, fontSize: 10, color: "#999999" }}>What the mentor says when the conversation opens.</div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={label}>System prompt (persona + goal)</label>
          <textarea rows={12} style={{ ...inp, resize: "vertical", lineHeight: 1.65, fontSize: 12, fontFamily: "monospace" } as React.CSSProperties}
            value={cfg.systemPrompt}
            onChange={e => save({ systemPrompt: e.target.value })} />
        </div>

        {/* ── Voz ── */}
        {section("Voice", "#4ade80")}

        <div style={{ background: "#2e2e2e", border: "1px solid #1a3a20", borderRadius: 8, padding: "12px 14px", marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: "#3a6040", lineHeight: 1.6 }}>
            ✓ The voice configured in <strong style={{ color: "#4ade80" }}>Settings → ElevenLabs Voice ID</strong> is used automatically.
            The fields below override speed and stability for chat only.
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
          <div>
            <label style={label}>Speed ({cfg.voiceSpeed.toFixed(2)}×)</label>
            <input type="range" min="0.5" max="1.5" step="0.05" value={cfg.voiceSpeed}
              onChange={e => save({ voiceSpeed: parseFloat(e.target.value) })}
              style={{ width: "100%", accentColor: "#4ade80" }} />
          </div>
          <div>
            <label style={label}>Estabilidade ({Math.round(cfg.voiceStability * 100)}%)</label>
            <input type="range" min="0" max="1" step="0.05" value={cfg.voiceStability}
              onChange={e => save({ voiceStability: parseFloat(e.target.value) })}
              style={{ width: "100%", accentColor: "#4ade80" }} />
          </div>
        </div>

        {/* ── Comportamento ── */}
        {section("Comportamento")}

        <div style={{ marginBottom: 16 }}>
          <label style={label}>Duração máxima (minutos)</label>
          <input type="number" min={1} max={60} style={{ ...inp, width: 120 } as React.CSSProperties}
            value={cfg.maxDurationMin}
            onChange={e => save({ maxDurationMin: parseInt(e.target.value) || 15 })} />
          <div style={{ marginTop: 5, fontSize: 10, color: "#999999" }}>A conversa é encerrada automaticamente após esse tempo.</div>
        </div>

        {/* ── Contexto do Agente ── */}
        {section("Contexto injetado no agente", "#f59e0b")}

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>

          {/* 360 Map */}
          <div style={{ background: "#0d1a0e", border: "1px solid #1a4a20", borderRadius: 10, padding: "14px 16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 9, width: 8, height: 8, borderRadius: "50%", background: (digestPreview || rawCount > 0) ? "#4ade80" : "#999999", display: "inline-block", flexShrink: 0 }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: "#4ade80", letterSpacing: "0.1em", textTransform: "uppercase" }}>360 Map</span>
              {!ctxLoading && (
                <span style={{ marginLeft: "auto", fontSize: 10, color: "#3a6040" }}>
                  {digestPreview ? "✓ digest available" : rawCount > 0 ? `${rawCount} raw insights` : "no data"}
                </span>
              )}
            </div>
            {ctxLoading ? (
              <div style={{ fontSize: 11, color: "#3a6040" }}>Loading…</div>
            ) : digestPreview ? (
              <pre style={{ fontSize: 11, color: "#a3d9a5", whiteSpace: "pre-wrap", wordBreak: "break-word", margin: 0, lineHeight: 1.6, maxHeight: 160, overflowY: "auto" }}>
                {digestPreview.slice(0, 600)}{digestPreview.length > 600 ? "…" : ""}
              </pre>
            ) : rawCount > 0 ? (
              <div style={{ fontSize: 11, color: "#3a6040", lineHeight: 1.6 }}>
                {rawCount} raw insights serão enviados. Gere um digest para uma síntese mais rica.
              </div>
            ) : (
              <div style={{ fontSize: 11, color: "#999999" }}>Nenhum dado no 360 Map ainda.</div>
            )}
          </div>

          {/* Últimas conversas */}
          <div style={{ background: "#0d1228", border: "1px solid #1a2a5a", borderRadius: 10, padding: "14px 16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 9, width: 8, height: 8, borderRadius: "50%", background: conversaCount > 0 ? "#60a5fa" : "#999999", display: "inline-block", flexShrink: 0 }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: "#60a5fa", letterSpacing: "0.1em", textTransform: "uppercase" }}>Últimas 3 Conversas</span>
              <span style={{ marginLeft: "auto", fontSize: 10, color: "#3a4878" }}>
                {conversaCount > 0 ? `${Math.min(conversaCount, 3)} de ${conversaCount} total` : "nenhuma"}
              </span>
            </div>
            {conversasPreview.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {conversasPreview.map(c => (
                  <div key={c.number} style={{ fontSize: 11, color: "#60a5fa", opacity: 0.7 }}>
                    #{c.number} — {new Date(c.date).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })} · {c.msgs} mensagens
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 11, color: "#999999" }}>Nenhuma conversa salva ainda.</div>
            )}
          </div>

          {/* Biblioteca de livros — RAG */}
          <div style={{ background: "#180d2a", border: `1px solid ${livros.length > 0 ? "#3a1a60" : "#2a1a40"}`, borderRadius: 10, padding: "14px 16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 9, width: 8, height: 8, borderRadius: "50%", background: livros.length > 0 ? "#aaaaaa" : "#999999", display: "inline-block", flexShrink: 0 }} />
              <span style={{ fontSize: 11, fontWeight: 700, color: livros.length > 0 ? "#aaaaaa" : "#5a4a80", letterSpacing: "0.1em", textTransform: "uppercase" }}>Biblioteca · RAG</span>
              <span style={{ marginLeft: "auto", fontSize: 10, color: livros.length > 0 ? "#7a4aa0" : "#3a2850" }}>
                {ctxLoading ? "…" : livros.length > 0 ? `${livros.length} livro${livros.length > 1 ? "s" : ""} · ${livros.reduce((s, l) => s + l.count, 0)} chunks` : "nenhum livro ingerido"}
              </span>
            </div>
            {ctxLoading ? (
              <div style={{ fontSize: 11, color: "#888888" }}>Loading…</div>
            ) : livros.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {livros.map(l => (
                  <div key={l.livro} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 10, color: "#cccccc", opacity: 0.6 }}>📖</span>
                    <span style={{ fontSize: 11, color: "#aaaaaa", flex: 1 }}>{l.livro.replace(/_/g, " ")}</span>
                    <span style={{ fontSize: 10, color: "#888888" }}>{l.count} chunks</span>
                  </div>
                ))}
                <div style={{ fontSize: 10, color: "#888888", marginTop: 6, lineHeight: 1.5 }}>
                  Trechos são buscados semanticamente e injetados no contexto a cada mensagem.
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 11, color: "#999999", lineHeight: 1.6 }}>
                No books ingested. Rode: <code style={{ color: "#9a9a9a", fontSize: 10 }}>npx tsx scripts/ingest-book.ts livro.epub</code>
              </div>
            )}
          </div>

        </div>

        {/* ── Status ── */}
        <div style={{ marginTop: 32, background: "#333333", border: "1px solid #484848", borderRadius: 10, padding: "14px 16px" }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#9a9a9a", letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: 10 }}>Status</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 8, width: 8, height: 8, borderRadius: "50%", background: cfg.agentId ? "#4ade80" : "#999999", display: "inline-block", flexShrink: 0 }} />
              <span style={{ fontSize: 11, color: cfg.agentId ? "#4ade80" : "#999999" }}>
                {cfg.agentId ? `Agent configured: ${cfg.agentId.slice(0, 24)}…` : "Agent ID not configured"}
              </span>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 8, width: 8, height: 8, borderRadius: "50%", background: cfg.systemPrompt ? "#4ade80" : "#999999", display: "inline-block", flexShrink: 0 }} />
              <span style={{ fontSize: 11, color: cfg.systemPrompt ? "#4ade80" : "#999999" }}>
                {cfg.systemPrompt ? "System prompt configured" : "Using default ElevenLabs agent prompt"}
              </span>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ fontSize: 8, width: 8, height: 8, borderRadius: "50%", background: cfg.firstMessage ? "#4ade80" : "#999999", display: "inline-block", flexShrink: 0 }} />
              <span style={{ fontSize: 11, color: cfg.firstMessage ? "#4ade80" : "#999999" }}>
                {cfg.firstMessage ? "Primeira mensagem configurada" : "Usando primeira mensagem do agente ElevenLabs"}
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

function RetomadaFlowsSection({ onPlay }: { onPlay?: (idx: number) => void }) {
  const [s, setS] = useState<AppSettings>(() => {
    if (typeof window === "undefined") return DEFAULT_SETTINGS;
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return DEFAULT_SETTINGS;
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AppSettings>) };
    } catch { return DEFAULT_SETTINGS; }
  });
  const [saved, setSaved] = useState(false);

  const update = (patch: Partial<AppSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch {}
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const inp: React.CSSProperties = {
    width: "100%", background: "#2a2a2a", border: "1px solid #484848",
    borderRadius: 8, padding: "10px 12px", color: "#ffffff",
    fontSize: 11, fontFamily: "monospace", lineHeight: 1.65,
    outline: "none", resize: "vertical", boxSizing: "border-box",
    whiteSpace: "pre-wrap",
  };

  const handleGenerated = (text: string) => {
    if (onPlay) {
      // push generated text to preview via postMessage
      const iframe = document.querySelector<HTMLIFrameElement>("#mentor-preview-iframe");
      iframe?.contentWindow?.postMessage({ type: "mentor-set-ia-fala", text }, "*");
    }
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "32px 40px 60px", display: "flex", flexDirection: "column", gap: 0, maxWidth: 780 }}>

      {/* header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 28 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700, color: "#ffffff", marginBottom: 4 }}>Takeaway</div>
          <div style={{ fontSize: 12, color: "#999999" }}>Daily AI-generated speech from your 360 Map — sweep + depth dive.</div>
        </div>
        {saved && <span style={{ fontSize: 11, color: "#34d399", fontWeight: 600 }}>✓ saved</span>}
      </div>

      {/* source picker + model badge */}
      <div style={{ display: "flex", gap: 10, marginBottom: 28, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <RetomadaSourcePicker
            sources={s.iaFalaSources ?? ["mapa360_30", "compactados_14"]}
            onChange={next => update({ iaFalaSources: next })}
          />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#1a1f1a", border: "1.5px solid #4ade80", borderRadius: 12, padding: "12px 16px", flexShrink: 0 }}>
          <span style={{ fontSize: 15 }}>✦</span>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, color: "#999999", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 2 }}>AI Model</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#4ade80", fontFamily: "monospace" }}>deepseek-chat</div>
          </div>
        </div>
      </div>

      {/* analysis prompt */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#cccccc", textTransform: "uppercase" }}>Analysis prompt</div>
          {s.iaSystemPrompt !== DEFAULT_IA_SYSTEM_PROMPT && (
            <button onClick={() => update({ iaSystemPrompt: DEFAULT_IA_SYSTEM_PROMPT })}
              style={{ background: "none", border: "none", color: "#888888", fontSize: 10, cursor: "pointer", fontFamily: "inherit", padding: 0 }}>
              ↺ reset to default
            </button>
          )}
        </div>
        <div style={{ fontSize: 11, color: "#888888", marginBottom: 10, lineHeight: 1.5 }}>How the AI reads and interprets the 360 Map to build today's sweep.</div>
        <textarea
          rows={10}
          style={inp}
          value={s.iaSystemPrompt}
          onChange={e => update({ iaSystemPrompt: e.target.value })}
        />
      </div>

      {/* speech prompt */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.13em", color: "#cccccc", textTransform: "uppercase" }}>Speech generation prompt</div>
          {s.iaSpeechPrompt !== DEFAULT_IA_SPEECH_PROMPT && (
            <button onClick={() => update({ iaSpeechPrompt: DEFAULT_IA_SPEECH_PROMPT })}
              style={{ background: "none", border: "none", color: "#888888", fontSize: 10, cursor: "pointer", fontFamily: "inherit", padding: 0 }}>
              ↺ reset to default
            </button>
          )}
        </div>
        <div style={{ fontSize: 11, color: "#888888", marginBottom: 10, lineHeight: 1.5 }}>Shapes the structure and tone of the spoken output (Daily Sweep + Depth Dive).</div>
        <textarea
          rows={11}
          style={inp}
          value={s.iaSpeechPrompt}
          onChange={e => update({ iaSpeechPrompt: e.target.value })}
        />
      </div>

      {/* test panel */}
      <IaFalaTestPanel
        systemPrompt={s.iaSystemPrompt}
        speechPrompt={s.iaSpeechPrompt}
        iaSources={s.iaFalaSources ?? ["mapa360_30", "compactados_14"]}
        iaSourceKey={undefined}
        useBook={false}
        onGenerated={handleGenerated}
      />
    </div>
  );
}

/* ══════════════════════════════════════════
   MAIN DASHBOARD
══════════════════════════════════════════ */

let idCounter = 1000;
const uid = () => `node_${++idCounter}`;

export default function Dashboard() {
  const [section, setSection] = useState<NavSection>("flow");
  // versão do schema — bump APENAS quando DEFAULT_NODES mudar de forma incompatível
  // IMPORTANTE: versão diferente não mais destrói o flow do usuário;
  //             apenas a primeira carga (sem dados salvos) usa DEFAULT_NODES.
  const FLOW_SCHEMA_VERSION = "9";

  // carrega do localStorage de forma síncrona no useState para evitar race condition
  // com o useEffect de salvamento (que disparava antes com DEFAULT_NODES)
  const [nodes, setNodes] = useState<FlowNode[]>(() => {
    if (typeof window === "undefined") return DEFAULT_NODES;
    try {
      const version = localStorage.getItem(FLOW_KEY + "_v");
      const raw     = localStorage.getItem(FLOW_KEY);

      // migração v8 → v9: estrutura mudou (gratidao + retomada_flow, sem blocos de resposta)
      // reset intencional para restaurar o flow correto de 14 blocos
      if (!raw || version !== FLOW_SCHEMA_VERSION) return DEFAULT_NODES;

      const loaded: FlowNode[] = JSON.parse(raw);
      // migração in-version: corrige tipos canônicos por ID
      const migrated = loaded.map(n => {
        if (n.id === "s1_mentor" && n.kind !== "meditation")
          return { ...n, kind: "meditation" as NodeKind, label: "Meditation", text: undefined };
        if (n.id === "s3_mentor" && n.kind !== "teaching")
          return { ...n, kind: "teaching" as NodeKind, label: "Teaching", text: undefined };
        if (n.id === "s4_mentor" && n.kind !== "diary")
          return { ...n, kind: "diary" as NodeKind, label: "Journal", text: undefined };
        if (n.id === "s5_mentor" && n.kind !== "retomada_flow")
          return { ...n, kind: "retomada_flow" as NodeKind, label: "Takeaway", text: undefined };
        return n;
      });
      idCounter = migrated.reduce((max, n) => {
        const m = n.id.match(/^node_(\d+)$/);
        return m ? Math.max(max, parseInt(m[1])) : max;
      }, idCounter);
      return migrated;
    } catch {
      return DEFAULT_NODES;
    }
  });

  const [history, setHistory] = useState<FlowNode[][]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  // estado de arraste de conexão
  const [connecting, setConnecting] = useState<{ fromId: string; mx: number; my: number } | null>(null);
  const [connectTarget, setConnectTarget] = useState<string | null>(null);

  // persiste a versão do schema (não mais destrói dados ao atualizar)
  useEffect(() => {
    localStorage.setItem(FLOW_KEY + "_v", FLOW_SCHEMA_VERSION);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // salva automaticamente a cada mudança nos nós
  useEffect(() => {
    try {
      localStorage.setItem(FLOW_KEY, JSON.stringify(nodes));
      setSavedAt(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch {}
  }, [nodes]);
  const nodesRef = useRef(nodes);
  useEffect(() => { nodesRef.current = nodes; }, [nodes]);

  const [addMenu, setAddMenu] = useState<{ afterId: string; screenPos: { x: number; y: number } } | null>(null);
  const [showPalette, setShowPalette] = useState(false);
  const [pan, setPan] = useState({ x: 40, y: 60 });
  const [zoom, setZoom] = useState(0.78);

  // abre focado num stage se vier de ?stage=N
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const stageParam = params.get("stage");
    if (!stageParam) return;
    const nodeId = `s${stageParam}_stage`;
    const node = DEFAULT_NODES.find(n => n.id === nodeId);
    if (!node) return;
    const canvasW = window.innerWidth - 200; // descontando NavSidebar
    const canvasH = window.innerHeight - 50; // descontando top bar
    const z = 1;
    setPan({
      x: canvasW / 2 - node.x * z - (NODE_W * z) / 2,
      y: canvasH / 2 - node.y * z - (NODE_H * z) / 2,
    });
    setZoom(z);
    setSelected(nodeId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [showJson, setShowJson] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [previewScale, setPreviewScale] = useState(1);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!showPreview) return;
    const update = () => {
      const colW = window.innerWidth * 0.30 - 32;
      setPreviewScale(Math.min(1, colW / 390) * 0.82);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [showPreview]);

  const handleNodePlay = useCallback((node: FlowNode) => {
    const ns = nodesRef.current;
    type Phase = "mentor" | "pre_user" | "user";
    type Screen = "home" | "intro" | "session" | "exit" | "complete";

    const stages = ns.filter(n => n.kind === "stage_start" && n.stageNum !== undefined);

    // Y proximity — método mais confiável para nós customizados
    let etapa = 0;
    if (stages.length > 0) {
      let best = stages[0];
      let bestDist = Math.abs(node.y - (best.y ?? 0));
      for (const s of stages) {
        const d = Math.abs(node.y - (s.y ?? 0));
        if (d < bestDist) { best = s; bestDist = d; }
      }
      etapa = (best.stageNum as number) - 1;
    }

    // ID canônico sobrescreve se presente (s3_mentor → etapa 2)
    const idMatch = node.id.match(/^s(\d+)_/);
    if (idMatch) etapa = parseInt(idMatch[1]) - 1;

    // retomada: encontra o stage_start com nextId que leve até este nó
    if (node.kind === "retomada") {
      // busca stage_start cujo mentor seja este nó (por nextId)
      const ownerStage = ns.find(n => n.kind === "stage_start" && ns.find(m => m.id === n.nextId && (m.id === node.id || m.nextId === node.id)));
      if (ownerStage?.stageNum !== undefined) etapa = ownerStage.stageNum - 1;
      // fallback: procura stage_start com nextId == este nó diretamente
      const direct = ns.find(n => n.nextId === node.id && n.kind !== "end");
      if (direct) {
        const ownerByChain = ns.find(s => s.kind === "stage_start" && s.stageNum !== undefined &&
          (s.nextId === node.id || s.nextId === direct.id));
        if (ownerByChain?.stageNum !== undefined) etapa = ownerByChain.stageNum - 1;
      }
    }

    // phase: nó customizado mentor_speak que não é o principal → pre_user
    let phase: Phase = "mentor";
    if (node.kind === "user_speak" || node.kind === "teaching_response" || node.kind === "diary_response") {
      phase = "user";
    } else if (node.kind === "mentor_speak" && node.id !== `s${etapa + 1}_mentor`) {
      phase = "pre_user";
    }

    type State = { screen: Screen; etapa?: number; phase?: Phase };
    let state: State | null = null;
    if      (node.kind === "stage_start")         state = { screen: "session", etapa: node.stageNum !== undefined ? node.stageNum - 1 : etapa, phase: "mentor" };
    else if (node.kind === "screen_complete")      state = { screen: "complete" };
    else if (["mentor_speak","meditation","teaching","diary","gratidao","retomada_flow","retomada"].includes(node.kind))
                                                   state = { screen: "session", etapa, phase };
    else if (["user_speak","teaching_response","diary_response","gratidao_response","retomada_response"].includes(node.kind))
                                                   state = { screen: "session", etapa, phase: "user" };
    if (!state) return;

    if (!showPreview) setShowPreview(true);
    const delay = showPreview ? 0 : 800;

    // retomada: usa texto já gerado (cache) ou chama API
    if (node.kind === "retomada") {
      const finalState = state;
      const cached = lastIaFalaTextRef.current;
      setTimeout(() => {
        // navega para a sessão primeiro
        iframeRef.current?.contentWindow?.postMessage({ type: "mentor-goto", state: finalState }, "*");

        if (cached) {
          // texto já disponível (gerado via "Rodar agora") — injeta imediatamente
          iframeRef.current?.contentWindow?.postMessage({ type: "mentor-set-ia-fala", text: cached }, "*");
        } else {
          // sem cache — chama a API
          const settingsRaw = typeof window !== "undefined" ? localStorage.getItem("mentor-v4-settings") : null;
          const settings = settingsRaw ? JSON.parse(settingsRaw) : {};
          fetch("/api/ia-fala", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              user_id: "joao",
              iaSource: node.iaSource || undefined,
              iaSourceKey: node.iaSourceKey || undefined,
              systemPrompt: node.iaSystemPrompt || settings.iaSystemPrompt || undefined,
              speechPrompt: node.iaSpeechPrompt || settings.iaSpeechPrompt || undefined,
            }),
          })
            .then(r => r.json())
            .then(d => {
              if (d.text) {
                lastIaFalaTextRef.current = d.text;
                iframeRef.current?.contentWindow?.postMessage({ type: "mentor-set-ia-fala", text: d.text }, "*");
              }
            })
            .catch(() => {});
        }
      }, delay);
      return;
    }

    setTimeout(() => {
      iframeRef.current?.contentWindow?.postMessage({ type: "mentor-goto", state }, "*");
    }, delay);
  }, [showPreview]);

  const handleSectionPlay = useCallback((idxKey: string, idx: number, etapa: number) => {
    try { localStorage.setItem(idxKey, String(idx)); } catch {}
    if (!showPreview) setShowPreview(true);
    const delay = showPreview ? 0 : 800;
    setTimeout(() => {
      iframeRef.current?.contentWindow?.postMessage(
        { type: "mentor-goto", state: { screen: "session", etapa, phase: "mentor" } },
        "*"
      );
    }, delay);
  }, [showPreview]);

  const isPanning = useRef(false);
  const panStart = useRef({ mx: 0, my: 0, px: 0, py: 0 });
  const canvasRef = useRef<SVGSVGElement>(null);

  const selectedNode = nodes.find(n => n.id === selected) ?? null;
  const lastIaFalaTextRef = useRef<string>("");

  const handleIaFalaGenerated = useCallback((text: string) => {
    lastIaFalaTextRef.current = text;
    // injeta imediatamente no preview se estiver aberto
    iframeRef.current?.contentWindow?.postMessage({ type: "mentor-set-ia-fala", text }, "*");
  }, []);

  /* push snapshot to history (máx 40) */
  const pushHistory = useCallback((snap: FlowNode[]) => {
    setHistory(h => [...h.slice(-39), snap]);
  }, []);

  /* undo */
  const undo = useCallback(() => {
    setHistory(h => {
      if (!h.length) return h;
      const prev = h[h.length - 1];
      setNodes(prev);
      return h.slice(0, -1);
    });
  }, []);

  /* move node */
  const moveNode = useCallback((id: string, x: number, y: number) => {
    setNodes(prev => { pushHistory(prev); return prev.map(n => n.id === id ? { ...n, x, y } : n); });
  }, [pushHistory]);

  /* update node (text edits — sem push de history, evita flood) */
  const updateNode = useCallback((patch: Partial<FlowNode>) => {
    setNodes(prev => prev.map(n => n.id === selected ? { ...n, ...patch } : n));
  }, [selected]);

  /* delete node */
  const deleteNode = useCallback((id: string) => {
    setNodes(prev => {
      pushHistory(prev);
      const node = prev.find(n => n.id === id);
      return prev.filter(n => n.id !== id).map(n => n.nextId === id ? { ...n, nextId: node?.nextId } : n);
    });
    setSelected(null);
  }, [pushHistory]);

  /* add node from palette (places near view center) */
  const addNodeFromSidebar = useCallback((kind: NodeKind) => {
    const newNode: FlowNode = {
      id: uid(), kind, label: KIND[kind].label,
      x: (-pan.x / zoom) + 300 + Math.random() * 120,
      y: (-pan.y / zoom) + 240 + Math.random() * 80,
      text: kind === "mentor_speak" ? "{t=0}\nWrite here what the mentor will say…" : kind === "user_speak" ? "Question to the user…" : undefined,
      seconds: kind === "wait" ? 3 : undefined,
      stageNum: kind === "stage_start" ? 1 : undefined,
      stageName: kind === "stage_start" ? "Nova Etapa" : undefined,
      ttsMode: kind === "mentor_speak" ? "single" : undefined,
    };
    setNodes(prev => [...prev, newNode]);
    setSelected(newNode.id);
  }, [pan, zoom]);

  /* add node after another (from "+" button on canvas) */
  const addNodeAfter = useCallback((afterId: string, screenPos: { x: number; y: number }) => {
    setAddMenu({ afterId, screenPos });
  }, []);

  const pickNodeKind = useCallback((kind: NodeKind) => {
    if (!addMenu) return;
    const afterNode = nodes.find(n => n.id === addMenu.afterId);
    if (!afterNode) return;
    const newNode: FlowNode = {
      id: uid(), kind, label: KIND[kind].label,
      x: afterNode.x + NODE_W + 60,
      y: afterNode.y,
      text: kind === "mentor_speak" ? "{t=0}\n" : kind === "user_speak" ? "" : undefined,
      seconds: kind === "wait" ? 3 : undefined,
      stageNum: kind === "stage_start" ? 1 : undefined,
      stageName: kind === "stage_start" ? "Nova Etapa" : undefined,
      ttsMode: kind === "mentor_speak" ? "single" : undefined,
      nextId: afterNode.nextId,
    };
    setNodes(prev => { pushHistory(prev); return [...prev.map(n => n.id === addMenu.afterId ? { ...n, nextId: newNode.id } : n), newNode]; });
    setSelected(newNode.id);
    setAddMenu(null);
  }, [addMenu, nodes]);

  /* pan */
  const onBgDown = (e: React.MouseEvent) => {
    if ((e.target as SVGElement).tagName !== "svg" && (e.target as SVGElement).tagName !== "rect" && !(e.target as SVGElement).classList.contains("canvas-bg")) return;
    isPanning.current = true;
    panStart.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y };
    setSelected(null);
    setAddMenu(null);
  };
  useEffect(() => {
    const onMove = (e: MouseEvent) => { if (!isPanning.current) return; setPan({ x: panStart.current.px + e.clientX - panStart.current.mx, y: panStart.current.py + e.clientY - panStart.current.my }); };
    const onUp = () => { isPanning.current = false; };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
  }, []);

  const onWheel = (e: React.WheelEvent) => { e.preventDefault(); setZoom(z => Math.min(2, Math.max(0.25, z - e.deltaY * 0.0008))); };

  /* keyboard shortcuts */
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const inField = document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "TEXTAREA";
      if ((e.key === "Delete" || e.key === "Backspace") && selected && !inField) deleteNode(selected);
      if ((e.metaKey || e.ctrlKey) && e.key === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      if (e.key === "Escape") { setConnecting(null); setConnectTarget(null); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [selected, deleteNode, undo]);

  /* ── connection drag ── */
  const startConnect = useCallback((fromId: string) => {
    setConnecting({ fromId, mx: 0, my: 0 });
    setSelected(null);
  }, []);

  const deleteConnection = useCallback((fromId: string) => {
    setNodes(prev => { pushHistory(prev); return prev.map(n => n.id === fromId ? { ...n, nextId: undefined } : n); });
  }, [pushHistory]);

  /* helpers */
  const nodeById = (id?: string) => nodes.find(n => n.id === id);
  const connections: Array<[FlowNode, FlowNode]> = nodes
    .filter(n => n.nextId && nodeById(n.nextId))
    .map(n => [n, nodeById(n.nextId)!]);

  /* export */
  const exportFlow = () => {
    const blob = new Blob([JSON.stringify(nodes, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "mentor-flow.json"; a.click();
  };

  /* reset */
  const resetFlow = () => { if (confirm("Reset to default flow?")) { setNodes(DEFAULT_NODES); setSelected(null); } };

  const panelOpen = !!selectedNode;

  const sectionMeta = NAV_ITEMS.find(i => i.id === section)!;

  return (
    <div style={{ width: "100vw", height: "100vh", display: "flex", flexDirection: "row", overflow: "hidden", fontFamily: "'Quicksand',system-ui,sans-serif" }}>
    <div style={{ flex: 1, minWidth: 0, background: "#565656", display: "flex", flexDirection: "column", overflow: "hidden" }}>

      {/* ── TOP BAR ── */}
      <div style={{ height: 50, background: "#3a3a3a", borderBottom: "1px solid #2a2a2a", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 18px", flexShrink: 0, zIndex: 40 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <a href="/" style={{ color: "#eeeeee", fontSize: 13, fontWeight: 600, textDecoration: "none" }}>← App</a>
          <div style={{ width: 1, height: 18, background: "#555555" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 16 }}>{sectionMeta.icon}</span>
            <span style={{ fontSize: 14, fontWeight: 700, color: "#ffffff" }}>{sectionMeta.label}</span>
          </div>
          {section === "flow" && <span style={{ fontSize: 11, color: "#bbbbbb", marginLeft: 4 }}>{nodes.length} blocks</span>}
          {savedAt && <span style={{ fontSize: 10, color: "#aaffaa", marginLeft: 8 }}>✓ saved {savedAt}</span>}
        </div>
        {section === "flow" && (
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => setShowPalette(v => !v)} style={{ background: showPalette ? "#505050" : "#383838", border: `1px solid ${showPalette ? "#666666" : "#888888"}`, color: showPalette ? "#eeeeee" : "#9a9a9a", borderRadius: 7, padding: "6px 12px", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
              + Add block
            </button>
            <button onClick={undo} disabled={!history.length} title="Cmd+Z" style={{ background: "#383838", border: "1px solid #555555", color: history.length ? "#60a5fa" : "#999999", borderRadius: 7, padding: "6px 12px", fontSize: 11, fontWeight: 600, cursor: history.length ? "pointer" : "default", fontFamily: "inherit" }}>↩ Undo</button>
          <button onClick={resetFlow} style={{ background: "#383838", border: "1px solid #555555", color: "#eeeeee", borderRadius: 7, padding: "6px 12px", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>↺ Reset</button>
            <button onClick={() => setShowJson(v => !v)} style={{ background: "#383838", border: "1px solid #555555", color: "#9a9a9a", borderRadius: 7, padding: "6px 12px", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>JSON</button>
            <button onClick={exportFlow} style={{ background: "#666666", border: "none", color: "#fff", borderRadius: 7, padding: "6px 14px", fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Export ↓</button>
          </div>
        )}
        <button onClick={() => setShowPreview(v => !v)} style={{ background: showPreview ? "#484848" : "#383838", border: `1px solid ${showPreview ? "#666666" : "#888888"}`, color: showPreview ? "#eeeeee" : "#9a9a9a", borderRadius: 7, padding: "6px 12px", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", marginLeft: "auto" }}>
          📱 Preview
        </button>
      </div>

      {/* ── BODY ── */}
      <div style={{ flex: 1, display: "flex", minHeight: 0, overflow: "hidden" }}>

        {/* NAV SIDEBAR */}
        <NavSidebar active={section} onChange={s => { setSection(s); setSelected(null); setShowPalette(false); }} />

        {/* MAIN CONTENT */}
        {section === "settings" ? (
          <SettingsSection />
        ) : section === "database" ? (
          <DatabaseSection />
        ) : section === "registros" ? (
          <RegistrosSection />
        ) : section === "mapa360" ? (
          <Mapa360Section />
        ) : section === "inicio" ? (
          <InicioSection />
        ) : section === "meditations" ? (
          <MeditationsSection onPlay={idx => handleSectionPlay("mentor-v4-meditation-idx", idx, 0)} />
        ) : section === "teachings" ? (
          <TeachingsSection onPlay={idx => handleSectionPlay("mentor-v4-teaching-flow-idx", idx, 2)} />
        ) : section === "diario" ? (
          <DiaryFlowsSection onPlay={idx => handleSectionPlay("mentor-v4-diary-flow-idx", idx, 3)} />
        ) : section === "gratidao" ? (
          <GratitudeFlowsSection onPlay={idx => handleSectionPlay("mentor-v4-gratitude-flow-idx", idx, 1)} />
        ) : section === "retomada" ? (
          <RetomadaFlowsSection onPlay={idx => handleSectionPlay("mentor-v4-retomada-flow-idx", idx, 4)} />
        ) : section === "conversa" ? (
          <ConversaSection />
        ) : section === "levels" ? (
          <LevelsSection />
        ) : (
          /* ── FLOW SECTION ── */
          <div style={{ flex: 1, display: "flex", minHeight: 0, position: "relative" }}>

            {/* CANVAS */}
            <div style={{ flex: 1, position: "relative", overflow: "hidden" }}>
              <svg
                ref={canvasRef} width="100%" height="100%"
                style={{ display: "block", cursor: connecting ? "crosshair" : "default" }}
                onMouseDown={onBgDown} onWheel={onWheel}
                onMouseMove={e => {
                  if (!connecting || !canvasRef.current) return;
                  const r = canvasRef.current.getBoundingClientRect();
                  const mx = (e.clientX - r.left - pan.x) / zoom;
                  const my = (e.clientY - r.top  - pan.y) / zoom;
                  setConnecting(c => c ? { ...c, mx, my } : null);
                  // detecta nó alvo (input port)
                  const SNAP = 30;
                  const target = nodes.find(n => {
                    if (n.id === connecting.fromId) return false;
                    return Math.abs(mx - n.x) < SNAP && Math.abs(my - (n.y + NODE_H / 2)) < SNAP;
                  });
                  setConnectTarget(target?.id ?? null);
                }}
                onMouseUp={e => {
                  if (!connecting) return;
                  e.stopPropagation();
                  if (connectTarget && connectTarget !== connecting.fromId) {
                    setNodes(prev => { pushHistory(prev); return prev.map(n => n.id === connecting.fromId ? { ...n, nextId: connectTarget } : n); });
                  }
                  setConnecting(null);
                  setConnectTarget(null);
                }}
              >
                <defs>
                  <pattern id="dots" width={24 * zoom} height={24 * zoom} patternUnits="userSpaceOnUse" x={pan.x % (24 * zoom)} y={pan.y % (24 * zoom)}>
                    <circle cx={12 * zoom} cy={12 * zoom} r="1" fill="rgba(100,80,160,.2)" />
                  </pattern>
                </defs>
                <rect width="100%" height="100%" fill="url(#dots)" className="canvas-bg" />
                <g transform={`translate(${pan.x},${pan.y}) scale(${zoom})`}>
                  {/* connections */}
                  {connections.map(([a, b]) => (
                    <Arrow key={`${a.id}-${b.id}`} from={a} to={b}
                      onDelete={() => deleteConnection(a.id)} />
                  ))}
                  {/* temp connection line while dragging */}
                  {connecting && (() => {
                    const fromNode = nodes.find(n => n.id === connecting.fromId);
                    if (!fromNode) return null;
                    const x1 = fromNode.x + NODE_W + PORT_R;
                    const y1 = fromNode.y + NODE_H / 2;
                    const dx = Math.abs(connecting.mx - x1);
                    const cx1 = x1 + Math.max(50, dx * 0.4);
                    const cx2 = connecting.mx - Math.max(50, dx * 0.4);
                    return (
                      <g>
                        <path d={`M${x1},${y1} C${cx1},${y1} ${cx2},${connecting.my} ${connecting.mx},${connecting.my}`}
                          fill="none" stroke={connectTarget ? "#60a5fa" : "#cccccc"} strokeWidth="2.5" strokeDasharray="8 4" />
                        <circle cx={connecting.mx} cy={connecting.my} r="7"
                          fill={connectTarget ? "#60a5fa" : "#888888"} opacity="0.9" />
                      </g>
                    );
                  })()}
                  {/* nodes */}
                  {nodes.map(n => (
                    <NodeCard key={n.id} node={n} selected={selected === n.id}
                      isConnectTarget={connectTarget === n.id}
                      onSelect={() => { if (!connecting) setSelected(n.id); }}
                      onMove={moveNode}
                      onAddAfter={addNodeAfter}
                      onStartConnect={startConnect}
                      onPlay={handleNodePlay}
                    />
                  ))}
                </g>
              </svg>

              {/* block palette (flutuante) */}
              {showPalette && <BlockPalette onAdd={addNodeFromSidebar} onClose={() => setShowPalette(false)} />}

              {/* zoom controls */}
              <div style={{ position: "absolute", bottom: 20, left: 16, display: "flex", flexDirection: "column", gap: 3, zIndex: 10 }}>
                {[{ l: "+", f: () => setZoom(z => Math.min(2, z + 0.1)) }, { l: "−", f: () => setZoom(z => Math.max(0.25, z - 0.1)) }, { l: "⟲", f: () => { setZoom(0.78); setPan({ x: 40, y: 60 }); } }].map(b => (
                  <button key={b.l} onClick={b.f} style={{ width: 34, height: 34, background: "#383838", border: "1px solid #555555", color: "#9a9a9a", borderRadius: 7, fontSize: 15, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>{b.l}</button>
                ))}
                <div style={{ fontSize: 10, color: "#999999", textAlign: "center", marginTop: 2 }}>{Math.round(zoom * 100)}%</div>
              </div>

              {/* hint */}
              <div style={{ position: "absolute", bottom: 20, right: selectedNode ? 400 : 16, background: "rgba(10,8,20,.85)", border: "1px solid #404040", borderRadius: 20, padding: "5px 14px", fontSize: 10, color: "#999999", zIndex: 10, pointerEvents: "none" }}>
                Clique para editar · + para inserir · Del para remover · Scroll para zoom
              </div>
            </div>

            {/* RIGHT PANEL */}
            {selectedNode && (() => {
              const prevNode = nodes.find(n => n.nextId === selectedNode.id);
              const suggestedQuestions = prevNode?.kind === "mentor_speak"
                ? ([prevNode.questionForNext || extractTaggedQuestion(prevNode.text ?? "")].filter(Boolean) as string[]).concat(extractQuestions(prevNode.text ?? "").filter(q => q !== (prevNode.questionForNext || extractTaggedQuestion(prevNode.text ?? ""))))
                : [];
              return (
                <RightPanel node={selectedNode} onChange={updateNode} onDelete={() => deleteNode(selectedNode.id)} onClose={() => setSelected(null)} onIaFalaGenerated={handleIaFalaGenerated} onGlobalBookToggle={useBook => setNodes(prev => prev.map(n => n.kind === "retomada" ? { ...n, useBook } : n))} suggestedQuestions={suggestedQuestions} />
              );
            })()}
          </div>
        )}
      </div>


      {/* ADD MENU popup */}
      {addMenu && <AddMenu screenPos={addMenu.screenPos} onPick={pickNodeKind} onClose={() => setAddMenu(null)} />}

      {/* JSON OVERLAY */}
      {showJson && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(8,6,15,.96)", zIndex: 300, display: "flex", flexDirection: "column", padding: 32, fontFamily: "inherit" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: "#eeeeee" }}>Flow JSON — {nodes.length} blocks</span>
            <button onClick={() => setShowJson(false)} style={{ background: "none", border: "none", color: "#9a9a9a", cursor: "pointer", fontSize: 22, lineHeight: 1 }}>✕</button>
          </div>
          <pre style={{ flex: 1, overflow: "auto", background: "#333333", border: "1px solid #404040", borderRadius: 12, padding: "18px 20px", fontSize: 11.5, color: "#aaaaaa", margin: 0 }}>
            {JSON.stringify(nodes, null, 2)}
          </pre>
        </div>
      )}

    </div>

      {showPreview && (
        <div style={{ width: "30vw", minWidth: 320, background: "#e8e4f2", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: "24px 16px", flexShrink: 0 }}>
          {/* phone frame em tamanho real (390×844) escalado para caber */}
          <div style={{ width: Math.round(390 * previewScale), height: Math.round(844 * previewScale), borderRadius: Math.round(54 * previewScale), background: "#2a2a2a", boxShadow: "0 0 0 10px #1a1830, 0 0 0 11px #2a2733, 0 30px 60px rgba(0,0,0,.35)", position: "relative", overflow: "hidden", flexShrink: 0 }}>
            {/* notch */}
            <div style={{ position: "absolute", top: Math.round(11 * previewScale), left: "50%", transform: "translateX(-50%)", width: Math.round(120 * previewScale), height: Math.round(33 * previewScale), borderRadius: 20, background: "#2a2a2a", zIndex: 10 }} />
            {/* iframe a 390px real, escalado */}
            <div style={{ width: 390, height: 844, transformOrigin: "0 0", transform: `scale(${previewScale})` }}>
              <iframe ref={iframeRef} key={previewKey} src="/" style={{ width: 390, height: 844, border: "none", display: "block" }} title="App Preview" />
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, width: Math.round(390 * previewScale) }}>
            <button onClick={() => setPreviewKey(k => k + 1)} style={{ flex: 1, background: "rgba(0,0,0,.1)", border: "none", color: "#eeeeee", borderRadius: 8, padding: "7px 0", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>↺ Reload</button>
            <button onClick={() => setShowPreview(false)} style={{ background: "rgba(0,0,0,.1)", border: "none", color: "#9a96b0", borderRadius: 8, padding: "7px 12px", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>✕</button>
          </div>
        </div>
      )}

    </div>
  );
}
