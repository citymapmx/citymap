-- Alertas de cambio en eventos favoritos (31 dic 2026).
-- Foto de fecha/lugar/precio por evento con favoritos: el cron diario
-- de api/send-notification.js compara contra esta foto y avisa una
-- vez a quien guardó el evento si algo cambió. Idempotente: se puede
-- correr más de una vez sin daño. Sin políticas: solo service_role
-- (el cron) lee y escribe; anon/authenticated no ven nada.
create table if not exists public.event_alert_snapshots (
  event_id uuid primary key references public.events(id) on delete cascade,
  date text not null default '',
  end_date text not null default '',
  time text not null default '',
  venue_name text not null default '',
  venue_address text not null default '',
  price_type text not null default '',
  price text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.event_alert_snapshots enable row level security;

revoke all on public.event_alert_snapshots from anon, authenticated;
