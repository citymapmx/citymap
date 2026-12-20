-- Tanda A seguridad 20 dic 2026 (auditoría 20 dic: SEG-01, SEG-05, SEG-08)
--
-- APLICAR EN EL EDITOR SQL DE SUPABASE. La migración NO se aplica sola
-- al fusionar la PR.
--
-- ORDEN SEGURO:
--   1. Corre primero el bloque de VERIFICACIÓN (solo lectura) y guarda
--      la salida: políticas actuales de loyalty_members, experiences y
--      storage.objects, y conteos anon antes del cambio.
--   2. Aplica el bloque LOYALTY (cierra la lectura pública de nombre/
--      email/WhatsApp de miembros; hoy 2 filas).
--   3. Aplica EXPERIENCES y BUCKET solo si la verificación muestra
--      escritura anon/public abierta; si ya exige authenticated/admin,
--      no toques nada y anótalo.
--   4. Re-verifica: conteo anon de loyalty_members debe dar 0 y el
--      flujo real (unirse a una tarjeta, escanear un sello como dueño/
--      equipo, ver miembros en el diseñador) debe seguir funcionando.
--
-- Admin en RLS = profiles.role='admin' O app_metadata.isAdmin O correo
-- admin conocido (mismo criterio que src/lib/adminAccess.js +
-- admin@cityguide.com). Dueño/equipo = businesses.owner_id o
-- team_members (se compara vía to_jsonb para servir igual si la
-- columna es uuid[], text[] o jsonb).

-- ────────────────────────────────────────────────────────────────────
-- VERIFICACIÓN (solo lectura, correr antes y guardar la salida)
-- ────────────────────────────────────────────────────────────────────
-- select schemaname, tablename, policyname, roles, cmd, qual, with_check
--   from pg_policies
--  where (schemaname = 'public' and tablename in ('loyalty_members', 'experiences'))
--     or (schemaname = 'storage' and tablename = 'objects')
--  order by tablename, cmd, policyname;
--
-- select relname, relrowsecurity from pg_class
--  where relname in ('loyalty_members', 'experiences');
--
-- select id, name, public, file_size_limit, allowed_mime_types
--   from storage.buckets where id = 'media';

-- ────────────────────────────────────────────────────────────────────
-- LOYALTY_MEMBERS: cerrar lectura/escritura pública (SEG-01)
-- Flujos legítimos (verificados en código):
--   · cliente con sesión: se une (INSERT propio, stamps=0) y lee lo suyo
--   · dueño/equipo con sesión: lista miembros, escanea sellos (UPDATE),
--     edita/borra miembros en el diseñador
--   · servidor (wallet, borrar cuenta): service_role, salta RLS
-- Ningún flujo legítimo usa anon.
-- ────────────────────────────────────────────────────────────────────
alter table public.loyalty_members enable row level security;

-- Fuera cualquier política permisiva anterior (la que dejaba leer a anon).
do $$
declare pol record;
begin
  for pol in
    select policyname from pg_policies
     where schemaname = 'public' and tablename = 'loyalty_members'
  loop
    execute format('drop policy if exists %I on public.loyalty_members', pol.policyname);
  end loop;
end $$;

create policy "Miembro dueno equipo o admin ve loyalty_members"
  on public.loyalty_members for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.businesses b
       where b.id = biz_id
         and (b.owner_id = auth.uid()
              or to_jsonb(b.team_members) @> to_jsonb(auth.uid()::text))
    )
    or exists (
      select 1 from public.profiles p
       where p.id = auth.uid() and p.role = 'admin'
    )
    or coalesce((auth.jwt() -> 'app_metadata' ->> 'isAdmin')::boolean, false)
    or lower(coalesce(auth.jwt() ->> 'email', '')) in
       ('soporte@citymap.mx', 'mendozadaniel1999@gmail.com', 'admin@cityguide.com')
  );

-- Alta: solo uno mismo y con 0 sellos (nadie se regala sellos al unirse).
create policy "Cliente se une a loyalty_members"
  on public.loyalty_members for insert
  to authenticated
  with check (user_id = auth.uid() and coalesce(stamps, 0) = 0);

-- Sellos/edición: dueño/equipo/admin (escaneo y diseñador).
create policy "Dueno equipo o admin actualiza loyalty_members"
  on public.loyalty_members for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
       where b.id = biz_id
         and (b.owner_id = auth.uid()
              or to_jsonb(b.team_members) @> to_jsonb(auth.uid()::text))
    )
    or exists (
      select 1 from public.profiles p
       where p.id = auth.uid() and p.role = 'admin'
    )
    or coalesce((auth.jwt() -> 'app_metadata' ->> 'isAdmin')::boolean, false)
    or lower(coalesce(auth.jwt() ->> 'email', '')) in
       ('soporte@citymap.mx', 'mendozadaniel1999@gmail.com', 'admin@cityguide.com')
  )
  with check (
    exists (
      select 1 from public.businesses b
       where b.id = biz_id
         and (b.owner_id = auth.uid()
              or to_jsonb(b.team_members) @> to_jsonb(auth.uid()::text))
    )
    or exists (
      select 1 from public.profiles p
       where p.id = auth.uid() and p.role = 'admin'
    )
    or coalesce((auth.jwt() -> 'app_metadata' ->> 'isAdmin')::boolean, false)
    or lower(coalesce(auth.jwt() ->> 'email', '')) in
       ('soporte@citymap.mx', 'mendozadaniel1999@gmail.com', 'admin@cityguide.com')
  );

