"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { RemoteImage } from "@/components/RemoteImage";
import type { SalonApi } from "@/components/groups/salon/useSalon";
import { useToast } from "@/components/Toast";
import { addCategory, addEmoji, addRobot, arrangeChannels, dropCategory, dropEmoji, dropRobot, emojiName, fetchRobots, kindIcon, nameOfChannel, renameCategory, shelves, type Robot } from "@/lib/groups/salon";
import { uploadMedia } from "@/lib/media";
import { focusOnMount } from "@/lib/focus-on-mount";
import { listTime } from "@/lib/utils";

/** Ranger les canaux : monter, descendre, changer de catégorie. */
export function ShelvesPanel({ salon, onChannel }: { salon: SalonApi; onChannel: (id: string | null) => void }) {
  const toast = useToast();
  const [adding, setAdding] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [dropping, setDropping] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = shelves(salon.channels ?? [], salon.categories);
  async function run(work: Promise<string | null>, said?: string) {
    setBusy(true);
    const error = await work;
    await salon.reloadChannels();
    setBusy(false);
    if (error) return toast(error, "err");
    if (said) toast(said);
  }
  /** Déplace un canal d'un cran ; au bord d'une catégorie, il passe dans la voisine. */
  const move = (shelf: number, at: number, by: -1 | 1) => {
    const next = rows.map((one) => ({ ...one, channels: [...one.channels] }));
    const [one] = next[shelf].channels.splice(at, 1);
    const to = at + by;
    if (to >= 0 && to <= next[shelf].channels.length) next[shelf].channels.splice(to, 0, one);
    else if (next[shelf + by]) next[shelf + by].channels.splice(by > 0 ? 0 : next[shelf + by].channels.length, 0, one);
    else if (by < 0 && next[shelf].category) next.unshift({ category: null, channels: [one] });
    else return;
    void run(arrangeChannels(salon.id, next));
  };
  const moveShelf = (shelf: number, by: -1 | 1) => {
    const next = [...rows];
    const [one] = next.splice(shelf, 1);
    next.splice(shelf + by, 0, one);
    void run(arrangeChannels(salon.id, next));
  };
  const first = rows.findIndex((one) => one.category !== null);
  return (
    <div className="sh" aria-busy={busy}>
      <button type="button" className="ev-cta" onClick={() => onChannel(null)}>Nouveau canal</button>
      {rows.map(({ category, channels }, shelf) => (
        <section key={category?.id ?? "seuls"}>
          {category ? (
            <div className="sh-h">
              {renaming?.id === category.id ? (
                <form onSubmit={(e) => { e.preventDefault(); void run(renameCategory(category.id, renaming.name)).then(() => setRenaming(null)); }}>
                  <input ref={focusOnMount} className="cx-in" aria-label="Nom de la catégorie" value={renaming.name} maxLength={32} onChange={(e) => setRenaming({ ...renaming, name: e.target.value })} />
                  <button type="submit" className="ev-b" data-kind="or" disabled={!renaming.name.trim()}>Garder</button>
                </form>
              ) : (
                <>
                  <h3>{category.name}</h3>
                  <button type="button" className="ib" aria-label={`Monter ${category.name}`} disabled={busy || shelf <= first} onClick={() => moveShelf(shelf, -1)}><FxIcon name="up" size={18} /></button>
                  <button type="button" className="ib" aria-label={`Descendre ${category.name}`} disabled={busy || shelf === rows.length - 1} onClick={() => moveShelf(shelf, 1)}><FxIcon name="down" size={18} /></button>
                  <button type="button" className="ib" aria-label={`Renommer ${category.name}`} onClick={() => setRenaming({ id: category.id, name: category.name })}><FxIcon name="edit" size={18} /></button>
                  <button type="button" className="ib" aria-label={`Supprimer ${category.name}`} onClick={() => setDropping(dropping === category.id ? "" : category.id)}><FxIcon name="trash" size={18} /></button>
                </>
              )}
            </div>
          ) : rows.length > 1 ? <div className="sh-h"><h3>Sans catégorie</h3></div> : null}
          {category && dropping === category.id ? <p className="sh-ask"><span>Ses canaux restent, sans catégorie.</span><button type="button" className="ev-b" data-kind="out" disabled={busy} onClick={() => void run(dropCategory(category.id), "Catégorie supprimée").then(() => setDropping(""))}>Supprimer</button></p> : null}
          <ul>
            {channels.map((one, at) => (
              <li key={one.id}>
                <button type="button" className="sh-c" onClick={() => onChannel(one.id)}><FxIcon name={kindIcon(one)} size={18} /><span>{nameOfChannel(one)}</span></button>
                <button type="button" className="ib" aria-label={`Monter ${nameOfChannel(one)}`} disabled={busy || (shelf === 0 && at === 0 && !category)} onClick={() => move(shelf, at, -1)}><FxIcon name="up" size={18} /></button>
                <button type="button" className="ib" aria-label={`Descendre ${nameOfChannel(one)}`} disabled={busy || (shelf === rows.length - 1 && at === channels.length - 1)} onClick={() => move(shelf, at, 1)}><FxIcon name="down" size={18} /></button>
              </li>
            ))}
            {channels.length === 0 ? <li className="lvs-note">Aucun canal ici.</li> : null}
          </ul>
        </section>
      ))}
      <form className="sh-new" onSubmit={(e) => { e.preventDefault(); if (adding.trim()) void run(addCategory(salon.id, adding, salon.categories.length + 1), "Catégorie créée").then(() => setAdding("")); }}>
        <input className="cx-in" value={adding} maxLength={32} placeholder="Nouvelle catégorie" aria-label="Nouvelle catégorie" onChange={(e) => setAdding(e.target.value)} />
        <button type="submit" className="ev-b" data-kind="or" disabled={busy || !adding.trim()}>Créer</button>
      </form>
    </div>
  );
}

