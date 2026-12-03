"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ADMIN_MODULES, adminModuleStatus, type AdminModuleKey } from "@/lib/admin-modules";

export function AdminConsoleNav({ active }: { active: AdminModuleKey }) {
  const router = useRouter();
  const activeHref = ADMIN_MODULES.find((module) => module.key === active)?.href;

  return (
    <div className="border-b border-line-2 px-(--gutter) py-3">
      <nav
        aria-label="Modules d'administration"
        className="hidden flex-wrap justify-center gap-x-1 gap-y-0.5 shell:flex"
      >
        {ADMIN_MODULES.map((module) => (
          <Link
            key={module.key}
            href={module.href}
            aria-current={active === module.key ? "page" : undefined}
            className={`inline-flex min-h-10 shrink-0 items-center rounded-(--radius-input)
              px-2.5 text-12 transition-colors duration-(--d-fast)
              ${active === module.key
                ? "bg-surface-2 font-semibold text-signal"
                : "text-chalk-3 hover:bg-surface-2 hover:text-chalk"}`}
          >
            {module.label}
            {adminModuleStatus(module) === "partiel" && (
              <>
                <span aria-hidden className="ml-1 size-1.5 rounded-full bg-signal/60" />
                <span className="sr-only"> — module partiel</span>
              </>
            )}
          </Link>
        ))}
      </nav>

      <label className="block shell:hidden">
        <span className="sr-only">Choisir un module d&apos;administration</span>
        <select
          value={activeHref}
          onChange={(event) => router.push(event.target.value)}
          className="min-h-(--h-tap) w-full rounded-(--radius-input)
            border border-line-2 bg-surface px-3 text-15 text-chalk
            focus-visible:outline-2 focus-visible:outline-offset-2
            focus-visible:outline-signal"
        >
          {ADMIN_MODULES.map((module) => (
            <option key={module.key} value={module.href}>
              {/* Le nom d'abord. « P0 · Radar » en tête faisait du niveau
              de priorité interne le libellé principal : un· administrateur
              qui cherche « Sécurité » balayait dix lignes de P0/P1. La
              priorité repasse en indicateur secondaire. */}
              {module.label}
              {adminModuleStatus(module) === "partiel" ? " — incomplet" : ""}
              {` (${module.priority})`}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
