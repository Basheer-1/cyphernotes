export default function Loading() {
  return (
    <div
      className="mx-auto max-w-7xl space-y-6 px-4 py-16"
      aria-label="Loading contributors"
      role="status"
    >
      <p className="text-muted">Loading contributors…</p>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((n) => (
          <div key={n} className="glass-panel h-64 skeleton" />
        ))}
      </div>
    </div>
  );
}
