/**
 * Haroon AI DM Setter demo page.
 *
 * Built by Lamon Agencija (02.06.2026) as proof-of-concept
 * for Haroon Khan white-label partnership pitch.
 *
 * Shows: Instagram-style DM chat with cloned Haroon persona
 * trained on his "Quit 9-5 + AI agency $30K/mo" B2C offer.
 *
 * Live URL: lamon-hq.vercel.app/haroon-demo
 */

"use client";

import { useState, useEffect, useRef } from "react";

type Message = { role: "user" | "assistant"; content: string };

const OPENING_MESSAGE: Message = {
  role: "assistant",
  content:
    "yo, what's up? I'm Haroon's AI clone — here to chat about ditching your 9-5 and starting your own AI agency that hits $30K/mo. what's your current situation, bro?",
};

export default function HaroonDemoPage() {
  const [messages, setMessages] = useState<Message[]>([OPENING_MESSAGE]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;

    const userMsg: Message = { role: "user", content: text };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/haroon-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages.slice(1) }), // skip opener for context
      });
      const data = await res.json();
      if (data.ok) {
        setMessages([...newMessages, { role: "assistant", content: data.message }]);
      } else {
        setMessages([
          ...newMessages,
          { role: "assistant", content: `[error: ${data.error}]` },
        ]);
      }
    } catch (e: unknown) {
      setMessages([
        ...newMessages,
        {
          role: "assistant",
          content: `[network error: ${e instanceof Error ? e.message : String(e)}]`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div style={styles.page}>
      <div style={styles.phone}>
        {/* IG-style header */}
        <div style={styles.header}>
          <div style={styles.avatar}>HK</div>
          <div>
            <div style={styles.name}>
              HAROON KHAN <span style={styles.verified}>✓</span>
            </div>
            <div style={styles.handle}>haroonkhaans · AI Clone</div>
          </div>
        </div>

        {/* Messages */}
        <div style={styles.messagesContainer}>
          {messages.map((m, i) => (
            <div
              key={i}
              style={{
                ...styles.messageRow,
                justifyContent: m.role === "user" ? "flex-end" : "flex-start",
              }}
            >
              {m.role === "assistant" && <div style={styles.miniAvatar}>HK</div>}
              <div
                style={{
                  ...styles.bubble,
                  ...(m.role === "user" ? styles.bubbleUser : styles.bubbleHaroon),
                }}
              >
                {m.content}
              </div>
            </div>
          ))}
          {busy && (
            <div style={{ ...styles.messageRow, justifyContent: "flex-start" }}>
              <div style={styles.miniAvatar}>HK</div>
              <div style={{ ...styles.bubble, ...styles.bubbleHaroon }}>
                <span style={styles.typing}>typing</span>
                <span style={styles.dots}>...</span>
              </div>
            </div>
          )}
          <div ref={scrollRef} />
        </div>

        {/* Input */}
        <div style={styles.inputContainer}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKey}
            placeholder="Message Haroon's AI..."
            style={styles.input}
            disabled={busy}
          />
          <button
            onClick={send}
            disabled={busy || !input.trim()}
            style={{
              ...styles.sendBtn,
              opacity: busy || !input.trim() ? 0.4 : 1,
            }}
          >
            Send
          </button>
        </div>

        {/* Footer */}
        <div style={styles.footer}>
          AI Clone Demo · Built by{" "}
          <a
            href="https://lamon.io"
            style={{ color: "#0095f6", textDecoration: "none" }}
          >
            Lamon Agencija
          </a>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    backgroundColor: "#000",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
    fontFamily:
      "-apple-system, BlinkMacSystemFont, system-ui, 'Segoe UI', Roboto, sans-serif",
  },
  phone: {
    width: "100%",
    maxWidth: 420,
    height: "calc(100vh - 32px)",
    maxHeight: 840,
    backgroundColor: "#000",
    border: "1px solid #262626",
    borderRadius: 12,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "12px 16px",
    borderBottom: "1px solid #262626",
    backgroundColor: "#000",
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: "50%",
    background: "linear-gradient(135deg, #f58529, #dd2a7b, #8134af)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "white",
    fontSize: 14,
    fontWeight: 700,
  },
  name: {
    color: "#fff",
    fontSize: 14,
    fontWeight: 700,
    display: "flex",
    alignItems: "center",
    gap: 4,
  },
  verified: {
    color: "#0095f6",
    fontSize: 13,
  },
  handle: {
    color: "#a8a8a8",
    fontSize: 11,
    marginTop: 1,
  },
  messagesContainer: {
    flex: 1,
    overflowY: "auto",
    padding: "16px 12px",
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  messageRow: {
    display: "flex",
    alignItems: "flex-end",
    gap: 6,
    width: "100%",
  },
  miniAvatar: {
    width: 24,
    height: 24,
    borderRadius: "50%",
    background: "linear-gradient(135deg, #f58529, #dd2a7b, #8134af)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "white",
    fontSize: 10,
    fontWeight: 700,
    flexShrink: 0,
  },
  bubble: {
    maxWidth: "75%",
    padding: "8px 12px",
    borderRadius: 18,
    fontSize: 14,
    lineHeight: 1.4,
    wordWrap: "break-word",
    whiteSpace: "pre-wrap",
  },
  bubbleUser: {
    backgroundColor: "#3797f0",
    color: "#fff",
    borderBottomRightRadius: 4,
  },
  bubbleHaroon: {
    backgroundColor: "#262626",
    color: "#fff",
    borderBottomLeftRadius: 4,
  },
  typing: {
    fontSize: 12,
    color: "#a8a8a8",
  },
  dots: {
    fontSize: 18,
    color: "#a8a8a8",
    marginLeft: 4,
    letterSpacing: 2,
  },
  inputContainer: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "10px 12px",
    borderTop: "1px solid #262626",
  },
  input: {
    flex: 1,
    backgroundColor: "#262626",
    border: "none",
    color: "#fff",
    borderRadius: 20,
    padding: "10px 14px",
    fontSize: 14,
    outline: "none",
  },
  sendBtn: {
    background: "none",
    border: "none",
    color: "#0095f6",
    fontWeight: 700,
    fontSize: 14,
    cursor: "pointer",
    padding: "4px 8px",
  },
  footer: {
    padding: "8px 12px",
    fontSize: 10,
    color: "#666",
    textAlign: "center",
    borderTop: "1px solid #262626",
  },
};
