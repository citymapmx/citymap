-- Folio real por negocio en menu_orders (14 dic 2026, Jonathan:
-- «quiero que el folio sea real y se guarde en cada pedido»).
--
-- Cada pedido guarda su folio consecutivo de SU negocio (#1, #2, …)
-- en la columna menu_orders.folio. Lo asigna un trigger al insertar,
-- con un contador por negocio (menu_order_folios) que nunca reusa un
-- folio aunque el pedido se borre. El cliente no manda folio: si
-- alguien intenta insertar uno a mano, el trigger lo sobrescribe, y
-- en UPDATE el folio (y el negocio) de la fila no se pueden cambiar.
-- Los pedidos viejos se numeran aquí mismo, por negocio y en orden
-- de creación (created_at, luego id para desempatar).
--
-- Sin correr este SQL la app sigue funcionando: los pedidos se
-- guardan igual y la UI muestra «Ref. #XXXXXX» (últimos 6 del id),
-- sin llamarlo folio. Corriéndolo una vez, panel, ticket, Mis
-- pedidos y corte muestran el folio real guardado.
--
-- Seguro de correr dos veces: no renumera pedidos que ya tienen
-- folio. Sin UUIDs pegados (el editor SQL de Supabase ya los mutiló
-- antes): todo va por nombre de tabla/columna.

begin;

-- 1) Columna del folio en la fila del pedido. Si es segunda corrida,
--    el trigger se quita un momento para que el backfill numere en
--    orden de creación (se recrea abajo; todo va en una transacción,
--    ningún pedido puede entrar a mitad del proceso).
alter table public.menu_orders
  add column if not exists folio bigint;

drop trigger if exists menu_orders_asignar_folio on public.menu_orders;

-- 2) Backfill de pedidos viejos: consecutivo por negocio en orden
--    de creación. Si ya hubiera folios (segunda corrida), los que
--    falten siguen después del mayor existente de su negocio.
with base as (
  select biz_id, coalesce(max(folio), 0) as max_folio
  from public.menu_orders
  group by biz_id
),
numerados as (
  select
    o.id,
    b.max_folio + row_number() over (
      partition by o.biz_id
      order by o.created_at asc, o.id asc
    ) as nuevo_folio
  from public.menu_orders o
  join base b on b.biz_id is not distinct from o.biz_id
  where o.folio is null
)
update public.menu_orders o
set folio = n.nuevo_folio
from numerados n
where o.id = n.id;

-- 3) Contador por negocio: el último folio entregado. biz_id va como
--    texto para no depender del tipo exacto de la columna real.
create table if not exists public.menu_order_folios (
  biz_id text primary key,
  ultimo_folio bigint not null default 0 check (ultimo_folio >= 0)
);

-- El contador solo lo toca el trigger (security definer): nadie lo
-- lee ni lo escribe desde la API.
alter table public.menu_order_folios enable row level security;
revoke all on public.menu_order_folios from public, anon, authenticated;

insert into public.menu_order_folios (biz_id, ultimo_folio)
select coalesce(biz_id::text, ''), coalesce(max(folio), 0)
from public.menu_orders
group by coalesce(biz_id::text, '')
on conflict (biz_id) do update
  set ultimo_folio = greatest(
    public.menu_order_folios.ultimo_folio,
    excluded.ultimo_folio
  );

-- 4) Candados: folio positivo y único dentro de cada negocio.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'menu_orders_folio_positivo'
      and conrelid = 'public.menu_orders'::regclass
  ) then
    alter table public.menu_orders
      add constraint menu_orders_folio_positivo
      check (folio is null or folio > 0);
  end if;
end
$$;

create unique index if not exists menu_orders_biz_folio_key
  on public.menu_orders (biz_id, folio)
  where folio is not null;

-- 5) Trigger: asigna el siguiente folio del negocio al insertar
--    (sobrescribe cualquier folio que venga en el insert) y protege
--    folio/negocio en cada update. El upsert del contador bloquea la
--    fila del negocio, así dos pedidos simultáneos del mismo negocio
--    nunca reciben el mismo folio.
create or replace function public.menu_orders_asignar_folio()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    new.biz_id := old.biz_id;
    if old.folio is not null then
      new.folio := old.folio;
      return new;
    end if;
  end if;

  insert into public.menu_order_folios as contador (biz_id, ultimo_folio)
  values (coalesce(new.biz_id::text, ''), 1)
  on conflict (biz_id) do update
    set ultimo_folio = contador.ultimo_folio + 1
  returning ultimo_folio into new.folio;

  return new;
end;
$$;

drop trigger if exists menu_orders_asignar_folio on public.menu_orders;
create trigger menu_orders_asignar_folio
  before insert or update on public.menu_orders
  for each row
  execute function public.menu_orders_asignar_folio();

-- 6) El dueño/admin ya lee sus pedidos por las políticas existentes;
--    esto solo asegura el permiso de lectura de la columna nueva
--    para el panel. No se crea ninguna política nueva: las de
--    insert/select/update de menu_orders ya cubren la fila completa.
grant select (folio) on public.menu_orders to authenticated;

notify pgrst, 'reload schema';

-- Verificación: columna_folio y trigger_folio deben salir en true;
-- por negocio, sin_folio debe ser 0 y folios_distintos debe igualar
-- a pedidos (ningún folio repetido dentro del negocio).
select
  v.columna_folio,
  v.trigger_folio,
  b.name as negocio,
  b.slug,
  count(o.id) as pedidos,
  count(o.id) - count(o.folio) as sin_folio,
  count(distinct o.folio) as folios_distintos,
  min(o.folio) as folio_minimo,
  max(o.folio) as folio_maximo
from (
  select
    exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = 'menu_orders'
        and column_name = 'folio'
    ) as columna_folio,
    exists (
      select 1 from pg_trigger
      where tgname = 'menu_orders_asignar_folio'
        and tgrelid = 'public.menu_orders'::regclass
        and not tgisinternal
    ) as trigger_folio
) v
left join public.menu_orders o on true
left join public.businesses b on b.id::text = o.biz_id::text
group by v.columna_folio, v.trigger_folio, b.name, b.slug
order by b.name nulls first;

commit;
