"use client";

import Link from "next/link";
import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { FxIcon } from "@/components/flamme/FxIcon";
import { Swap } from "@/components/flamme/Swap";
import { publish } from "@/lib/shift180/client";

/** Publier un jour ou un bilan. Rien ne part sans ce geste : le parcours est privé. */
export function Share({ me, text, open, onClose }: { me: string; text: string; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Partager sur le fil">
      <Form key={text} me={me} first={text} />
    </Sheet>
  );
}

function Form({ me, first }: { me: string; first: string }) {
  const [text, setText] = useState(first);
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");

  async function send() {
    setState("busy");
    setState((await publish(me, text.trim())) ? "sent" : "error");
  }

  return (
    <div className="s18-share">
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-label="Texte de la publication"
        rows={6}
        maxLength={2000}
        readOnly={state === "sent" || state === "busy"}
      />
      {state === "error" ? <p role="alert">La publication n’est pas partie. Ton texte est gardé, réessaie.</p> : null}
      {state === "sent" ? (
        <Link href="/feed" className="btn pri lg">
          <FxIcon name="check" size={19} />
          Publié, voir le fil
        </Link>
      ) : (
        <button type="button" className="btn pri lg" disabled={state === "busy" || !text.trim()} onClick={() => void send()}>
          <FxIcon name="send" size={19} />
          <Swap>{state === "busy" ? "Publication…" : "Publier"}</Swap>
        </button>
      )}
    </div>
  );
}
