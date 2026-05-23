# Riva — demo skripta + go-live gap lista (2026-05-23)

Prati `riva-voice-mvp-setup.md` (build guide). Ovo je: (1) gdje je Riva STVARNO sad,
(2) gotova **demo skripta** koju cold-call obeća ("besplatan demo na hrvatskom"),
(3) **što fali da Riva bude živa** (prioritizirano).

---

## 1. Stanje (iskreno)

Riva trenutno **NIJE runtime**. Postoji kao:
- **System prompt** u `riva-voice-mvp-setup.md` (ažuriran 2026-05-23: after-hours framing +
  premium gatekeeper / high-ticket filter + GDPR privola).
- **UI mock** u Lamon HQ.
- Vapi assistant **nije provisioniran** (nema `VAPI_API_KEY` + broja u env).

Posljedica: cold-call (`vapi.ts`) obeća demo, a demo asset **ne postoji**. Najbrži put
do "demoa" NIJE pun Vapi telefon — nego **snimljeni sample call (MP3/video)** koji šalješ
na WhatsApp/mail. To je P0 ispod.

---

## 2. DEMO SKRIPTA (sample call koji šalješ prospektu)

Cilj: u <60s pokazati "wow" — Riva hvata poziv koji bi inače otišao u prazno, prepoznaje
high-ticket pacijenta, dogovara termin, traži privolu, zvuči kao prava osoba. {KLINIKA} =
zamijeni imenom prospektove klinike pri personalizaciji (ili ostavi neutralno).

### DEMO A — after-hours implantat (glavni, ~50s) ⭐

> **[zvoni · 21:40, klinika zatvorena]**
>
> **RIVA:** Dobar dan, {KLINIKA}, Riva na vezi. Kako vam mogu pomoći?
>
> **PACIJENT:** Dobra večer… zovem malo kasno, vidim da ste zatvoreni. Zanima me ugradnja implantata, razmišljam već neko vrijeme.
>
> **RIVA:** Drago mi je da ste nazvali — tu sam i izvan radnog vremena baš da nam ovakav poziv ne promakne. Implantati su nešto što naš specijalist planira na zasebnoj, detaljnoj konzultaciji, pa ću vam odmah rezervirati prioritetni termin. Smijem li zabilježiti vaše ime i broj da dogovorimo? 
>
> **PACIJENT:** Naravno. Ivan Horvat, 091 234 5678.
>
> **RIVA:** Hvala, gospodine Horvat. Bilježim vas za konzultaciju za implantat. Odgovara li vam početak idućeg tjedna, prijepodne ili poslijepodne?
>
> **PACIJENT:** Poslijepodne mi je bolje.
>
> **RIVA:** Odlično. Stavljam vas za utorak poslijepodne, a recepcija će vas sutra nazvati na 091 234 5678 da potvrdimo točan sat. Je li to u redu?
>
> **PACIJENT:** Je, super. Hvala vam.
>
> **RIVA:** Hvala vama, gospodine Horvat. Vidimo se uskoro — ugodna večer.

**Što demo dokazuje:** javlja se 0–24 · prepoznaje high-ticket (implantat → prioritet) ·
prirodan HR · GDPR privola · čisto zatvaranje termina · pacijent koji bi inače nazvao
konkurenciju ostaje kod tebe.

### DEMO B — pauza / rutina (kratki, ~30s)

> **[zvoni · 13:15, recepcija na pauzi]**
>
> **RIVA:** Dobar dan, {KLINIKA}, Riva na vezi. Kako vam mogu pomoći?
>
> **PACIJENTICA:** Bok, htjela bih naručiti čišćenje zubi.
>
> **RIVA:** Naravno, to vam rado dogovorim. Jeste li već naša pacijentica ili dolazite prvi put?
>
> **PACIJENTICA:** Prvi put.
>
> **RIVA:** Super. Smijem li vaše ime i broj, pa vas bilježim za higijenu i recepcija potvrdi termin?
>
> **PACIJENTICA:** Ana Kovač, 098 765 4321.
>
> **RIVA:** Hvala, gospođo Kovač. Bilježim vas za čišćenje; javimo se danas s točnim terminom. Ugodan dan!

