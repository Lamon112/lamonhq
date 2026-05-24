-- Owner Radar seed — dental klinike s FYP oglasa (Batch oglasi, 2026-05-24)
--
-- Klinike koje AKTIVNO vrte plaćene oglase (Meta/TikTok) → wedge: plaćaju da
-- telefon zvoni, a propušteni poziv = bačen novac na oglas. DM draft = ručno
-- (Leonardo glas, referencira njihov konkretan oglas). Slovša IZOSTAVLJEN
-- (zaseban sastanak + cijela prezentacija). outreach_status='drafted' →
-- pojave se u Radaru s gumbom "Označi kao poslano".
-- Guarded (WHERE NOT EXISTS) da re-apply ne duplicira.

-- 1) RIDENT — Adria Dental Group
INSERT INTO public.owner_radar_clinics (
  clinic_name, city, vertical, recommended_package,
  marketing_signals, pain_signals, funnel_gaps,
  outreach_hook, top_pains, dm_draft, dm_draft_generated_at, dm_draft_model,
  recommended_channel, preferred_channel,
  value_score, reachability_score, pain_score, composite_score,
  enrichment_status, outreach_status, warmth, data_quality, flagged_fields, source_urls)
SELECT
  'RIDENT — Adria Dental Group', 'Hrvatska (lanac)', 'dental', 'voice',
  '{"meta_ads_active":true,"clinic_ig_handle":"ridenthrvatska","active_promo":"All-on-4 / implantati / krunice · 36 rata bez kamata"}'::jsonb,
  '{"primary_pain":"propusteni pozivi uz velik ad-spend"}'::jsonb,
  '{"multilingual_phone":false,"weekend_coverage":false}'::jsonb,
  'Vrti vise razlicitih oglasa (All-on-4, implantati, krunice) — velik ad-spend; svaki propusteni poziv = baceni novac na oglas.',
  ARRAY['propusteni pozivi navecer/vikend','dental turizam EN/DE/IT','volumen leadova s oglasa'],
  'Pozdrav! Vidim da ozbiljno vrtite oglase — All-on-4, implantati, krunice. Znaci placate da pacijent nazove. Pitanje za vas: kad nazove navecer, vikendom ili dok je linija zauzeta — tko se javi? Svaki takav propusteni poziv je pacijent kojeg ste platili kroz oglas, a ode konkurenciji. Napravio sam AI recepcionarku — Rivu — koja se javlja 0-24 na hrvatskom, engleskom, njemackom i talijanskom (dental turizam), kvalificira pacijenta i dogovori termin. Mogu poslati kratak demo da cujete kako zvuci. Kamo da posaljem — WhatsApp ili mail? Leonardo',
  now(), 'manual-leonardo', 'ig_dm', 'ig_dm',
  8, 4, 8, 26,
  'enriched', 'drafted', 'cold', 'partial',
  ARRAY['owner_name','ig_handle_personal','oib'],
  ARRAY['IG FYP oglas 2026-05-24']
WHERE NOT EXISTS (SELECT 1 FROM public.owner_radar_clinics WHERE clinic_name = 'RIDENT — Adria Dental Group');

-- 2) Poliklinika Apolonija (Invisalign / aligneri)
INSERT INTO public.owner_radar_clinics (
  clinic_name, city, vertical, recommended_package,
  marketing_signals, pain_signals, funnel_gaps,
  outreach_hook, top_pains, dm_draft, dm_draft_generated_at, dm_draft_model,
  recommended_channel, preferred_channel,
  value_score, reachability_score, pain_score, composite_score,
  enrichment_status, outreach_status, warmth, data_quality, flagged_fields, source_urls)
SELECT
  'Poliklinika Apolonija', NULL, 'dental', 'voice',
  '{"meta_ads_active":true,"clinic_ig_handle":"poliklinikaapolonija","active_promo":"A+ prozirni aparatic (aligneri)"}'::jsonb,
  '{"primary_pain":"upiti s oglasa propadnu ako se ne javi odmah"}'::jsonb,
  '{"weekend_coverage":false}'::jsonb,
  'Oglas za A+ prozirni aparatic; CTA dogovorite prvi pregled — cijela kampanja ovisi o javljanju na upit.',
  ARRAY['upiti navecer/vikend','sporo javljanje na DM','propusteni pregledi'],
  'Pozdrav! Vidio sam vas oglas za A+ prozirni aparatic, s pozivom dogovorite prvi pregled. Cijela ta kampanja stoji na jednome: javi li se netko odmah kad pacijent nazove ili posalje DM. Sto se dogodi s upitima koji stignu navecer ili vikendom? Riva, moja AI recepcionarka, hvata te upite 0-24 i odmah dogovara pregled — da nijedan placeni klik ne ode u prazno. Mogu poslati kratak demo. WhatsApp ili mail? Leonardo',
  now(), 'manual-leonardo', 'ig_dm', 'ig_dm',
  6, 6, 7, 25,
  'enriched', 'drafted', 'cold', 'partial',
  ARRAY['owner_name','ig_handle_personal','city'],
  ARRAY['IG FYP oglas 2026-05-24']
