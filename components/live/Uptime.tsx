"use client";

import { useEffect, useState } from "react";

/** Depuis combien de temps le direct tourne, à la seconde. */
export function Uptime({ from }: { from: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - Date.parse(from)) / 1000));
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return <span className="lv-n">{hours ? `${hours}:` : ""}{two(Math.floor(seconds / 60) % 60)}:{two(seconds % 60)}</span>;
}
