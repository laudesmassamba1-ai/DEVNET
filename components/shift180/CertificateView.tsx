"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { Diplome } from "@/components/shift180/Diplome";
import { Share } from "@/components/shift180/Share";
import { useSession } from "@/hooks/useSession";
import { isDemoMode } from "@/lib/backend";
import { fetchCertificates } from "@/lib/cours/examens/client";
import { FINAL, SUBJECTS, type Certificate } from "@/lib/cours/examens/regles";

const still = () => () => undefined;

/** Un certificat ouvert par son code : le voir, le vérifier, l'imprimer, le partager. */
export function CertificateView({ code, found }: { code: string; found: Certificate | "down" | null }) {
  const { profile } = useSession();
  const me = profile?.id ?? null;
  const host = useSyncExternalStore(still, () => window.location.host, () => "devnet");
  const [mine, setMine] = useState<Certificate[] | null>(null);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    void fetchCertificates(me).then((list) => {
      if (alive) setMine(list);
    });
    return () => {
      alive = false;
    };
  }, [me]);

  /* En démonstration, le certificat n'existe que sur cet appareil. */
  const own = mine?.find((one) => one.code === code.toUpperCase());
  const certificate = found && found !== "down" ? found : (own ?? null);

  if (!certificate) {
    if (found === null && isDemoMode() && mine === null) return <div className="s18-wait" role="status" aria-label="Chargement du certificat"><span /></div>;
    return (
      <section className="s18-step">
        <h1 className="disp">{found === "down" ? "La vérification ne répond pas" : "Aucun certificat à ce code"}</h1>
        <p>{found === "down" ? "Réessaie dans un instant." : "Vérifie le code. S’il est correct, ce certificat n’existe pas."}</p>
        <Link href="/" className="btn pri lg">Ouvrir DevNet</Link>
      </section>
    );
  }

  const title = certificate.exam === FINAL ? "Diplôme" : "Certificat";
  const url = `https://${host}/diplome/${certificate.code}`;
  return (
    <div className="diplome-page">
      {/* Le sens de la feuille ne vaut que pour cette page. */}
      <style>{"@page { size: A4 landscape; margin: 8mm; }"}</style>
      <h1 className="disp">{title} de {certificate.name}</h1>
      <p className="diplome-page__say">
        <FxIcon name={certificate.demo ? "info" : "verified"} size={20} />
        {certificate.demo ? "Certificat de démonstration, sans valeur." : "Certificat authentique, délivré par DevNet."}
      </p>
      <Diplome certificate={certificate} host={host} />
      <div className="diplome-page__go">
        <button type="button" className="btn pri lg" onClick={() => window.print()}>
          <FxIcon name="download" size={18} />
          Imprimer ou garder en PDF
        </button>
        {own ? (
          <button type="button" className="btn lg" onClick={() => setSharing(true)}>
            <FxIcon name="share" size={18} />
            Partager sur le fil
          </button>
        ) : null}
        {certificate.demo ? null : (
          <button
            type="button"
            className="btn lg"
            onClick={() => {
              void navigator.clipboard.writeText(url).then(() => setCopied(true), () => undefined);
            }}
          >
            <FxIcon name={copied ? "check" : "link"} size={18} />
            <Swap>{copied ? "Lien copié" : "Copier le lien"}</Swap>
          </button>
        )}
      </div>
      {me && own ? (
        <Share me={me} open={sharing} onClose={() => setSharing(false)} text={`${title} obtenu : ${SUBJECTS[certificate.exam]}, ${certificate.score} % à l’examen.${certificate.demo ? "" : `\n${url}`}\n\n#shift180`} />
      ) : null}
    </div>
  );
}
