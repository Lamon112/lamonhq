-- Owner Radar seed batch 2 — dental klinike s FYP oglasa, 2026-05-24.
-- Isti wedge: aktivno placaju oglase -> propusteni poziv = baceni novac.
-- Guarded (NOT EXISTS). DM draft = rucno (Leonardo glas, referencira oglas).
-- Zara Dental = owner ZA PROVJERU (memorija: SKIP do rjesenja vlasnika) ->
-- outreach_status 'none', BEZ dm_draft, flagged.

-- 1) Dentalna poliklinika Jelušić (Opatija, All-on-4 Nobel, 25 god) — PRIORITET
INSERT INTO public.owner_radar_clinics (
  clinic_name, city, vertical, recommended_package,
  premium_signals, marketing_signals, pain_signals, funnel_gaps,
  outreach_hook, top_pains, dm_draft, dm_draft_generated_at, dm_draft_model,
  recommended_channel, preferred_channel,
  value_score, reachability_score, pain_score, composite_score,
  enrichment_status, outreach_status, warmth, data_quality, flagged_fields, source_urls)
SELECT
  'Dentalna poliklinika Jelušić', 'Opatija', 'dental', 'voice',
  '{"nobel_biocare":true,"dental_tourism":true}'::jsonb,
  '{"meta_ads_active":true,"clinic_ig_handle":"poliklinika_jelusic","active_promo":"All-on-4, fiksni zubi u jednom danu"}'::jsonb,
  '{"primary_pain":"high-ticket pozivi propadnu izvan radnog vremena"}'::jsonb,
  '{"multilingual_phone":false,"weekend_coverage":false}'::jsonb,
  'All-on-4 oglas, Nobel, 25 god iskustva, Opatija (dental turizam). High-ticket spend.',
  ARRAY['propusteni All-on-4 pozivi','dental turizam EN/DE/IT','izvanradno javljanje'],
  'Pozdrav! Vidio sam vas All-on-4 oglas (Nobel, 25 godina iskustva, fiksni zubi u jednom danu). Ozbiljno ulazete u dolazak pacijenata. Pitanje za vas: kad pacijent za cijelu vilicu nazove izvan radnog vremena, tko se javi? Jedan propusteni takav slucaj je velik gubitak. Riva, moja AI recepcionarka, hvata te pozive 0-24, kvalificira i bukira, na hrvatskom, engleskom, njemackom i talijanskom (dental turizam, Opatija). Mogu poslati kratak demo. WhatsApp ili mail? Leonardo',
  now(), 'manual-leonardo', 'ig_dm', 'ig_dm',
  7, 6, 7, 29,
  'enriched', 'drafted', 'cold', 'partial',
  ARRAY['owner_name','ig_handle_personal'],
  ARRAY['IG FYP oglas 2026-05-24']
WHERE NOT EXISTS (SELECT 1 FROM public.owner_radar_clinics WHERE clinic_name = 'Dentalna poliklinika Jelušić');

-- 2) Dental Centar 4Smile (Zagreb, ljuskice/veneers) — Baywash prati + Leonardo u funnelu = topliji
INSERT INTO public.owner_radar_clinics (
  clinic_name, city, vertical, recommended_package,
  marketing_signals, pain_signals, funnel_gaps,
  outreach_hook, top_pains, dm_draft, dm_draft_generated_at, dm_draft_model,
  recommended_channel, preferred_channel,
  value_score, reachability_score, pain_score, composite_score,
  enrichment_status, outreach_status, warmth, data_quality, flagged_fields, source_urls)
SELECT
  'Dental Centar 4Smile', 'Zagreb', 'dental', 'voice',
  '{"meta_ads_active":true,"clinic_ig_handle":"doctor4smile","active_promo":"Keramicke ljuskice / veneers, besplatne konzultacije"}'::jsonb,
  '{"primary_pain":"upiti s oglasa propadnu ako se ne javi odmah"}'::jsonb,
  '{"weekend_coverage":false}'::jsonb,
  'Veneers/ljuskice oglas, CTA besplatne konzultacije. Baywash (Max) ga prati; Leonardo vec usao u njihov lead funnel (istrazivanje).',
  ARRAY['upiti navecer/vikend','sve ovisi o brzini javljanja'],
  'Pozdrav! Vidio sam vas oglas za keramicke ljuskice. CTA vam je besplatne konzultacije, znaci sve ovisi o tome javi li se netko odmah na upit. Sto s upitima koji stignu navecer i vikendom? Riva, moja AI recepcionarka, hvata ih 0-24 i odmah dogovara konzultacije, da nijedan placeni upit ne propadne. Mogu poslati kratak demo. WhatsApp ili mail? Leonardo',
  now(), 'manual-leonardo', 'ig_dm', 'ig_dm',
  6, 7, 6, 25,
  'enriched', 'drafted', 'warm', 'partial',
  ARRAY['owner_name','ig_handle_personal'],
  ARRAY['IG FYP oglas 2026-05-24']
