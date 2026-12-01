export function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex min-h-5 min-w-5 items-center justify-center
      rounded-(--radius-chip) border border-line-2 bg-surface px-1
      font-mono text-12 leading-none text-chalk-3">
      {children}
    </kbd>
  );
}
