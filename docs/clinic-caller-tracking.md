# Clinic Caller — cold-call skripta + tracking (v2, 2026-05-23)

Pivot na **Haroon 60–90s model**: cilj poziva NIJE prodaja, nego **poslati besplatan
Riva demo** i (ako ih zanima) dogovoriti 15 min. Skripta + tracking ispod.

---

## 1. Skripta (živi u kodu, ne ovdje)

Izvor istine = `src/lib/vapi.ts → buildClinicAssistantConfig()`.
Struktura (60–90s, gradi znatiželju, NE prodaje):

1. **PROBLEM** — privatne klinike gube pokoji poziv (pauze, popodne, vikend) = pacijent ode konkurenciji.
2. **HIGH-TICKET** — najviše boli kad pobjegne implantat / cijela vilica.
3. **RJEŠENJE = DEMO** — "složila sam AI recepcionarku za {clinic} koja hvata baš te pozive; besplatno za probati, mogu poslati kratki demo na hrvatskom."
4. **MEKA CTA** — "Kamo da pošaljem — WhatsApp ili mail? Ako se svidi, 15 min da pokažem ugradnju."

Pravila (baked in): NIKAD cijena na pozivu · NIKAD submissive jezik · gatekeeper → traži
decision makera + callback · voicemail → strukturirana poruka (≤40s) · "ne zanima" →
prihvati + pitaj 1 razlog (learning loop) + zatvori pristojno · HR/SR/BS, peer-level tempo.

---

## 2. Što mjerimo i ZAŠTO

Stari schema (0025/0028) imao je samo grubi `outcome`. Novi flow proizvodi 4 stvari koje
prije nismo hvatali — sve idu u `0036_clinic_caller_tracking.sql`:

| Polje | Tip | Čemu služi |
|---|---|---|
| `decision_maker_reached` | bool | Razlikuje "pričali s vlasnikom" od "zapeli na recepciji". Gatekeeper-rate = ključna metrika. |
| `demo_offered` / `demo_sent` | bool | Glavni KPI ovog modela. Demo = jedini pravi mikro-konverzija prije poziva. |
| `demo_channel` | whatsapp/email/sms | Kamo poslati + koji kanal najbolje konvertira. |
| `objection_reason` | enum (8) | Learning loop. Agregiraj → vidiš gdje skripta puca (npr. 40% `price` → preranо spominjemo vrijednost). |
| `sentiment` | pos/neu/neg | Prioritizacija follow-upa + brza QA zdravlja skripte. |
| `callback_requested_at` | ts | Točan re-schedule umjesto fiksnog +24h. |

`objection_reason` enum: `price · has_solution · no_need · no_time · not_decision_maker ·
trust · gdpr · bad_timing · other`.

---

## 3. Kako se puni (data flow)

```
Vapi poziv završi
  → end-of-call-report webhook (POST /api/webhooks/vapi)
      ├─ endedReason            → outcome (booked/voicemail/...)   [postojeće]
      └─ analysis.structuredData → 6 strukturiranih polja          [NOVO]
            ↑ generira ih assistant.analysisPlan.structuredDataPlan
              (definiran u buildClinicAssistantConfig)
  → upsert clinic_call_attempts (per-attempt)
  → rollup na clinic_call_queue (zadnji poziv pobjeđuje)
  → Jarvis Telegram notif: BOOKED 🔥 / DEMO 📩 / not_interested ❌
```

Sve je **best-effort + validirano protiv DB CHECK enuma** (`extractStructured()` u
`route.ts`) → model ne može ubaci junk koji ruši insert. Polja su nullable → siguran
no-op na starim redovima.

---

## 4. Funnel koji sad možemo izračunati

```
pozvano → spojeno → decision_maker_reached → demo_sent → 15min booked → klijent
```

Korisni queryji (kad UI panel dođe):
- **Demo rate** = `demo_sent / decision_maker_reached`
- **Top objekcije** = `GROUP BY objection_reason` (sortirano) → prioritet za doradu skripte
- **Kanal split** = `GROUP BY demo_channel`
- **Sentiment trend** = dnevni `negative %` kao alarm da skripta puca

Indeksi za ovo su u 0036 (`idx_cca_demo_sent`, `idx_cca_objection`, `idx_ccq_demo_sent`).

---

## 5. Status izvršenja

- [x] Skripta prepisana na Haroon 60–90s (`vapi.ts`)
- [x] `analysisPlan` dodan na assistant config (emitira strukturirana polja)
- [x] Migracija `0036` (additivna, nullable)
- [x] Webhook persistira + rollup + DEMO notif
- [ ] **Dormant**: caller se ne pali dok nema `VAPI_API_KEY` + phoneNumberId u env
      (human-caller pivot, 0028). Sve gore je spremno za dan kad se upali.
- [ ] UI panel s funnelom (Outreach Lab) — kad bude potrebno.
