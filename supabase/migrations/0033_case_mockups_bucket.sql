-- Case: förberedda mockup-mallar (bakgrund, skärmens form, ljuslager) som
-- exporterats ur Photoshop med scripts/case-mockups. Mallarnas licenser
-- (PIXEDEN, mockups-design.com) tillåter inte att filerna delas vidare, så de
-- ligger i en privat bucket och inte i det publika repot.
--
-- Ny bucket, rör ingen befintlig data. Inga policyer: anon- och
-- användarnycklar når ingenting. Servern läser med service-role efter att
-- proxyn kontrollerat sessionen och verktyget, och lämnar ut kortlivade
-- signerade URL:er.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('case-mockups', 'case-mockups', false, 15728640, array['image/png', 'image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
