import Link from "next/link";
import { ContentPage } from "@/components/content/content-page";
import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("/disclaimer", "Disclaimer", "SMIU Notes is an independent, unofficial student project. Read our educational content and contribution guidelines.");
export default function DisclaimerPage() {
  return (
    <ContentPage
      title="Disclaimer"
      intro="SMIU Notes is an independent, unofficial educational project for students. It is not affiliated with or endorsed by SMIU."
    >
      <section>
        <h2 className="text-xl font-semibold">Use notes as study support</h2>
        <p className="mt-3 text-muted">
          Notes may contain mistakes or become outdated. Check important
          information against your lecturer’s guidance, official course
          materials and current syllabus. We cannot guarantee completeness, exam
          coverage, grades or results.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Respect authors and copyright</h2>
        <p className="mt-3 text-muted">
          Contributors should submit self-written notes and material they have
          permission to share. Reading access does not transfer copyright or
          grant permission to republish or sell the material. The online viewer
          discourages casual copying, but cannot prevent screenshots or all
          forms of capture.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">
          Corrections and takedown requests
        </h2>
        <p className="mt-3 text-muted">
          Use the{" "}
          <Link href="/contact" className="text-accent">
            contact form
          </Link>{" "}
          to report a problem. For a copyright request, select “Copyright or
          takedown request” and include the note link, a description of the
          affected work and enough information for the team to understand your
          claim. We will review the request; please do not include sensitive
          documents in the form.
        </p>
      </section>
    </ContentPage>
  );
}

