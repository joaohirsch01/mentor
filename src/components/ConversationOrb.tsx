"use client";

type OrbState = "idle" | "listening" | "speaking";

const SPEEDS: Record<OrbState, { drift: string; pulse: string; scale: string }> = {
  idle:      { drift: "7s",   pulse: "6s",   scale: "1.01" },
  listening: { drift: "3.2s", pulse: "2.8s", scale: "1.04" },
  speaking:  { drift: "1.6s", pulse: "1.3s", scale: "1.07" },
};

export function ConversationOrb({
  size = 280,
  state = "idle",
}: {
  size?: number;
  state?: OrbState;
}) {
  const { drift, pulse, scale } = SPEEDS[state];
  const paused = state === "idle" ? "paused" : "running";

  const blob = (
    style: React.CSSProperties,
    animName: string,
    delay = "0s",
  ) => (
    <div
      style={{
        position: "absolute",
        borderRadius: "50%",
        animationName: animName,
        animationDuration: drift,
        animationTimingFunction: "ease-in-out",
        animationIterationCount: "infinite",
        animationDirection: "alternate",
        animationPlayState: paused,
        animationDelay: delay,
        ...style,
      }}
    />
  );

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        position: "relative",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      {/* ── base ── */}
      <div style={{
        position: "absolute", inset: 0,
        background:
          "radial-gradient(circle at 42% 38%, #f2a4c6 0%, #c8aaec 38%, #eab464 78%, #f0c88a 100%)",
      }} />

      {/* ── blobs ── */}
      {blob({
        width: "85%", height: "76%", top: "-4%", left: "-8%",
        background: "radial-gradient(circle, rgba(188,148,236,0.78) 0%, transparent 68%)",
        filter: "blur(32px)",
      }, "orbA")}

      {blob({
        width: "78%", height: "74%", top: "18%", left: "12%",
        background: "radial-gradient(circle, rgba(246,148,188,0.72) 0%, transparent 64%)",
        filter: "blur(34px)",
      }, "orbB", "0.3s")}

      {blob({
        width: "68%", height: "62%", bottom: "0%", right: "-2%",
        background: "radial-gradient(circle, rgba(234,172,78,0.68) 0%, transparent 68%)",
        filter: "blur(28px)",
      }, "orbC", "0.6s")}

      {blob({
        width: "52%", height: "48%", top: "8%", right: "4%",
        background: "radial-gradient(circle, rgba(248,124,170,0.52) 0%, transparent 68%)",
        filter: "blur(22px)",
      }, "orbD", "0.15s")}

      {blob({
        width: "42%", height: "40%", bottom: "14%", left: "8%",
        background: "radial-gradient(circle, rgba(178,136,228,0.48) 0%, transparent 68%)",
        filter: "blur(18px)",
      }, "orbE", "0.45s")}

      {blob({
        width: "34%", height: "32%", top: "30%", left: "28%",
        background: "radial-gradient(circle, rgba(255,210,230,0.38) 0%, transparent 70%)",
        filter: "blur(14px)",
      }, "orbF", "0.2s")}

      {/* ── highlight (top-left) ── */}
      <div style={{
        position: "absolute",
        width: "60%", height: "55%",
        top: "-8%", left: "-8%",
        borderRadius: "50%",
        background: "radial-gradient(circle, rgba(255,248,255,0.42) 0%, transparent 62%)",
        filter: "blur(20px)",
      }} />

      {/* ── shading (3-D depth, bottom-right) ── */}
      <div style={{
        position: "absolute", inset: 0,
        background:
          "radial-gradient(circle at 72% 78%, rgba(90,20,50,0.22) 0%, transparent 55%)",
      }} />

      {/* ── rim darkening ── */}
      <div style={{
        position: "absolute", inset: 0,
        background:
          "radial-gradient(circle at 50% 50%, transparent 58%, rgba(60,10,40,0.28) 100%)",
      }} />

      {/* ── grain ── */}
      <svg
        style={{
          position: "absolute", inset: 0,
          width: "100%", height: "100%",
          mixBlendMode: "overlay",
          opacity: 0.45,
        }}
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id="orb-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.78"
            numOctaves="4"
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter="url(#orb-grain)" />
      </svg>

      {/* ── pulse wrapper ── */}
      <div
        style={{
          position: "absolute", inset: 0,
          animation: `orbPulse ${pulse} ease-in-out infinite`,
          animationPlayState: paused,
          ["--s" as string]: scale,
        }}
      />

      <style>{`
        @keyframes orbA {
          from { transform: translate(0px,   0px)  scale(1);    }
          to   { transform: translate(14px, -16px) scale(1.11); }
        }
        @keyframes orbB {
          from { transform: translate(0px,  0px)  scale(1);    }
          to   { transform: translate(-16px, 12px) scale(1.09); }
        }
        @keyframes orbC {
          from { transform: translate(0px,  0px) scale(1);    }
          to   { transform: translate(12px, 10px) scale(1.13); }
        }
        @keyframes orbD {
          from { transform: translate(0px,   0px)  scale(1);    }
          to   { transform: translate(-10px, -14px) scale(1.08); }
        }
        @keyframes orbE {
          from { transform: translate(0px, 0px)  scale(1);    }
          to   { transform: translate(16px, -8px) scale(1.10); }
        }
        @keyframes orbF {
          from { transform: translate(0px, 0px) scale(1);    }
          to   { transform: translate(-8px, 14px) scale(1.14); }
        }
        @keyframes orbPulse {
          0%, 100% { transform: scale(1); }
          50%       { transform: scale(var(--s, 1.04)); }
        }
      `}</style>
    </div>
  );
}
