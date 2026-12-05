"use client";

import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { dayLabel } from "@/lib/connect";

export function SectionHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line-2 pb-5">
      <div className="min-w-0">
        <p className="font-mono text-12 uppercase tracking-wider text-signal">
          {eyebrow}
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-[-0.03em] text-chalk sm:text-3xl">
          {title}
        </h1>
        <p className="mt-2 max-w-prose text-13 leading-relaxed text-chalk-3">
          {description}
        </p>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

export function Panel({
  title,
  hint,
  children,
  className = "",
}: {
  title?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-(--radius-card) border border-line-2 bg-surface p-4 ${className}`}>
      {title ? (
        <div className="mb-3">
          <h2 className="font-display text-base font-semibold text-chalk">{title}</h2>
          {hint ? <p className="mt-0.5 text-12 leading-relaxed text-chalk-4">{hint}</p> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Kpi({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "good" | "warn" | "danger";
}) {
  const color =
    tone === "good"
      ? "text-signal"
      : tone === "warn"
        ? "text-warn"
        : tone === "danger"
          ? "text-danger"
          : "text-chalk";
  return (
    <div className="rounded-(--radius-input) border border-line-2 bg-surface-2 p-3">
      <p className="font-mono text-11 uppercase tracking-wider text-chalk-4">{label}</p>
      <p className={`mt-1 font-display text-2xl font-bold tnum ${color}`}>{value}</p>
      {hint ? <p className="mt-0.5 text-12 text-chalk-4">{hint}</p> : null}
    </div>
  );
}

export function LoadState({
  loading,
  error,
  onRetry,
}: {
  loading: boolean;
  error: string;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <div className="rounded-(--radius-card) border border-line-2 bg-surface p-6">
        <div className="h-2 w-40 animate-pulse rounded-full bg-surface-2" />
        <div className="mt-3 h-2 w-64 animate-pulse rounded-full bg-surface-2" />
        <p className="mt-4 text-13 text-chalk-3">Lecture des données…</p>
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="rounded-(--radius-card) border border-danger/40 bg-surface p-5">
        <h2 className="font-display text-base font-semibold text-danger">
          Lecture impossible
        </h2>
        <p className="mt-1 text-13 leading-relaxed text-chalk-2">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex min-h-(--h-tap) items-center gap-2 rounded-(--radius-input)
            border border-line-3 px-3 text-13 font-semibold text-chalk hover:border-signal"
        >
          <Icon name="refresh" size={14} />
          Réessayer
        </button>
      </div>
    );
  }
  return null;
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-(--radius-input) border border-dashed border-line-3 px-4 py-6 text-13 leading-relaxed text-chalk-4">
      {children}
    </p>
  );
}

/** Barres quotidiennes, sans bibliothèque : deux séries, une échelle. */
export function DailyBars({
  data,
  showSessions = true,
}: {
  data: { day: string; events: number; sessions: number }[];
  showSessions?: boolean;
}) {
  const max = Math.max(1, ...data.map((item) => Math.max(item.events, item.sessions)));
  return (
    <div>
      <div className="flex h-36 items-end gap-1.5" role="img" aria-label="Volume quotidien">
        {data.map((item) => (
          <div key={item.day} className="group flex min-w-0 flex-1 items-end gap-0.5">
            <div
              className="w-full rounded-t-sm bg-signal/80 transition-colors group-hover:bg-signal"
              style={{ height: `${Math.max(2, (item.events / max) * 100)}%` }}
              title={`${dayLabel(item.day)} · ${item.events} événement(s)`}
            />
            {showSessions ? (
              <div
                className="w-full rounded-t-sm bg-chalk-4/50 transition-colors group-hover:bg-chalk-3"
                style={{ height: `${Math.max(2, (item.sessions / max) * 100)}%` }}
                title={`${dayLabel(item.day)} · ${item.sessions} session(s)`}
              />
            ) : null}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between font-mono text-12 text-chalk-4">
        <span>{data[0] ? dayLabel(data[0].day) : ""}</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="inline-block size-2 rounded-sm bg-signal" /> événements
          </span>
          {showSessions ? (
            <span className="flex items-center gap-1">
              <span className="inline-block size-2 rounded-sm bg-chalk-4/50" /> sessions
            </span>
          ) : null}
        </span>
        <span>{data[data.length - 1] ? dayLabel(data[data.length - 1].day) : ""}</span>
      </div>
    </div>
  );
}

export function ShareBar({
  label,
  value,
  total,
  hint,
}: {
  label: string;
  value: number;
  total: number;
  hint?: string;
}) {
  const share = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <li>
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-13 text-chalk-2">{label}</span>
        <span className="shrink-0 font-mono text-12 text-chalk-3 tnum">
          {value.toLocaleString("fr-FR")}
          {total > 0 ? ` · ${Math.round(share * 100)} %` : ""}
        </span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
        <div
          className="h-full rounded-full bg-signal"
          style={{ width: `${Math.round(share * 100)}%` }}
        />
      </div>
      {hint ? <p className="mt-0.5 text-11 text-chalk-4">{hint}</p> : null}
    </li>
  );
}

export function NavIcon({ name }: { name: IconName }) {
  return <Icon name={name} size={16} strokeWidth={1.7} />;
}
