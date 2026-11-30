"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";

type Relation = { id: string };

export function ProtectionMenu({
  targetId,
  targetPseudo,
  onBlocked,
}: {
  targetId: string;
  targetPseudo: string;
  onBlocked?: (blocked: boolean) => void;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [muted, setMuted] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  async function load() {
    try {
      const response = await fetch("/api/protection", { cache: "no-store" });
      if (response.status === 401) {
        toast("Connecte-toi pour protéger ton compte", "err");
        setOpen(false);
        return;
      }
      if (!response.ok) throw new Error("lecture impossible");
      const data = (await response.json()) as { blocks: Relation[]; mutes: Relation[] };
      setBlocked(data.blocks.some((row) => row.id === targetId));
      setMuted(data.mutes.some((row) => row.id === targetId));
      setLoaded(true);
    } catch {
      toast("Impossible de lire tes protections", "err");
    }
  }

  function show() {
    setOpen(true);
    if (!loaded) void load();
  }

  async function apply(action: "block" | "unblock" | "mute" | "unmute") {
    setPending(action);
    try {
      const response = await fetch("/api/protection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, userId: targetId }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        toast(data.error ?? "Action impossible", "err");
        return;
      }
      if (action === "block" || action === "unblock") {
        const next = action === "block";
        setBlocked(next);
        onBlocked?.(next);
        toast(next ? `@${targetPseudo} est bloqué` : `@${targetPseudo} est débloqué`);
      } else {
        const next = action === "mute";
        setMuted(next);
        toast(
          next
            ? `@${targetPseudo} est mis en sourdine`
            : `@${targetPseudo} réapparaît dans ton fil`,
        );
      }
    } catch {
      toast("Réseau indisponible", "err");
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="inline-flex items-center gap-1.5 rounded-(--radius-chip)
          border-(--bw-thin) border-line px-2 py-1 btn-action text-chalk-4
          transition-[color,border-color] duration-(--d-fast)
          hover:border-signal hover:text-signal"
      >
        <Icon name="shield" size={12} />
        protéger
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={`Protéger mon compte de @${targetPseudo}`}
        footer={
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/settings/protection"
              className="font-mono text-12 text-signal underline-sweep"
            >
              Toutes mes protections
            </Link>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex h-(--h-tap) items-center justify-center rounded-(--radius-input)
                border border-line-3 px-4 font-mono text-12 text-chalk-2 hover:border-signal"
            >
              Fermer
            </button>
          </div>
        }
      >
        <p className="text-13 leading-relaxed text-chalk-2">
          Choisis ce que tu ne veux plus voir. Ces gestes sont réversibles et
          ne préviennent pas la personne.
        </p>

        {!loaded ? (
          <p className="mt-4 font-mono text-12 text-chalk-4" aria-live="polite">
            Lecture de tes protections…
          </p>
        ) : (
          <div className="mt-4 space-y-2">
            <section className="rounded-(--radius-card) border border-line-2 p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-13 font-semibold text-chalk">Bloquer @{targetPseudo}</h3>
                  <p className="mt-1 text-12 leading-relaxed text-chalk-4">
                    Ses publications, commentaires et messages ne t&apos;apparaissent
                    plus. La personne ne peut plus t&apos;écrire.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pending !== null}
                  onClick={() => void apply(blocked ? "unblock" : "block")}
                  className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-(--radius-input)
                    px-3 font-mono text-12 font-bold transition-colors disabled:opacity-50
                    ${blocked
                      ? "border border-line-3 text-chalk-2 hover:border-signal"
                      : "border border-danger text-danger hover:bg-danger/10"}`}
                >
                  {pending === "block" || pending === "unblock"
                    ? "…"
                    : blocked
                      ? "Débloquer"
                      : "Bloquer"}
                </button>
              </div>
            </section>

            <section className="rounded-(--radius-card) border border-line-2 p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-13 font-semibold text-chalk">
                    Mettre @{targetPseudo} en sourdine
                  </h3>
                  <p className="mt-1 text-12 leading-relaxed text-chalk-4">
                    Ses publications sont masquées dans ton fil, sans lui dire.
                    Ses messages restent possibles.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pending !== null}
                  onClick={() => void apply(muted ? "unmute" : "mute")}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-(--radius-input)
                    border border-line-3 px-3 font-mono text-12 font-bold text-chalk-2
                    transition-colors hover:border-signal hover:text-signal disabled:opacity-50"
                >
                  {pending === "mute" || pending === "unmute"
                    ? "…"
                    : muted
                      ? "Réactiver"
                      : "Sourdine"}
                </button>
              </div>
            </section>

            <p className="font-mono text-12 text-chalk-4" aria-live="polite">
              {blocked
                ? "Ce compte est bloqué."
                : muted
                  ? "Ce compte est en sourdine."
                  : "Aucune protection active sur ce compte."}
            </p>
          </div>
        )}
      </Sheet>
    </>
  );
}
