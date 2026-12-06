-- 103 — État micro/caméra des appels.
--
-- Une enveloppe `media` porte deux booléens, réémis à chaque bascule et à
-- l'arrivée d'un pair. Aucun média ne transite par la base : c'est le même
-- canal que les offres SDP, avec la même purge.

alter table public.call_signals
  drop constraint if exists call_signals_kind_check;

alter table public.call_signals
  add constraint call_signals_kind_check
  check (kind in ('offer', 'answer', 'ice', 'join', 'leave', 'media'));

comment on column public.call_signals.kind is
  'Nature de l''enveloppe : offre/réponse SDP, candidat ICE, ou état micro/caméra.';
