-- ============================================================
--  DEVNET — migration 085 : demandes d'ami
--
--  Le suivi est un geste public et instantané. Écrire à quelqu'un
--  demande davantage : les deux personnes doivent se suivre. Une
--  demande d'ami est la trace de ce consentement mutuel, avant que
--  la conversation existe.
--
--  La table ne remplace pas `follows` : elle porte la demande, et
--  l'acceptation pose les deux lignes de suivi. Le client peut donc
--  écrire lui-même l'acceptation (il ajoute son propre suivi et met
--  à jour la demande qu'il a reçue) sans fonction `security definer`.
-- ============================================================

create table if not exists public.friend_requests (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references public.users(id) on delete cascade,
  recipient_id uuid not null references public.users(id) on delete cascade,
  status       text not null default 'pending'
                 check (status in ('pending', 'accepted', 'declined')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  constraint friend_requests_no_self check (sender_id <> recipient_id)
);

-- Une seule demande en attente par paire, dans un sens. Une demande
-- déclinée peut être renvoyée plus tard : l'index est partiel.
create unique index if not exists friend_requests_pending_idx
  on public.friend_requests(sender_id, recipient_id)
  where status = 'pending';

create index if not exists friend_requests_recipient_idx
  on public.friend_requests(recipient_id, status, created_at desc);

alter table public.friend_requests enable row level security;

drop policy if exists "friend_requests_read" on public.friend_requests;
create policy "friend_requests_read" on public.friend_requests
  for select using (auth.uid() in (sender_id, recipient_id));

drop policy if exists "friend_requests_insert" on public.friend_requests;
create policy "friend_requests_insert" on public.friend_requests
  for insert with check (
    auth.uid() = sender_id
    and status = 'pending'
    and sender_id <> recipient_id
  );

-- Seul le destinataire répond. Il ne peut pas réécrire l'identité de
-- la demande : la politique de colonnes est portée par le `revoke`
-- ci-dessous.
drop policy if exists "friend_requests_respond" on public.friend_requests;
create policy "friend_requests_respond" on public.friend_requests
  for update using (auth.uid() = recipient_id)
  with check (
    auth.uid() = recipient_id
    and status in ('accepted', 'declined')
  );

drop policy if exists "friend_requests_cancel" on public.friend_requests;
create policy "friend_requests_cancel" on public.friend_requests
  for delete using (auth.uid() = sender_id);

revoke update on public.friend_requests from authenticated;
grant update (status, responded_at) on public.friend_requests to authenticated;

comment on table public.friend_requests is
  'Demandes d''ami : le suivi mutuel qui ouvre la messagerie privée.';
