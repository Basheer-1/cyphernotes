import Link from "next/link";
import { ContentPage } from "@/components/content/content-page";
import { publicPageMetadata } from "@/lib/seo";
export const metadata = publicPageMetadata("/privacy", "Privacy", "How SMIU Notes handles student verification, private card images, accounts, messages and optional support.");
export default function PrivacyPage() {
  return (
    <ContentPage
      title="Privacy notice"
      intro="Published notes and community discussions are publicly readable. Accounts are used for bookmarks, progress, contributions and participation in discussions."
    >
      <section id="student-verification">
        <h2 className="text-xl font-semibold">
          Student verification and profile
        </h2>
        <p className="mt-3 text-muted">
          We keep an approved directory of Student IDs and names. Registration
          verifies control of your email, not ownership of a Student ID. Someone
          who knows an unclaimed approved ID can claim it using an email they
          control. Use only your own ID; disputed claims require independent
          administrator review through Account Recovery.
        </p>
        <p className="mt-3 text-muted">
          Your verified email and Student ID are shown only in your own
          signed-in profile and authorized administrative workflows. Your
          verified name can appear beside your published contributions and
          community posts, and on the Supporters Wall when you opt in.
          You cannot edit these through the profile. Student support issues
          include your verified identity automatically; public recovery requests
          use a separate support flow.
        </p>
        <Link href="/recover" className="text-accent">
          Request account recovery
        </Link>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Student Card evidence retention</h2>
        <p className="mt-3 text-muted">
          Students may submit an image of their Student Card to verify identity. The face photograph may be covered for privacy, provided the Student ID, name and relevant printed details remain clearly readable.
          SMIU Notes stores card images in a private Supabase Storage bucket,
          separate from database records containing the Student ID and review
          decision. Card images remain private while awaiting review. After an
          administrator approves or rejects a card, the application deletes its
          image from Storage while preserving the Student ID, verification
          decision and review history. A rejected student may submit a new card
          within the stated deadline.
        </p>
        <p className="mt-3 text-muted">
          If image deletion fails after a review, the decision remains saved and
          the administrator can retry removal from the reviewed-card archive.
          Older reviewed images can also be removed through that cleanup tool.
          To request deletion or access, use the
          {" "}<Link href="/contact" className="text-accent">Contact form</Link>.
          The team must review identity and any outstanding disputes before
          processing a request; provider backups may follow separate retention rules.
        </p>
      </section>
      <section id="voluntary-support">
        <h2 className="text-xl font-semibold">Optional website support</h2>
        <p className="mt-3 text-muted">
          Optional SMIU Notes support payments are bank transfers made directly through
          your own financial provider to the published recipient. SMIU Notes does not
          process cards or debit accounts. To claim a transfer, we privately store the
          selected method, amount, transfer reference, submission time, review status,
          optional message, and either your verified student account identity or a guest
          display name and contact email. An authorized administrator checks real bank
          records before confirming a claim. Submitted or unconfirmed claims are never
          counted as received contributions.
        </p>
        <p className="mt-3 text-muted">
          Name and department appear on the public Supporters Wall only if you expressly
          opt in. Publishing your confirmed amount and leaderboard participation requires
          separate consent. Guest emails, bank references and reviewer notes never appear
          on the supporter wall. Financial reconciliation and security audit records may
          be retained to investigate disputes; no automatic deletion deadline is currently
          configured. To request a correction or privacy review, use the
          {" "}<Link href="/contact" className="text-accent">contact form</Link>.
          Optional contributions do not affect access to notes or university services.
          Your bank or wallet provider may process payment information under its own policy.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Contact messages</h2>
        <p className="mt-3 text-muted">
          The contact form collects your name, email, selected topic and message
          so the team can review and respond to your request. Messages are
          stored in Supabase and are available to authorized administrators, not
          visitors or ordinary contributors. Sending a message does not
          subscribe you to marketing.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Student verification</h2>
        <p className="mt-3 text-muted">
          The protected approved directory contains Student IDs, names and
          OTP-verified self-registered emails, with optional course information.
          We use it to send a one-time code and greet the verified student. The
          directory is not publicly searchable. Student IDs alone do not prove
          identity. Email OTP proves mailbox control only. The first successful
          email verification can claim an unclaimed ID; someone who knows
          another student’s unclaimed ID can therefore claim it. Disputes
          require independent administrator review. Verification records and
          revocable session grants protect access; signing out all devices
          revokes reader grants. Email and hosting providers process the
          necessary delivery and technical data. Contact the team for
          enrollment, correction or deletion requests.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Member notifications</h2>
        <p className="mt-3 text-muted">
          Signed-in members and administrators receive private in-app notifications
          for Student ID reviews, contributor decisions and essential account events.
          Notification content, read status and timestamps are stored in a restricted
          database table. Guests cannot access an inbox, and notifications are not public.
          There is currently no automatic notification expiry date. You can request
          account data deletion through Contact, subject to required security records.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Staff accounts and notes</h2>
        <p className="mt-3 text-muted">
          Administrators and contributors sign in using Student ID and Email
          OTP. Account identifiers and staff roles support access control
          and note ownership. Original PDFs and drafts are private. Published
          titles, descriptions, tags and course details are public; the online
          reader receives short-lived access to published page
          images.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">
          Essential storage and service requests
        </h2>
        <p className="mt-3 text-muted">
          Student verification and staff login use HttpOnly session cookies.
          Your browser stores a theme preference when you choose light or dark
          mode. The application does not add advertising trackers or analytics.
          Hosting and database providers may process technical request logs as
          part of operating the service.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Spam prevention</h2>
        <p className="mt-3 text-muted">
          The form uses Cloudflare Turnstile verification, validation, a hidden
          bot field, a timing check and sending limits. Sending-limit counters
          include a hash of the normalized sender email and a site-wide count. A
          hash is not a guarantee of anonymity. The application does not store a
          visitor IP address for these counters.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Cloudflare verification</h2>
        <p className="mt-3 text-muted">
          The contact form loads Cloudflare Turnstile to check for automated
          submissions. Cloudflare processes browser and technical signals for
          that verification. See{" "}
          <a
            className="text-accent"
            href="https://www.cloudflare.com/turnstile-privacy-policy/"
          >
            Cloudflare’s Turnstile privacy information
          </a>
          .
        </p>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Retention and deletion</h2>
        <p className="mt-3 text-muted">
          Messages are retained while the team handles requests and can be
          permanently deleted by an administrator. There is no automatic
          message-expiry schedule in the current version. Rate-limit counters
          are cleaned up during later submissions. To request access, correction
          or deletion of your contact or staff-account information, select
          “Privacy or deletion request” on the{" "}
          <Link href="/contact" className="text-accent">
            contact form
          </Link>
          . The team may need to verify the request before acting. Provider logs
          and backups follow the provider’s own retention rules.
        </p>
      </section>
    </ContentPage>
  );
}

