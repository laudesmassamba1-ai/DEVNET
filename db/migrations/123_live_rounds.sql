-- 123 — Faire participer la salle, et la relire en une seule requête
--
-- Un direct n'avait que son chat et trois réactions.
--
--   1. `live_rounds` : une manche. Sondage, quiz, pronostic, nuage de mots,
--      objectif ou tirage au sort. Une seule ouverte à la fois. `live_answers`
--      garde une réponse par personne ; seul l'hôte lit celles des autres.
--   2. `live_questions` : les questions de la salle, que chacun peut appuyer.
--      L'hôte en prend une à l'antenne.
--   3. De quoi tenir un chat : retirer un message, faire taire quelqu'un,
--      ralentir le débit, mettre un message en avant.
--   4. `live_pulse` : tout ce qu'une salle relit, en un appel au lieu de six.
--      Elle s'exécute avec les droits de l'appelant : les politiques décident.

-- ------------------------------------------------------------
--  1. Les manches
-- ------------------------------------------------------------

create table if not exists public.live_rounds (
  id         uuid primary key default gen_random_uuid(),
  live_id    uuid not null references public.lives(id) on delete cascade,
  kind       text not null check (kind in ('sondage', 'quiz', 'pronostic', 'nuage', 'objectif', 'tirage')),
  title      text not null check (char_length(title) between 2 and 160),
  options    text[] not null default '{}',
  state      text not null default 'ouvert' check (state in ('ouvert', 'ferme')),
  -- Objectif : quelle réaction, combien, et le compte au départ.
  target     integer not null default 0 check (target between 0 and 1000000),
  base       integer not null default 0 check (base >= 0),
  goal_kind  text not null default 'flamme' check (goal_kind in ('flamme', 'coeur', 'eclair')),
  ends_at    timestamptz,
  -- La bonne réponse n'arrive en base qu'au moment où l'hôte la révèle.
  answer     smallint,
  -- Le compte tenu par l'appareil de l'hôte pendant la manche, refait ici à la fermeture.
  tally      jsonb not null default '[]' check (jsonb_typeof(tally) = 'array' and pg_column_size(tally) <= 8000),
  voters     integer not null default 0,
  winners    uuid[] not null default '{}' check (cardinality(winners) <= 3),
  created_at timestamptz not null default now(),
  closed_at  timestamptz
);

create index if not exists live_rounds_live_idx on public.live_rounds (live_id, created_at desc);
create unique index if not exists live_rounds_une_ouverte on public.live_rounds (live_id) where state = 'ouvert';

