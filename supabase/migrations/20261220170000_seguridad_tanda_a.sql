-- Tanda A seguridad 20 dic 2026 (auditoría 20 dic: SEG-01, SEG-05, SEG-08)
--
-- APLICAR EN EL EDITOR SQL DE SUPABASE. La migración NO se aplica sola
-- al fusionar la PR.
--
-- ORDEN SEGURO:
--   1. Corre primero el bloque de VERIFICACIÓN (solo lectura) y guarda
--      la salida: políticas actuales, tipo de businesses.team_members,
--      existencia del roster private.city_widget_admins y conteos.
--   2. Aplica el bloque LOYALTY (cierra la lectura pública de nombre/
--      email/WhatsApp de miembros; hoy 2 filas).
--   3. Aplica EXPERIENCES y BUCKET solo si la verificación muestra
--      escritura anon/public abierta; si ya exige authenticated/admin,
--      no toques nada y anótalo.
--   4. Re-verifica: conteo anon de loyalty_members debe dar 0 y el
--      flujo real (unirse a una tarjeta, escanear un sello como dueño/
--      equipo, ver miembros en el diseñador, pase Wallet) debe seguir.
--
-- Admin en RLS = app_metadata.isAdmin o roster privado
-- private.city_widget_admins. NO profiles.role (el propio usuario
-- puede parchear su perfil) y NO correo suelto. Si el roster no
-- existe en producción, quitar esa rama de la función y fijar
-- isAdmin en Auth para cada admin antes de aplicar.
-- Dueño = businesses.owner_id O businesses.user_id (negocios con
-- owner_id null llevan user_id). Equipo = team_members contiene el
-- uid; se compara vía to_jsonb para servir igual si la columna es
-- uuid[], text[] o jsonb (confirmar tipo en la verificación).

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
-- select data_type, udt_name from information_schema.columns
--  where table_name = 'businesses' and column_name = 'team_members';
--
-- select grantee, privilege_type from information_schema.role_table_grants
--  where table_name = 'loyalty_members';
--
-- select to_regclass('private.city_widget_admins') as roster_admin;
-- -- y que el roster contiene a todos los admin que usan Admin/Wallet.
--
-- select id, name, public, file_size_limit, allowed_mime_types
--   from storage.buckets where id = 'media';
--
-- -- Solo antes de EXPERIENCES: el trigger que recalcula rating de
-- -- tours debe ser security definer o el cierre a solo-admin lo rompe.
-- select p.proname, p.prosecdef from pg_proc p
--  join pg_trigger t on t.tgfoid = p.oid
--  where t.tgrelid = 'public.experiences'::regclass;

-- ────────────────────────────────────────────────────────────────────
-- LOYALTY_MEMBERS: cerrar lectura/escritura pública (SEG-01)
-- Flujos legítimos (verificados en código):
--   · cliente con sesión: se une (INSERT propio, stamps=0) y lee lo suyo
--   · dueño/equipo con sesión: lista miembros, escanea sellos (UPDATE),
--     edita/borra miembros en el diseñador
--   · servidor (wallet, borrar cuenta): service_role, salta RLS
-- Ningún flujo legítimo usa anon. El esquema versionado
-- (scripts/sql/loyalty_schema.sql) ya cerraba anon: en producción hay
-- una política permisiva posterior no versionada o RLS desactivada.
-- ────────────────────────────────────────────────────────────────────
create or replace function private.is_citymap_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'isAdmin') = 'true', false)
      or exists (select 1 from private.city_widget_admins a
                  where a.user_id = auth.uid());
$$;
revoke all on function private.is_citymap_admin() from public, anon;
grant execute on function private.is_citymap_admin() to authenticated;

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

revoke all on public.loyalty_members from anon;
grant select, insert, update, delete on public.loyalty_members to authenticated;

create policy "Miembro personal o admin ve loyalty_members"
  on public.loyalty_members for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.businesses b
       where b.id = biz_id
         and (b.owner_id = auth.uid() or b.user_id = auth.uid()
              or to_jsonb(b.team_members) @> to_jsonb(auth.uid()::text))
    )
    or private.is_citymap_admin()
  );

-- Alta: solo uno mismo, con 0 sellos y tarjeta de ese mismo negocio.
create policy "Cliente se une a loyalty_members"
  on public.loyalty_members for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and coalesce(stamps, 0) = 0
    and exists (
      select 1 from public.loyalty_cards c
       where c.id = card_id and c.biz_id = biz_id
    )
  );

-- Sellos/edición: personal del negocio o admin (escaneo y diseñador).
create policy "Personal o admin actualiza loyalty_members"
  on public.loyalty_members for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
       where b.id = biz_id
         and (b.owner_id = auth.uid() or b.user_id = auth.uid()
              or to_jsonb(b.team_members) @> to_jsonb(auth.uid()::text))
    )
    or private.is_citymap_admin()
  )
  with check (
    exists (
      select 1 from public.businesses b
       where b.id = biz_id
         and (b.owner_id = auth.uid() or b.user_id = auth.uid()
              or to_jsonb(b.team_members) @> to_jsonb(auth.uid()::text))
    )
    or private.is_citymap_admin()
  );

-- Borrado: personal/admin, o el propio miembro (salirse).
create policy "Personal admin o el miembro borra loyalty_members"
  on public.loyalty_members for delete
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.businesses b
       where b.id = biz_id
         and (b.owner_id = auth.uid() or b.user_id = auth.uid()
              or to_jsonb(b.team_members) @> to_jsonb(auth.uid()::text))
    )
    or private.is_citymap_admin()
  );

-- ────────────────────────────────────────────────────────────────────
-- EXPERIENCES: escritura solo admin (SEG-05) — aplicar SOLO si la
-- verificación muestra INSERT/UPDATE/DELETE para anon/public o para
-- cualquier authenticated, Y el trigger de rating es security
-- definer. El cliente ya no escribe experiences fuera de Admin.
-- Lectura: aprobada (pública) o admin (pendientes en el panel).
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
-- create policy "Experiences aprobadas o admin"
--   on public.experiences for select
--   to anon, authenticated
--   using (status = 'approved' or private.is_citymap_admin());
--
-- create policy "Solo admin crea experiences"
--   on public.experiences for insert
--   to authenticated
--   with check (private.is_citymap_admin());
--
-- create policy "Solo admin actualiza experiences"
--   on public.experiences for update
--   to authenticated
--   using (private.is_citymap_admin())
--   with check (private.is_citymap_admin());
--
-- create policy "Solo admin borra experiences"
--   on public.experiences for delete
--   to authenticated
--   using (private.is_citymap_admin());

-- ────────────────────────────────────────────────────────────────────
-- BUCKET media (SEG-08) — aplicar SOLO si la verificación muestra
-- escritura anon/public en storage.objects para 'media', borrando
-- antes esas políticas permisivas. Las fotos se sirven por URL
-- pública (bucket público: la descarga no necesita SELECT); listar
-- solo lo hace el dashboard admin. Subir/borrar legítimo es con
-- sesión (Admin, dueño quitando fotos, cliente con cuenta); ningún
-- flujo invitado sube archivos.
-- ────────────────────────────────────────────────────────────────────
-- create policy "media lista solo admin"
--   on storage.objects for select
--   to authenticated
--   using (bucket_id = 'media' and private.is_citymap_admin());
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