/** Une image ramenée à un petit carré, sans la déformer. */
async function small(file: File): Promise<File> {
  // Un GIF animé perdrait son mouvement : on l'envoie tel quel.
  if (file.type === "image/gif") return file;
  try {
    const image = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ratio = Math.min(128 / image.width, 128 / image.height);
    const [w, h] = [image.width * ratio, image.height * ratio];
    canvas.getContext("2d")?.drawImage(image, (128 - w) / 2, (128 - h) / 2, w, h);
    image.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.9));
    return blob ? new File([blob], "emoji.webp", { type: blob.type }) : file;
  } catch {
    return file;
  }
}

/** Les emojis du salon. */
export function EmojisPanel({ salon, me }: { salon: SalonApi; me: string }) {
  const toast = useToast();
  const [file, setFile] = useState<{ file: File; preview: string } | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [dropping, setDropping] = useState("");
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.preview); }, [file]);
  const tag = emojiName(name);
  const taken = salon.emojis.some((one) => one.name === tag);
  async function add() {
    if (!file || tag.length < 2 || taken) return;
    setBusy(true);
    const sent = await uploadMedia(await small(file.file));
    const error = sent.ok ? await addEmoji(salon.id, me, tag, sent.media.url) : sent.error;
    setBusy(false);
    if (error) return toast(error, "err");
    toast(`:${tag}: est prêt`);
    setFile(null);
    setName("");
    await salon.reloadEmojis();
  }
  return (
    <div className="fm">
      <p className="lvs-note">Ils s&apos;écrivent « :nom: » dans les messages et servent de réaction, seulement dans ce salon.</p>
      <div className="emo-new">
        <label className="emo-pick">
          {file ? <RemoteImage src={file.preview} alt="" /> : <FxIcon name="image" size={24} />}
          <input type="file" accept="image/png,image/webp,image/gif,image/jpeg" className="sr-only" aria-label="Choisir une image" onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (!picked) return;
            setFile({ file: picked, preview: URL.createObjectURL(picked) });
            if (!name) setName(emojiName(picked.name.replace(/\.[^.]+$/, "")));
          }} />
        </label>
        <label>Nom<input className="cx-in" value={name} maxLength={24} placeholder="bravo" onChange={(e) => setName(e.target.value)} /></label>
        <button type="button" className="ev-b" data-kind="or" disabled={busy || !file || tag.length < 2 || taken} onClick={() => void add()}>{busy ? "Envoi…" : "Ajouter"}</button>
      </div>
      {name && (taken || tag !== name) ? <p className="lvs-note" role="status">{taken ? "Ce nom est déjà pris." : `Il s'écrira :${tag}:`}</p> : null}
      <ul className="emo-l">
        {salon.emojis.map((one) => (
          <li key={one.id}>
            <RemoteImage src={one.url} alt="" width={32} height={32} /><b>:{one.name}:</b>
            {dropping === one.id ? <button type="button" className="ev-b" data-kind="out" onClick={() => void dropEmoji(one.id).then(async (error) => { if (error) return toast(error, "err"); await salon.reloadEmojis(); setDropping(""); })}>Supprimer</button>
              : <button type="button" className="ib" aria-label={`Supprimer ${one.name}`} onClick={() => setDropping(one.id)}><FxIcon name="trash" size={18} /></button>}
          </li>
        ))}
      </ul>
      {salon.emojis.length === 0 ? <p className="lvs-note">Aucun emoji pour l&apos;instant.</p> : null}
    </div>
  );
}