-- Borrado: dueño/equipo/admin, o el propio miembro (salirse).
create policy "Dueno equipo admin o el miembro borra loyalty_members"
  on public.loyalty_members for delete
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.businesses b
       where b.id = biz_id
         and (b.owner_id = auth.uid()
              or to_jsonb(b.team_members) @> to_jsonb(auth.uid()::text))
    )
    or exists (
      select 1 from public.profiles p
       where p.id = auth.uid() and p.role = 'admin'
    )
    or coalesce((auth.jwt() -> 'app_metadata' ->> 'isAdmin')::boolean, false)
    or lower(coalesce(auth.jwt() ->> 'email', '')) in
       ('soporte@citymap.mx', 'mendozadaniel1999@gmail.com', 'admin@cityguide.com')
  );

-- ────────────────────────────────────────────────────────────────────
-- EXPERIENCES: escritura solo admin (SEG-05) — aplicar SOLO si la
-- verificación muestra INSERT/UPDATE/DELETE para anon/public o para
-- cualquier authenticated. El cliente ya no escribe experiences fuera
-- de Admin (AdminExperiencesTab). La lectura pública aprobada+activa
-- se conserva; admin lee todo (pendientes en el panel).
-- OJO: si Jonathan edita tours con una cuenta que no es admin según
-- el criterio de arriba, este bloque le bloquearía el guardado:
-- confirmar la cuenta antes de aplicar.
-- ────────────────────────────────────────────────────────────────────
-- alter table public.experiences enable row level security;
--
-- do $$
-- declare pol record;
-- begin
--   for pol in
--     select policyname from pg_policies
--      where schemaname = 'public' and tablename = 'experiences'
--   loop
--     execute format('drop policy if exists %I on public.experiences', pol.policyname);
--   end loop;
-- end $$;
--
-- create policy "Experiences publicas aprobadas y activas"
--   on public.experiences for select
--   using (
--     (status = 'approved' and active = true)
--     or exists (select 1 from public.profiles p
--                 where p.id = auth.uid() and p.role = 'admin')
--     or coalesce((auth.jwt() -> 'app_metadata' ->> 'isAdmin')::boolean, false)
--     or lower(coalesce(auth.jwt() ->> 'email', '')) in
--        ('soporte@citymap.mx', 'mendozadaniel1999@gmail.com', 'admin@cityguide.com')
--   );
--
-- create policy "Solo admin escribe experiences"
--   on public.experiences for all
--   to authenticated
--   using (
--     exists (select 1 from public.profiles p
--              where p.id = auth.uid() and p.role = 'admin')
--     or coalesce((auth.jwt() -> 'app_metadata' ->> 'isAdmin')::boolean, false)
--     or lower(coalesce(auth.jwt() ->> 'email', '')) in
--        ('soporte@citymap.mx', 'mendozadaniel1999@gmail.com', 'admin@cityguide.com')
--   )
--   with check (
--     exists (select 1 from public.profiles p
--              where p.id = auth.uid() and p.role = 'admin')
--     or coalesce((auth.jwt() -> 'app_metadata' ->> 'isAdmin')::boolean, false)
--     or lower(coalesce(auth.jwt() ->> 'email', '')) in
--        ('soporte@citymap.mx', 'mendozadaniel1999@gmail.com', 'admin@cityguide.com')
--   );

-- ────────────────────────────────────────────────────────────────────
-- BUCKET media (SEG-08) — aplicar SOLO si la verificación muestra
-- INSERT/UPDATE/DELETE anon/public en storage.objects para 'media'.
-- Lectura pública se conserva (las fotos se sirven por URL pública).
-- Subidas/borrados legítimos son con sesión (Admin, dueño, itinerario).
-- ────────────────────────────────────────────────────────────────────
-- create policy "media lectura publica"
--   on storage.objects for select
--   using (bucket_id = 'media');
--
-- create policy "media escritura con sesion"
--   on storage.objects for insert
--   to authenticated
--   with check (bucket_id = 'media');
--
-- create policy "media actualizacion con sesion"
--   on storage.objects for update
--   to authenticated
--   using (bucket_id = 'media')
--   with check (bucket_id = 'media');
--
-- create policy "media borrado con sesion"
--   on storage.objects for delete
--   to authenticated
--   using (bucket_id = 'media');
-- (Antes de crearlas, borrar las políticas permisivas que la
-- verificación haya mostrado para escritura anon/public en 'media'.)
