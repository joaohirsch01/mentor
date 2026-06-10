"use client";
import { useState } from "react";
import { ConversationOrb } from "@/components/ConversationOrb";

export default function OrbTest() {
  const [state, setState] = useState<"idle" | "listening" | "speaking">("idle");

  return (
    <div style={{
      minHeight: "100vh",
      background: "#f5f0ff",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: 48,
      fontFamily: "system-ui, sans-serif",
    }}>
      <ConversationOrb size={280} state={state} />

      <div style={{ display: "flex", gap: 12 }}>
        {(["idle", "listening", "speaking"] as const).map(s => (
          <button
            key={s}
            onClick={() => setState(s)}
            style={{
              padding: "10px 22px",
              borderRadius: 99,
              border: "none",
              fontWeight: 600,
              fontSize: 14,
              cursor: "pointer",
              background: state === s ? "#7c3aed" : "#e5e0f5",
              color: state === s ? "#fff" : "#6b21a8",
              transition: "all .15s",
            }}
          >
            {s}
          </button>
        ))}
      </div>

      <p style={{ fontSize: 13, color: "#9c8ab0", margin: 0 }}>
        estado atual: <strong>{state}</strong>
      </p>
    </div>
  );
}
