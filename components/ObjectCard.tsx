"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { FxIcon, type FxIconName } from "@/components/flamme/FxIcon";
import { fetchObject, objectsIn, type FoundObject, type ObjectKind, type ObjectRef } from "@/lib/objects";

const ICON: Record<ObjectKind, FxIconName> = {
  direct: "live", publication: "msg", projet: "package", lecon: "course", chapitre: "book", membre: "user", communaute: "users",
};

export function useObject(ref: ObjectRef | null): FoundObject | null | undefined {
  const [found, setFound] = useState<{ path: string; value: FoundObject | null } | null>(null);
  const path = ref?.path ?? "";
  useEffect(() => {
    if (!ref) return;
    let alive = true;
    void fetchObject(ref).then((value) => alive && setFound({ path: ref.path, value }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- l'adresse identifie l'objet
  }, [path]);
  return found?.path === path ? found.value : undefined;
}

/** Un objet de DevNet, le même visage partout : message, commentaire, fil, direct. */
export function ObjectCard({ object, still = false }: {
  object: ObjectRef;
  /** Montrée sans mener nulle part : l'hôte ne doit pas quitter sa salle d'un appui. */
  still?: boolean;
}) {
  const found = useObject(object);
  // Rien à montrer tant qu'on ne sait pas : l'adresse reste lisible à côté.
  if (!found) return null;
  const face = (
    <>
        {found.who ? (
          <Avatar name={found.who.prenom} handle={found.who.pseudo} color={found.who.avatar_color} src={found.who.avatar_url} px={42} ring />
        ) : (
          <span className="ob-ic"><FxIcon name={ICON[found.kind]} size={21} /></span>
        )}
        <span className="ob-txt">
          <b>{found.title}</b>
          <small>{found.note}</small>
        </span>
        {found.action && !still ? <span className="ob-act">{found.action}</span> : null}
    </>
  );
  return (
    <span className="ob" data-kind={found.kind} data-live={found.live || undefined}>
      {still ? <span className="ob-go">{face}</span> : (
        <Link href={found.path} data-inline-link className="ob-go" onClick={(event) => event.stopPropagation()}>{face}</Link>
      )}
    </span>
  );
}

/** Les cartes des objets cités dans un texte. */
export function ObjectCards({ text }: { text: string | null | undefined }) {
  const refs = text && text.includes("/") ? objectsIn(text) : [];
  return refs.map((ref) => <ObjectCard key={ref.path} object={ref} />);
}