/** Les robots : une adresse par programme qui écrit dans un canal. */
export function RobotsPanel({ salon }: { salon: SalonApi }) {
  const toast = useToast();
  const [robots, setRobots] = useState<Robot[] | null>(null);
  const [name, setName] = useState("");
  const rooms = (salon.channels ?? []).filter((one) => one.kind === "texte" || one.kind === "annonces");
  const [channel, setChannel] = useState(rooms[0]?.id ?? "");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [dropping, setDropping] = useState("");
  const { id } = salon;
  useEffect(() => {
    let alive = true;
    void fetchRobots(id).then((next) => { if (alive) setRobots(next); });
    return () => { alive = false; };
  }, [id]);
  const refresh = async () => setRobots(await fetchRobots(id));
  const example = `curl -X POST '${address}' -H 'Content-Type: application/json' -d '{"text":"Bonjour"}'`;
  const copy = (text: string, said: string) => void navigator.clipboard.writeText(text).then(() => toast(said), () => toast("Copie impossible", "err"));
  return (
    <div className="fm">
      <p className="lvs-note">Un robot reçoit une adresse. Ton programme y envoie un texte, et il apparaît dans le canal : fin d&apos;un test, nouvelle version, rappel.</p>
      {address ? (
        <section className="rob-new">
          <h3>L&apos;adresse de ton robot</h3>
          <p className="lvs-note">Copie-la maintenant : elle ne sera plus jamais affichée. Qui la connaît peut écrire dans ce canal.</p>
          <code>{address}</code>
          <div className="pck"><button type="button" onClick={() => copy(address, "Adresse copiée")}>Copier l&apos;adresse</button><button type="button" onClick={() => copy(example, "Exemple copié")}>Copier un exemple</button><button type="button" onClick={() => setAddress("")}>C&apos;est fait</button></div>
        </section>
      ) : (
        <>
          <label>Nom du robot<input className="cx-in" value={name} maxLength={32} placeholder="Tests" onChange={(e) => setName(e.target.value)} /></label>
          <fieldset className="cx"><legend>Il écrit dans</legend><div className="pck">{rooms.map((one) => <button key={one.id} type="button" aria-pressed={channel === one.id} onClick={() => setChannel(one.id)}>{nameOfChannel(one)}</button>)}</div></fieldset>
          <button type="button" className="ev-cta" disabled={busy || name.trim().length < 2 || !channel} onClick={() => { setBusy(true); void addRobot(channel, name.trim()).then(async (made) => { setBusy(false); if (!made.address) return toast(made.error ?? "Robot non créé, réessaie", "err"); setAddress(made.address); setName(""); await refresh(); }); }}>Créer le robot</button>
        </>
      )}
      <ul className="gd-l">
        {robots?.map((one) => (
          <li key={one.id}>
            <span className="gm-bot" aria-hidden="true"><FxIcon name="code" size={18} /></span>
            <span><b>{one.name}</b><small>{nameOfChannel(rooms.find((room) => room.id === one.channel_id) ?? { name: "Canal supprimé", slug: "" })}, {one.last_used_at ? `a écrit ${listTime(one.last_used_at)}` : "n'a encore rien écrit"}</small></span>
            {dropping === one.id ? <button type="button" className="ev-b" data-kind="out" onClick={() => void dropRobot(one.id).then(async (error) => { if (error) return toast(error, "err"); setDropping(""); await refresh(); })}>Couper</button>
              : <button type="button" className="ib" aria-label={`Supprimer ${one.name}`} onClick={() => setDropping(one.id)}><FxIcon name="trash" size={18} /></button>}
          </li>
        ))}
      </ul>
    </div>
  );
}
