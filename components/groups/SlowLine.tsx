"use client";

import { useEffect, useState } from "react";
import { FxIcon } from "@/components/flamme/FxIcon";
import { waitText } from "@/lib/groups/roles";

/** Au-dessus du champ d'un canal lent : la règle, puis le temps qui reste. */
export function SlowLine({ seconds, until, onHeld }: { seconds: number; until: number; onHeld: (held: boolean) => void }) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    let timer = 0;
    const read = () => {
      const next = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(next);
      onHeld(next > 0);
      if (next > 0) timer = window.setTimeout(read, 500);
    };
    timer = window.setTimeout(read, 0);
    return () => {
      window.clearTimeout(timer);
      onHeld(false);
    };
  }, [until, onHeld]);
  return (
    <p className="slw" data-held={left > 0 || undefined}>
      <FxIcon name="turtle" size={18} />
      <span>{left > 0 ? `Tu pourras écrire dans ${waitText(left)}` : `Mode lent : un message toutes les ${waitText(seconds)}`}</span>
      <i aria-hidden="true" style={{ transform: `scaleX(${seconds ? Math.min(1, left / seconds) : 0})` }} />
    </p>
  );
}
