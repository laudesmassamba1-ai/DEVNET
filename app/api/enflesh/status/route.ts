/**
 * L'intégration Shift180 est-elle ouverte ici ? Un booléen, rien d'autre :
 * les réglages ne montrent l'entrée que si elle mène quelque part.
 */

import { NextResponse } from "next/server";
import { enfleshConfigured } from "@/lib/enflesh/config";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ available: enfleshConfigured() }, { headers: { "cache-control": "no-store" } });
}
