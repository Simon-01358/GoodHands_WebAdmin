export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="space-y-5">
      <span className="sr-only">Loading page…</span>
      <div className="h-10 w-56 animate-pulse rounded-lg bg-muted" />
      <div className="h-52 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
