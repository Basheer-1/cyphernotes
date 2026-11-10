export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12" role="status">
      <p className="text-muted">Loading community…</p>
      <div className="glass-panel skeleton mt-6 h-44" />
    </div>
  );
}
