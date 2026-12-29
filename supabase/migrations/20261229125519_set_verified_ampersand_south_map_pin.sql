-- Public school address verified at https://makerspace.edu.gr/contact-2/.
-- ArcGIS WGS84 match: Saranta Ekklision 1, Nea Smyrni 17124,
-- score 100, AddNum 1, StreetAddress. Preserve any owner-saved pin.
UPDATE public.stores AS branch
SET latitude = 37.948506160498,
    longitude = 23.721602025559,
    geocoded_at = now()
WHERE branch.name = 'Ampersand Makerspace South'
  AND branch.address = 'Σαράντα Εκκλησιών 1, Νέα Σμύρνη 171 24'
  AND branch.latitude IS NULL AND branch.longitude IS NULL
  AND EXISTS (SELECT 1 FROM public.stores parent
    WHERE parent.id = branch.parent_store_id AND parent.name = 'Ampersand Makerspace');
