import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { staffManifest } from "@/lib/media/access";
import { SecureViewer } from "@/components/viewer/secure-viewer";
async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const manifest = await staffManifest(id);
  if (!manifest) notFound();
  return (
    <>
      <Link
        href={`/staff/notes/${id}`}
        className="mb-5 inline-block text-accent"
      >
        Back to note
      </Link>
      <SecureViewer id={id} manifest={manifest} preview />
    </>
  );
}
export default function PreviewPage(props: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <Suspense fallback={<p>Checking preview access…</p>}>
        <Preview {...props} />
      </Suspense>
    </main>
  );
}
