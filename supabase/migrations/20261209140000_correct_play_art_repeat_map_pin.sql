-- Verified as an exact address point for Frynis 44, Athens 116 33.
UPDATE public.stores
SET latitude = 37.964429649508,
    longitude = 23.749881751719,
    geocoded_at = now()
WHERE lower(btrim(name)) = 'play art repeat'
  AND address ~* '^[[:space:]]*(Φρύνης|Frynis)[[:space:]]+44([[:space:],]|$)'
  AND (latitude IS DISTINCT FROM 37.964429649508
    OR longitude IS DISTINCT FROM 23.749881751719
    OR geocoded_at IS NULL);
