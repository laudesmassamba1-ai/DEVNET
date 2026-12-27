import type { Metadata } from "next";
import { PublicShell } from "@/components/flamme/PublicShell";
import { CertificateView } from "@/components/shift180/CertificateView";
import { labelOf, SUBJECTS, type Certificate } from "@/lib/cours/examens/regles";
import { currentUserId } from "@/lib/api/server";
import { getPostgresPool } from "@/platform/infrastructure/postgres/pool";

export const dynamic = "force-dynamic";

/** Le code suffit à lire un certificat : c'est ce que le membre partage. */
async function read(raw: string): Promise<Certificate | "down" | null> {
  const code = decodeURIComponent(raw).toUpperCase();
  if (!/^DN-[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(code) || process.env.NEXT_PUBLIC_FORCE_DEMO === "true") return null;
  try {
    const { rows } = await getPostgresPool().query<Omit<Certificate, "issued_at"> & { issued_at: Date }>(
      "select code, exam, name, score, issued_at from public.shift180_certificates where code = $1",
      [code],
    );
    return rows[0] ? { ...rows[0], issued_at: rows[0].issued_at.toISOString() } : null;
  } catch {
    return "down";
  }
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const found = await read((await params).code);
  if (!found || found === "down") return { title: "Certificat — DevNet", robots: { index: false } };
  const title = `${found.name}, ${labelOf(found.exam).toLowerCase()} — DevNet`;
  const description = `${SUBJECTS[found.exam]}, ${found.score} % de bonnes réponses. Certificat vérifiable sur DevNet.`;
  /* La personne choisit à qui envoyer son lien : les moteurs ne l'indexent pas. */
  return { title, description, robots: { index: false }, openGraph: { title, description } };
}

export default async function DiplomaPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [found, me] = await Promise.all([read(code), currentUserId().catch(() => null)]);
  return (
    <PublicShell signedOut={!me && process.env.NEXT_PUBLIC_FORCE_DEMO !== "true"}>
      <CertificateView code={decodeURIComponent(code)} found={found} />
    </PublicShell>
  );
}
