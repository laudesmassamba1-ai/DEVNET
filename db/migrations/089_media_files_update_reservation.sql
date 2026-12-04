-- 089 — Une réservation média peut être finalisée
--
-- La table `media_files` autorisait l'insertion et la suppression au
-- propriétaire, jamais la mise à jour. Or le téléversement réserve la
-- ligne (octets et URL vides), écrit l'objet, puis la complète. Sans
-- policy UPDATE, PostgreSQL ne met à jour aucune ligne : le chemin était
-- libéré et l'envoi répondait 409. La photo n'a donc jamais pu aboutir.
--
-- La policy reste étroite : seule une ligne encore vide de contenu et
-- d'URL est modifiable. Une fois les octets ou l'URL posés, la ligne ne
-- correspond plus à `using` et devient immuable pour le client — les
-- empreintes de modération (`phash`) ne peuvent pas être réécrites.
--
-- `with check` interdit aussi de changer de propriétaire.

drop policy if exists "media_files_update_reservation" on public.media_files;
create policy "media_files_update_reservation" on public.media_files
  for update
  to authenticated
  using (
    owner_id = auth.uid()
    and octet_length(bytes) = 0
    and url = ''
  )
  with check (owner_id = auth.uid());

comment on policy "media_files_update_reservation" on public.media_files is
'Finalise une réservation média (octets/URL encore vides) ; une ligne aboutie n''est plus modifiable.';