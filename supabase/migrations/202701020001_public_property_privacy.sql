-- Public property privacy hardening.
-- Keep the existing shared-property route working while excluding private flat/floor/contact/notes fields.
begin;
drop view if exists public.public_properties_floor_flat;
create view public.public_properties_floor_flat
with (security_barrier = true)
as
select
  id,
  listing_source,
  deal_type,
  category,
  building,
  location,
  carpet_area,
  builtup_area,
  furnishing,
  price,
  deposit,
  sale_price,
  price_type,
  photos,
  created_at,
  null::text as owner_name,
  null::text as broker,
  possession_date,
  parking,
  tenant_preference
from public.properties;
revoke all on public.public_properties_floor_flat from public, anon, authenticated;
grant select on public.public_properties_floor_flat to anon, authenticated;
revoke select (flat_no, floor_no, owner_name, phone, broker, details) on public.properties from anon;
commit;
