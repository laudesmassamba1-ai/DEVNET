-- ============================================================
--  DEVNET — migration 133 : écrire à quelqu'un qu'on ne connaît pas
--
--  Une conversation demandait que les deux personnes se suivent, ou aient
--  déjà un accord de travail. Entre inconnus, rien n'était possible.
--
--  Un inconnu envoie maintenant un seul message, qui attend dans les
--  « demandes » de l'autre. Accepter ouvre la conversation avec ce message ;
--  refuser n'est jamais dit à la personne qui a écrit, et elle ne peut pas
--  recommencer.
--
--  La table n'est lue et écrite que par le serveur : son état dirait à
--  l'expéditeur qu'il a été refusé, et le texte y est chiffré.
--
--  Retour arrière : drop table public.message_requests.
-- ============================================================

create table if not exists public.message_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.users(id) on delete cascade,
  recipient_id uuid not null references public.users(id) on delete cascade,
  text text not null check (text <> ''),
  state text not null default 'attente' check (state in ('attente', 'acceptee', 'refusee')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  constraint message_requests_two_people check (sender_id <> recipient_id),
  constraint message_requests_once unique (sender_id, recipient_id)
);
create index if not exists message_requests_waiting_idx on public.message_requests (recipient_id, created_at desc) where state = 'attente';
create index if not exists message_requests_sent_idx on public.message_requests (sender_id, created_at desc);

alter table public.message_requests enable row level security;
revoke all on public.message_requests from anon, authenticated;
grant all on public.message_requests to service_role;

comment on table public.message_requests is
  'Un premier message d''un inconnu, en attente de réponse. Serveur seulement : l''expéditeur ne doit pas lire un refus.';
