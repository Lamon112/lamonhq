/**
 * Daniel mobile call trigger page.
 * URL: https://lamon-hq.vercel.app/d?s=lamon-daniel-2026
 *
 * Mobile flow:
 * 1. Save to iPhone home screen (Safari -> Share -> Add to Home Screen)
 * 2. Tap icon -> tap preset (Tata / Test) ili upisi broj -> POZOVI
 * 3. Daniel zove za 1-2 sec
 *
 * Secret stays in URL bar (saved with the bookmark) so the page is
 * effectively a one-tap shortcut for Leonardo.
 */

"use client";

import { useState, useEffect } from "react";

type Preset = { label: string; number: string };

const PRESETS_KEY = "daniel_presets";
const DEFAULT_PRESETS: Preset[] = [
  { label: "Test sebi", number: "+385953870881" },
];

export default function DanielPage() {
  const [secret, setSecret] = useState<string>("");
  const [number, setNumber] = useState("+385");
  const [clinic, setClinic] = useState("generic");
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [presets, setPresets] = useState<Preset[]>(DEFAULT_PRESETS);
  const [newLabel, setNewLabel] = useState("");
  const [newNumber, setNewNumber] = useState("+385");

  useEffect(() => {
    const url = new URL(window.location.href);
    const s = url.searchParams.get("s") ?? url.searchParams.get("secret") ?? "";
    setSecret(s);
    const saved = localStorage.getItem(PRESETS_KEY);
    if (saved) {
      try {
        setPresets(JSON.parse(saved));
      } catch {
        /* ignore */
      }
    }
  }, []);

  function persistPresets(next: Preset[]) {
    setPresets(next);
    localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
  }

  async function call(to: string) {
    if (!secret) {
      setStatus("Nema secreta u URL-u. Otvori /d?s=...");
      return;
    }
    setBusy(true);
    setStatus(`Pozivam ${to}...`);
    try {
      const res = await fetch(`/api/daniel-call?secret=${encodeURIComponent(secret)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, clinic, secret }),
      });
      const data = await res.json();
      if (data.ok) {
        setStatus(`Daniel zove ${data.to}. Conversation ${data.conversation_id?.slice(0, 8) ?? "?"}...`);
      } else {
        setStatus(`Greska: ${data.error ?? JSON.stringify(data.raw)}`);
      }
    } catch (e: unknown) {
      setStatus(`Network greska: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  }

  function addPreset() {
    if (!newLabel.trim() || !newNumber.trim()) return;
    persistPresets([...presets, { label: newLabel.trim(), number: newNumber.trim() }]);
    setNewLabel("");
    setNewNumber("+385");
  }

  function removePreset(idx: number) {
    persistPresets(presets.filter((_, i) => i !== idx));
  }

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <h1 style={styles.title}>Daniel</h1>
        <p style={styles.subtitle}>AI cold caller za klinike</p>

        <div style={styles.section}>
          <label style={styles.label}>Kontekst klinike</label>
          <select
            value={clinic}
            onChange={(e) => setClinic(e.target.value)}
            style={styles.select}
            disabled={busy}
          >
            <option value="generic">Generic (bez konteksta)</option>
            <option value="treedent">TreeDent (Varazdin)</option>
            <option value="adent">A-Dent (Vodnjan)</option>
            <option value="trogrlic">Trogrlic (Split)</option>
            <option value="smiledesign">Smile Design (Osijek)</option>
            <option value="sladovic">Sladovic (Zadar)</option>
          </select>
        </div>

        {presets.length > 0 && (
          <div style={styles.section}>
            <label style={styles.label}>Brzi pozivi</label>
            {presets.map((p, idx) => (
              <div key={`${p.label}-${idx}`} style={styles.presetRow}>
                <button
                  onClick={() => call(p.number)}
                  disabled={busy}
                  style={{ ...styles.bigButton, flex: 1 }}
                >
                  Pozovi {p.label}
                  <span style={styles.presetNumber}>{p.number}</span>
                </button>
                <button
                  onClick={() => removePreset(idx)}
                  style={styles.removeBtn}
                  aria-label="Obrisi"
                >
                  X
                </button>
              </div>
            ))}
          </div>
        )}

        <div style={styles.section}>
          <label style={styles.label}>Ili upisi broj</label>
          <input
            type="tel"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="+385953870881"
            style={styles.input}
            disabled={busy}
          />
          <button
            onClick={() => call(number)}
            disabled={busy || !number || number === "+385"}
            style={styles.bigButton}
          >
            {busy ? "Cekam..." : "POZOVI"}
          </button>
        </div>

        <div style={styles.section}>
          <details>
            <summary style={styles.summary}>Dodaj preset</summary>
            <div style={{ marginTop: 12 }}>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Label (npr. Tata)"
                style={styles.input}
              />
              <input
                type="tel"
                value={newNumber}
                onChange={(e) => setNewNumber(e.target.value)}
                placeholder="+385XXXXXXXX"
                style={styles.input}
              />
              <button onClick={addPreset} style={styles.smallButton}>
                Spremi preset
              </button>
            </div>
          </details>
        </div>

        {status && <div style={styles.status}>{status}</div>}

        <div style={styles.footer}>
          <div>Secret: {secret ? "ok" : "MISSING"}</div>
          <div>Stat: elevenlabs.io/app/conversational-ai/history</div>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    backgroundColor: "#0a0a0a",
    color: "#f0f0f0",
    fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    padding: "env(safe-area-inset-top) 16px env(safe-area-inset-bottom)",
    boxSizing: "border-box",
  },
  container: {
    maxWidth: 480,
    margin: "0 auto",
    paddingTop: 32,
  },
  title: {
    fontSize: 48,
    fontWeight: 700,
    margin: 0,
    letterSpacing: -1,
  },
  subtitle: {
    color: "#888",
    marginTop: 4,
    marginBottom: 32,
    fontSize: 15,
  },
  section: {
    marginBottom: 24,
  },
  label: {
    display: "block",
    fontSize: 13,
    color: "#aaa",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  select: {
    width: "100%",
    padding: "14px 16px",
    fontSize: 16,
    backgroundColor: "#1a1a1a",
    color: "#fff",
    border: "1px solid #333",
    borderRadius: 12,
  },
  input: {
    width: "100%",
    padding: "14px 16px",
    fontSize: 18,
    backgroundColor: "#1a1a1a",
    color: "#fff",
    border: "1px solid #333",
    borderRadius: 12,
    marginBottom: 12,
    boxSizing: "border-box",
  },
  bigButton: {
    width: "100%",
    padding: "20px",
    fontSize: 18,
    fontWeight: 600,
    backgroundColor: "#0066ff",
    color: "#fff",
    border: "none",
    borderRadius: 12,
    cursor: "pointer",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 4,
  },
  smallButton: {
    width: "100%",
    padding: "12px",
    fontSize: 14,
    backgroundColor: "#333",
    color: "#fff",
    border: "none",
    borderRadius: 8,
    cursor: "pointer",
  },
  presetRow: {
    display: "flex",
    gap: 8,
    marginBottom: 10,
  },
  presetNumber: {
    fontSize: 13,
    fontWeight: 400,
    opacity: 0.85,
  },
  removeBtn: {
    width: 44,
    backgroundColor: "#2a1a1a",
    color: "#ff6666",
    border: "1px solid #443",
    borderRadius: 10,
    cursor: "pointer",
    fontSize: 14,
  },
  summary: {
    color: "#888",
    fontSize: 14,
    cursor: "pointer",
  },
  status: {
    padding: 16,
    backgroundColor: "#1a2a1a",
    color: "#9fdb9f",
    borderRadius: 12,
    marginTop: 12,
    fontSize: 14,
    lineHeight: 1.4,
  },
  footer: {
    marginTop: 48,
    fontSize: 11,
    color: "#555",
    textAlign: "center",
    lineHeight: 1.6,
  },
};