create table if not exists public.live_answers (
  round_id   uuid not null references public.live_rounds(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  choice     smallint,
  word       text check (word is null or char_length(word) between 1 and 24),
  created_at timestamptz not null default now(),
  primary key (round_id, user_id)
);

create table if not exists public.live_mutes (
  live_id    uuid not null references public.lives(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (live_id, user_id)
);

create or replace function public.hosts_live(p_live uuid, p_open boolean default false)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.lives l
                  where l.id = p_live and l.host_id = auth.uid() and (not p_open or l.state = 'en_direct'));
$$;

create or replace function public.hushed_in_live(p_live uuid, p_user uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.live_mutes m where m.live_id = p_live and m.user_id = p_user);
$$;

-- Le compte exact d'une manche, depuis les réponses et non depuis l'appareil de l'hôte.
create or replace function public.live_round_count(p_round uuid, p_kind text, p_options integer)
returns jsonb
language sql stable security definer
set search_path = public, pg_temp
as $$
  select case
    when p_kind = 'nuage' then coalesce((
      select jsonb_agg(jsonb_build_array(w.word, w.n) order by w.n desc, w.word)
        from (select a.word, count(*) as n from public.live_answers a
               where a.round_id = p_round and a.word is not null
               group by a.word order by n desc, a.word limit 40) w), '[]'::jsonb)
    else coalesce((
      select jsonb_agg((select count(*) from public.live_answers a where a.round_id = p_round and a.choice = o.i) order by o.i)
        from generate_series(0, greatest(p_options, 1) - 1) as o(i)), '[]'::jsonb)
  end;
$$;

create or replace function public.guard_live_round()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_choices boolean := new.kind in ('sondage', 'quiz', 'pronostic');
begin
  if tg_op = 'INSERT' then
    new.state := 'ouvert';
    new.answer := null;
    new.tally := '[]';
    new.voters := 0;
    new.winners := '{}';
    new.closed_at := null;
    new.created_at := now();
    if v_choices and (cardinality(new.options) not between 2 and 5
       or exists (select 1 from unnest(new.options) o where char_length(btrim(coalesce(o, ''))) not between 1 and 60)) then
      raise exception 'il faut deux à cinq réponses' using errcode = '23514';
    end if;
    if not v_choices then
      new.options := '{}';
    end if;
    if new.kind = 'objectif' then
      if new.target < 1 then
        raise exception 'il faut un nombre à atteindre' using errcode = '23514';
      end if;
      new.ends_at := null;
    end if;
    if new.ends_at is not null and new.ends_at not between now() and now() + interval '1 hour' then
      raise exception 'durée refusée' using errcode = '23514';
    end if;
    -- Ouvrir une manche ferme la précédente.
    update public.live_rounds set state = 'ferme' where live_id = new.live_id and state = 'ouvert';
    return new;
  end if;

  -- Une manche ne change ni de question ni de réponses en cours de route.
  if (new.live_id, new.kind, new.title, new.options, new.target, new.base, new.goal_kind, new.created_at)
     is distinct from (old.live_id, old.kind, old.title, old.options, old.target, old.base, old.goal_kind, old.created_at)
     or new.ends_at is distinct from old.ends_at then
    raise exception 'une manche ouverte ne se réécrit pas' using errcode = '42501';
  end if;
  if old.state = 'ferme' and new.state = 'ouvert' then
    raise exception 'cette manche est fermée' using errcode = '42501';
  end if;
  if new.state = 'ferme' then
    new.closed_at := coalesce(old.closed_at, now());
    if new.kind <> 'objectif' then
      new.tally := public.live_round_count(new.id, new.kind, cardinality(new.options));
      select count(*) into new.voters from public.live_answers a where a.round_id = new.id;
    end if;
  end if;
  if new.answer is distinct from old.answer
     and (new.state <> 'ferme' or new.kind not in ('quiz', 'pronostic') or old.answer is not null
          or new.answer not between 0 and cardinality(new.options) - 1) then
    raise exception 'réponse refusée' using errcode = '42501';
  end if;
  -- Un gagnant a joué, et pour un quiz il a trouvé.
  if new.winners is distinct from old.winners then
    if new.state <> 'ferme' or cardinality(old.winners) > 0 or new.kind not in ('quiz', 'pronostic', 'tirage')
       or exists (select 1 from unnest(new.winners) w
                   where not exists (select 1 from public.live_answers a
                                      where a.round_id = new.id and a.user_id = w
                                        and (new.kind = 'tirage' or a.choice = new.answer))) then
      raise exception 'gagnant refusé' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists live_rounds_guard on public.live_rounds;
create trigger live_rounds_guard before insert or update on public.live_rounds
  for each row execute function public.guard_live_round();

create or replace function public.guard_live_answer()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  r public.live_rounds%rowtype;
  v_host uuid;
begin
  -- Le verrou partagé attend une fermeture en cours : aucune voix après le compte.
  select * into r from public.live_rounds where id = new.round_id for share;
  select host_id into v_host from public.lives where id = r.live_id and state = 'en_direct';
  -- Deux secondes de grâce : le temps du réseau ne doit pas voler une réponse.
  if v_host is null or r.state <> 'ouvert' or (r.ends_at is not null and now() > r.ends_at + interval '2 seconds') then
    raise exception 'les réponses sont closes' using errcode = '42501';
  end if;
  if new.user_id = v_host or public.hushed_in_live(r.live_id, new.user_id) then
    raise exception 'réponse refusée' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if r.kind not in ('sondage', 'pronostic', 'nuage') or new.user_id <> old.user_id or new.round_id <> old.round_id then
      raise exception 'cette réponse est définitive' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
  else
    new.created_at := now();
  end if;
  if r.kind = 'nuage' then
    new.choice := null;
    new.word := lower(btrim(regexp_replace(coalesce(new.word, ''), '\s+', ' ', 'g')));
    if char_length(new.word) not between 1 and 24 then
      raise exception 'un mot de 1 à 24 lettres' using errcode = '23514';
    end if;
  else
    new.word := null;
    if r.kind = 'objectif' or new.choice is null
       or new.choice not between 0 and greatest(cardinality(r.options), 1) - 1 then
      raise exception 'réponse inconnue' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists live_answers_guard on public.live_answers;
create trigger live_answers_guard before insert or update on public.live_answers
  for each row execute function public.guard_live_answer();

alter table public.live_rounds enable row level security;
alter table public.live_answers enable row level security;
alter table public.live_mutes enable row level security;

drop policy if exists "live_rounds_read" on public.live_rounds;
create policy "live_rounds_read" on public.live_rounds for select using (true);
drop policy if exists "live_rounds_insert" on public.live_rounds;
create policy "live_rounds_insert" on public.live_rounds for insert with check (public.hosts_live(live_id, true));
drop policy if exists "live_rounds_update" on public.live_rounds;
create policy "live_rounds_update" on public.live_rounds
  for update using (public.hosts_live(live_id)) with check (public.hosts_live(live_id));

-- Un vote est secret : on relit le sien, l'hôte compte tous les autres.
drop policy if exists "live_answers_read" on public.live_answers;
create policy "live_answers_read" on public.live_answers
  for select using (
    user_id = auth.uid()
    or exists (select 1 from public.live_rounds r where r.id = round_id and public.hosts_live(r.live_id))
  );
drop policy if exists "live_answers_insert" on public.live_answers;
create policy "live_answers_insert" on public.live_answers for insert with check (user_id = auth.uid());
drop policy if exists "live_answers_update" on public.live_answers;
create policy "live_answers_update" on public.live_answers
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "live_mutes_read" on public.live_mutes;
create policy "live_mutes_read" on public.live_mutes
  for select using (user_id = auth.uid() or public.hosts_live(live_id));
drop policy if exists "live_mutes_insert" on public.live_mutes;
create policy "live_mutes_insert" on public.live_mutes
  for insert with check (user_id <> auth.uid() and public.hosts_live(live_id, true));
drop policy if exists "live_mutes_delete" on public.live_mutes;
create policy "live_mutes_delete" on public.live_mutes for delete using (public.hosts_live(live_id));

-- ------------------------------------------------------------
--  2. Les questions de la salle
-- ------------------------------------------------------------

create table if not exists public.live_questions (
  id         uuid primary key default gen_random_uuid(),
  live_id    uuid not null references public.lives(id) on delete cascade,
  author_id  uuid not null references public.users(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 3 and 200),
  state      text not null default 'attente' check (state in ('attente', 'antenne', 'repondue')),
  votes      integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists live_questions_live_idx on public.live_questions (live_id, state, votes desc);

create table if not exists public.live_question_votes (
  question_id uuid not null references public.live_questions(id) on delete cascade,
  user_id     uuid not null references public.users(id) on delete cascade,
  primary key (question_id, user_id)
);

create or replace function public.guard_live_question()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    new.state := 'attente';
    new.votes := 0;
    new.created_at := now();
    if not exists (select 1 from public.lives l where l.id = new.live_id and l.state = 'en_direct')
       or public.hushed_in_live(new.live_id, new.author_id) then
      raise exception 'question refusée' using errcode = '42501';
    end if;
    if (select count(*) from public.live_questions q
         where q.live_id = new.live_id and q.author_id = new.author_id and q.state = 'attente') >= 3 then
      raise exception 'trois questions en attente au plus' using errcode = '23514';
    end if;
    return new;
  end if;
  -- Les appuis se comptent par déclencheur, l'hôte ne change que l'état.
  if pg_trigger_depth() > 1 then
    return new;
  end if;
  new.live_id := old.live_id;
  new.author_id := old.author_id;
  new.body := old.body;
  new.votes := old.votes;
  new.created_at := old.created_at;
  if new.state = 'antenne' and old.state <> 'antenne' then
    update public.live_questions set state = 'repondue'
     where live_id = new.live_id and state = 'antenne' and id <> new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists live_questions_guard on public.live_questions;
create trigger live_questions_guard before insert or update on public.live_questions
  for each row execute function public.guard_live_question();

create or replace function public.count_question_vote()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  update public.live_questions
     set votes = votes + case when tg_op = 'INSERT' then 1 else -1 end
   where id = coalesce(new.question_id, old.question_id);
  return null;
end;
$$;

drop trigger if exists live_question_votes_count on public.live_question_votes;
create trigger live_question_votes_count after insert or delete on public.live_question_votes
  for each row execute function public.count_question_vote();

alter table public.live_questions enable row level security;
alter table public.live_question_votes enable row level security;

drop policy if exists "live_questions_read" on public.live_questions;
create policy "live_questions_read" on public.live_questions for select using (true);
drop policy if exists "live_questions_insert" on public.live_questions;
create policy "live_questions_insert" on public.live_questions for insert with check (author_id = auth.uid());
drop policy if exists "live_questions_update" on public.live_questions;
create policy "live_questions_update" on public.live_questions
  for update using (public.hosts_live(live_id)) with check (public.hosts_live(live_id));
drop policy if exists "live_questions_delete" on public.live_questions;
create policy "live_questions_delete" on public.live_questions
  for delete using (author_id = auth.uid() or public.hosts_live(live_id));

drop policy if exists "live_question_votes_read" on public.live_question_votes;
create policy "live_question_votes_read" on public.live_question_votes for select using (user_id = auth.uid());
drop policy if exists "live_question_votes_insert" on public.live_question_votes;
create policy "live_question_votes_insert" on public.live_question_votes
  for insert with check (
    user_id = auth.uid()
    and exists (select 1 from public.live_questions q join public.lives l on l.id = q.live_id
                 where q.id = question_id and q.state = 'attente' and l.state = 'en_direct')
  );
drop policy if exists "live_question_votes_delete" on public.live_question_votes;
create policy "live_question_votes_delete" on public.live_question_votes for delete using (user_id = auth.uid());

-- ------------------------------------------------------------
--  3. Tenir le chat
-- ------------------------------------------------------------

alter table public.lives
  add column if not exists slow_s integer not null default 0,
  add column if not exists spot_id uuid references public.live_messages(id) on delete set null,
  -- L'appareil qui diffuse : l'hôte peut piloter depuis un second, sans qu'ils se coupent.
  add column if not exists air_id uuid;
-- Le second appareil de l'hôte prévient le premier : même personne des deux côtés.
alter table public.live_signals drop constraint if exists live_signals_deux_personnes;
alter table public.lives drop constraint if exists lives_slow_check;
alter table public.lives add constraint lives_slow_check check (slow_s between 0 and 120);

alter table public.live_messages add column if not exists hidden_at timestamptz;

create or replace function public.guard_live_message()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  v_host uuid;
  v_slow integer;
begin
  if tg_op = 'UPDATE' then
    -- Retirer un message efface son texte : il ne reste pas lisible par l'API.
    new := old;
    new.hidden_at := now();
    new.body := '·';
    return new;
  end if;
  select host_id, slow_s into v_host, v_slow from public.lives where id = new.live_id;
  new.created_at := now();
  new.hidden_at := null;
  if new.author_id = v_host then
    return new;
  end if;
  if public.hushed_in_live(new.live_id, new.author_id) then
    raise exception 'l''hôte t''a retiré la parole' using errcode = '42501';
  end if;
  if v_slow > 0 and exists (select 1 from public.live_messages m
                             where m.live_id = new.live_id and m.author_id = new.author_id
                               and m.created_at > now() - make_interval(secs => v_slow)) then
    raise exception 'le chat est ralenti' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists live_messages_guard on public.live_messages;
create trigger live_messages_guard before insert or update on public.live_messages
  for each row execute function public.guard_live_message();

drop policy if exists "live_messages_hide" on public.live_messages;
create policy "live_messages_hide" on public.live_messages
  for update using (author_id = auth.uid() or public.hosts_live(live_id))
  with check (author_id = auth.uid() or public.hosts_live(live_id));

-- ------------------------------------------------------------
--  4. Le pouls de la salle
-- ------------------------------------------------------------

-- `p_since` : le dernier message déjà lu. `p_sig` : l'empreinte de l'état déjà
-- connu ; s'il n'a pas changé, il ne repart pas. `p_beat` : « je suis là ».
create or replace function public.live_pulse(
  p_live uuid,
  p_since timestamptz default null,
  p_sig text default '',
  p_beat boolean default false
)
returns jsonb
language plpgsql volatile security invoker
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_live public.lives%rowtype;
  v_round public.live_rounds%rowtype;
  v_host boolean;
  v_room jsonb;
  v_lines jsonb;
  v_gone jsonb;
  v_answers jsonb;
  v_sig text;
begin
  select * into v_live from public.lives where id = p_live;
  if v_live.id is null then
    return jsonb_build_object('now', now(), 'live', null);
  end if;
  v_host := v_me is not null and v_me = v_live.host_id;

  if p_beat and v_me is not null and v_live.state = 'en_direct' then
    if v_host then
      update public.lives set host_seen_at = now() where id = p_live returning * into v_live;
    else
      insert into public.live_viewers (live_id, user_id) values (p_live, v_me)
      on conflict (live_id, user_id) do update set seen_at = now();
    end if;
  end if;

  select * into v_round from public.live_rounds r
   where r.live_id = p_live and (r.state = 'ouvert' or r.closed_at > now() - interval '3 minutes')
   order by r.created_at desc limit 1;

  v_room := jsonb_build_object(
    'live', (to_jsonb(v_live) - 'host_seen_at') || jsonb_build_object('host', (
      select jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color,
        'avatar_url', u.avatar_url, 'account_type', u.account_type, 'verified', u.verified, 'is_admin', u.is_admin,
        'filiere', u.filiere, 'niveau', u.niveau)
        from public.users u where u.id = v_live.host_id)),
    'viewers', (select count(*) from public.live_viewers v
                 where v.live_id = p_live and v.user_id <> v_live.host_id and v.seen_at > now() - interval '75 seconds'),
    'totals', (select coalesce(jsonb_object_agg(x.kind, x.n), '{}'::jsonb)
                 from (select kind, sum(count) as n from public.live_reactions where live_id = p_live group by kind) x),
    'mine', (select coalesce(jsonb_object_agg(x.kind, x.count), '{}'::jsonb)
               from public.live_reactions x where x.live_id = p_live and x.user_id = v_me),
    'guests', (select coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object('user', (
                 select jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url)
                   from public.users u where u.id = g.user_id)) order by g.created_at), '[]'::jsonb)
                 from public.live_guests g where g.live_id = p_live),
    'round', case when v_round.id is null then null else to_jsonb(v_round) || jsonb_build_object('won', (
               select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url)
                        order by array_position(v_round.winners, u.id)), '[]'::jsonb)
                 from public.users u where u.id = any (v_round.winners))) end,
    'answer', (select jsonb_build_object('choice', a.choice, 'word', a.word)
                 from public.live_answers a where a.round_id = v_round.id and a.user_id = v_me),
    'questions', (select coalesce(jsonb_agg(q.row order by q.air desc, q.votes desc, q.created_at), '[]'::jsonb)
                    from (select k.state = 'antenne' as air, k.votes, k.created_at,
                                 to_jsonb(k) || jsonb_build_object(
                                   'author', (select jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url)
                                                from public.users u where u.id = k.author_id),
                                   'voted', exists (select 1 from public.live_question_votes z where z.question_id = k.id and z.user_id = v_me)) as row
                            from public.live_questions k
                           where k.live_id = p_live and k.state <> 'repondue'
                           order by air desc, k.votes desc, k.created_at limit 40) q),
    'spot', (select to_jsonb(m) || jsonb_build_object('author', (
               select jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url)
                 from public.users u where u.id = m.author_id))
               from public.live_messages m where m.id = v_live.spot_id and m.live_id = p_live and m.hidden_at is null),
    'hushed', (select coalesce(jsonb_agg(m.user_id order by m.user_id), '[]'::jsonb) from public.live_mutes m where m.live_id = p_live)
  );
  v_sig := md5(v_room::text);

  -- Une marge couvre un message daté avant le dernier lu mais validé après lui.
  select coalesce(jsonb_agg(t.row order by t.created_at), '[]'::jsonb) into v_lines
    from (select m.created_at, to_jsonb(m) || jsonb_build_object('author', (
                   select jsonb_build_object('id', u.id, 'prenom', u.prenom, 'pseudo', u.pseudo, 'avatar_color', u.avatar_color, 'avatar_url', u.avatar_url)
                     from public.users u where u.id = m.author_id)) as row
            from public.live_messages m
           where m.live_id = p_live and m.hidden_at is null
             and (p_since is null or m.created_at > p_since - interval '4 seconds')
           order by m.created_at desc limit 60) t;
  select coalesce(jsonb_agg(m.id), '[]'::jsonb) into v_gone
    from public.live_messages m where m.live_id = p_live and m.hidden_at > now() - interval '2 minutes';

  -- L'hôte seul reçoit les réponses une à une : c'est son appareil qui compte.
  if v_host and v_round.state = 'ouvert' then
    select coalesce(jsonb_agg(jsonb_build_array(a.user_id, a.choice, a.word, a.created_at)), '[]'::jsonb)
      into v_answers from public.live_answers a where a.round_id = v_round.id;
  end if;

  return jsonb_build_object(
    'now', now(),
    'seen', v_live.host_seen_at,
    'sig', v_sig,
    'room', case when v_sig = p_sig then null else v_room end,
    'lines', v_lines,
    'gone', v_gone,
    'answers', v_answers
  );
end;
$$;

revoke all on function public.guard_live_round() from public, anon, authenticated;
revoke all on function public.guard_live_answer() from public, anon, authenticated;
revoke all on function public.guard_live_question() from public, anon, authenticated;
revoke all on function public.guard_live_message() from public, anon, authenticated;
revoke all on function public.count_question_vote() from public, anon, authenticated;
revoke all on function public.live_round_count(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.hosts_live(uuid, boolean) to anon, authenticated;
grant execute on function public.hushed_in_live(uuid, uuid) to anon, authenticated;
grant execute on function public.live_pulse(uuid, timestamptz, text, boolean) to anon, authenticated;