**Što dokazuje:** ni pauza ne znači izgubljen pacijent · brza kvalifikacija (novi/postojeći)
· bez izmišljanja konkretnog termina (recepcija potvrđuje).

---

## 3. Kako napraviti audio demo (spremno na tvoj "da")

NE generiram audio bez tvog odobrenja skripte (HR TTS zna zafalit na kratkim klipovima —
ranije "vjeverica"). Kad potvrdiš tekst, opcije:

- **Opcija 1 (najbrže, najbolje):** ti odglumiš PACIJENTA (tvoj glas), Riva = ElevenLabs
  HR ženski glas (`ELEVENLABS_HR_VOICE_ID`), pa spojim u dijalog. Ljudski pacijent =
  uvjerljiviji demo.
- **Opcija 2:** oba glasa ElevenLabs (Riva ženski + pacijent drugi glas). Brzo, ali oba AI.
- **Format za slanje:** MP3 (WhatsApp/mail) + opcionalno 9:16 video s titlovima i
  "RIVA · AI recepcionarka · javlja se 0–24" overlay (za IG/landing).

Kad kažeš koju opciju → generiram (ElevenLabs MCP, ~par kr).

---

## 4. GO-LIVE GAP LISTA (da Riva bude ŽIVA, ne samo demo)

Pozicija = after-hours / propušteni pozivi wedge (najlakši "da"). Prioriteti:

### P0 — bez ovoga nema ničega
- [ ] **Vapi provisioning**: `VAPI_API_KEY` + outbound/inbound broj u env (`vapi.ts` već čita key).
- [ ] **Demo asset** (gornja skripta → MP3/video) — da cold-call ima što poslati. Ne treba
      živi telefon za ovo.
- [ ] **Inbound routing kod prvog klijenta**: njihov broj → **call-forward na zauzeto / no-answer / izvan radnog vremena** prema Vapi broju. (NE port glavnog broja na startu — samo conditional forwarding; puno manji rizik, klinika ne mijenja ništa primarno.)

### P1 — da "bilježim vas" postane STVARNA rezervacija
- [ ] **Booking tool** (Vapi function/tool) → webhook koji zapisuje termin u
      Calendly/Google Calendar klinike. Bez ovoga Riva samo obećava callback (ok za demo,
      ne za scale).
- [ ] **Perzistencija poziva**: inbound webhook handler (analogno
      `/api/webhooks/vapi` koji već imamo za outbound) → sprema transkript, sažetak, lead.
- [ ] **GDPR/AZOP**: privola je u promptu; treba (a) snimanje-disclaimer po HR pravu na
      početku, (b) ugovor o obradi podataka s klinikom, (c) Riva NE čuva medicinske podatke
      (samo ime/broj/termin) — pre-clinical layer.

### P2 — polish prije šireg launcha
- [ ] **Per-clinic prompt** iz onboarding kita (FAQ, lokacije, radno vrijeme, cjenovni guard).
- [ ] **HR broj** (HT/A1) ako klijent želi lokalni; inače conditional forward dovoljan.
- [ ] **Eskalacija na živu osobu** (transfer) umjesto "recepcija će nazvati".
- [ ] **Shadow/monitor mode** prije punog cutovera.

---

## 5. Status izvršenja
- [x] System prompt nadograđen (after-hours + high-ticket gatekeeper + GDPR)
- [x] Demo skripta (A + B) napisana, spremna za audio na tvoj nod
- [x] Go-live gap lista prioritizirana (P0/P1/P2)
- [ ] Audio demo — čeka tvoj odabir opcije (1 ili 2)
- [ ] P0 provisioning — kad odlučiš upaliti (trenutno dormant)
