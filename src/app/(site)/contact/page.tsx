import { Suspense } from "react";
import { ContentPage } from "@/components/content/content-page";
import { ContactForm } from "./contact-form";
import { getContactFormState } from "@/lib/contact/form";
import { siteConfig } from "@/config/site";
import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("/contact", "Contact", "Contact the SMIU Notes team for corrections, contributions, account help and privacy requests.");
async function RequestForm() {
  const state = await getContactFormState();
  return <ContactForm {...state} />;
}
export default function ContactPage() {
  return (
    <ContentPage
      title="Contact the team"
      intro="Have a question, found an issue, or want to contribute? Send the SMIU Notes team a message."
    >
      {siteConfig.contactEmail && (
        <p>
          Email:{" "}
          <a
            href={`mailto:${siteConfig.contactEmail}`}
            className="break-all text-accent"
          >
            {siteConfig.contactEmail}
          </a>
        </p>
      )}
      <p className="text-sm text-muted">
        Signed-in students submit issues using their verified account identity.
        Public support remains available for account recovery. We review
        messages as a student team, so response times can vary.
      </p>
      <Suspense
        fallback={
          <p role="status" className="text-muted">
            Loading contact form…
          </p>
        }
      >
        <RequestForm />
      </Suspense>
    </ContentPage>
  );
}

