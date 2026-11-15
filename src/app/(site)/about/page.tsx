import Link from "next/link";
import { ContentPage } from "@/components/content/content-page";
import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("/about", "About", "An independent student project sharing self-written educational notes for SMIU students.");
export default function AboutPage() {
  return (
    <ContentPage
      title="About SMIU Notes"
      intro="Free educational notes, organized for students at Sindh Madressatul Islam University (SMIU)."
    >
      <section>
        <h2 className="text-xl font-semibold">Made for learning</h2>
        <p className="mt-3 text-muted">
          SMIU Notes helps students find self-written course notes by
          department, semester and subject. Our aim is to make revision easier
          and useful knowledge easier to share.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">
          Student contributions, reviewed
        </h2>
        <p className="mt-3 text-muted">
          Approved contributors upload their own notes. Drafts stay private
          while page images are prepared, and administrators review notes before
          publishing. Anyone can browse and read published notes. Sign in with
          Student ID and Email OTP to save notes, track progress or apply to
          contribute. Community participation and contributor access require
          Student Card verification.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Independent and unofficial</h2>
        <p className="mt-3 text-muted">
          SMIU Notes is an independent student project. It is not an official
          SMIU website and is not affiliated with or endorsed by the university.
          Course references help students organize their study materials.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Help improve the collection</h2>
        <p className="mt-3 text-muted">
          Want to contribute self-written notes or suggest a correction?{" "}
          <Link href="/contact" className="text-accent">
            Contact the team
          </Link>
          . Please share only material you have permission to provide.
        </p>
      </section>
    </ContentPage>
  );
}

