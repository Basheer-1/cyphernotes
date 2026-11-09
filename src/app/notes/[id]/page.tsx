import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getPublishedAttribution } from "@/lib/browse/data";
import { publicMedia } from "@/lib/media/access";
import { SecureViewer } from "@/components/viewer/secure-viewer";
export const metadata = {
  title: "Read notes",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
async function Reader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const manifest = await publicMedia({ op: "manifest", id });
  if (!manifest) notFound();
  const attribution = await getPublishedAttribution(id);
  if (!attribution) notFound();
  return <SecureViewer id={id} manifest={{ ...manifest, ...attribution }} />;
}
export default function NotePage(props: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <Suspense fallback={<p>Loading notes…</p>}>
        <Reader {...props} />
      </Suspense>
    </main>
  );
}