WHERE NOT EXISTS (SELECT 1 FROM public.owner_radar_clinics WHERE clinic_name = 'Dental Centar 4Smile');

-- 3) Parlament Dental (Beograd, RS) — bezmetalne krune + premium implanti
INSERT INTO public.owner_radar_clinics (
  clinic_name, city, vertical, recommended_package,
  premium_signals, marketing_signals, pain_signals, funnel_gaps,
  outreach_hook, top_pains, dm_draft, dm_draft_generated_at, dm_draft_model,
  recommended_channel, preferred_channel,
  value_score, reachability_score, pain_score, composite_score,
  enrichment_status, outreach_status, warmth, data_quality, flagged_fields, source_urls)
SELECT
  'Parlament Dental', 'Beograd (RS)', 'dental', 'voice',
  '{"dental_tourism":true,"awards":["Ordinacija godine 2023 Balkan Awards"]}'::jsonb,
  '{"meta_ads_active":true,"clinic_ig_handle":"parlamentdental.rs","active_promo":"Bezmetalne krune 5 dana 127 EUR, premium implanti 290 EUR"}'::jsonb,
  '{"primary_pain":"propusteni pozivi uz agresivan oglasni spend"}'::jsonb,
  '{"multilingual_phone":false}'::jsonb,
  'Beograd, bezmetalne krune + premium implanti, Balkan Awards 2023, dental turizam. RS trziste.',
  ARRAY['propusteni pozivi','dentalni turizam (vise jezika)','agresivne cijene = volumen'],
  'Pozdrav! Video sam vas oglas (bezmetalne krune, premium implanti, Ordinacija godine 2023). Ozbiljno ulazete u dolazak pacijenata. Pitanje: ko se javi kad pacijent pozove uvece ili dok je linija zauzeta? Svaki propusteni poziv je pacijent kojeg ste platili kroz oglas. Riva, moja AI recepcionarka, javlja se 0-24, kvalifikuje pacijenta i zakaze termin, na vise jezika (dentalni turizam). Mogu poslati kratak demo. WhatsApp ili mejl? Leonardo',
  now(), 'manual-leonardo', 'ig_dm', 'ig_dm',
  6, 6, 6, 22,
  'enriched', 'drafted', 'cold', 'partial',
  ARRAY['owner_name','ig_handle_personal','market_RS'],
  ARRAY['IG FYP oglas 2026-05-24']
WHERE NOT EXISTS (SELECT 1 FROM public.owner_radar_clinics WHERE clinic_name = 'Parlament Dental');

-- 4) Arena Dental poliklinika (anksiozni pacijenti)
INSERT INTO public.owner_radar_clinics (
  clinic_name, city, vertical, recommended_package,
  marketing_signals, pain_signals, funnel_gaps,
  outreach_hook, top_pains, dm_draft, dm_draft_generated_at, dm_draft_model,
  recommended_channel, preferred_channel,
  value_score, reachability_score, pain_score, composite_score,
  enrichment_status, outreach_status, warmth, data_quality, flagged_fields, source_urls)
SELECT
  'Arena Dental poliklinika', NULL, 'dental', 'voice',
  '{"meta_ads_active":true,"clinic_ig_handle":"arenadental_poliklinika","active_promo":"Strah od zubara / odgadjanje posjeta"}'::jsonb,
  '{"primary_pain":"anksiozni pacijenti ne zovu drugi put"}'::jsonb,
  '{"weekend_coverage":false}'::jsonb,
  'Oglas cilja anksiozne pacijente (strah, lose iskustvo) koji teze skupe hrabrost nazvati.',
  ARRAY['anksiozni pacijent ne zove ponovno','propusteni pozivi'],
  'Pozdrav! Vidio sam vas oglas (strah od zubara, lose prethodno iskustvo). Bas ti pacijenti teze skupe hrabrost nazvati, i ako se ne javite, ne zovu opet. Riva, moja AI recepcionarka, javlja se odmah, smireno i toplo, 0-24, i dogovori termin dok je pacijent jos odlucan. Mogu poslati kratak demo. WhatsApp ili mail? Leonardo',
  now(), 'manual-leonardo', 'ig_dm', 'ig_dm',
  5, 6, 6, 18,
  'enriched', 'drafted', 'cold', 'partial',
  ARRAY['owner_name','ig_handle_personal','city'],
  ARRAY['IG FYP oglas 2026-05-24']
