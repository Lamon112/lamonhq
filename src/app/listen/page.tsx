/**
 * Live listen-along page for Daniel cold calls.
 *
 * Mobile-first chat UI showing live transcript of Daniel <-> receptionist
 * conversation. Polls /api/listen every 1.5s for updates. Audio player
 * appears when call ends.
 *
 * URL: /listen?conv=CONVERSATION_ID&s=lamon-daniel-2026
 */

"use client";

import { useState, useEffect, useRef, useCallback } from "react";

type Turn = { role: "agent" | "user"; message: string; t: number };
type ListenState = {
  ok: boolean;
  status: string;
  duration: number;
  transcript: Turn[];
  hasAudio: boolean;
  audioUrl: string | null;
  termination: string | null;
};

export default function ListenPage() {
  const [conv, setConv] = useState<string>("");
  const [secret, setSecret] = useState<string>("");
  const [state, setState] = useState<ListenState | null>(null);
  const [error, setError] = useState<string>("");
  const [polling, setPolling] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    setConv(url.searchParams.get("conv") ?? "");
    setSecret(
      url.searchParams.get("s") ??
        url.searchParams.get("secret") ??
        "lamon-daniel-2026"
    );
  }, []);

  const fetchState = useCallback(async () => {
    if (!conv || !secret) return;
    try {
      const res = await fetch(
        `/api/listen?conv=${encodeURIComponent(conv)}&secret=${encodeURIComponent(secret)}`
      );
      const data = (await res.json()) as ListenState;
      if (!data.ok) {
        setError((data as unknown as { error: string }).error ?? "Error");
      } else {
        setState(data);
        setError("");
        if (data.status === "done" || data.status === "failed") {
          setPolling(false);
        }
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [conv, secret]);

  useEffect(() => {
    if (!polling) return;
    fetchState();
    const interval = setInterval(fetchState, 1500);
    return () => clearInterval(interval);
  }, [polling, fetchState]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [state?.transcript.length]);

  if (!conv) {
    return (
      <div style={styles.page}>
        <div style={styles.container}>
          <h1 style={styles.title}>Daniel Listen</h1>
          <p style={styles.subtitle}>
            Missing ?conv=ID parameter. Get conversation ID from call_clinic
            output.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <div>
            <div style={styles.title}>Daniel Live</div>
            <div style={styles.subtitle}>
              {state?.status === "in-progress" && (
                <span style={styles.live}>
                  <span style={styles.dot}>●</span> LIVE · {state.duration}s
                </span>
              )}
              {state?.status === "done" && (
                <span style={styles.ended}>
                  ✓ Završen · {state.duration}s · {state.termination}
                </span>
              )}
              {!state && <span>Loading…</span>}
              {error && <span style={styles.err}>Error: {error}</span>}
            </div>
          </div>
          {state?.hasAudio && state.audioUrl && (
            <audio
              controls
              src={state.audioUrl}
              style={styles.audio}
              preload="metadata"
            />
          )}
        </div>

        {/* Transcript */}
        <div style={styles.transcript}>
          {state?.transcript.length === 0 && (
            <div style={styles.empty}>Čekam prvu liniju razgovora…</div>
          )}
          {state?.transcript.map((t, i) => (
            <div
              key={i}
              style={{
                ...styles.row,
                justifyContent: t.role === "agent" ? "flex-start" : "flex-end",
              }}
            >
              {t.role === "agent" && <div style={styles.avatarDaniel}>D</div>}
              <div
                style={{
                  ...styles.bubble,
                  ...(t.role === "agent"
                    ? styles.bubbleDaniel
                    : styles.bubbleUser),
                }}
              >
                <div style={styles.bubbleLabel}>
                  {t.role === "agent" ? "Daniel" : "Recepcionarka"} · {t.t}s
                </div>
                <div>{t.message}</div>
              </div>
              {t.role === "user" && <div style={styles.avatarUser}>R</div>}
            </div>
          ))}
          <div ref={scrollRef} />
        </div>

        {/* Footer controls */}
        <div style={styles.footer}>
          <button
            onClick={() => {
              setPolling(true);
              fetchState();
            }}
            style={styles.btn}
          >
            {polling ? "Auto-refresh ON" : "Refresh"}
          </button>
          <span style={styles.cid}>conv: {conv.slice(0, 16)}…</span>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    backgroundColor: "#000",
    color: "#fff",
    fontFamily:
      "-apple-system, BlinkMacSystemFont, system-ui, 'Segoe UI', Roboto, sans-serif",
    padding: "env(safe-area-inset-top) 0 env(safe-area-inset-bottom)",
  },
  container: {
    maxWidth: 720,
    margin: "0 auto",
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
  },
  header: {
    padding: "16px 20px",
    borderBottom: "1px solid #262626",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: 700,
    margin: 0,
  },
  subtitle: {
    fontSize: 13,
    color: "#a8a8a8",
    marginTop: 4,
  },
  live: {
    color: "#22c55e",
    fontWeight: 600,
  },
  dot: {
    color: "#ef4444",
    marginRight: 4,
    animation: "pulse 1s infinite",
  },
  ended: {
    color: "#888",
  },
  err: {
    color: "#ef4444",
  },
  audio: {
    width: "100%",
    maxWidth: 320,
  },
  transcript: {
    flex: 1,
    padding: "16px 12px",
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  empty: {
    color: "#666",
    textAlign: "center",
    padding: 40,
  },
  row: {
    display: "flex",
    gap: 8,
    alignItems: "flex-end",
  },
  avatarDaniel: {
    width: 32,
    height: 32,
    borderRadius: "50%",
    backgroundColor: "#0066ff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 700,
    fontSize: 14,
    flexShrink: 0,
  },
  avatarUser: {
    width: 32,
    height: 32,
    borderRadius: "50%",
    backgroundColor: "#262626",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 700,
    fontSize: 14,
    flexShrink: 0,
  },
  bubble: {
    maxWidth: "78%",
    padding: "10px 14px",
    borderRadius: 16,
    fontSize: 15,
    lineHeight: 1.4,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
  },
  bubbleDaniel: {
    backgroundColor: "#0066ff",
    color: "#fff",
    borderBottomLeftRadius: 4,
  },
  bubbleUser: {
    backgroundColor: "#262626",
    color: "#fff",
    borderBottomRightRadius: 4,
  },
  bubbleLabel: {
    fontSize: 10,
    opacity: 0.7,
    marginBottom: 2,
    fontWeight: 600,
  },
  footer: {
    padding: "12px 20px",
    borderTop: "1px solid #262626",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: 12,
    color: "#888",
  },
  btn: {
    backgroundColor: "#262626",
    color: "#fff",
    border: "none",
    padding: "8px 14px",
    borderRadius: 8,
    fontSize: 13,
    cursor: "pointer",
  },
  cid: {
    fontFamily: "monospace",
  },
};
