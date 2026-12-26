import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { PublicShell } from "@/components/flamme/PublicShell";

export const metadata: Metadata = {
  title: "Page introuvable — DevNet",
};

export default function NotFound() {
  return (
    <PublicShell signedOut={false}>
      <div className="dn-empty">
        <Image src="/stickers/mot-404.svg" alt="" width={190} height={190} unoptimized priority />
        <h1 className="disp" style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.05 }}>
          Cette page n’existe pas
        </h1>
        <p>Le lien est peut-être ancien, ou le contenu a été supprimé.</p>
        <div className="dn-empty__act">
          <Link href="/feed" className="btn pri lg">Aller au fil</Link>
          <Link href="/decouvrir" className="btn soft lg">Explorer</Link>
        </div>
      </div>
    </PublicShell>
  );
}