WHERE NOT EXISTS (SELECT 1 FROM public.owner_radar_clinics WHERE clinic_name = 'Poliklinika Apolonija');

-- 3) Dental Centar Ostojić (sedacija; TikTok)
INSERT INTO public.owner_radar_clinics (
  clinic_name, city, vertical, recommended_package,
  marketing_signals, pain_signals, funnel_gaps,
  outreach_hook, top_pains, dm_draft, dm_draft_generated_at, dm_draft_model,
  recommended_channel, preferred_channel,
  value_score, reachability_score, pain_score, composite_score,
  enrichment_status, outreach_status, warmth, data_quality, flagged_fields, source_urls)
SELECT
  'Dental Centar Ostojić', NULL, 'dental', 'voice',
  '{"meta_ads_active":true,"clinic_ig_handle":null,"active_promo":"Sedacija — bezbolno iskustvo (TikTok)"}'::jsonb,
  '{"primary_pain":"anksiozni pacijenti ne zovu drugi put ako se ne javi"}'::jsonb,
  '{"weekend_coverage":false}'::jsonb,
  'TikTok oglas za sedaciju — cilja anksiozne pacijente koji teze skupe hrabrost nazvati.',
  ARRAY['anksiozni pacijent ne zove ponovno','propusteni pozivi','TikTok promet bez hvatanja'],
  'Pozdrav! Vidio sam vas oglas o sedaciji. Bas ti pacijenti — oni koji se boje zubara — trebaju hrabrosti da uopce nazovu. Ako se u tom trenutku nitko ne javi, ne zovu drugi put. Riva, AI recepcionarka koju sam izradio, javlja se odmah, smireno i toplo, i dogovori termin dok je pacijent jos odlucan — 0-24. Mogu poslati kratak demo. Kamo — WhatsApp ili mail? Leonardo',
  now(), 'manual-leonardo', 'ig_dm', 'ig_dm',
  5, 6, 7, 21,
  'enriched', 'drafted', 'cold', 'partial',
  ARRAY['owner_name','ig_handle_personal','city','preferred_channel'],
  ARRAY['TikTok FYP oglas 2026-05-24']
WHERE NOT EXISTS (SELECT 1 FROM public.owner_radar_clinics WHERE clinic_name = 'Dental Centar Ostojić');

-- 4) Studio Dental Frntić
INSERT INTO public.owner_radar_clinics (
  clinic_name, city, vertical, recommended_package,
  marketing_signals, pain_signals, funnel_gaps,
  outreach_hook, top_pains, dm_draft, dm_draft_generated_at, dm_draft_model,
  recommended_channel, preferred_channel,
  value_score, reachability_score, pain_score, composite_score,
  enrichment_status, outreach_status, warmth, data_quality, flagged_fields, source_urls)
SELECT
  'Studio Dental Frntić', NULL, 'dental', 'voice',
  '{"meta_ads_active":true,"clinic_ig_handle":"studio_dental_frntic","active_promo":"Vrhunski strucnjaci za vas osmijeh (genericka poruka)"}'::jsonb,
  '{"primary_pain":"oglas radi ali pozivi se mozda gube"}'::jsonb,
  '{"weekend_coverage":false}'::jsonb,
  'Oglasava se, ali poruka genericka; bitnije: hvata li netko pozive koje oglas donese izvan radnog vremena.',
  ARRAY['propusteni pozivi navecer/vikend','slaba poruka oglasa'],
  'Pozdrav! Vidim da se oglasavate. Bitno pitanje: hvata li netko sve pozive i upite koje taj oglas donese — navecer, za pauze, vikendom? Riva, moja AI recepcionarka, javlja se 0-24, kvalificira pacijenta i dogovori termin, da vam nijedan placeni upit ne propadne. Mogu poslati kratak demo. WhatsApp ili mail? Leonardo',
  now(), 'manual-leonardo', 'ig_dm', 'ig_dm',
  5, 6, 6, 18,
  'enriched', 'drafted', 'cold', 'partial',
  ARRAY['owner_name','ig_handle_personal','city'],
  ARRAY['IG FYP oglas 2026-05-24']
WHERE NOT EXISTS (SELECT 1 FROM public.owner_radar_clinics WHERE clinic_name = 'Studio Dental Frntić');

-- 5) Surface them in today's batch so they show in the Radar tab.
INSERT INTO public.owner_radar_batches (
  batch_date, clinic_ids, new_count, rotated_count, status, primary_city)
SELECT
  CURRENT_DATE,
  array_agg(id ORDER BY composite_score DESC),
  count(*)::int, 0, 'delivered', NULL
FROM public.owner_radar_clinics
WHERE clinic_name IN (
  'RIDENT — Adria Dental Group',
  'Poliklinika Apolonija',
  'Dental Centar Ostojić',
  'Studio Dental Frntić'
)
ON CONFLICT (batch_date) DO UPDATE
  SET clinic_ids = owner_radar_batches.clinic_ids || EXCLUDED.clinic_ids,
      new_count  = owner_radar_batches.new_count + EXCLUDED.new_count,
      status     = 'delivered';
