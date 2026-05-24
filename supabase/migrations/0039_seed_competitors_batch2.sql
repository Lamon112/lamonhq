-- Seed competitors into HQ (competitors table) from FYP ad recon, 2026-05-24.
-- Single-tenant app: user_id = the one auth user. Guarded by NOT EXISTS (name)
-- so re-apply is safe. Each gets rich notes: positioning, threat, our edge.
-- Our differentiator vs all of them: they DRIVE traffic / run ads / sell leads;
-- we CAPTURE + qualify (Riva AI recepcija). Their own ads admit the leak we fix.

INSERT INTO public.competitors (user_id, name, url, notes, last_check_at)
SELECT u.id, v.name, v.url, v.notes, now()
FROM (SELECT id FROM auth.users ORDER BY created_at ASC LIMIT 1) u
CROSS JOIN (VALUES
  (
    'Paradox Media',
    'https://paradox.ba',
    'GLAVNI KOMPETITOR (BiH). Performance/digitalna marketing agencija, Sarajevo (Tabasnica 10). IG @paradoxmediadigital. Vrti PLAĆENE IG oglase (utm_medium=paid) ciljano na dentalne ordinacije, cross-border BiH -> HR. Tvrde: 10+ god, 400+ klijenata, 100+ recenzija, Google 4.x (58 recenzija). Skaliraju B2B i B2C. PRIJETNJA: koriste TOČNO nasu pain poruku ("Cekaona prazna, telefon ne zvoni, 0 poziva, termini ne bukirani") da prodaju oglase. NAS EDGE: oni dovode promet, mi hvatamo i kvalificiramo poziv (Riva 0-24); njihov oglas sam priznaje propust koji Riva rjesava. Pozicija: iznad/komplementarno ("ne treba ti vise oglasa, treba ti da ne ispustis ono sto vec placas"). Izvor: FYP oglasi + Kompetitor doc 2026-05-24.'
  ),
  (
    'sixbits_media',
    NULL,
    'Lead-gen agencija za implantologe (engleski). IG @sixbits_media. Poruka: "We get you All-on-4 & All-on-6 implant patients, exclusive high-intent patients, sent directly to your clinic." PRIJETNJA: nisa full-arch lead gen, visok ticket. NAS EDGE: i njihovi leadovi propadnu ako se klinika ne javi 0-24; Riva hvata i kvalificira. Izvor: FYP oglas 2026-05-24.'
  ),
  (
    'booking.dentist',
    NULL,
    'Booking agregator/marketplace za HR ordinacije. IG @booking.dentist. Oglas: "All on 4 3320 EUR, garantirano najbolja ponuda, najbolje ordinacije u Hrvatskoj." Prati ga dentalcentarapex (Ivan/Apex). PRIJETNJA: posrednik koji preuzima odnos s pacijentom + tjera cjenovni rat. NAS EDGE: mi osnazujemo kliniku direktno (vlastiti kanal + Riva), bez posrednika i bez utrke u cijenu. Izvor: FYP oglas 2026-05-24.'
  ),
  (
    'dentalbusinessbundle',
    NULL,
    'Dentalni marketing proizvod (predlosci/kit). IG @dentalbusinessbundle. Nudi "Marketing Kit": 60 social posts, 1200 flyers, brochures, forms, clinic system templates. PRIJETNJA: niska (DIY proizvod, ne usluga, US fokus). Drzati na radaru radi ideja za sadrzaj. NAS EDGE: mi isporucujemo gotov sustav + AI capture, ne predloske. Izvor: FYP oglas 2026-05-24.'
  )
) AS v(name, url, notes)
WHERE NOT EXISTS (
  SELECT 1 FROM public.competitors c WHERE c.name = v.name AND c.user_id = u.id
);