WHERE NOT EXISTS (SELECT 1 FROM public.owner_radar_clinics WHERE clinic_name = 'Arena Dental poliklinika');

-- 5) Riviera Dent (cirkon-keramicke krunice 270 EUR)
INSERT INTO public.owner_radar_clinics (
  clinic_name, city, vertical, recommended_package,
  marketing_signals, pain_signals, funnel_gaps,
  outreach_hook, top_pains, dm_draft, dm_draft_generated_at, dm_draft_model,
  recommended_channel, preferred_channel,
  value_score, reachability_score, pain_score, composite_score,
  enrichment_status, outreach_status, warmth, data_quality, flagged_fields, source_urls)
SELECT
  'Riviera Dent', NULL, 'dental', 'voice',
  '{"meta_ads_active":true,"clinic_ig_handle":"rivieradent","active_promo":"Cirkon-keramicke krunice 270 EUR, besplatan pregled"}'::jsonb,
  '{"primary_pain":"placeni upiti za pregled propadnu bez brzog javljanja"}'::jsonb,
  '{"weekend_coverage":false}'::jsonb,
  'Oglas za cirkon-keramicke krunice, besplatan pregled. Placeni promet ovisi o javljanju.',
  ARRAY['propusteni pozivi navecer/vikend','sporo javljanje'],
  'Pozdrav! Vidio sam vas oglas za cirkon-keramicke krunice. Placate da pacijent nazove za pregled. Pitanje za vas: tko se javi kad nazove navecer ili dok je linija zauzeta? Svaki propusteni poziv je pacijent kojeg ste platili kroz oglas. Riva, moja AI recepcionarka, javlja se 0-24, kvalificira pacijenta i dogovori termin. Mogu poslati kratak demo. WhatsApp ili mail? Leonardo',
  now(), 'manual-leonardo', 'ig_dm', 'ig_dm',
  5, 6, 6, 18,
  'enriched', 'drafted', 'cold', 'partial',
  ARRAY['owner_name','ig_handle_personal','city'],
  ARRAY['IG FYP oglas 2026-05-24']
WHERE NOT EXISTS (SELECT 1 FROM public.owner_radar_clinics WHERE clinic_name = 'Riviera Dent');

-- 6) Zara Dental Centar — OWNER ZA PROVJERU (memorija: SKIP do rjesenja vlasnika). BEZ DM.
INSERT INTO public.owner_radar_clinics (
  clinic_name, city, vertical, recommended_package,
  marketing_signals, pain_signals,
  outreach_hook, top_pains,
  recommended_channel, preferred_channel,
  value_score, reachability_score, pain_score, composite_score,
  enrichment_status, outreach_status, warmth, data_quality, flagged_fields, disqualifiers, source_urls)
SELECT
  'Zara Dental Centar', NULL, 'dental', 'voice',
  '{"meta_ads_active":true,"clinic_ig_handle":null,"active_promo":"All-on-4 posebna ponuda"}'::jsonb,
  '{"primary_pain":"propusteni pozivi uz oglasni spend"}'::jsonb,
  'All-on-4 oglas. PAZNJA: owner status ZA PROVJERU (Batch 001 disqualifier) -> NE slati DM dok se vlasnik ne potvrdi (memorija: verify owner alive + active).',
  ARRAY['propusteni pozivi','owner ZA PROVJERU'],
  'ig_dm', 'ig_dm',
  6, 4, 6, 14,
  'enriched', 'none', 'cold', 'flagged',
  ARRAY['owner_name','owner_status','ig_handle_personal'],
  ARRAY['owner_unresolved'],
  ARRAY['IG FYP oglas 2026-05-24']
WHERE NOT EXISTS (SELECT 1 FROM public.owner_radar_clinics WHERE clinic_name = 'Zara Dental Centar');

-- Append batch 2 clinics to today's batch (radar tab shows them).
INSERT INTO public.owner_radar_batches (
  batch_date, clinic_ids, new_count, rotated_count, status, primary_city)
SELECT
  CURRENT_DATE,
  array_agg(id ORDER BY composite_score DESC),
  count(*)::int, 0, 'delivered', NULL
FROM public.owner_radar_clinics
WHERE clinic_name IN (
  'Dentalna poliklinika Jelušić',
  'Dental Centar 4Smile',
  'Parlament Dental',
  'Arena Dental poliklinika',
  'Riviera Dent',
  'Zara Dental Centar'
)
ON CONFLICT (batch_date) DO UPDATE
  SET clinic_ids = owner_radar_batches.clinic_ids || EXCLUDED.clinic_ids,
      new_count  = owner_radar_batches.new_count + EXCLUDED.new_count,
      status     = 'delivered';
